import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, RARITIES, CODEX_ORDER, CODEX_FIND_ATK, CODEX_MILESTONES, CODEX_SET, MAX_LV, BOSS_PROTECT,
  KILLS_PER_STAGE, swordAtk } from '../src/balance.js';
import { newState, codexRecord, codexProgress, codexBonus, tryEnhance, clickDamage, autoDps, click, spawnMonster } from '../src/logic.js';
import { pull } from '../src/gacha.js';
import { serialize, deserialize } from '../src/save.js';
import { makeRng } from '../src/rng.js';

const ofRarity = (r) => WEAPONS.filter((w) => w.rarity === r);
const arm = (s, id, lv) => { s.inv = [{ uid: 1, id, lv }]; s.equip = 1; s.nextUid = 2; return s; };

test('CODEX_ORDER lists all 42 weapons once, grouped by rarity', () => {
  assert.equal(CODEX_ORDER.length, 42);
  assert.equal(new Set(CODEX_ORDER).size, 42);
  const ranks = CODEX_ORDER.map((id) => RARITIES.findIndex((r) => r.id === WEAPONS.find((w) => w.id === id).rarity));
  for (let i = 1; i < ranks.length; i++) assert.ok(ranks[i] >= ranks[i - 1]);
});

test('new game: empty codex, no bonus', () => {
  const s = newState();
  assert.deepEqual(s.codex, {});
  const p = codexProgress(s);
  assert.equal(p.found, 0); assert.equal(p.total, 42);
  for (const r of RARITIES) assert.deepEqual(p.byRarity[r.id], { found: 0, total: 6, complete: false });
  assert.deepEqual(codexBonus(s), { atk: 0 });
});

test('discovery: event once, +1% attack per weapon', () => {
  const s = newState();
  const ev = codexRecord(s, 'rusty_sword', 0);
  assert.deepEqual(ev, [{ type: 'codexNew', id: 'rusty_sword', rarity: 'common', atk: CODEX_FIND_ATK }]);
  assert.deepEqual(s.codex.rusty_sword, { found: true, best: 0 });
  assert.deepEqual(codexRecord(s, 'rusty_sword', 0), []); // second copy: nothing
  codexRecord(s, 'iron_sword', 0);
  assert.equal(codexProgress(s).found, 2);
  assert.equal(codexBonus(s).atk, 2 * CODEX_FIND_ATK);
  assert.deepEqual(codexRecord(s, 'nope', 5), []);
  assert.equal('nope' in s.codex, false);
});

test('milestones +10/+20/+30: +1 protect each, once per weapon', () => {
  assert.deepEqual(CODEX_MILESTONES, [10, 20, 30]);
  const s = newState(); codexRecord(s, 'rusty_sword', 0);
  assert.deepEqual(codexRecord(s, 'rusty_sword', 9), []);
  assert.deepEqual(codexRecord(s, 'rusty_sword', 10), [{ type: 'codexMilestone', id: 'rusty_sword', lv: 10, protect: 1 }]);
  assert.equal(s.protect, 1);
  assert.deepEqual(codexRecord(s, 'rusty_sword', 10), []); // again at +10 (after a down/rebuild): nothing
  assert.deepEqual(codexRecord(s, 'rusty_sword', 15), []);
  assert.equal(s.codex.rusty_sword.best, 15);
  const big = codexRecord(s, 'rusty_sword', 30); // jump past two milestones: both pay
  assert.deepEqual(big.map((e) => e.lv), [20, 30]);
  assert.equal(s.protect, 3);
  assert.deepEqual(codexRecord(s, 'rusty_sword', 30), []);
  // another weapon has its own milestones
  codexRecord(s, 'old_dagger', 0);
  assert.equal(codexRecord(s, 'old_dagger', 10).length, 1);
  assert.equal(s.protect, 4);
});

