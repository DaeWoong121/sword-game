import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { WEAPONS, RARITIES } from '../src/balance.js';
import { SPRITES, MONSTERS, monsterSpriteId } from '../src/sprites.js';
import { newState, spawnMonster } from '../src/logic.js';
import { createRenderer, SWORD_POS, MONSTER_POS, VIEW_W as W, VIEW_H as H, TEXT_MAX, gachaTimeline, gachaLayout, auraStep, REVEAL_FX, SLOT_RISE_MAX } from '../src/render.js';

const opaque = (s) => s.rows.reduce((n, r) => n + [...r].filter((c) => c !== '.').length, 0);

test('every sprite: h rows of length w, every char in pal or "."', () => {
  for (const [id, s] of Object.entries(SPRITES)) {
    assert.ok(Number.isInteger(s.w) && s.w > 0 && Number.isInteger(s.h) && s.h > 0, id);
    assert.equal(s.rows.length, s.h, `${id} row count`);
    s.rows.forEach((r, i) => {
      assert.equal(r.length, s.w, `${id} row ${i} length`);
      for (const ch of r) assert.ok(ch === '.' || ch in s.pal, `${id} row ${i} char "${ch}" not in pal`);
    });
    assert.ok(opaque(s) > 0, `${id} is empty`);
  }
});

test('every weapon spriteId exists', () => {
  for (const w of WEAPONS) {
    const s = SPRITES[w.spriteId];
    assert.ok(s, `missing ${w.spriteId}`);
  }
});

test('5 normal monsters, 5 bosses, anvil and forge tiles exist; bosses bigger, final boss biggest', () => {
  for (let i = 1; i <= 5; i++) {
    assert.ok(SPRITES['mob' + i], 'mob' + i);
    assert.ok(SPRITES['boss' + i], 'boss' + i);
    assert.ok(opaque(SPRITES['boss' + i]) > opaque(SPRITES['mob' + i]), `boss${i} not bigger than mob${i}`);
    assert.ok(Math.max(SPRITES['boss' + i].w, SPRITES['boss' + i].h) >= 48, `boss${i} < 48px`);
  }
  for (let i = 1; i <= 4; i++) assert.ok(opaque(SPRITES.boss5) > opaque(SPRITES['boss' + i]));
  for (const id of ['anvil', 'tile_wall', 'tile_floor']) assert.ok(SPRITES[id], id);
});

test('monsterSpriteId maps stage zones 1-10, 11-20, ... 41-50', () => {
  assert.equal(monsterSpriteId(1, false), 'mob1');
  assert.equal(monsterSpriteId(10, false), 'mob1');
  assert.equal(monsterSpriteId(10, true), 'boss1');
  assert.equal(monsterSpriteId(11, false), 'mob2');
  assert.equal(monsterSpriteId(50, true), 'boss5');
  assert.equal(MONSTERS.length, 5);
  for (const m of MONSTERS) assert.ok(m.mob.name && m.boss.name);
});

function fakeCanvas(rect) {
  return { width: 0, height: 0, style: {}, getBoundingClientRect: () => rect };
}

test('render module loads in node and exports layout constants', () => {
  assert.equal(W, 480); assert.equal(H, 270);
  for (const p of [SWORD_POS, MONSTER_POS]) {
    assert.ok(p.x >= 0 && p.x < W && p.y >= 0 && p.y < H);
  }
  assert.ok(SWORD_POS.x < W / 2 && MONSTER_POS.x > W / 2);
});

