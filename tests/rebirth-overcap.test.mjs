import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LV, enhanceOdds, enhanceCost, swordAtk, lvPow, shardsOnDestroy, OVER_CAP_ODDS } from '../src/balance.js';
import { newState, tryEnhance, effectiveOdds, clickDamage, codexRecord } from '../src/logic.js';
import { maxLvOf, REBIRTH_MAX_LV, lvLabel, lvStars, codexMilestonesFor } from '../src/mode.js';
import { newRebirthGame } from '../src/rebirth.js';
import { serialize, deserialize } from '../src/save.js';

const arm = (s, lv, id = 'rusty_sword') => { s.inv = [{ uid: 1, id, lv }]; s.equip = 1; s.nextUid = 2; return s; };

test('enhance cap: speedrun stops at +30, rebirth goes on', () => {
  assert.equal(maxLvOf(newState()), MAX_LV); assert.equal(maxLvOf(newRebirthGame()), REBIRTH_MAX_LV);
  const sp = arm(newState(), MAX_LV); sp.gold = 1e30;
  assert.equal(tryEnhance(sp, () => 0).result, 'max');
  const rb = arm(newRebirthGame(), MAX_LV); rb.gold = 1e30;
  const r = tryEnhance(rb, () => 0);
  assert.equal(r.result, 'success'); assert.equal(rb.inv[0].lv, 31); assert.equal(rb.bestLv, 31);
  rb.inv[0].lv = REBIRTH_MAX_LV; assert.equal(tryEnhance(rb, () => 0).result, 'max');
});

test('above +30: 25% success, 25% down, 50% destroy; the destroy floor (half of base) holds', () => {
  for (const lv of [30, 31, 40, 100, 999]) assert.deepEqual(enhanceOdds(lv), OVER_CAP_ODDS);
  assert.deepEqual(OVER_CAP_ODDS, { success: 0.25, down: 0.25, destroy: 0.5 });
  const s = arm(newRebirthGame(), 45, 'eternity_lance'); // safe + luck traits
  s.perm.luck = 5; s.rb.shop.craft = 100000;
  const o = effectiveOdds(s);
  assert.ok(Math.abs(o.destroy - 0.25) < 1e-12, `floor ${o.destroy}`);
  assert.ok(o.success <= 1 - o.destroy + 1e-12 && o.down >= 0);
  const plain = effectiveOdds(arm(newRebirthGame(), 45));
  assert.deepEqual(plain, OVER_CAP_ODDS);
});

test('attack and cost keep growing smoothly past +30, finite to +999', () => {
  const r30 = swordAtk(31) / swordAtk(30), r29 = swordAtk(30) / swordAtk(29);
  assert.ok(r30 > 1.3 && r30 < r29 + 1e-9, `step at +30 ${r30} vs ${r29}`);
  for (let lv = 1; lv <= REBIRTH_MAX_LV; lv++) {
    assert.ok(lvPow(lv) > lvPow(lv - 1), `lvPow ${lv}`);
    assert.ok(swordAtk(lv) > swordAtk(lv - 1) && Number.isFinite(swordAtk(lv)), `atk ${lv}`);
    if (lv >= 8) assert.ok(enhanceCost(lv) > enhanceCost(lv - 1) && Number.isFinite(enhanceCost(lv)), `cost ${lv}`);
    assert.ok(Number.isFinite(shardsOnDestroy(lv)));
  }
  const s = arm(newRebirthGame(), 300, 'genesis_blade'); s.rb.shop.train = 1000;
  assert.ok(Number.isFinite(clickDamage(s)) && clickDamage(s) > 0);
});

test('codex milestones: +40, +50 ... in rebirth mode (each +1 방지권 once); speedrun stops at +30', () => {
  assert.deepEqual(codexMilestonesFor(newState(), 55), [10, 20, 30]);
  assert.deepEqual(codexMilestonesFor(newRebirthGame(), 55), [10, 20, 30, 40, 50]);
  const s = newRebirthGame(); s.codex.rusty_sword = { found: true, best: 30 };
  const ev = codexRecord(s, 'rusty_sword', 41);
  assert.deepEqual(ev.map((e) => e.lv), [40]); assert.equal(s.protect, 1); assert.equal(s.codex.rusty_sword.best, 41);
  assert.deepEqual(codexRecord(s, 'rusty_sword', 45), []); assert.equal(s.protect, 1);
  assert.deepEqual(codexRecord(s, 'rusty_sword', 62).map((e) => e.lv), [50, 60]); assert.equal(s.protect, 3);
});

test('labels: ★ per full +10 above +30', () => {
  assert.equal(lvLabel(27), '+27'); assert.equal(lvLabel(30), '+30'); assert.equal(lvLabel(39), '+39');
  assert.equal(lvLabel(42), '+42 ★'); assert.equal(lvLabel(55), '+55 ★★'); assert.equal(lvStars(130), '★'.repeat(10));
});

test('save: rebirth keeps levels past +30; speedrun still clamps to +30', () => {
  const r = arm(newRebirthGame(), 120); r.bestLv = 120; r.codex.rusty_sword = { found: true, best: 120 };
  const d = deserialize(serialize(r), 'rebirth');
  assert.equal(d.inv[0].lv, 120); assert.equal(d.bestLv, 120); assert.equal(d.codex.rusty_sword.best, 120);
  const big = arm(newRebirthGame(), 5000); assert.equal(deserialize(serialize(big), 'rebirth').inv[0].lv, REBIRTH_MAX_LV);
  const sp = arm(newState(), 120); sp.bestLv = 120; sp.codex.rusty_sword = { found: true, best: 120 };
  const e = deserialize(serialize(sp));
  assert.equal(e.inv[0].lv, MAX_LV); assert.equal(e.bestLv, MAX_LV); assert.equal(e.codex.rusty_sword.best, MAX_LV);
});

test('장인의 손: full effect once it covers the largest down chance; then not sold, label capped', async () => {
  const { RB_CRAFT_USEFUL, rbShopMaxed, rbCost } = await import('../src/mode.js');
  const { buyRebirthShop, rebirthShopLine } = await import('../src/rebirth.js');
  assert.ok(Math.abs(RB_CRAFT_USEFUL - 0.365) < 1e-9);
  assert.equal(rbShopMaxed('craft', 182), false); assert.equal(rbShopMaxed('craft', 183), true);
  assert.equal(rbShopMaxed('train', 100000), false);
  const s = newRebirthGame(); s.rb.stones = 1e300; s.rb.shop.craft = 183;
  assert.equal(buyRebirthShop(s, 'craft'), false); assert.equal(s.rb.shop.craft, 183);
  assert.equal(buyRebirthShop(s, 'train'), true);
  assert.equal(rebirthShopLine('craft', 1000), '성공 +36.5%p');
  assert.ok(Number.isFinite(rbCost('craft', 183)));
});
