import test from 'node:test';
import assert from 'node:assert/strict';
import { monsterHp, monsterGold, STAGES, KILLS_PER_STAGE, enhanceOdds, GOLD_SHOP, goldShopMaxLv } from '../src/balance.js';
import { newState, click, clickDamage, autoDps, goldMult, effectiveOdds, recommendedStage, challengeBoss, buyAuto } from '../src/logic.js';
import { REBIRTH_SHOP, REBIRTH_SHOP_IDS, REBIRTH_MAX_STAGE, rbCost, rbEffect, rbNew, isRebirth, stageCap, modeAtkMult, modeGoldMult,
  modeAutoMult, modeLuck, rbLapLook, rbZoneStage } from '../src/mode.js';
import { canRebirth, rebirthStones, rebirthStonesAt, rebirthGain, doRebirth, buyRebirthShop, newRebirthGame, rebirthShopLine,
  REBIRTH_DEMON_BONUS, REBIRTH_DEMON_FIRST } from '../src/rebirth.js';
import { formatNum } from '../src/format.js';

const arm = (s, lv, id = 'rusty_sword') => { s.inv = [{ uid: 1, id, lv }]; s.equip = 1; s.nextUid = 2; return s; };
const never = () => 0.99;
function killOne(s, rng = never) { let r; do { r = click(s, rng); } while (!r.killed); return r; }

// A rebirth-mode life that got somewhere: every reset-list field away from its default.
function playedLife() {
  const s = newRebirthGame();
  arm(s, 22, 'flame_sword');
  s.inv.push({ uid: 2, id: 'iron_sword', lv: 5 }); s.nextUid = 3;
  Object.assign(s, { gold: 123456, shards: 77, tickets: 4, pity: 12, ticketsBought: 30, protect: 6, autoLv: 9, autoAcc: 0.5,
    stage: 57, maxStage: 61, kills: 3, bestLv: 24, playTime: 3600, useProtect: false, autoAdvance: false });
  s.perm = { atk: 0.5, gold: 0.4, luck: 0.03 };
  s.shopLv = { protect: 4, atk: 2, gold: 2, luck: 3 };
  s.goldShop = { hand: 20, pouch: 6, merchant: 4, charm: 0 };
  s.stats.enhances = 400; s.stats.pulls = 90;
  s.codex = { flame_sword: { found: true, best: 24 }, iron_sword: { found: true, best: 10 }, rusty_sword: { found: true, best: 3 } };
  s.rb.stones = 7; s.rb.count = 2; s.rb.bestStage = 58; s.rb.demonRun = true; s.rb.totalTime = 500;
  s.rb.shop.train = 3;
  return s;
}

test('modes: newState is the speedrun (no rb); newState("rebirth") carries the rebirth record', () => {
  const sp = newState();
  assert.equal(sp.mode, 'speedrun'); assert.equal(sp.rb, undefined); assert.equal(isRebirth(sp), false); assert.equal(stageCap(sp), STAGES);
  const rb = newRebirthGame();
  assert.equal(rb.mode, 'rebirth'); assert.deepEqual(rb.rb, rbNew()); assert.equal(stageCap(rb), REBIRTH_MAX_STAGE);
  for (const id of REBIRTH_SHOP_IDS) assert.equal(rb.rb.shop[id], 0);
});

test('speedrun: mode helpers are neutral even with a stray rb object', () => {
  const s = newState(); s.rb = rbNew(); s.rb.shop.train = 50; s.rb.shop.blood = 50; s.rb.shop.gale = 50; s.rb.shop.craft = 50;
  assert.equal(modeAtkMult(s), 1); assert.equal(modeGoldMult(s), 1); assert.equal(modeAutoMult(s), 1); assert.equal(modeLuck(s), 0);
  assert.equal(canRebirth(Object.assign(s, { maxStage: 50 })), false);
  assert.equal(buyRebirthShop(Object.assign(s, { rb: Object.assign(rbNew(), { stones: 1e9 }) }), 'train'), false);
});

