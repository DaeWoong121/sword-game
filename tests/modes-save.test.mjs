import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/logic.js';
import { serialize, deserialize, saveToStorage, loadFromStorage, loadMode, saveMode, clearSave, saveKeyFor,
  SAVE_KEY, REBIRTH_SAVE_KEY, MODE_KEY } from '../src/save.js';
import { REBIRTH_MAX_STAGE, REBIRTH_SHOP_IDS, rbNew } from '../src/mode.js';
import { STAGES } from '../src/balance.js';
import { newRebirthGame, doRebirth } from '../src/rebirth.js';

function fakeStorage() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function withStorage(f) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const st = fakeStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: st });
  try { return f(st); } finally { if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete globalThis.localStorage; }
}

test('save keys: the speedrun keeps swordforge.v2, the rebirth mode has its own', () => {
  assert.equal(SAVE_KEY, 'swordforge.v2'); assert.equal(saveKeyFor('speedrun'), SAVE_KEY);
  assert.equal(REBIRTH_SAVE_KEY, 'swordforge.rebirth.v1'); assert.equal(saveKeyFor('rebirth'), REBIRTH_SAVE_KEY);
  assert.notEqual(MODE_KEY, SAVE_KEY); assert.notEqual(MODE_KEY, REBIRTH_SAVE_KEY);
});

test('rebirth save roundtrip keeps the life and the rebirth record', () => {
  const s = newRebirthGame();
  Object.assign(s, { gold: 5000, stage: 77, maxStage: 80, kills: 4 });
  s.inv = [{ uid: 1, id: 'flame_sword', lv: 30 }]; s.equip = 1; s.nextUid = 2;
  s.codex = { flame_sword: { found: true, best: 30 } };
  Object.assign(s.rb, { count: 4, stones: 321, bestStage: 91, demonRun: true, demonPaid: true, totalTime: 9000.5, stonesEarned: 900,
    lastStones: 150, lastStage: 91, rankStage: 88, rankRebirths: 3 });
  s.rb.shop.train = 12; s.rb.shop.inherit = 3;
  const d = deserialize(serialize(s), 'rebirth');
  assert.equal(d.mode, 'rebirth'); assert.equal(d.stage, 77); assert.equal(d.maxStage, 80);
  assert.deepEqual(d.rb, s.rb);
  assert.deepEqual(d.inv, s.inv); assert.deepEqual(d.codex, s.codex);
});

test('speedrun save roundtrip unchanged: no rb, stage clamped to 50', () => {
  const s = newState(); s.gold = 42; s.stage = 33; s.maxStage = 40;
  const d = deserialize(serialize(s));
  assert.equal(d.mode, 'speedrun'); assert.equal(d.rb, undefined); assert.equal(d.gold, 42); assert.equal(d.stage, 33);
  // an old save (no mode field) loads as the speedrun
  const old = JSON.parse(serialize(s)); delete old.mode;
  assert.equal(deserialize(JSON.stringify(old)).mode, 'speedrun');
  const big = JSON.parse(serialize(s)); big.stage = 80; big.maxStage = 90; big.mode = 'rebirth'; big.rb = { count: 9 };
  const b = deserialize(JSON.stringify(big));
  assert.equal(b.stage, STAGES); assert.equal(b.maxStage, STAGES); assert.equal(b.mode, 'speedrun'); assert.equal(b.rb, undefined);
});

test('rebirth deserialize clamps stages to 999 and repairs a broken rebirth record', () => {
  const s = newRebirthGame(); s.stage = 5000; s.maxStage = 6000;
  const raw = JSON.parse(serialize(s));
  raw.rb = { count: -3, stones: 'x', bestStage: 2, shop: { train: 5.7, blood: -1, bogus: 9 }, demonRun: 'yes', totalTime: NaN };
  const d = deserialize(JSON.stringify(raw), 'rebirth');
  assert.equal(d.stage, REBIRTH_MAX_STAGE); assert.equal(d.maxStage, REBIRTH_MAX_STAGE);
  assert.equal(d.rb.count, 0); assert.equal(d.rb.stones, 0); assert.equal(d.rb.bestStage, REBIRTH_MAX_STAGE);
  assert.equal(d.rb.shop.train, 5); assert.equal(d.rb.shop.blood, 0); assert.equal('bogus' in d.rb.shop, false);
  assert.deepEqual(Object.keys(d.rb.shop), REBIRTH_SHOP_IDS);
  assert.equal(d.rb.demonRun, false); assert.equal(d.rb.totalTime, 0);
  const noRb = JSON.parse(serialize(s)); delete noRb.rb; noRb.stage = 60; noRb.maxStage = 60;
  const e = deserialize(JSON.stringify(noRb), 'rebirth');
  assert.deepEqual(e.rb, Object.assign(rbNew(), { bestStage: 60 }));
  assert.equal(deserialize('garbage', 'rebirth').mode, 'rebirth');
});

test('storage isolation: rebirth saves never touch the speedrun save (and back)', () => withStorage((st) => {
  const sp = newState(); sp.gold = 777; sp.stage = 12;
  assert.equal(saveToStorage(sp), true);
  const spRaw = st.getItem(SAVE_KEY);
  const rb = newRebirthGame(); rb.gold = 999; rb.stage = 70; rb.maxStage = 70;
  assert.equal(saveToStorage(rb), true);
  const nl = doRebirth(rb); saveToStorage(nl);
  assert.equal(st.getItem(SAVE_KEY), spRaw, 'speedrun save byte-identical');
  assert.equal(loadFromStorage().gold, 777); assert.equal(loadFromStorage('speedrun').stage, 12);
  const back = loadFromStorage('rebirth');
  assert.equal(back.mode, 'rebirth'); assert.equal(back.rb.count, 1); assert.equal(back.stage, 1);
  sp.gold = 1; saveToStorage(sp);
  assert.equal(loadFromStorage('rebirth').rb.count, 1, 'rebirth save untouched by the speedrun');
  clearSave('rebirth');
  assert.equal(st.getItem(REBIRTH_SAVE_KEY), null); assert.equal(loadFromStorage().gold, 1);
  assert.equal(loadFromStorage('rebirth').rb.count, 0, 'no save: a new rebirth game');
}));

test('last mode persists; first visit has none', () => withStorage((st) => {
  assert.equal(loadMode(), null);
  assert.equal(saveMode('rebirth'), true); assert.equal(loadMode(), 'rebirth');
  assert.equal(saveMode('speedrun'), true); assert.equal(loadMode(), 'speedrun');
  st.setItem(MODE_KEY, 'hacker'); assert.equal(loadMode(), null);
}));

test('storage that throws: loads a new game of the asked mode, saving reports failure', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('denied'); } });
  try {
    assert.equal(loadFromStorage('rebirth').mode, 'rebirth'); assert.equal(loadFromStorage().mode, 'speedrun');
    assert.equal(loadMode(), null); assert.equal(saveMode('rebirth'), false); assert.equal(saveToStorage(newState()), false);
  } finally { if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete globalThis.localStorage; }
});