test('set bonus: all 6 of a rarity -> attack + protect, once; grows with rarity', () => {
  for (let i = 1; i < RARITIES.length; i++) assert.ok(CODEX_SET[RARITIES[i].id].atk > CODEX_SET[RARITIES[i - 1].id].atk);
  assert.equal(CODEX_SET.common.atk, 0.05); assert.equal(CODEX_SET.mythic.atk, 0.5);
  const s = newState();
  const ws = ofRarity('rare');
  for (const w of ws.slice(0, 5)) assert.equal(codexRecord(s, w.id, 0).some((e) => e.type === 'codexSet'), false);
  const ev = codexRecord(s, ws[5].id, 0);
  assert.deepEqual(ev[1], { type: 'codexSet', rarity: 'rare', atk: CODEX_SET.rare.atk, protect: CODEX_SET.rare.protect });
  assert.equal(s.protect, CODEX_SET.rare.protect);
  assert.ok(codexProgress(s).byRarity.rare.complete);
  assert.ok(Math.abs(codexBonus(s).atk - (6 * CODEX_FIND_ATK + CODEX_SET.rare.atk)) < 1e-9);
  for (const w of ws) codexRecord(s, w.id, 0); // duplicates never pay the set again
  assert.equal(s.protect, CODEX_SET.rare.protect);
  // full codex
  const f = newState();
  for (const w of WEAPONS) codexRecord(f, w.id, 0);
  const all = 42 * CODEX_FIND_ATK + RARITIES.reduce((a, r) => a + CODEX_SET[r.id].atk, 0);
  assert.ok(Math.abs(codexBonus(f).atk - all) < 1e-9);
  assert.equal(f.protect, RARITIES.reduce((a, r) => a + CODEX_SET[r.id].protect, 0));
});

test('codex bonus multiplies click and auto damage (separate from perm.atk)', () => {
  const s = arm(newState(), 'rusty_sword', 5); s.perm.atk = 0.5; s.autoLv = 3;
  const c0 = clickDamage(s), a0 = autoDps(s);
  assert.equal(c0, swordAtk(5) * 1.5);
  for (const w of ofRarity('common')) codexRecord(s, w.id, 0);
  const m = 1 + 6 * CODEX_FIND_ATK + CODEX_SET.common.atk;
  assert.ok(Math.abs(clickDamage(s) - c0 * m) < 1e-6);
  assert.ok(Math.abs(autoDps(s) - a0 * m) < 1e-6);
  assert.equal(s.perm.atk, 0.5);
});

test('pull records discoveries and returns codex events; enhance records milestones', () => {
  const s = newState(); s.tickets = 10;
  const r = pull(s, 10, makeRng(3));
  assert.ok(r.ok);
  const ids = new Set(r.items.map((it) => it.id));
  assert.equal(r.codex.filter((e) => e.type === 'codexNew').length, ids.size);
  for (const id of ids) assert.ok(s.codex[id].found);
  const t = arm(newState(), 'rusty_sword', 9); t.gold = 1e15; codexRecord(t, 'rusty_sword', 9);
  const e = tryEnhance(t, () => 0);
  assert.equal(e.result, 'success'); assert.equal(e.lv, 10);
  assert.deepEqual(e.codex, [{ type: 'codexMilestone', id: 'rusty_sword', lv: 10, protect: 1 }]);
  assert.equal(t.protect, 1);
});

test('boss first clear gives BOSS_PROTECT tickets; a re-fight does not', () => {
  assert.equal(BOSS_PROTECT, 2);
  const s = arm(newState(), 'rusty_sword', 25); s.stage = 10; s.maxStage = 10; s.kills = KILLS_PER_STAGE;
  spawnMonster(s, true); s.monster.hp = 1;
  const k = click(s, () => 0.99).events.find((e) => e.type === 'kill');
  assert.equal(k.protect, 2); assert.equal(s.protect, 2);
  s.stage = 10; s.kills = KILLS_PER_STAGE; spawnMonster(s, true); s.monster.hp = 1; // maxStage is 11 now
  const k2 = click(s, () => 0.99).events.find((e) => e.type === 'kill');
  assert.equal(k2.protect, 0); assert.equal(s.protect, 2);
  spawnMonster(s, false); s.monster.hp = 1;
  assert.equal(click(s, () => 0.99).events.find((e) => e.type === 'kill').protect, 0);
});

