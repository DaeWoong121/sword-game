import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LV, enhanceOdds, enhanceCost, swordAtk, shardsOnDestroy, sellPrice, enhanceSpent, lvPow, lvForPow,
  BOSS_GATE, GATE_POW, RARITIES, SHOP, DESTROY_FROM, monsterHp } from '../src/balance.js';
import { newState, tryEnhance, effectiveOdds } from '../src/logic.js';

test('MAX_LV is 30', () => assert.equal(MAX_LV, 30));

test('tables are finite and monotone on 0..30', () => {
  for (let lv = 1; lv <= MAX_LV; lv++) {
    for (const f of [enhanceCost, swordAtk, enhanceSpent]) {
      assert.ok(Number.isFinite(f(lv)) && f(lv) > 0, `${f.name}(${lv})`);
      assert.ok(f(lv) > f(lv - 1), `${f.name} rises at ${lv}`);
    }
    assert.ok(Number.isFinite(shardsOnDestroy(lv)) && shardsOnDestroy(lv) >= shardsOnDestroy(lv - 1));
    assert.ok(lvPow(lv) > lvPow(lv - 1));
    for (const r of RARITIES) {
      assert.ok(Number.isFinite(sellPrice(r.id, lv)) && sellPrice(r.id, lv) > sellPrice(r.id, lv - 1), `${r.id} sell ${lv}`);
      assert.ok(sellPrice(r.id, lv) - r.sellBase <= enhanceSpent(lv) + 1);
    }
  }
  assert.ok(swordAtk(MAX_LV) < 1e13, 'damage stays readable (조)');
  for (let k = 0; k < GATE_POW.length; k++) assert.ok(Math.abs(lvPow(BOSS_GATE[k]) - GATE_POW[k]) < 1e-9);
  assert.ok(BOSS_GATE[4] <= MAX_LV - 1.5, 'the last wall is below +28.5 at the gate rarity: +30 has headroom');
  assert.equal(lvForPow(4), 4);
  for (let st = 1; st <= 50; st++) assert.ok(Number.isFinite(monsterHp(st, st % 10 === 0)));
});

test('odds sum to 1 for every level 0..30, all non-negative', () => {
  for (let lv = 0; lv <= MAX_LV; lv++) {
    const o = enhanceOdds(lv);
    assert.ok(Math.abs(o.success + o.down + o.destroy - 1) < 1e-9, `lv ${lv}`);
    if (lv < MAX_LV) assert.ok(o.success > o.down, `lv ${lv}: success beats down`);
    for (const k of ['success', 'down', 'destroy']) assert.ok(o[k] >= 0, `${k} ${lv}`);
  }
});

test('destroy curve: none below +5, 5% at +5, rising toward 30% by +29, 50% from +30', () => {
  for (let lv = 0; lv < DESTROY_FROM; lv++) assert.equal(enhanceOdds(lv).destroy, 0);
  assert.ok(Math.abs(enhanceOdds(5).destroy - 0.05) < 1e-12);
  assert.equal(enhanceOdds(30).destroy, 0.5); // +30 -> +31 uses the over-cap odds (rebirth only)
  for (let lv = 6; lv <= MAX_LV; lv++) assert.ok(enhanceOdds(lv).destroy > enhanceOdds(lv - 1).destroy);
  assert.ok(enhanceOdds(29).destroy > 0.28);
  assert.ok(enhanceOdds(20).destroy >= 0.15);
  // success never rises with the level
  for (let lv = 1; lv <= MAX_LV; lv++) assert.ok(enhanceOdds(lv).success <= enhanceOdds(lv - 1).success);
});

test('50%-of-base destroy floor still holds at the new top levels', () => {
  for (const lv of [25, 29]) {
    const s = newState(); s.inv = [{ uid: 1, id: 'eternity_lance', lv }]; s.equip = 1; s.perm.luck = 0.2;
    const e = effectiveOdds(s), o = enhanceOdds(lv);
    assert.ok(Math.abs(e.destroy - o.destroy * 0.5) < 1e-12);
    assert.ok(Math.abs(e.success + e.down + e.destroy - 1) < 1e-9);
  }
});

test('enhancing +29 -> +30 works, +30 is the cap', () => {
  const s = newState(); s.inv = [{ uid: 1, id: 'rusty_sword', lv: 29 }]; s.equip = 1; s.gold = 1e16;
  assert.equal(tryEnhance(s, () => 0).result, 'success');
  assert.equal(s.inv[0].lv, 30); assert.equal(s.bestLv, 30);
  assert.equal(tryEnhance(s, () => 0).result, 'max');
});

test('protect shop: cheap and holds 5', () => {
  const p = SHOP.find((x) => x.id === 'protect');
  assert.equal(p.max, 5);
  assert.ok(p.cost(0) <= 5 && p.cost(10) <= 12, `${p.cost(0)} ${p.cost(10)}`);
  assert.ok(shardsOnDestroy(15) >= 3 * p.cost(10), 'a +15 destroy refills a few tickets');
});
