import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LV, enhanceOdds, enhanceCost, shardsOnDestroy } from '../src/balance.js';
import { newState, tryEnhance } from '../src/logic.js';

// v2: equip one common weapon (rusty_sword: common x1, gold trait only, so power = swordAtk(lv)).
const arm = (s, lv) => { s.inv = [{ uid: 1, id: 'rusty_sword', lv }]; s.equip = 1; s.nextUid = 2; return s; };

test('odds sum to 1 and early levels are safe', () => {
  for (let lv=0; lv<MAX_LV; lv++) { const o=enhanceOdds(lv); assert.ok(Math.abs(o.success+o.down+o.destroy-1)<1e-9); }
  for (const lv of [0,1,2]) assert.equal(enhanceOdds(lv).destroy, 0);
  assert.ok(enhanceOdds(20).destroy > enhanceOdds(10).destroy);
});
test('success raises lv and spends gold', () => { const s=arm(newState(),0); s.gold=1e9; const r=tryEnhance(s, ()=>0); assert.equal(r.result,'success'); assert.equal(s.inv[0].lv,1); assert.equal(s.gold,1e9-enhanceCost(0)); });
test('no gold: nothing changes', () => { const s=arm(newState(),0); s.gold=0; assert.equal(tryEnhance(s,()=>0).result,'nogold'); assert.equal(s.inv[0].lv,0); assert.equal(s.gold,0); });
test('spam with little gold never goes negative', () => { const s=arm(newState(),0); s.gold=enhanceCost(0)*1.5; for(let i=0;i<50;i++) tryEnhance(s,()=>0.99); assert.ok(s.gold>=0); });
test('destroy removes the weapon and gives shards', () => { const s=arm(newState(),15); s.gold=1e12; const r=tryEnhance(s,()=>0.9999); assert.equal(r.result,'destroy'); assert.equal(r.lv,0); assert.equal(s.inv.length,0); assert.equal(s.equip,null); assert.equal(s.shards, shardsOnDestroy(15)); assert.equal(s.stats.destroys,1); });
test('protect ticket blocks destroy', () => { const s=arm(newState(),15); s.gold=1e12; s.protect=1; assert.equal(tryEnhance(s,()=>0.9999).result,'protected'); assert.equal(s.inv[0].lv,15); assert.equal(s.protect,0); });
test('max level cannot enhance', () => { const s=arm(newState(),MAX_LV); s.gold=1e30; assert.equal(tryEnhance(s,()=>0).result,'max'); });
test('down lowers lv by 1; bestLv tracks peak', () => { const s=arm(newState(),10); s.gold=1e12; const o=enhanceOdds(10); assert.equal(tryEnhance(s,()=>o.success+o.down/2).result,'down'); assert.equal(s.inv[0].lv,9); tryEnhance(s,()=>0); assert.equal(s.bestLv,10); });
test('luck shifts success up and destroy down, never below half the base', () => {
  const o=enhanceOdds(15); const s=arm(newState(),15); s.gold=1e12; s.perm.luck=o.destroy+0.05;
  // r that would destroy without luck but now is not destroy
  assert.notEqual(tryEnhance(s,()=>1-o.destroy*0.75).result,'destroy');
  // ...but the bottom half of the base destroy band still destroys
  const t=arm(newState(),15); t.gold=1e12; t.perm.luck=o.destroy+0.05;
  assert.equal(tryEnhance(t,()=>1-o.destroy/4).result,'destroy');
});
test('rng is deterministic and in [0,1)', async () => { const { makeRng }=await import('../src/rng.js'); const a=makeRng(7), b=makeRng(7); for(let i=0;i<100;i++){ const x=a(); assert.equal(x,b()); assert.ok(x>=0&&x<1);} });

test('effectiveOdds applies luck exactly as tryEnhance and sums to 1', async () => {
  const { effectiveOdds } = await import('../src/logic.js');
  for (const luck of [0, 0.03, 0.1]) for (let lv = 0; lv < MAX_LV; lv++) {
    const s = arm(newState(), lv); s.perm.luck = luck;
    const e = effectiveOdds(s), o = enhanceOdds(lv);
    assert.ok(Math.abs(e.success + e.down + e.destroy - 1) < 1e-9);
    assert.ok(e.down >= 0 && e.destroy >= 0 && e.success <= 1);
    assert.ok(Math.abs(e.destroy - Math.max(o.destroy * 0.5, o.destroy - luck)) < 1e-12);
    assert.ok(Math.abs(e.success - Math.min(1 - e.destroy, o.success + luck)) < 1e-12);
    // boundary checks against tryEnhance outcomes
    const run = (r) => { const t = arm(newState(), lv); t.perm.luck = luck; t.gold = 1e30; return tryEnhance(t, () => r).result; };
    if (e.success < 1) assert.notEqual(run(e.success + 1e-9), 'success');
    assert.equal(run(Math.max(0, e.success - 1e-9)), 'success');
    if (e.destroy > 0) assert.equal(run(1 - e.destroy / 2), 'destroy');
    if (e.down > 0) assert.equal(run(e.success + e.down / 2), 'down');
  }
});
test('useProtect false: destroy roll destroys and keeps the protect tickets', () => { const s=arm(newState(),15); s.gold=1e12; s.protect=2; s.useProtect=false; assert.equal(tryEnhance(s,()=>0.9999).result,'destroy'); assert.equal(s.inv.length,0); assert.equal(s.protect,2); });
test('useProtect defaults to true and protects', () => { const s=arm(newState(),15); s.gold=1e12; s.protect=1; assert.equal(s.useProtect,true); assert.equal(tryEnhance(s,()=>0.9999).result,'protected'); assert.equal(s.protect,0); });