test('canRebirth from stage 50 only, rebirth mode only', () => {
  const s = newRebirthGame();
  for (const m of [1, 30, 49]) { s.maxStage = m; assert.equal(canRebirth(s), false); assert.equal(rebirthStones(s), 0); assert.equal(doRebirth(s), null); }
  s.maxStage = 50; assert.equal(canRebirth(s), true); assert.ok(rebirthStones(s) > 0);
  const sp = newState(); sp.maxStage = 50; assert.equal(canRebirth(sp), false);
});

test('환생석: 0 below 50, positive at 50, strictly rising and finite to stage 999; 마왕 bonuses', () => {
  assert.equal(rebirthStonesAt(49), 0);
  assert.ok(rebirthStonesAt(50) >= 5);
  for (let st = 51; st <= REBIRTH_MAX_STAGE; st++) {
    assert.ok(rebirthStonesAt(st) > rebirthStonesAt(st - 1), `stones ${st}`);
    assert.ok(Number.isFinite(rebirthStonesAt(st)));
  }
  assert.ok(rebirthStonesAt(100) > 5 * rebirthStonesAt(60), 'steep: deep lives pay much more');
  const s = newRebirthGame(); s.maxStage = 51; s.rb.demonRun = true;
  assert.deepEqual(rebirthGain(s), { base: rebirthStonesAt(51), demon: REBIRTH_DEMON_BONUS, first: REBIRTH_DEMON_FIRST, total: rebirthStonesAt(51) + REBIRTH_DEMON_BONUS + REBIRTH_DEMON_FIRST });
  s.rb.demonPaid = true;
  assert.equal(rebirthStones(s), rebirthStonesAt(51) + REBIRTH_DEMON_BONUS, 'first bonus only once ever');
});

test('doRebirth resets the run, keeps the codex and the rebirth record; the old state is untouched', () => {
  const s = playedLife(), before = JSON.stringify(s), gain = rebirthStones(s);
  const n = doRebirth(s);
  assert.equal(JSON.stringify(s), before, 'old state not mutated');
  const fresh = newRebirthGame();
  // reset list
  for (const k of ['shards', 'pity', 'ticketsBought', 'protect', 'autoLv', 'autoAcc', 'stage', 'maxStage', 'kills', 'bestLv', 'playTime', 'cleared'])
    assert.deepEqual(n[k], fresh[k], k);
  assert.deepEqual(n.inv, []); assert.equal(n.equip, null); assert.equal(n.monster, null);
  assert.deepEqual(n.perm, fresh.perm); assert.deepEqual(n.shopLv, fresh.shopLv); assert.deepEqual(n.stats, fresh.stats);
  assert.equal(n.gold, 0, 'no 유산: no start gold'); assert.equal(n.tickets, 1, 'no 축복: the free ticket only');
  assert.deepEqual(n.goldShop, { hand: 0, pouch: 0, merchant: 0, charm: 0 }, 'no 계승: gold shop reset');
  // keep list
  assert.deepEqual(n.codex, s.codex); assert.notEqual(n.codex, s.codex, 'codex copied');
  assert.equal(n.rb.count, 3); assert.equal(n.rb.stones, 7 + gain); assert.equal(n.rb.stonesEarned, gain);
  assert.equal(n.rb.bestStage, 61); assert.deepEqual(n.rb.shop, s.rb.shop);
  assert.equal(n.rb.demonRun, false); assert.equal(n.rb.demonPaid, true);
  assert.equal(n.rb.totalTime, 4100); assert.equal(n.rb.lastStones, gain); assert.equal(n.rb.lastStage, 61);
  assert.equal(n.useProtect, false); assert.equal(n.autoAdvance, false);
  assert.equal(n.mode, 'rebirth');
});

test('new life start: 유산 gold, 축복 tickets, 계승 share of the gold shop', () => {
  const s = playedLife();
  s.rb.shop.legacy = 4; s.rb.shop.bless = 5; s.rb.shop.inherit = 10;
  const n = doRebirth(s);
  assert.equal(n.gold, rbEffect('legacy', 4)); assert.equal(n.gold, 300 * 16);
  assert.equal(n.tickets, 1 + 2);
  const keep = 1 - Math.pow(0.97, 10);
  assert.deepEqual(n.goldShop, { hand: Math.floor(20 * keep), pouch: Math.floor(6 * keep), merchant: Math.floor(4 * keep), charm: 0 });
  s.rb.shop.inherit = 100000;
  const m = doRebirth(s);
  for (const g of GOLD_SHOP) assert.ok(m.goldShop[g.id] <= Math.min(goldShopMaxLv(g.id), s.goldShop[g.id]));
});

