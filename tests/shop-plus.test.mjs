// 환생 상점 보관함 확장 / 급소 간파 / 치명 일격 and the gold shop's 미스틱 부적 (0.1% mythic rule).
import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES, INV_MAX, CRIT_CHANCE, CRIT_MULT, MYTHIC_RATE_MAX, gachaRatesFor, goldShopMaxLv, goldShopCost, WEAPONS } from '../src/balance.js';
import { newState, click, buyGoldShop, critChance, critMult } from '../src/logic.js';
import { invMax, rbCost, rbEffect, rbShopMaxed, RB_VAULT_MAX, rbNew } from '../src/mode.js';
import { newRebirthGame, buyRebirthShop, doRebirth, rebirthShopLine } from '../src/rebirth.js';
import { pull, gachaRates, rollRarity } from '../src/gacha.js';
import { serialize, deserialize } from '../src/save.js';
import { makeRng } from '../src/rng.js';

const arm = (s, lv = 5) => { s.inv = [{ uid: 1, id: 'rusty_sword', lv }]; s.equip = 1; s.nextUid = 2; return s; };
const sum = (rates) => rates.reduce((a, r) => a + r.rate, 0);
const mythicOf = (rates) => rates.find((r) => r.id === 'mythic').rate;

test('미스틱 부적: +0.005%p per level, 13 levels, never above 0.1%; rates sum to 1, common never negative', () => {
  const base = RARITIES.find((r) => r.id === 'mythic').rate;
  assert.equal(MYTHIC_RATE_MAX, 0.001);
  assert.equal(goldShopMaxLv('charm'), Math.floor((MYTHIC_RATE_MAX - base) / 0.00005 + 1e-9));
  assert.equal(goldShopMaxLv('charm'), 13);
  assert.deepEqual(gachaRatesFor(0).map((r) => r.rate), RARITIES.map((r) => r.rate), 'level 0: the base rates');
  for (let lv = 0; lv <= 40; lv++) {
    const R = gachaRatesFor(lv);
    assert.ok(Math.abs(sum(R) - 1) < 1e-12, `sum ${lv}`);
    assert.ok(mythicOf(R) <= MYTHIC_RATE_MAX, `mythic ${lv}`);
    for (const r of R) assert.ok(r.rate >= 0, `${r.id} ${lv}`);
    const want = Math.min(goldShopMaxLv('charm'), lv);
    assert.ok(Math.abs(mythicOf(R) - (base + 0.00005 * want)) < 1e-12, `step ${lv}`);
  }
  assert.ok(mythicOf(gachaRatesFor(13)) <= 0.001);
  assert.ok(Math.abs(mythicOf(gachaRatesFor(13)) - 0.001) < 1e-15, 'max level: exactly 0.1%');
  assert.ok(Math.abs(gachaRatesFor(13)[0].rate - (RARITIES[0].rate - 0.00065)) < 1e-12, 'paid by the common rate');
});

test('미스틱 부적: expensive, steep; the 14th purchase is refused; both modes', () => {
  assert.ok(goldShopCost('charm', 0) >= 1e11);
  for (let lv = 0; lv < 13; lv++) assert.ok(goldShopCost('charm', lv + 1) >= 3 * goldShopCost('charm', lv));
  for (const s of [newState(), newRebirthGame()]) {
    s.gold = Number.MAX_VALUE;
    for (let i = 0; i < 13; i++) assert.equal(buyGoldShop(s, 'charm'), true);
    assert.equal(s.goldShop.charm, 13);
    const before = JSON.stringify(s);
    assert.equal(buyGoldShop(s, 'charm'), false);
    assert.equal(JSON.stringify(s), before);
    assert.ok(mythicOf(gachaRates(s)) <= MYTHIC_RATE_MAX);
    // a tampered level (save repair aside) still cannot push the rate past 0.1%
    s.goldShop.charm = 999;
    assert.ok(mythicOf(gachaRates(s)) <= MYTHIC_RATE_MAX);
  }
});

test('미스틱 부적: rollRarity and pull follow the rates; pity / 10-pull guarantees unchanged', () => {
  const R = gachaRatesFor(13), m = mythicOf(R);
  assert.equal(rollRarity(() => m - 1e-12, { rates: R }), 'mythic');
  assert.notEqual(rollRarity(() => m + 1e-12, { rates: R }), 'mythic');
  assert.notEqual(rollRarity(() => 0.0004, {}), 'mythic', 'base rates: 0.04% is no mythic');
  assert.equal(rollRarity(() => 0.0004, { rates: R }), 'mythic');
  // pull reads the state's rates
  const s = newState(); s.goldShop.charm = 13; s.tickets = 1;
  assert.equal(RARITIES.length, 7);
  const r = pull(s, 1, () => 0.0009);
  assert.equal(WEAPONS.find((w) => w.id === r.items[0].id).rarity, 'mythic');
  const t = newState(); t.tickets = 1;
  const tr = pull(t, 1, () => 0.0009);
  assert.notEqual(WEAPONS.find((w) => w.id === tr.items[0].id).rarity, 'mythic');
  // 10-pull still has a rare+; pity still unique+
  for (let seed = 1; seed <= 100; seed++) {
    const u = newState(); u.goldShop.charm = 13; u.tickets = 10;
    const p = pull(u, 10, makeRng(seed));
    assert.ok(p.items.some((it) => ['rare', 'epic', 'unique', 'legend', 'mythic'].includes(WEAPONS.find((w) => w.id === it.id).rarity)));
  }
  assert.ok(['unique', 'legend', 'mythic'].includes(rollRarity(() => 0.999, { pityHit: true, rates: R })));
});

