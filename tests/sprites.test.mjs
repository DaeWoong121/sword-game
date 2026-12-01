import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SWORDS } from '../src/balance.js';
import { SPRITES, MONSTERS, monsterSpriteId } from '../src/sprites.js';
import { createRenderer, SWORD_POS, MONSTER_POS, VIEW_W as W, VIEW_H as H, TEXT_MAX } from '../src/render.js';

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

test('every SWORDS spriteId exists, at least 32x32, and tiers get grander', () => {
  let prev = null;
  for (const sw of SWORDS) {
    const s = SPRITES[sw.spriteId];
    assert.ok(s, `missing ${sw.spriteId}`);
    assert.ok(s.w >= 32 && s.h >= 32, `${sw.spriteId} too small`);
    if (prev) {
      assert.ok(s.w * s.h >= prev.w * prev.h, `${sw.spriteId} canvas shrank`);
      assert.ok(opaque(s) > opaque(prev), `${sw.spriteId} not grander than previous tier`);
    }
    prev = s;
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