test('환생 상점: spends stones, raises the level, no cap; too few stones changes nothing', () => {
  const s = newRebirthGame();
  s.rb.stones = rbCost('train', 0) - 1;
  const before = JSON.stringify(s);
  assert.equal(buyRebirthShop(s, 'train'), false); assert.equal(JSON.stringify(s), before);
  assert.equal(buyRebirthShop(s, 'nope'), false);
  s.rb.stones = 1e9;
  for (const it of REBIRTH_SHOP) {
    for (let i = 0; i < 60; i++) { const c = rbCost(it.id, i); assert.equal(buyRebirthShop(s, it.id), true); assert.ok(rbCost(it.id, i + 1) > c); }
    assert.equal(s.rb.shop[it.id], 60);
  }
  assert.ok(s.rb.stones < 1e9);
});

test('환생 상점 effects: attack, gold, auto speed, success (destroy floor kept)', () => {
  const s = arm(newRebirthGame(), 20); s.autoLv = 5;
  const dmg0 = clickDamage(s), auto0 = autoDps(s), gold0 = goldMult(s), o0 = effectiveOdds(s);
  s.rb.shop.train = 4; s.rb.shop.blood = 6; s.rb.shop.gale = 10; s.rb.shop.craft = 5;
  assert.ok(Math.abs(clickDamage(s) / dmg0 - 1.2) < 1e-9);
  assert.ok(Math.abs(goldMult(s) / gold0 - 1.3) < 1e-9);
  assert.ok(Math.abs(autoDps(s) / auto0 - 1.2 * 1.3) < 1e-9, 'auto: attack and speed');
  const o = effectiveOdds(s);
  assert.ok(Math.abs(o.success - (o0.success + 0.01)) < 1e-9); assert.equal(o.destroy, o0.destroy);
  s.rb.shop.craft = 5000; // far past the cap: success stops at 1 - destroy, destroy unchanged (>= half the base)
  const c = effectiveOdds(s);
  assert.equal(c.destroy, o0.destroy); assert.ok(c.destroy >= enhanceOdds(20).destroy * 0.5);
  assert.ok(Math.abs(c.success - (1 - c.destroy)) < 1e-12); assert.equal(c.down, 0);
  // gold from a kill follows
  const k = newRebirthGame(); arm(k, 30); const g0 = killOne(k).gold;
  const k2 = newRebirthGame(); arm(k2, 30); k2.rb.shop.blood = 20; const g2 = killOne(k2).gold;
  assert.equal(g2, Math.round(g0 * 2));
});

test('환생 상점 at level 1000: costs, effects and damage stay finite numbers', () => {
  const s = arm(newRebirthGame(), 30); s.autoLv = 50;
  for (const it of REBIRTH_SHOP) {
    for (const lv of [0, 1, 10, 100, 1000]) {
      assert.ok(Number.isFinite(rbCost(it.id, lv)) && rbCost(it.id, lv) > 0, `${it.id} cost ${lv}`);
      assert.ok(Number.isFinite(rbEffect(it.id, lv)) && rbEffect(it.id, lv) >= 0, `${it.id} effect ${lv}`);
      const line = rebirthShopLine(it.id, lv, formatNum);
      assert.ok(line && !/NaN|undefined|Infinity/.test(line), `${it.id} line ${line}`);
      assert.ok(!/NaN/.test(formatNum(rbCost(it.id, lv))));
    }
    s.rb.shop[it.id] = 1000;
  }
  assert.ok(rbEffect('inherit', 1000) <= 1);
  for (const v of [clickDamage(s), autoDps(s), goldMult(s), effectiveOdds(s).success]) assert.ok(Number.isFinite(v) && v > 0);
  const n = doRebirth(Object.assign(s, { maxStage: 120 }));
  assert.ok(Number.isFinite(n.gold) && Number.isFinite(n.tickets) && Number.isInteger(n.tickets));
});