test('보관함 확장: +1 slot per level up to +80; pulls, save and the speedrun use invMax', () => {
  assert.equal(invMax(newState()), INV_MAX);
  const s = newRebirthGame();
  assert.equal(invMax(s), INV_MAX);
  s.rb.stones = 1e12;
  for (let i = 0; i < RB_VAULT_MAX; i++) assert.equal(buyRebirthShop(s, 'vault'), true);
  assert.equal(invMax(s), INV_MAX + RB_VAULT_MAX);
  assert.equal(rbShopMaxed('vault', RB_VAULT_MAX), true);
  assert.equal(buyRebirthShop(s, 'vault'), false, 'capped at +80');
  assert.equal(rebirthShopLine('vault', 5), '보관함 +5칸');
  // an 11-pull fits where 20 slots would not
  const g = newRebirthGame(); g.rb.shop.vault = 5; g.tickets = 10;
  g.inv = Array.from({ length: 14 }, (_, i) => ({ uid: i + 1, id: 'rusty_sword', lv: 0 })); g.nextUid = 15;
  assert.equal(pull(g, 10, makeRng(3)).ok, true); assert.equal(g.inv.length, 25);
  g.tickets = 1; assert.deepEqual(pull(g, 1, makeRng(3)), { ok: false, reason: 'full' });
  // save keeps invMax items; the vault level is clamped; old saves load with 0
  const d = deserialize(serialize(g), 'rebirth');
  assert.equal(d.inv.length, 25); assert.equal(d.rb.shop.vault, 5);
  const raw = JSON.parse(serialize(g)); raw.rb.shop.vault = 500;
  raw.inv = Array.from({ length: 150 }, (_, i) => ({ uid: i + 1, id: 'rusty_sword', lv: 0 }));
  const e = deserialize(JSON.stringify(raw), 'rebirth');
  assert.equal(e.rb.shop.vault, RB_VAULT_MAX); assert.equal(e.inv.length, INV_MAX + RB_VAULT_MAX);
  delete raw.rb.shop.vault; delete raw.rb.shop.crit; delete raw.rb.shop.critdmg;
  const o = deserialize(JSON.stringify(raw), 'rebirth');
  assert.equal(o.rb.shop.vault, 0); assert.equal(o.rb.shop.crit, 0); assert.equal(o.rb.shop.critdmg, 0); assert.equal(o.inv.length, INV_MAX);
  // the speedrun ignores a stray rb
  const sp = newState(); sp.rb = rbNew(); sp.rb.shop.vault = 50; assert.equal(invMax(sp), INV_MAX);
  // kept through a 환생
  const life = newRebirthGame(); life.rb.shop.vault = 7; life.maxStage = 50;
  assert.equal(invMax(doRebirth(life)), INV_MAX + 7);
});

test('급소 간파 / 치명 일격: small crit chance and damage, crit chance capped at 100%', () => {
  const s = arm(newRebirthGame());
  assert.equal(critChance(s), CRIT_CHANCE); assert.equal(critMult(s), CRIT_MULT);
  s.rb.shop.crit = 10; s.rb.shop.critdmg = 10;
  assert.ok(Math.abs(critChance(s) - (CRIT_CHANCE + 0.01)) < 1e-12, '+0.1%p per level');
  assert.ok(Math.abs(critMult(s) - CRIT_MULT * 1.2) < 1e-12, '+2% per level');
  assert.equal(rebirthShopLine('crit', 10), '치명 확률 +1%p');
  assert.equal(rebirthShopLine('critdmg', 10), '치명 피해 +20%');
  s.rb.shop.crit = 100000; assert.equal(critChance(s), 1);
  // a hit at rng 0.155 crits only with the crit item; the crit hit is x3 x 1.2
  const a = arm(newRebirthGame()), b = arm(newRebirthGame()); b.rb.shop.crit = 10; b.rb.shop.critdmg = 10;
  const ra = click(a, () => 0.155), rbb = click(b, () => 0.155);
  assert.equal(ra.crit, false); assert.equal(rbb.crit, true);
  assert.ok(Math.abs(rbb.dmg / ra.dmg - CRIT_MULT * 1.2) < 1e-9);
  // speedrun: a stray rb does nothing
  const sp = arm(newState()); sp.rb = rbNew(); sp.rb.shop.crit = 50; sp.rb.shop.critdmg = 50;
  assert.equal(critChance(sp), CRIT_CHANCE); assert.equal(critMult(sp), CRIT_MULT);
  // costs rise; effects finite
  for (const id of ['crit', 'critdmg', 'vault']) for (let lv = 0; lv < 80; lv++) assert.ok(rbCost(id, lv + 1) > rbCost(id, lv));
  assert.equal(rbEffect('vault', 1000), RB_VAULT_MAX);
});
