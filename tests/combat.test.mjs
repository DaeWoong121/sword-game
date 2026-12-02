import test from 'node:test';
import assert from 'node:assert/strict';
import { monsterHp, monsterGold, autoCost, autoRate, KILLS_PER_STAGE, BOSS_TIME, swordAtk } from '../src/balance.js';
import { newState, click, tick, buyAuto, retreat, autoDps, clickDamage, bossReady, challengeBoss, setAutoAdvance } from '../src/logic.js';
import { formatNum } from '../src/format.js';

// v2: equip one common weapon (rusty_sword: common x1, gold trait only, so power = swordAtk(lv)).
const arm = (s, lv) => { s.inv = [{ uid: 1, id: 'rusty_sword', lv }]; s.equip = 1; s.nextUid = 2; return s; };

const never = () => 0.99;  // no crit
const always = () => 0;    // crit

function killOne(s, rng = never) { let r; do { r = click(s, rng); } while (!r.killed); return r; }

test('10 kills advance stage', () => {
  const s = newState();
  for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(s);
  assert.equal(s.stage, 2); assert.equal(s.kills, 0);
});
test('early monsters die in 3-8 clicks with +0 sword', () => {
  const n = Math.ceil(monsterHp(1, false) / clickDamage(arm(newState(), 0)));
  assert.ok(n >= 3 && n <= 8, `clicks=${n}`);
});
test('boss does not auto-spawn after 10 kills', () => {
  const s = newState(); s.stage = 10; s.kills = 9;
  killOne(s);
  assert.equal(bossReady(s), true);
  for (let i = 0; i < 5; i++) { click(s, never); assert.equal(s.monster.isBoss, false); }
  assert.equal(s.stage, 10); assert.equal(s.kills, KILLS_PER_STAGE);
  for (let i = 0; i < 50; i++) tick(s, 0.1, never);
  assert.ok(!s.monster || !s.monster.isBoss);
});
test('challengeBoss only when ready', () => {
  const s = newState(); s.stage = 10; s.kills = 9;
  assert.equal(challengeBoss(s), false);
  const n = newState(); n.kills = 10;
  assert.equal(bossReady(n), false); assert.equal(challengeBoss(n), false);
  s.kills = 10; assert.equal(challengeBoss(s), true);
  assert.equal(s.monster.isBoss, true); assert.equal(s.monster.timer, BOSS_TIME);
  assert.ok(s.monster.maxHp >= 8 * monsterHp(10, false));
  assert.equal(bossReady(s), false); assert.equal(challengeBoss(s), false);
  s.stage = 50; s.monster = null; s.cleared = true; assert.equal(bossReady(s), false);
});
test('autoAdvance off keeps stage; turning it on advances on next kill', () => {
  const s = newState(); setAutoAdvance(s, false); assert.equal(s.autoAdvance, false);
  for (let i = 0; i < KILLS_PER_STAGE + 3; i++) killOne(s);
  assert.equal(s.stage, 1); assert.equal(s.kills, KILLS_PER_STAGE);
  setAutoAdvance(s, true); assert.equal(s.stage, 1);
  killOne(s);
  assert.equal(s.stage, 2); assert.equal(s.kills, 0);
});
test('boss fail keeps kills so retry is immediate', () => {
  const s = newState(); s.stage = 10; s.kills = 10; challengeBoss(s);
  for (let i = 0; i < 310; i++) tick(s, 0.1, never);
  assert.equal(s.kills, KILLS_PER_STAGE); assert.equal(bossReady(s), true);
  assert.equal(challengeBoss(s), true);
  retreat(s); assert.equal(s.kills, KILLS_PER_STAGE); assert.equal(challengeBoss(s), true);
});
test('every boss is much tougher than its stage and than the previous boss', () => {
  for (let st = 10; st <= 50; st += 10) {
    assert.ok(monsterHp(st, true) >= 8 * monsterHp(st, false), `stage ${st}`);
    if (st > 10) assert.ok(monsterHp(st, true) > monsterHp(st - 10, true), `stage ${st}`);
  }
});
test('boss timeout gives bossFail and no advance', () => {
  const s = newState(); s.stage = 10; s.kills = 10; challengeBoss(s);
  const evs = [];
  for (let i = 0; i < 310; i++) evs.push(...tick(s, 0.1, never));
  assert.ok(evs.some(e => e.type === 'bossFail'));
  assert.equal(s.stage, 10); assert.equal(s.kills, KILLS_PER_STAGE);
  assert.ok(!s.monster || !s.monster.isBoss);
});
test('boss kill advances stage and counts', () => {
  const s = newState(); s.stage = 10; s.kills = 10; arm(s, 25); challengeBoss(s);
  const r = killOne(s);
  assert.equal(s.stage, 11); assert.equal(s.kills, 0); assert.equal(s.stats.bosses, 1);
  assert.ok(r.events.some(e => e.type === 'stage' && e.stage === 11));
});
test('retreat from boss resets kills on same stage', () => {
  const s = newState(); s.stage = 20; s.kills = 10; challengeBoss(s); tick(s, 0.1, never);
  assert.equal(s.monster.isBoss, true);
  assert.equal(retreat(s), true);
  assert.equal(s.stage, 20); assert.equal(s.kills, KILLS_PER_STAGE); assert.equal(s.monster, null);
  assert.equal(retreat(s), false);
});
test('killing stage 50 boss sets cleared and emits ending, then does nothing', () => {
  const s = newState(); s.stage = 50; s.kills = 10; arm(s, 25); challengeBoss(s);
  const r = killOne(s);
  assert.equal(s.cleared, true);
  assert.ok(r.events.some(e => e.type === 'ending'));
  assert.equal(s.stage, 50);
  s.autoLv = 5; const t = s.playTime;
  assert.deepEqual(tick(s, 0.1, never), []);
  assert.equal(s.playTime, t);
  assert.equal(click(s, never).killed, false);
});
test('huge dt is clamped', () => {
  const s = newState(); s.autoLv = 5; const before = s.playTime; tick(s, 60, never);
  assert.ok(s.playTime - before <= 0.1 + 1e-9);
});
test('autoDps is 0 without auto upgrades; auto attacks kill and emit events', () => {
  const s = newState(); assert.equal(autoDps(s), 0);
  assert.deepEqual(tick(s, 0.1, never), []);
  s.autoLv = 1; assert.ok(autoDps(s) > 0);
  const evs = []; for (let i = 0; i < 100; i++) evs.push(...tick(s, 0.1, never));
  assert.ok(evs.some(e => e.type === 'hit') && evs.some(e => e.type === 'kill'));
  assert.ok(s.gold > 0);
});
test('crit triples damage; perm.atk and perm.gold scale', () => {
  const s = arm(newState(), 0); s.perm.atk = 1; s.perm.gold = 0.5;
  const r = click(s, always);
  assert.equal(r.crit, true); assert.equal(r.dmg, swordAtk(0) * 2 * 3);
  const s2 = newState(); s2.perm.gold = 0.5; s2.monster = { hp: 1, maxHp: 1, isBoss: false, timer: 0 };
  assert.equal(click(s2, never).gold, Math.round(monsterGold(1, false) * 1.5));
});
test('buyAuto spends gold and fails when poor', () => {
  const s = newState(); assert.equal(buyAuto(s), false);
  s.gold = autoCost(0); assert.equal(buyAuto(s), true); assert.equal(s.autoLv, 1); assert.equal(s.gold, 0);
  assert.ok(autoCost(5) > autoCost(4) * 1.3);
  assert.equal(autoRate(0), 0); assert.ok(autoRate(1) >= 0.9 && autoRate(1) <= 1.1); assert.ok(autoRate(2) > autoRate(1));
});
test('formatNum', () => {
  assert.equal(formatNum(9999), '9,999'); assert.equal(formatNum(12345), '1.2만');
  assert.equal(formatNum(3.4e8), '3.4억'); assert.equal(formatNum(5e12), '5조');
  assert.equal(formatNum(2e16), '2경'); assert.equal(formatNum(3e20), '3해');
  assert.equal(formatNum(Infinity), '∞'); assert.equal(formatNum(NaN), '0');
  assert.equal(formatNum(-12345), '-1.2만'); assert.equal(formatNum(0), '0');
});
test('tick ignores NaN and negative dt', () => {
  for (const dt of [NaN, -5, Infinity]) {
    const s = newState(); s.autoLv = 3; tick(s, dt, never);
    assert.equal(s.playTime, 0); assert.ok(Number.isFinite(s.autoAcc));
  }
});
test('formatNum has no -0 and floors small fractions', () => {
  assert.equal(formatNum(-0.5), '0'); assert.equal(formatNum(-0), '0'); assert.equal(formatNum(12.9), '12');
});
test('formatNum avoids float drift in tenths', () => {
  assert.equal(formatNum(58000), '5.8만'); assert.equal(formatNum(5.8e12), '5.8조');
});