test('endless stages: hp and gold finite, rising every stage to 500 (and finite at 999); bosses tougher', () => {
  assert.ok(monsterHp(STAGES + 1, false) > monsterHp(STAGES, false));
  assert.ok(monsterHp(STAGES + 1, false) < 1.3 * monsterHp(STAGES, false), 'no jump past stage 50');
  assert.ok(monsterGold(STAGES + 1, false) > monsterGold(STAGES, false));
  for (let st = STAGES + 1; st <= 500; st++) {
    const hp = monsterHp(st, false), b = monsterHp(st, true), g = monsterGold(st, false);
    assert.ok(Number.isFinite(hp) && Number.isFinite(b) && Number.isFinite(g), `finite ${st}`);
    assert.ok(hp > monsterHp(st - 1, false), `hp ${st}`);
    assert.ok(g > monsterGold(st - 1, false), `gold ${st}`);
    assert.ok(b > 10 * hp, `boss ${st}`);
    assert.ok(monsterGold(st, true) > g);
  }
  for (const v of [monsterHp(999, false), monsterHp(999, true), monsterGold(999, true)]) assert.ok(Number.isFinite(v));
  assert.ok(!/NaN|e\+/.test(formatNum(monsterHp(200, true))));
});

test('stage 50 boss: speedrun ends; 환생모드 says 마왕 격파 and goes on to 51', () => {
  for (const mode of ['speedrun', 'rebirth']) {
    const s = arm(newState(mode), 30, 'genesis_blade'); s.stage = 50; s.maxStage = 50; s.kills = KILLS_PER_STAGE;
    assert.equal(challengeBoss(s), true); s.monster.hp = 1;
    const r = click(s, never), types = r.events.map((e) => e.type);
    if (mode === 'speedrun') { assert.equal(s.cleared, true); assert.ok(types.includes('ending')); assert.ok(!types.includes('demon')); }
    else {
      assert.equal(s.cleared, false); assert.equal(s.stage, 51); assert.equal(s.maxStage, 51); assert.equal(s.rb.bestStage, 51);
      assert.ok(!types.includes('ending'));
      assert.deepEqual(r.events.find((e) => e.type === 'demon'), { type: 'demon', first: true });
      assert.equal(s.rb.demonRun, true);
      for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(s);
      assert.equal(s.stage, 52, 'endless stages advance');
    }
  }
});

test('endless: boss every 10 stages, the last stage does not advance, recommendedStage past 50', () => {
  const s = arm(newRebirthGame(), 30, 'genesis_blade'); s.stage = 69; s.maxStage = 69;
  for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(s);
  assert.equal(s.stage, 70);
  for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(s);
  assert.equal(s.stage, 70, 'boss stage waits for the boss'); assert.equal(challengeBoss(s), true);
  const e = arm(newRebirthGame(), 30); e.stage = REBIRTH_MAX_STAGE - 1; e.maxStage = e.stage;
  e.monster = null; e.inv[0].lv = 30; e.perm.atk = 1e80;
  for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(e);
  assert.equal(e.stage, REBIRTH_MAX_STAGE);
  for (let i = 0; i < KILLS_PER_STAGE + 2; i++) killOne(e);
  assert.equal(e.stage, REBIRTH_MAX_STAGE);
  const r = arm(newRebirthGame(), 30, 'genesis_blade'); r.maxStage = 80; r.perm.atk = 1e6;
  assert.ok(recommendedStage(r) > 50);
  const sp = arm(newState(), 30, 'genesis_blade'); sp.maxStage = 50; sp.perm.atk = 1e6;
  assert.equal(recommendedStage(sp), 50);
});

test('endless look: zones repeat every 50 stages with a lap tint', () => {
  assert.equal(rbLapLook(50), null);
  assert.equal(rbZoneStage(51), 1); assert.equal(rbZoneStage(100), 50); assert.equal(rbZoneStage(137), 37); assert.equal(rbZoneStage(40), 40);
  const a = rbLapLook(51), b = rbLapLook(101);
  assert.equal(a.lap, 1); assert.equal(b.lap, 2); assert.notEqual(a.tint, b.tint); assert.ok(a.name && b.name);
  assert.ok(rbLapLook(999).tint);
});

test('buying auto and the rest of the run economy still work in rebirth mode', () => {
  const s = newRebirthGame(); s.gold = 1e9;
  assert.equal(buyAuto(s), true); assert.equal(s.autoLv, 1);
});
