import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES, WEAPONS, BARE_ATK, INV_MAX, PITY, weaponById, enhanceOdds, shardsOnDestroy,
  swordAtk, monsterHp, monsterGold, CRIT_CHANCE, autoRate, TRAIT_TYPES, TRAIT_LABELS, weaponTrait } from '../src/balance.js';
import { newState, clickDamage, tryEnhance, effectiveOdds, equipped, curLv, weaponPower,
  traitTotal, autoEquipBest, click, tick, spawnMonster } from '../src/logic.js';
import { pull } from '../src/gacha.js';

const rarityOf = (id) => RARITIES.find((r) => r.id === id);
const byRarity = (r) => WEAPONS.filter((w) => w.rarity === r);
// A single-trait weapon of `type` (lowest rarity first), and its trait value.
const withTrait = (type) => WEAPONS.find((w) => w.traits.length === 1 && w.traits[0].type === type);
const tv = (w) => w.traits[0].value;
function give(s, id, lv, equip = true) {
  const item = { uid: s.nextUid++, id, lv };
  s.inv.push(item);
  if (equip) s.equip = item.uid;
  return item;
}

test('7 rarities, 42 weapons, 6 per rarity with 6 different traits; mythic has 2', () => {
  assert.equal(RARITIES.length, 7);
  assert.deepEqual(RARITIES.map((r) => r.id), ['common', 'uncommon', 'rare', 'epic', 'unique', 'legend', 'mythic']);
  assert.deepEqual(RARITIES.map((r) => r.name), ['커먼', '언커먼', '레어', '에픽', '유니크', '레전드', '미스틱']);
  assert.equal(new Set(RARITIES.map((r) => r.color)).size, 7);
  assert.ok(Math.abs(RARITIES.reduce((a, r) => a + r.rate, 0) - 1) < 1e-9);
  assert.equal(WEAPONS.length, 42);
  assert.deepEqual([...TRAIT_TYPES].sort(), ['boss', 'crit', 'gold', 'luck', 'power', 'rapid', 'safe', 'shard']);
  for (const r of RARITIES) {
    const ws = byRarity(r.id);
    assert.equal(ws.length, 6, r.id);
    const n = r.id === 'mythic' ? 2 : 1;
    for (const w of ws) {
      assert.equal(w.traits.length, n, w.id);
      assert.equal(new Set(w.traits.map((t) => t.type)).size, n, w.id);
    }
    if (n === 1) assert.equal(new Set(ws.map((w) => w.traits[0].type)).size, 6, `${r.id}: 6 different traits`);
    else assert.equal(new Set(ws.map((w) => w.traits.map((t) => t.type).sort().join())).size, 6, 'mythic pairs differ');
  }
  for (const w of WEAPONS) {
    assert.equal('effect' in w, false, w.id);
    assert.ok(w.name && w.spriteId && rarityOf(w.rarity), w.id);
    for (const t of w.traits) assert.ok(TRAIT_TYPES.includes(t.type) && t.value > 0, `${w.id} ${t.type}`);
    assert.equal(weaponById(w.id), w);
  }
  assert.equal(new Set(WEAPONS.map((w) => w.id)).size, WEAPONS.length);
  assert.equal(new Set(WEAPONS.map((w) => w.spriteId)).size, WEAPONS.length, 'one sprite per weapon');
  assert.equal(INV_MAX, 20); assert.equal(PITY, 50);
  assert.equal(weaponById('nope'), undefined);
});
test('every trait type is used; trait values never shrink with rarity', () => {
  for (const type of TRAIT_TYPES) {
    const ws = WEAPONS.filter((w) => w.traits.some((t) => t.type === type));
    assert.ok(ws.length >= 2, type);
    const val = (w) => weaponTrait(w.id, type), rk = (w) => RARITIES.findIndex((r) => r.id === w.rarity);
    for (const a of ws) for (const b of ws) if (rk(a) < rk(b)) assert.ok(val(a) < val(b), `${type}: ${a.id} < ${b.id}`);
  }
  assert.equal(weaponTrait('nope', 'crit'), 0);
});
test('TRAIT_LABELS describe each trait in Korean with its value', () => {
  for (const type of TRAIT_TYPES) assert.equal(typeof TRAIT_LABELS[type], 'function', type);
  assert.equal(TRAIT_LABELS.crit(0.08), '치명타 확률 +8%');
  assert.equal(TRAIT_LABELS.boss(0.3), '보스에게 피해 +30%');
  assert.equal(TRAIT_LABELS.safe(0.015), '파괴 확률 −1.5%p');
  for (const type of TRAIT_TYPES) assert.match(TRAIT_LABELS[type](0.25), /[가-힣].*25/);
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
test('weaponPower = rarity mult x (1 + power trait) x swordAtk(lv); clickDamage uses it', () => {
  const s = newState(); const w = byRarity('rare').find((x) => !weaponTrait(x.id, 'power')); give(s, w.id, 7);
  const p = rarityOf('rare').mult * swordAtk(7);
  assert.equal(weaponPower(equipped(s)), p);
  s.perm.atk = 0.5;
  assert.equal(clickDamage(s), p * 1.5);
  assert.equal(curLv(s), 7);
  const wp = withTrait('power');
  assert.equal(weaponPower({ id: wp.id, lv: 7 }), rarityOf(wp.rarity).mult * (1 + tv(wp)) * swordAtk(7));
});
// Rarity steps stay under half an enhance level (x2.2 per level) so run time is luck-tolerant
// (the 5b sim: wider steps let one early legend/mythic decide the run).
test('rarity mults rise; legend+ out-powers a +1 common, mythic a +2 common', () => {
  for (let i = 1; i < RARITIES.length; i++) assert.ok(RARITIES[i].mult >= RARITIES[i - 1].mult * 1.35, RARITIES[i].id);
  for (const w of [...byRarity('legend'), ...byRarity('mythic')]) assert.ok(weaponPower({ id: w.id, lv: 0 }) > weaponPower({ id: 'rusty_sword', lv: 1 }), w.id);
  for (const w of byRarity('mythic')) assert.ok(weaponPower({ id: w.id, lv: 0 }) >= weaponPower({ id: 'rusty_sword', lv: 2 }), w.id);
});
test('enhance without weapon', () => assert.equal(tryEnhance(newState(), () => 0).result, 'noweapon'));
test('enhance success raises the equipped item lv', () => {
  const s = newState(); s.gold = 1e9; const it = give(s, byRarity('common')[0].id, 0);
  assert.equal(tryEnhance(s, () => 0).result, 'success');
  assert.equal(it.lv, 1); assert.equal(s.bestLv, 1);
});
test('destroy removes the weapon and leaves nothing equipped (no auto-equip)', () => {
  const s = newState(); s.gold = 1e12;
  const a = give(s, byRarity('common')[0].id, 3, false);
  const b = give(s, byRarity('rare')[0].id, 2, false);
  const c = give(s, byRarity('uncommon')[0].id, 15);
  const r = tryEnhance(s, () => 0.9999);
  assert.equal(r.result, 'destroy'); assert.equal(r.lv, 0);
  assert.deepEqual(r.lost, { id: c.id, lv: 15 });
  assert.equal(s.inv.length, 2); assert.ok(!s.inv.includes(c));
  assert.equal(s.shards, shardsOnDestroy(15)); assert.equal(s.stats.destroys, 1);
  assert.equal(s.equip, null); assert.equal(r.equipped, null); assert.equal(equipped(s), null);
  assert.ok(s.inv.includes(a) && s.inv.includes(b), 'the other weapons stay in the 보관함');
});
test('protected destroy keeps the weapon equipped', () => {
  const s = newState(); s.gold = 1e12; s.protect = 1;
  give(s, byRarity('common')[0].id, 3, false);
  const c = give(s, byRarity('uncommon')[0].id, 15);
  const r = tryEnhance(s, () => 0.9999);
  assert.equal(r.result, 'protected'); assert.equal(s.equip, c.uid); assert.equal(s.protect, 0);
});
test('pull auto-equips only on a fresh start (nothing equipped, empty 보관함)', () => {
  const s = newState(); s.tickets = 3;
  const r = pull(s, 1, () => 0.5);
  assert.equal(s.equip, r.items[0].uid, 'first pull equips');
  s.equip = null; // e.g. after a destroy, weapons still in the 보관함
  pull(s, 1, () => 0.5);
  assert.equal(s.equip, null, 'no auto-equip while the 보관함 has weapons');
  s.inv = []; pull(s, 1, () => 0.5);
  assert.equal(s.equip, s.inv[0].uid, 'empty 보관함 again: the pulled weapon is equipped');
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
  give(s, byRarity('common')[0].id, 1, false); const l = give(s, byRarity('legend')[0].id, 0, false);
  assert.equal(autoEquipBest(s), l); assert.equal(s.equip, l.uid);
});
test('safe trait cannot take destroy below 50%; luck trait raises success, capped by destroy', () => {
  const s = newState(); give(s, withTrait('safe').id, 15); s.perm.luck = 0.5;
  const o = enhanceOdds(15), e = effectiveOdds(s);
  assert.ok(Math.abs(e.destroy - o.destroy * 0.5) < 1e-12);
  assert.ok(Math.abs(e.success + e.down + e.destroy - 1) < 1e-9);
  // the safe trait alone lowers destroy by its value, success unchanged
  const t = newState(); const w = withTrait('safe'); give(t, w.id, 15);
  assert.ok(Math.abs(effectiveOdds(t).destroy - Math.max(o.destroy * 0.5, o.destroy - tv(w))) < 1e-12);
  assert.ok(effectiveOdds(t).destroy < o.destroy);
  assert.equal(effectiveOdds(t).success, o.success);
  // luck trait: success + value, destroy unchanged
  const l = newState(); const wl = withTrait('luck'); give(l, wl.id, 15);
  assert.ok(Math.abs(effectiveOdds(l).success - (o.success + tv(wl))) < 1e-12);
  assert.equal(effectiveOdds(l).destroy, o.destroy);
  // mythic safe+luck plus a huge shop luck: destroy floor holds, odds sum to 1
  const m = newState(); give(m, 'eternity_lance', 20); m.perm.luck = 0.1;
  const om = enhanceOdds(20), em = effectiveOdds(m);
  assert.ok(em.destroy >= om.destroy * 0.5 - 1e-12);
  assert.ok(em.success <= 1 - em.destroy + 1e-12);
  assert.ok(Math.abs(em.success + em.down + em.destroy - 1) < 1e-9);
});
test('traits crit/gold/rapid/power/boss/shard take effect', () => {
  for (const type of TRAIT_TYPES) assert.ok(withTrait(type), type);
  // crit: rng just above base crit chance still crits with a crit weapon
  const wc = withTrait('crit'); const s = newState(); give(s, wc.id, 0);
  assert.equal(traitTotal(s, 'crit'), tv(wc)); assert.equal(traitTotal(s, 'gold'), 0);
  assert.equal(click(s, () => CRIT_CHANCE + tv(wc) / 2).crit, true);
  assert.equal(click(newState(), () => CRIT_CHANCE + tv(wc) / 2).crit, false);
  // gold
  const wg = withTrait('gold'); const g = newState(); give(g, wg.id, 0); g.perm.gold = 0.2;
  g.monster = { hp: 1, maxHp: 1, isBoss: false, timer: 0 };
  assert.equal(click(g, () => 0.99).gold, Math.round(monsterGold(1, false) * (1 + 0.2 + tv(wg))));
  // rapid: attack speed x (1 + value)
  const wa = withTrait('rapid'); const a = newState(); give(a, wa.id, 25); a.autoLv = 1;
  tick(a, 0.1, () => 0.99);
  assert.ok(Math.abs(a.autoAcc - autoRate(1) * (1 + tv(wa)) * 0.1) < 1e-12);
  // power: click damage x (1 + value)
  const wp = withTrait('power'); const p = newState(); give(p, wp.id, 3);
  assert.equal(clickDamage(p), rarityOf(wp.rarity).mult * (1 + tv(wp)) * swordAtk(3));
  // boss: more damage to bosses only
  const wb = withTrait('boss'); const b = newState(); give(b, wb.id, 3); b.stage = 10;
  spawnMonster(b, true); const hb = b.monster.hp; const db = click(b, () => 0.99).dmg;
  assert.ok(Math.abs(db - clickDamage(b) * (1 + tv(wb))) < 1e-6); assert.ok(Math.abs(hb - b.monster.hp - db) < 1e-6);
  spawnMonster(b, false); assert.equal(click(b, () => 0.99).dmg, clickDamage(b));
  // shard: destroy shards x (1 + value), floored
  const ws = withTrait('shard'); const d = newState(); d.gold = 1e12; give(d, ws.id, 15);
  assert.equal(tryEnhance(d, () => 0.9999).result, 'destroy');
  assert.equal(d.shards, Math.floor(shardsOnDestroy(15) * (1 + tv(ws))));
  // mythic: both traits count
  const m = newState(); give(m, 'starfall_blade', 0);
  assert.ok(traitTotal(m, 'power') > 0 && traitTotal(m, 'boss') > 0);
  // no weapon: traits are 0
  assert.equal(traitTotal(newState(), 'crit'), 0);
});