test('monsterHitTest maps client coords through the canvas box (no 2D context needed)', () => {
  const rect = { left: 100, top: 50, width: 960, height: 540 };
  const r = createRenderer(fakeCanvas(rect));
  const k = 2;
  assert.equal(r.monsterHitTest(rect.left + MONSTER_POS.x * k, rect.top + MONSTER_POS.y * k), true);
  assert.equal(r.monsterHitTest(rect.left + SWORD_POS.x * k, rect.top + SWORD_POS.y * k), false);
  assert.equal(r.monsterHitTest(rect.left + 2, rect.top + 2), false);
  assert.equal(r.monsterHitTest(rect.left - 500, rect.top), false);
  // a different CSS size maps the same internal point
  const r2 = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  assert.equal(r2.monsterHitTest(MONSTER_POS.x, MONSTER_POS.y), true);
  assert.equal(r2.monsterHitTest(MONSTER_POS.x, 5), false);
});

test('fx calls work before any draw and without a 2D context', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  for (const k of ['flash', 'shake', 'burst', 'floatText', 'shatter', 'hitMonster', 'success', 'damage'])
    assert.equal(typeof r.fx[k], 'function', k);
  r.fx.flash(1); r.fx.shake(1); r.fx.burst(10, 10, '#fff', 5, 50);
  r.fx.floatText(10, 10, 'hi', {}); r.fx.shatter('sword3'); r.fx.hitMonster();
  r.fx.success(16); r.fx.damage(12345, true);
});

// Bundling rule R3: all src modules are concatenated, so top-level names must be unique.
test('top-level identifiers are unique across all src files', () => {
  const seen = new Map();
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    if (!f.endsWith('.js')) continue;
    const src = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
    const re = /^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
    let m;
    while ((m = re.exec(src))) {
      const prevFile = seen.get(m[1]);
      assert.ok(!prevFile, `"${m[1]}" declared in both ${prevFile} and ${f}`);
      seen.set(m[1], f);
    }
  }
});

test('floating texts are capped, oldest dropped', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  for (let i = 0; i < TEXT_MAX + 10; i++) r.fx.damage(1000 + i, false);
  const t = r.fx.textsSnapshot();
  assert.equal(t.length, TEXT_MAX);
  assert.equal(t[t.length - 1].text, (1000 + TEXT_MAX + 9).toLocaleString('en-US'));
  assert.ok(!t.some((x) => x.text === '1,000'), 'oldest dropped');
});

test('successive damage numbers fan out (no two consecutive at the same spot)', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  for (let i = 0; i < 9; i++) r.fx.damage(5000, false);
  const t = r.fx.textsSnapshot();
  const spots = new Set(t.map((x) => x.x + ',' + x.y));
  assert.equal(spots.size, 9);
  r.fx.damage(5000, true);
  assert.equal(r.fx.textsSnapshot().at(-1).z, 2, 'crit draws on top');
});

test('slot texts replace each other (sword results, gold, shatter once)', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  r.fx.success(5); r.fx.down(4); r.fx.protect(); r.fx.success(6);
  let sw = r.fx.textsSnapshot().filter((x) => x.slot === 'sword');
  assert.equal(sw.length, 1);
  assert.match(sw[0].text, /\+6/);
  r.fx.shatter('sword3');
  sw = r.fx.textsSnapshot().filter((x) => x.slot === 'sword');
  assert.deepEqual(sw.map((x) => x.text), ['파괴!']);
  r.fx.kill(false, 10); r.fx.kill(false, 20);
  const gold = r.fx.textsSnapshot().filter((x) => x.slot === 'gold');
  assert.deepEqual(gold.map((x) => x.text), ['+20G']);
  r.fx.floatText(1, 1, 'a', { slot: 'banner' }); r.fx.floatText(1, 1, 'b', { slot: 'banner' }); r.fx.floatText(1, 1, 'c');
  assert.deepEqual(r.fx.textsSnapshot().filter((x) => x.slot === 'banner').map((x) => x.text), ['b']);
});

test('kill gold text sits above the damage band', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  for (let i = 0; i < 6; i++) r.fx.damage(5000, false);
  r.fx.kill(false, 7);
  const t = r.fx.textsSnapshot();
  const g = t.find((x) => x.slot === 'gold');
  const minDmgY = Math.min(...t.filter((x) => !x.slot).map((x) => x.y));
  assert.ok(g.y < minDmgY, `gold y ${g.y} < damage y ${minDmgY}`);
});

