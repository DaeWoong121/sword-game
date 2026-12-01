import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, MAX_LV, monsterHp } from '../src/balance.js';
import { newState, recommendedStage, hitsToKill, clickDamage } from '../src/logic.js';
import { serialize, deserialize } from '../src/save.js';

test('hitsToKill = normal monster hp / click damage', () => {
  const s = newState(); s.lv = 4;
  assert.equal(hitsToKill(s, 7), monsterHp(7, false) / clickDamage(s));
});
test('recommendedStage: fresh game is stage 1', () => {
  assert.equal(recommendedStage(newState()), 1);
});
test('recommendedStage: highest reached stage where a normal dies in <= 5 clicks', () => {
  const s = newState(); s.maxStage = 40; s.stage = 40; s.lv = 12;
  const r = recommendedStage(s);
  assert.ok(r >= 1 && r <= 40);
  if (r > 1) assert.ok(hitsToKill(s, r) <= 5);
  for (let st = r + 1; st <= 40; st++) assert.ok(hitsToKill(s, st) > 5, `stage ${st}`);
});
test('recommendedStage drops after a destroy and never exceeds maxStage', () => {
  const s = newState(); s.maxStage = 35; s.stage = 35; s.lv = 25;
  assert.equal(recommendedStage(s), 35);
  s.lv = 0;
  assert.ok(recommendedStage(s) < 35);
  assert.ok(recommendedStage(s) >= 1);
});
test('recommendedStage counts the atk upgrade', () => {
  const s = newState(); s.maxStage = 30; s.lv = 8;
  const a = recommendedStage(s);
  s.perm.atk = 5;
  assert.ok(recommendedStage(s) >= a);
});

test('deserialize clamps stage, maxStage to 1..STAGES and lv to 0..MAX_LV (integers)', () => {
  const base = newState();
  const d = deserialize(serialize({ ...base, stage: 999, maxStage: 1e9, lv: 99, bestLv: 99 }));
  assert.equal(d.stage, STAGES); assert.equal(d.maxStage, STAGES); assert.equal(d.lv, MAX_LV);
  const e = deserialize(serialize({ ...base, stage: -3, maxStage: 0, lv: -2 }));
  assert.equal(e.stage, 1); assert.equal(e.maxStage, 1); assert.equal(e.lv, 0);
  const f = deserialize(serialize({ ...base, stage: 4.7, maxStage: 9.2, lv: 3.5 }));
  assert.ok(Number.isInteger(f.stage) && Number.isInteger(f.maxStage) && Number.isInteger(f.lv));
  assert.ok(f.stage >= 1 && f.stage <= f.maxStage);
});
test('deserialize keeps maxStage >= stage after clamping', () => {
  const d = deserialize(serialize({ ...newState(), stage: 30, maxStage: 12 }));
  assert.equal(d.stage, 30); assert.equal(d.maxStage, 30);
});

test('luck shop text matches effectiveOdds (+1%p success, -1%p destroy)', async () => {
  const { SHOP, enhanceOdds } = await import('../src/balance.js');
  const { effectiveOdds } = await import('../src/logic.js');
  const luck = SHOP.find((x) => x.id === 'luck');
  assert.match(luck.desc, /성공 \+1%p/); assert.match(luck.desc, /파괴 −1%p/);
  const s = newState(); s.lv = 15; s.perm.luck = luck.gain;
  const o = enhanceOdds(15), e = effectiveOdds(s);
  assert.ok(Math.abs(e.success - o.success - 0.01) < 1e-12);
  assert.ok(Math.abs(o.destroy - e.destroy - 0.01) < 1e-12);
});
