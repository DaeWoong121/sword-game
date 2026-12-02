import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES, WEAPONS, BARE_ATK, INV_MAX, PITY, weaponById, enhanceOdds, shardsOnDestroy,
  swordAtk, monsterHp, monsterGold, CRIT_CHANCE, autoRate } from '../src/balance.js';
import { newState, clickDamage, tryEnhance, effectiveOdds, equipped, curLv, weaponPower,
  effectTotal, autoEquipBest, click, tick } from '../src/logic.js';

const rarityOf = (id) => RARITIES.find((r) => r.id === id);
const byRarity = (r) => WEAPONS.filter((w) => w.rarity === r);
const withEffect = (type) => WEAPONS.find((w) => w.effect && w.effect.type === type);
function give(s, id, lv, equip = true) {
  const item = { uid: s.nextUid++, id, lv };
  s.inv.push(item);
  if (equip) s.equip = item.uid;
  return item;
}

test('rarities and weapons', () => {
  assert.equal(RARITIES.length, 5);
  assert.deepEqual(RARITIES.map((r) => r.id), ['common', 'uncommon', 'rare', 'epic', 'legend']);
  assert.deepEqual(RARITIES.map((r) => r.name), ['일반', '고급', '희귀', '영웅', '전설']);
  for (const r of RARITIES) assert.ok(WEAPONS.filter((w) => w.rarity === r.id).length >= 3, r.id);
  assert.ok(Math.abs(RARITIES.reduce((a, r) => a + r.rate, 0) - 1) < 1e-9);
  for (const w of WEAPONS) {
    assert.equal(!!w.effect, ['epic', 'legend'].includes(w.rarity), w.id);
    assert.ok(w.mult >= 0.85 && w.mult <= 1.15, w.id);
    assert.ok(w.name && w.spriteId && rarityOf(w.rarity), w.id);
    assert.equal(weaponById(w.id), w);
  }
  assert.equal(new Set(WEAPONS.map((w) => w.id)).size, WEAPONS.length);
  assert.equal(INV_MAX, 20); assert.equal(PITY, 50);
  assert.equal(weaponById('nope'), undefined);
});
test('new game has no weapon and one ticket', () => {
  const s = newState();
  assert.equal(s.inv.length, 0); assert.equal(s.equip, null); assert.equal(s.tickets, 1);
  assert.equal(s.version, 2); assert.equal('lv' in s, false);
  assert.equal(equipped(s), null); assert.equal(curLv(s), 0);
});
test('bare hands damage', () => assert.equal(clickDamage(newState()), BARE_ATK));
test('bare hands kill a stage-1 monster in 5-10 clicks', () => {
  const n = Math.ceil(monsterHp(1, false) / BARE_ATK);
  assert.ok(n >= 5 && n <= 10, `clicks=${n}`);
});
test('weaponPower = weapon mult x rarity mult x swordAtk(lv); clickDamage uses it', () => {
  const s = newState(); const w = byRarity('rare')[0]; give(s, w.id, 7);
  const p = w.mult * rarityOf('rare').mult * swordAtk(7);
  assert.equal(weaponPower(equipped(s)), p);
  s.perm.atk = 0.5;
  assert.equal(clickDamage(s), p * 1.5);
  assert.equal(curLv(s), 7);
});
// Spec 5.10 asked for ~1.5 levels per rarity step (legend +10 ~ common +16); the Task 4
// sim showed that spread makes run time mostly gacha luck, so steps are ~0.5-1.2 levels.
test('rarity mults rise and every legend is worth at least 3 enhance levels', () => {
  for (let i = 1; i < RARITIES.length; i++) assert.ok(RARITIES[i].mult >= RARITIES[i - 1].mult * 1.4, RARITIES[i].id);
  for (const w of byRarity('legend')) assert.ok(weaponPower({ id: w.id, lv: 0 }) >= weaponPower({ id: byRarity('common')[0].id, lv: 3 }), w.id);
});
test('enhance without weapon', () => assert.equal(tryEnhance(newState(), () => 0).result, 'noweapon'));
test('enhance success raises the equipped item lv', () => {
  const s = newState(); s.gold = 1e9; const it = give(s, byRarity('common')[0].id, 0);
  assert.equal(tryEnhance(s, () => 0).result, 'success');
  assert.equal(it.lv, 1); assert.equal(s.bestLv, 1);
});
test('destroy removes weapon and auto-equips strongest', () => {
  const s = newState(); s.gold = 1e12;
  const a = give(s, byRarity('common')[0].id, 3, false);
  const b = give(s, byRarity('rare')[0].id, 2, false);
  const c = give(s, byRarity('uncommon')[0].id, 15);
  const r = tryEnhance(s, () => 0.9999);
  assert.equal(r.result, 'destroy'); assert.equal(r.lv, 0);
  assert.deepEqual(r.lost, { id: c.id, lv: 15 });
  assert.equal(s.inv.length, 2); assert.ok(!s.inv.includes(c));
  assert.equal(s.shards, shardsOnDestroy(15)); assert.equal(s.stats.destroys, 1);
  const best = weaponPower(a) > weaponPower(b) ? a : b;
  assert.equal(s.equip, best.uid); assert.equal(r.equipped, best); assert.equal(equipped(s), best);
});
test('destroy of last weapon → bare hands', () => {
  const s = newState(); s.gold = 1e12; give(s, byRarity('common')[0].id, 15);
  const r = tryEnhance(s, () => 0.9999);
  assert.equal(r.result, 'destroy'); assert.equal(r.equipped, null);
  assert.equal(s.inv.length, 0); assert.equal(s.equip, null);
  assert.equal(clickDamage(s), BARE_ATK);
});
test('autoEquipBest picks max weaponPower, null on empty inventory', () => {
  const s = newState(); assert.equal(autoEquipBest(s), null); assert.equal(s.equip, null);
  give(s, byRarity('common')[0].id, 2, false); const l = give(s, byRarity('legend')[0].id, 0, false);
  assert.equal(autoEquipBest(s), l); assert.equal(s.equip, l.uid);
});
test('safe effect cannot halve destroy below 50%', () => {
  const s = newState(); give(s, withEffect('safe').id, 15); s.perm.luck = 0.5;
  const o = enhanceOdds(15), e = effectiveOdds(s);
  assert.ok(Math.abs(e.destroy - o.destroy * 0.5) < 1e-12);
  assert.ok(Math.abs(e.success + e.down + e.destroy - 1) < 1e-9);
  // the safe effect alone lowers destroy by its value
  const t = newState(); const w = withEffect('safe'); give(t, w.id, 15);
  assert.ok(Math.abs(effectiveOdds(t).destroy - Math.max(o.destroy * 0.5, o.destroy - w.effect.value)) < 1e-12);
  assert.ok(effectiveOdds(t).destroy < o.destroy);
});
test('effect crit/gold/auto applied', () => {
  for (const type of ['crit', 'gold', 'auto']) assert.ok(withEffect(type), type);
  // crit: rng just above base crit chance still crits with a crit weapon
  const wc = withEffect('crit'); const s = newState(); give(s, wc.id, 0);
  assert.equal(effectTotal(s, 'crit'), wc.effect.value); assert.equal(effectTotal(s, 'gold'), 0);
  assert.equal(click(s, () => CRIT_CHANCE + wc.effect.value / 2).crit, true);
  assert.equal(click(newState(), () => CRIT_CHANCE + wc.effect.value / 2).crit, false);
  // gold
  const wg = withEffect('gold'); const g = newState(); give(g, wg.id, 0); g.perm.gold = 0.2;
  g.monster = { hp: 1, maxHp: 1, isBoss: false, timer: 0 };
  assert.equal(click(g, () => 0.99).gold, Math.round(monsterGold(1, false) * (1 + 0.2 + wg.effect.value)));
  // auto: attack speed x (1 + effect)
  const wa = withEffect('auto'); const a = newState(); give(a, wa.id, 25); a.autoLv = 1;
  tick(a, 0.1, () => 0.99);
  assert.ok(Math.abs(a.autoAcc - autoRate(1) * (1 + wa.effect.value) * 0.1) < 1e-12);
  // no weapon: effects are 0
  assert.equal(effectTotal(newState(), 'crit'), 0);
});
