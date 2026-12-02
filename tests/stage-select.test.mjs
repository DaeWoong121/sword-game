import test from 'node:test';
import assert from 'node:assert/strict';
import { KILLS_PER_STAGE } from '../src/balance.js';
import { newState, click, tick, setStage, challengeBoss } from '../src/logic.js';
import { serialize, deserialize } from '../src/save.js';

const never = () => 0.99;
function killOne(s) { let r; do { r = click(s, never); } while (!r.killed); return r; }

test('maxStage starts at 1 and follows stage increases', () => {
  const s = newState(); assert.equal(s.maxStage, 1);
  for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(s);
  assert.equal(s.stage, 2); assert.equal(s.maxStage, 2);
});
test('setStage cannot go above maxStage or below 1, needs an integer', () => {
  const s = newState(); s.stage = 5; s.maxStage = 5;
  for (const n of [6, 0, -1, 2.5, NaN, '3']) assert.equal(setStage(s, n), false, String(n));
  assert.equal(s.stage, 5);
});
test('setStage moves, resets kills, spawns a normal monster; climbing back works', () => {
  const s = newState(); s.stage = 30; s.maxStage = 30; s.kills = 7;
  assert.equal(setStage(s, 12), true);
  assert.equal(s.stage, 12); assert.equal(s.kills, 0);
  assert.ok(s.monster && s.monster.isBoss === false);
  assert.equal(s.maxStage, 30);
  assert.equal(setStage(s, 30), true); assert.equal(s.stage, 30);
  assert.equal(s.monster.isBoss, false);
});
test('setStage onto a boss stage resets kills and spawns a normal monster', () => {
  const s = newState(); s.stage = 5; s.maxStage = 30; s.kills = 4;
  assert.equal(setStage(s, 20), true);
  assert.equal(s.kills, 0); assert.equal(s.monster.isBoss, false);
});
test('progressing from a lower stage does not lower maxStage', () => {
  const s = newState(); s.stage = 3; s.maxStage = 20;
  for (let i = 0; i < KILLS_PER_STAGE; i++) killOne(s);
  assert.equal(s.stage, 4); assert.equal(s.maxStage, 20);
});
test('setStage refused during a boss fight and after clearing', () => {
  const s = newState(); s.stage = 20; s.maxStage = 20; s.kills = 10; challengeBoss(s); tick(s, 0.1, never);
  assert.equal(s.monster.isBoss, true);
  assert.equal(setStage(s, 10), false); assert.equal(s.stage, 20); assert.equal(s.monster.isBoss, true);
  const c = newState(); c.stage = 50; c.maxStage = 50; c.cleared = true;
  assert.equal(setStage(c, 10), false); assert.equal(c.stage, 50);
});
test('deserialize keeps maxStage; old or bad saves fall back sensibly', () => {
  const s = newState(); s.stage = 14; s.maxStage = 27;
  assert.equal(deserialize(serialize(s)).maxStage, 27);
  assert.equal(deserialize(JSON.stringify({ version: 2 })).maxStage, 1);
  const old = deserialize(JSON.stringify({ version: 2, stage: 33 }));
  assert.equal(old.maxStage, 33);
  assert.equal(deserialize(JSON.stringify({ version: 2, maxStage: 'x' })).maxStage, 1);
});