test('every WEAPONS spriteId exists, 42 different sprites, at most 57 px', () => {
  for (const w of WEAPONS) assert.ok(SPRITES[w.spriteId], `${w.id}: missing sprite ${w.spriteId}`);
  assert.equal(new Set(WEAPONS.map((w) => w.spriteId)).size, WEAPONS.length);
  for (const w of WEAPONS) assert.ok(SPRITES[w.spriteId].w <= 57 && SPRITES[w.spriteId].h <= 57, w.id);
});
test('fist and chest frames exist', () => {
  for (const id of ['fist', 'chest', 'chest_open']) assert.ok(SPRITES[id], id);
  assert.ok(SPRITES.chest.seam && SPRITES.chest_open.mouth, 'chest light-leak metadata');
});

test('average opaque pixels per rarity grow with rarity (rarer = grander)', () => {
  let prev = -1;
  for (const r of RARITIES) {
    const ws = WEAPONS.filter((w) => w.rarity === r.id);
    const avg = ws.reduce((a, w) => a + opaque(SPRITES[w.spriteId]), 0) / ws.length;
    assert.ok(avg > prev, `${r.id} avg ${avg} <= ${prev}`);
    prev = avg;
  }
});

test('aura steps at +5/+10/+15/+20/+25/+30', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 15, 19, 20, 24, 25, 29, 30, 31].map(auraStep), [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
});

test('gacha fx: callable without a 2D context; active until skipped', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  assert.equal(r.fx.gachaActive(), false);
  r.fx.gacha([{ id: 'dawn_holy', rarity: 'legend' }], { skip: false });
  assert.equal(r.fx.gachaActive(), true);
  r.fx.gachaSkip();
  assert.equal(r.fx.gachaActive(), false);
  r.fx.gachaSkip(); // closing the hold is harmless
  const eleven = WEAPONS.slice(0, 11).map((w) => ({ id: w.id, rarity: w.rarity }));
  r.fx.gacha(eleven, { skip: true });
  assert.equal(r.fx.gachaActive(), false, 'skip shows results at once');
  r.fx.gacha(eleven, { skip: false });
  assert.equal(r.fx.gachaActive(), true);
});

test('gacha timing: single <= 2 s, 11-pull <= 4 s even with legends/mythics; legend freezes 0.4 s, mythic longer', () => {
  for (const r of RARITIES) assert.ok(gachaTimeline([{ rarity: r.id }]).realEnd <= 2, r.id);
  const lg = gachaTimeline([{ rarity: 'legend' }]);
  assert.equal(lg.freezes.length, 1);
  assert.ok(Math.abs(lg.realEnd - lg.end - 0.4) < 1e-9);
  const my = gachaTimeline([{ rarity: 'mythic' }]);
  assert.equal(my.freezes.length, 1);
  assert.ok(my.freezeDur[0] > lg.freezeDur[0], 'mythic hit-stop longer than legend');
  for (const r of ['common', 'rare', 'epic', 'unique']) assert.equal(gachaTimeline([{ rarity: r }]).freezes.length, 0, r);
  for (const top of ['legend', 'mythic']) for (const k of [0, 1, 3, 11]) {
    const res = Array.from({ length: 11 }, (_, i) => ({ rarity: i < k ? top : 'common' }));
    const tl = gachaTimeline(res);
    assert.ok(tl.realEnd <= 4, `${k} ${top}: ${tl.realEnd}`);
    assert.equal(tl.reveals.length, 11);
    assert.equal(tl.freezes.length, tl.freezeDur.length);
  }
  // a mythic late in the pull keeps its long hit-stop even after two legends
  const mix = gachaTimeline(['legend', 'legend', 'common', 'common', 'common', 'common', 'common', 'common', 'common', 'common', 'mythic'].map((rarity) => ({ rarity })));
  assert.ok(mix.realEnd <= 4);
  assert.equal(mix.freezes.at(-1), mix.reveals[10]);
  assert.equal(mix.freezeDur.at(-1), my.freezeDur[0]);
});