test('protect use is counted in stats.protects', () => {
  const s = arm(newState(), 'rusty_sword', 20); s.gold = 1e15; s.protect = 2;
  assert.equal(tryEnhance(s, () => 0.9999).result, 'protected');
  assert.equal(s.stats.protects, 1); assert.equal(s.protect, 1);
});

test('save: codex roundtrips; bad entries dropped; best clamped; old saves default from inventory', () => {
  const s = newState(); codexRecord(s, 'rusty_sword', 0); codexRecord(s, 'rusty_sword', 22); codexRecord(s, 'starfall_blade', 0);
  assert.deepEqual(deserialize(serialize(s)).codex, s.codex);
  const o = JSON.parse(serialize(s));
  o.codex = { rusty_sword: { found: true, best: 99 }, gone: { found: true, best: 1 }, old_dagger: { found: 'yes', best: 1 },
    iron_sword: { found: true, best: 'x' }, wood_club: null, steel_sword: { found: false, best: 3 } };
  assert.deepEqual(deserialize(JSON.stringify(o)).codex, { rusty_sword: { found: true, best: MAX_LV }, iron_sword: { found: true, best: 0 } });
  o.codex = 'x';
  o.inv = [{ uid: 1, id: 'rusty_sword', lv: 7 }, { uid: 2, id: 'rusty_sword', lv: 12 }, { uid: 3, id: 'iron_sword', lv: 0 }]; o.equip = 1;
  const old = deserialize(JSON.stringify(o));
  assert.deepEqual(old.codex, { rusty_sword: { found: true, best: 13 }, iron_sword: { found: true, best: 0 } });
  assert.equal(old.protect, s.protect + 1); // migrated best +13 pays the +10 milestone once
  delete o.codex;
  assert.deepEqual(deserialize(JSON.stringify(o)).codex, old.codex);
  assert.deepEqual(deserialize(JSON.stringify({ version: 2 })).codex, {});
});

test('pre-update save (no codex): levels remapped to keep attack, milestone tickets paid once', () => {
  const legacy = (lv) => Math.round(1000 * Math.pow(2.2, lv));
  const s = newState();
  s.inv = [{ uid: 1, id: 'iron_sword', lv: 20 }, { uid: 2, id: 'rusty_sword', lv: 23 }, { uid: 3, id: 'wood_club', lv: 5 }];
  s.equip = 1; s.nextUid = 4; s.bestLv = 23; s.protect = 2;
  const o = JSON.parse(serialize(s)); delete o.codex;
  const r = deserialize(JSON.stringify(o));
  [20, 23, 5].forEach((old, i) => {
    const a = swordAtk(r.inv[i].lv), b = legacy(old);
    assert.ok(a >= b && a <= b * 2.2, `old +${old} -> +${r.inv[i].lv}`);
  });
  assert.equal(r.inv[2].lv, 5);
  assert.ok(swordAtk(r.bestLv) >= legacy(23));
  assert.equal(r.codex.iron_sword.best, r.inv[0].lv);
  let tickets = 0;
  for (const e of Object.values(r.codex)) for (const m of CODEX_MILESTONES) if (e.best >= m) tickets++;
  assert.ok(tickets >= 2);
  assert.equal(r.protect, 2 + tickets);
  // new-format save: untouched, and a second load does not re-migrate
  const t = newState(); arm(t, 'iron_sword', 20); codexRecord(t, 'iron_sword', 20);
  const r2 = deserialize(serialize(t));
  assert.equal(r2.inv[0].lv, 20); assert.equal(r2.codex.iron_sword.best, 20); assert.equal(r2.protect, t.protect);
});