test('every rarity has its reveal-fx entry with finite numbers; effects grow with rarity', () => {
  assert.ok(REVEAL_FX.length >= RARITIES.length, `REVEAL_FX ${REVEAL_FX.length} < ${RARITIES.length}`);
  for (const [i, f] of REVEAL_FX.entries()) for (const k of ['n', 'sp', 'beam', 'ring', 'flash', 'shake', 'pop', 'rays', 'freeze'])
    assert.ok(Number.isFinite(f[k]), `REVEAL_FX[${i}].${k}`);
  for (let i = 1; i < RARITIES.length; i++) {
    assert.ok(REVEAL_FX[i].n >= REVEAL_FX[i - 1].n && REVEAL_FX[i].ring >= REVEAL_FX[i - 1].ring, `rank ${i} not grander`);
  }
  const L = REVEAL_FX[RARITIES.findIndex((r) => r.id === 'legend')], M = REVEAL_FX[RARITIES.findIndex((r) => r.id === 'mythic')];
  assert.ok(M.rainbow && !L.rainbow && M.freeze > L.freeze && M.n > L.n && M.beam > L.beam, 'mythic tops legend');
});

test('gacha layout: 11 cards in 6+5 rows inside the view, no overlap; 1 card centred', () => {
  const L = gachaLayout(11);
  assert.equal(L.length, 11);
  assert.equal(new Set(L.map((b) => b.y)).size, 2);
  assert.equal(L.filter((b) => b.y === L[0].y).length, 6);
  for (const b of L) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H, JSON.stringify(b));
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j];
    assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${i} overlaps ${j}`);
  }
  const one = gachaLayout(1)[0];
  assert.equal(one.x + one.w / 2, W / 2);
});

// ---- gacha overlay driven through draw() with a no-op 2D context
function stubCtx() {
  const fns = {};
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 10 });
      return fns[k] || (fns[k] = () => stubCtx());
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
function liveRenderer() {
  if (!globalThis.OffscreenCanvas) globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return stubCtx(); } };
  const cv = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }), getContext: () => stubCtx() };
  return createRenderer(cv);
}
function liveState() {
  const st = newState(); st.inv = [{ uid: 1, id: 'steel_sword', lv: 7 }]; st.equip = 1; spawnMonster(st);
  return st;
}
// step frames at 60 fps from t to t + sec; returns the new t
function steps(r, st, t, sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { t += 1 / 60; r.draw(st, t); } return t; }

test('gacha overlay lifecycle through draw(): active, hold, gone', () => {
  const r = liveRenderer(), st = liveState();
  let t = steps(r, st, 10, 0.2);
  const res = [{ id: 'dawn_holy', rarity: 'legend' }], tl = gachaTimeline(res);
  r.fx.gacha(res, { skip: false });
  t = steps(r, st, t, 0.5);
  assert.equal(r.fx.gachaActive(), true, 'active at 0.5 s');
  t = steps(r, st, t, tl.realEnd - 0.5 + 0.05);
  assert.equal(r.fx.gachaActive(), false, 'inactive after realEnd');
  assert.equal(r.fx.gachaShown(), true, 'result hold still on screen');
  t = steps(r, st, t, 1.8 + 0.3 + 0.1);
  assert.equal(r.fx.gachaShown(), false, 'overlay gone after hold + fade');
});

test('gacha skip during the legend freeze ends the animation; second skip closes the hold', () => {
  const r = liveRenderer(), st = liveState();
  let t = steps(r, st, 10, 0.2);
  const res = [{ id: 'fortune_staff', rarity: 'legend' }], tl = gachaTimeline(res);
  r.fx.gacha(res, {});
  t = steps(r, st, t, tl.freezes[0] + 0.2); // inside the 0.4 s hit-stop
  assert.equal(r.fx.gachaActive(), true);
  r.fx.gachaSkip();
  assert.equal(r.fx.gachaActive(), false);
  t = steps(r, st, t, 0.5);
  assert.equal(r.fx.gachaShown(), true, 'hold shows the result');
  r.fx.gachaSkip();
  assert.equal(r.fx.gachaShown(), false, 'second skip closes');
  t = steps(r, st, t, 0.1);
  assert.equal(r.fx.gachaShown(), false);
  // left alone after a skip, the result hold expires by itself
  r.fx.gacha(res, {});
  t = steps(r, st, t, 0.5);
  r.fx.gachaSkip();
  t = steps(r, st, t, 0.1);
  assert.equal(r.fx.gachaShown(), true, 'hold after skip');
  t = steps(r, st, t, 1.8 + 0.3 + 0.1);
  assert.equal(r.fx.gachaShown(), false, 'hold expired');
});

test('gacha called mid-animation restarts; 11-result run completes', () => {
  const r = liveRenderer(), st = liveState();
  let t = steps(r, st, 10, 0.2);
  r.fx.gacha([{ id: 'wood_club', rarity: 'common' }], {});
  t = steps(r, st, t, 1.2);
  const eleven = WEAPONS.slice(5, 16).map((w) => ({ id: w.id, rarity: w.rarity }));
  const tl = gachaTimeline(eleven);
  r.fx.gacha(eleven, {});
  t = steps(r, st, t, 1.0);
  assert.equal(r.fx.gachaActive(), true, 'restarted timer, not the old one');
  t = steps(r, st, t, tl.realEnd - 1.0 - 0.1);
  assert.equal(r.fx.gachaActive(), true, 'still running just before realEnd');
  t = steps(r, st, t, 0.2);
  assert.equal(r.fx.gachaActive(), false);
  t = steps(r, st, t, 2.6 + 0.3 + 0.1);
  assert.equal(r.fx.gachaShown(), false);
});

test('popped gacha cards stay inside the 480x270 view for every rarity in an 11-pull', () => {
  const rects = [];
  const mk = () => new Proxy({}, { get(t, k) { if (k in t) return t[k]; if (k === 'measureText') return () => ({ width: 10 }); if (k === 'fillRect') return (x, y, w, h) => { if (w > 40 && h > 40 && w < 200) rects.push([x, y, w, h]); }; return () => mk(); }, set(t, k, v) { t[k] = v; return true; } });
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return stubCtx(); } };
  const cv = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }), getContext: () => mk() };
  const r = createRenderer(cv), st = liveState();
  let t = steps(r, st, 10, 0.2);
  const res = RARITIES.map((q) => WEAPONS.find((w) => w.rarity === q.id)).filter(Boolean);
  while (res.length < 11) res.push(res[res.length - 1]);
  const items = res.slice(0, 11).map((w) => ({ id: w.id, rarity: w.rarity }));
  r.fx.gacha(items, { skip: false });
  rects.length = 0;
  steps(r, st, t, gachaTimeline(items).realEnd + 0.5);
  globalThis.OffscreenCanvas = prev;
  assert.ok(rects.length > 0, 'card rects were drawn');
  for (const [x, y, w, h] of rects) assert.ok(x >= 0 && y >= 0 && x + w <= 480 && y + h <= 270, `rect ${x},${y},${w},${h} outside view`);
});

test('sword-slot result texts never rise into the HUD rarity line (y 31)', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  for (const f of [() => r.fx.success(20), () => r.fx.down(5), () => r.fx.protect(), () => r.fx.shatter('sword3')]) {
    f();
    const tx = r.fx.textsSnapshot().find((x) => x.slot === 'sword');
    // fully risen at normal size, and at the start with the 1.6x pop-in size
    const top = Math.min(tx.y - tx.rise - tx.size / 2, tx.y - (tx.pop ? 1.6 : 1) * tx.size / 2);
    assert.ok(top > 31 + 5, `${tx.text} top ${top}`);
  }
});

// A 2D context that throws on any non-finite number passed to a draw call or set
// on a numeric property (globalAlpha etc.): catches NaN from short rarity tables.
function strictCtx(log) {
  const check = (k, args) => args.forEach((v, i) => { if (typeof v === 'number' && !Number.isFinite(v)) log.push(`${String(k)} arg ${i} = ${v}`); });
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 10 });
      return (...args) => { check(k, args); return strictCtx(log); };
    },
    set(t, k, v) { if (typeof v === 'number' && !Number.isFinite(v)) log.push(`${String(k)} = ${v}`); t[k] = v; return true; },
  });
}

test('mythic (and every rarity) reveal draws only finite numbers', () => {
  const log = [];
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return strictCtx(log); } };
  const cv = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }), getContext: () => strictCtx(log) };
  const r = createRenderer(cv), st = liveState();
  let t = steps(r, st, 10, 0.1);
  for (const R of RARITIES) {
    const w = WEAPONS.find((q) => q.rarity === R.id);
    r.fx.gacha([{ id: w.id, rarity: R.id }], {});
    t = steps(r, st, t, gachaTimeline([{ rarity: R.id }]).realEnd + 0.3);
  }
  const myths = WEAPONS.filter((q) => q.rarity === 'mythic').map((q) => ({ id: q.id, rarity: q.rarity }));
  const pull = [...WEAPONS.slice(0, 7), ...myths].map((q) => ({ id: q.id, rarity: q.rarity }));
  r.fx.gacha(pull, {});
  t = steps(r, st, t, gachaTimeline(pull).realEnd + 0.5);
  r.fx.gacha(pull, { skip: true });
  t = steps(r, st, t, 0.3);
  // mythic weapon equipped at every aura step
  for (const lv of [0, 5, 10, 15, 20, 25, 30]) { st.inv = [{ uid: 9 + lv, id: 'starfall_blade', lv }]; st.equip = 9 + lv; t = steps(r, st, t, 0.2); r.fx.success(lv); t = steps(r, st, t, 0.1); }
  assert.deepEqual(log.slice(0, 5), []);
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return stubCtx(); } };
});

test('sword-slot result texts stay below every weapon sprite (no overlap with the art)', () => {
  const r = createRenderer(fakeCanvas({ left: 0, top: 0, width: 480, height: 270 }));
  const tallest = Math.max(...WEAPONS.map((w) => SPRITES[w.spriteId].h), SPRITES.fist.h);
  const bottom = SWORD_POS.y + tallest + 3; // drawn at 2x centred on SWORD_POS, bobbing +-3
  for (const f of [() => r.fx.success(20), () => r.fx.success(3), () => r.fx.down(5), () => r.fx.protect(), () => r.fx.shatter('sword3')]) {
    f();
    const tx = r.fx.textsSnapshot().find((x) => x.slot === 'sword');
    assert.ok(tx.rise <= SLOT_RISE_MAX);
    const top = Math.min(tx.y - tx.rise - tx.size / 2, tx.y - (tx.pop ? 1.6 : 1) * tx.size / 2);
    assert.ok(top > bottom, `${tx.text} top ${top} overlaps weapon bottom ${bottom}`);
    assert.ok(tx.y + (tx.pop ? 1.6 : 1) * tx.size / 2 < H, `${tx.text} off screen`);
  }
});

test('every level 0..30 on every rarity draws only finite numbers (aura tables cover +30)', () => {
  const log = [];
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return strictCtx(log); } };
  const cv = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }), getContext: () => strictCtx(log) };
  const r = createRenderer(cv), st = liveState();
  let t = steps(r, st, 10, 0.1);
  for (const R of RARITIES) {
    const w = WEAPONS.filter((q) => q.rarity === R.id).at(-1); // the content2 weapons
    for (let lv = 0; lv <= 30; lv++) {
      st.inv = [{ uid: 1000 + lv, id: w.id, lv }]; st.equip = 1000 + lv;
      t = steps(r, st, t, 0.05);
      if (lv % 5 === 0) { r.fx.success(lv); t = steps(r, st, t, 0.05); }
    }
  }
  r.fx.down(29); r.fx.shatter('myth_chrono'); t = steps(r, st, t, 0.3);
  assert.deepEqual(log.slice(0, 5), []);
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return stubCtx(); } };
});

// ---- 빛 효과 줄이기 (lowFx)
test('lowFx: mythic reveal draws no full-view white fill and no aura/flash/shake', () => {
  const full = [], trans = [];
  const mk = () => new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'fillRect') return (x, y, w, h) => { if (w >= 470 && h >= 260 && String(t.fillStyle).toLowerCase() === '#ffffff') full.push([t.globalAlpha, t.fillStyle]); };
      if (k === 'setTransform') return (a, b, c2, d, e, f) => trans.push([e, f]);
      return () => mk();
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return stubCtx(); } };
  const cv = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }), getContext: () => mk() };
  const origRandom = Math.random; Math.random = () => 0.5;
  try {
    // control: normal mode does flash white over the whole view
    const r0 = createRenderer(cv), st0 = liveState();
    let t0 = steps(r0, st0, 10, 0.2);
    const res = [{ id: 'void_reaper', rarity: 'mythic' }];
    r0.fx.gacha(res, { skip: false });
    steps(r0, st0, t0, gachaTimeline(res).realEnd + 0.5);
    assert.ok(full.length > 0, 'control: normal mythic reveal flashes white full-screen');
    full.length = 0; trans.length = 0;

    const r = createRenderer(cv), st = liveState();
    r.setLowFx(true);
    st.inv = [{ uid: 1, id: 'void_reaper', lv: 30 }]; st.equip = 1;
    let t = steps(r, st, 10, 0.2);
    r.fx.flash(2); r.fx.shake(3); r.fx.burst(100, 100, '#fff', 40, 100);
    r.fx.gacha(res, { skip: false });
    t = steps(r, st, t, gachaTimeline(res).realEnd + 0.5);
    r.fx.success(30); r.fx.kill(true, 5); t = steps(r, st, t, 0.5);
    assert.equal(full.length, 0, 'no full-view white fillRect');
    assert.ok(trans.every(([e, f]) => e === 0 && f === 0), 'no screen-shake translation');
  } finally { Math.random = origRandom; globalThis.OffscreenCanvas = prev; }
});

test('lowFx: a +30 mythic idles with no aura/ambient particles or additive glow', () => {
  const count = (low) => {
    const st0 = { rects: 0, lighter: 0 };
    const mk = () => new Proxy({}, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'fillRect') return () => { st0.rects++; };
        return () => mk();
      },
      set(t, k, v) { if (k === 'globalCompositeOperation' && v === 'lighter') st0.lighter++; t[k] = v; return true; },
    });
    const prev = globalThis.OffscreenCanvas;
    globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return stubCtx(); } };
    const cv = { width: 0, height: 0, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }), getContext: () => mk() };
    const r = createRenderer(cv), st = liveState();
    r.setLowFx(low);
    st.inv = [{ uid: 1, id: 'void_reaper', lv: 30 }]; st.equip = 1;
    let t = steps(r, st, 10, 3);
    st0.rects = 0; st0.lighter = 0;
    steps(r, st, t, 1);
    globalThis.OffscreenCanvas = prev;
    return st0;
  };
  const on = count(true), off = count(false);
  assert.ok(on.lighter < off.lighter, `less additive glow when lowFx (${on.lighter} vs ${off.lighter})`);
  assert.ok(off.lighter > 0 && off.rects > on.rects * 3, `normal mode is far busier (${off.rects} vs ${on.rects})`);
});
