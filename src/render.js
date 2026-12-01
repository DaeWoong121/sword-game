// Canvas renderer: forge (left) + hunting ground (right) at a fixed 480x270
// internal resolution, scaled by an integer factor. All fx live here and are
// advanced by draw(state, t). Top-level names are prefixed rnd_ (bundling).
import { SPRITES, MONSTERS, monsterZone, monsterSpriteId } from './sprites.js';
import { SWORDS, KILLS_PER_STAGE, BOSS_TIME } from './balance.js';
import { swordOf } from './logic.js';
import { formatNum } from './format.js';

export const VIEW_W = 480, VIEW_H = 270;
export const SWORD_POS = { x: 140, y: 100 };
export const MONSTER_POS = { x: 360, y: 168 };
const RND_GROUND = 206;   // floor line on both halves
const RND_PX = 2;         // one sprite pixel = 2 internal pixels (chunky look)
const RND_OUT = '#141018';
const RND_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const RND_RAINBOW = ['#ff5a6a', '#ffa03a', '#ffe84a', '#5aff8a', '#4ab8ff', '#b46aff'];
const RND_FONT = 'monospace';
export const TEXT_MAX = 24; // live floating texts; the oldest is dropped beyond this
// damage number lanes: successive hits fan out instead of stacking (x offset, y step)
const RND_LANES = [[-56, 0], [0, 20], [56, 40], [56, 0], [-56, 20], [0, 40], [0, 0], [56, 20], [-56, 40]];
const RND_CRIT_LANES = [-60, 60]; // crits sit left/right of the centred kill-gold text

// Per sword tier: glow colour (pulsing pixel halo), particle aura, extras.
const RND_TIER = [
  { name: '#b9b2a6' },
  { name: '#dfe5ec' },
  { name: '#cfe0ee', glint: true },
  { name: '#e8f6ff', glint: true, glow: '#9ee6ff', sparkle: ['#ffffff', '#9ee6ff'] },
  { name: '#ffb43c', glint: true, glow: '#ff7a1f', aura: ['#fff6c0', '#ffd84a', '#ff7a1f', '#c8321c'], rise: true },
  { name: '#9ee4f8', glint: true, glow: '#78d6f2', aura: ['#ffffff', '#c8f6ff', '#78d6f2'], snow: true },
  { name: '#fff59a', glint: true, glow: '#ffe84a', aura: ['#fff59a', '#a77bff'], bolts: true },
  { name: '#ff7a4a', glint: true, glow: '#ff3a2a', aura: ['#ffd84a', '#ff7a4a', '#d8342a'], rise: true },
  { name: '#ffe9a8', glint: true, glow: '#fff0b0', aura: ['#ffffff', '#ffe08a', '#7fd4ff'], rays: '#fff6c0', sparkle: ['#ffffff'] },
  { name: '#ffffff', glint: true, glow: 'rainbow', aura: RND_RAINBOW, rays: 'rainbow', sparkle: ['#ffffff'] },
];

// Hunting ground looks per zone (1..5).
const RND_ZONES = [
  { sky: ['#141230', '#1c1940', '#26214e', '#342a5c', '#46346a'], far: '#1a2238', near: '#1c3226',
    top: '#5c9c3c', mid: '#3a6a2e', low: '#20381c', deco: 'meadow', amb: 'firefly', stars: true },
  { sky: ['#0a0612', '#100a1a', '#181024', '#20162e', '#281c3a'], far: '#07040c', near: '#140e20',
    top: '#6a5a86', mid: '#3e3258', low: '#221a34', deco: 'cave', amb: 'drip' },
  { sky: ['#0a0e16', '#101622', '#161e2e', '#1e283c', '#28344c'], far: '#0e121c', near: '#161c2a',
    top: '#646e84', mid: '#40485a', low: '#262c3a', deco: 'crypt', amb: 'fog', moon: '#dde4f2', stars: true },
  { sky: ['#120505', '#1e0807', '#300d09', '#46140b', '#601e0e'], far: '#160807', near: '#0e0505',
    top: '#5a3226', mid: '#341e18', low: '#1c100e', deco: 'volcano', amb: 'ember' },
  { sky: ['#0a030e', '#140518', '#220826', '#340c34', '#4c1242'], far: '#0e0310', near: '#08020a',
    top: '#5a2048', mid: '#36122e', low: '#1e0a1a', deco: 'abyss', amb: 'ash', moon: '#ff4a5a' },
];

function rnd_canvas(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  return new OffscreenCanvas(w, h);
}
function rnd_ctx(c) { const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return x; }
function rnd_hash(n) { const s = Math.sin(n * 91.7 + 47.3) * 43758.5453; return s - Math.floor(s); }

// Sprite -> pixel list + along-blade buckets for glints (pure, no canvas).
function rnd_pixels(s) {
  const px = [], along = [];
  s.rows.forEach((row, y) => {
    for (let x = 0; x < s.w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      px.push({ x, y, c: s.pal[ch], o: ch === 'o' });
      if (ch !== 'o') { const u = x + (s.h - 1 - y); (along[u] = along[u] || []).push([x, y]); }
    }
  });
  return { s, px, body: px.filter((p) => !p.o), along };
}
// Pixel data -> {img, white silhouette} canvases.
function rnd_bake(d) {
  const s = d.s, img = rnd_canvas(s.w, s.h), white = rnd_canvas(s.w, s.h);
  const a = rnd_ctx(img), b = rnd_ctx(white);
  b.fillStyle = '#ffffff';
  for (const p of d.px) { a.fillStyle = p.c; a.fillRect(p.x, p.y, 1, 1); b.fillRect(p.x, p.y, 1, 1); }
  return Object.assign({ img, white }, d);
}

// Pulsing glow halo: rings at distance 1..3 around the sprite, dithered.
function rnd_halo(s, color) {
  const pad = 4, w = s.w + pad * 2, h = s.h + pad * 2;
  const c = rnd_canvas(w, h), x = rnd_ctx(c);
  const filled = (i, j) => i >= 0 && j >= 0 && i < s.w && j < s.h && s.rows[j][i] !== '.';
  x.fillStyle = color;
  for (let j = -pad; j < s.h + pad; j++) for (let i = -pad; i < s.w + pad; i++) {
    if (filled(i, j)) continue;
    let d = 9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      if (filled(i + dx, j + dy)) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
    }
    if (d > 3) continue;
    const th = RND_BAYER[((j + 40) % 4) * 4 + ((i + 40) % 4)];
    if ((d === 1) || (d === 2 && th < 9) || (d === 3 && th < 4)) {
      x.globalAlpha = d === 1 ? 0.75 : d === 2 ? 0.5 : 0.3;
      x.fillRect(i + pad, j + pad, 1, 1);
    }
  }
  return c;
}

// Pixel text with a dark 1px outline (8 directions) - crisp at any integer scale.
function rnd_text(ctx, str, x, y, color, size, align, outline) {
  ctx.font = `bold ${size}px ${RND_FONT}`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = outline || RND_OUT;
  const o = size >= 16 ? 2 : 1;
  for (let dy = -o; dy <= o; dy++) for (let dx = -o; dx <= o; dx++) if (dx || dy) ctx.fillText(str, x + dx, y + dy);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function rnd_bar(ctx, x, y, w, h, frac, fill, back, lag, lagColor) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = RND_OUT; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
  if (lag != null && lag > frac) { ctx.fillStyle = lagColor; ctx.fillRect(x, y, Math.round(w * Math.min(1, lag) / 2) * 2, h); }
  const fw = Math.round(w * Math.max(0, Math.min(1, frac)) / 2) * 2;
  ctx.fillStyle = fill[0]; ctx.fillRect(x, y, fw, h);
  ctx.fillStyle = fill[1]; ctx.fillRect(x, y, fw, 2);
  if (fill[2]) { ctx.fillStyle = fill[2]; ctx.fillRect(x, y + h - 2, fw, 2); }
}

// Dithered additive glow disc (pre-baked; drawn with 'lighter').
function rnd_glow(r, color) {
  const c = rnd_canvas(r * 2, r * 2), x = rnd_ctx(c);
  x.fillStyle = color;
  for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) {
    const d = Math.hypot(i * 2 + 1 - r, j * 2 + 1 - r) / r;
    if (d >= 1) continue;
    const v = (1 - d) * (1 - d) * 18;
    if (v > RND_BAYER[(j % 4) * 4 + (i % 4)]) x.fillRect(i * 2, j * 2, 2, 2);
  }
  return c;
}

function rnd_drawTiles(x, tile, x0, y0, w, h) {
  for (let j = y0; j < y0 + h; j += tile.height * RND_PX) for (let i = x0; i < x0 + w; i += tile.width * RND_PX)
    x.drawImage(tile, i, j, tile.width * RND_PX, tile.height * RND_PX);
}

// Static forge background for the left half (240x270).
function rnd_forgeBg(bake) {
  const c = rnd_canvas(240, VIEW_H), x = rnd_ctx(c);
  rnd_drawTiles(x, bake('tile_wall').img, 0, 0, 240, RND_GROUND);
  rnd_drawTiles(x, bake('tile_floor').img, 0, RND_GROUND, 240, VIEW_H - RND_GROUND);
  // darken the top of the wall with a dithered shadow
  x.fillStyle = '#0a070c';
  for (let j = 0; j < 60; j++) for (let i = 0; i < 120; i++) {
    if ((1 - j / 60) * 14 > RND_BAYER[(j % 4) * 4 + (i % 4)]) x.fillRect(i * 2, j * 2, 2, 2);
  }
  // weapon rack silhouettes on the wall
  x.fillStyle = '#18121c';
  x.fillRect(176, 70, 52, 4);
  for (let i = 0; i < 4; i++) { x.fillRect(182 + i * 12, 46, 4, 54); x.fillRect(178 + i * 12, 60, 12, 2); }
  x.fillStyle = '#100c12'; x.fillRect(0, RND_GROUND, 240, 2);
  const f = SPRITES.furnace;
  x.drawImage(bake('furnace').img, -6, RND_GROUND - f.h * RND_PX + 4, f.w * RND_PX, f.h * RND_PX);
  return c;
}

// Static hunting-ground background for zone z (1..5), 240x270.
function rnd_zoneBg(z) {
  const Z = RND_ZONES[z - 1], c = rnd_canvas(240, VIEW_H), x = rnd_ctx(c);
  const cell = (i, j, col) => { x.fillStyle = col; x.fillRect(i * 2, j * 2, 2, 2); };
  const gy = RND_GROUND / 2; // ground row in cells (103)
  // sky bands with dithered seams
  for (let j = 0; j < gy; j++) for (let i = 0; i < 120; i++) {
    const f = j / gy * (Z.sky.length - 1), k = Math.floor(f), fr = f - k;
    cell(i, j, fr * 16 > RND_BAYER[(j % 4) * 4 + (i % 4)] ? Z.sky[Math.min(k + 1, Z.sky.length - 1)] : Z.sky[k]);
  }
  if (Z.stars) for (let n = 0; n < 40; n++) cell(Math.floor(rnd_hash(n + z * 50) * 120), Math.floor(rnd_hash(n * 3 + 7) * 50), n % 5 ? '#6a6a9a' : '#d8d8ff');
  if (Z.moon) {
    const mx = z === 3 ? 92 : 26, my = z === 3 ? 22 : 26, mr = z === 3 ? 9 : 13;
    for (let j = -mr; j <= mr; j++) for (let i = -mr; i <= mr; i++) {
      const d = Math.hypot(i, j);
      if (d <= mr) cell(mx + i, my + j, d > mr - 1.2 ? (z === 3 ? '#a8b4cc' : '#b02a3a') : (rnd_hash(i * 13 + j * 7) > 0.85 ? (z === 3 ? '#b8c2d8' : '#d83a4a') : Z.moon));
      else if (d <= mr + 3 && rnd_hash(i * 5 + j * 11) > 0.6 + (d - mr) * 0.1) cell(mx + i, my + j, z === 3 ? '#2e3a52' : '#4a1030');
    }
  }
  // far silhouettes
  for (let i = 0; i < 120; i++) {
    let top;
    if (Z.deco === 'meadow') top = 72 + Math.sin(i * 0.08) * 8 + Math.sin(i * 0.23) * 3;
    else if (Z.deco === 'cave') top = 80 + Math.sin(i * 0.2) * 4 + rnd_hash(i) * 3;
    else if (Z.deco === 'crypt') top = 82 + Math.sin(i * 0.05 + 1) * 5;
    else if (Z.deco === 'volcano') top = Math.max(30 + Math.abs(i - 70) * 1.1, 60 + Math.sin(i * 0.15) * 5);
    else top = 70 + (i % 17 < 2 ? -30 + (i % 17) * 6 : 0) + (i % 29 === 0 ? -42 : 0) + Math.sin(i * 0.3) * 3;
    for (let j = Math.floor(top); j < gy; j++) cell(i, j, Z.far);
    if (Z.deco === 'volcano' && Math.abs(i - 70) < 6 && Math.floor(top) <= 36) { cell(i, Math.floor(top), '#ff7a1f'); cell(i, Math.floor(top) + 1, '#c8321c'); }
  }
  if (Z.deco === 'volcano') for (let j = 37; j < 90; j++) { const w = (j - 37) * 0.06; for (let i = 70 - w; i <= 70 + w; i++) if (rnd_hash(i * 3 + j) > 0.35) cell(Math.round(i + Math.sin(j * 0.4) * 1.5), j, j % 9 < 5 ? '#c8321c' : '#ff7a1f'); }
  // cave stalactites
  if (Z.deco === 'cave') for (let i = 0; i < 120; i++) {
    const len = Math.max(0, (rnd_hash(Math.floor(i / 6) + 3) * 22 + 4) - Math.abs((i % 6) - 2.5) * 4);
    for (let j = 0; j < len; j++) cell(i, j, j > len - 2 ? '#1c142a' : Z.far);
  }
  // near layer
  for (let i = 0; i < 120; i++) {
    const top = 92 + Math.sin(i * 0.11 + z) * 3 + Math.sin(i * 0.37) * 1.5;
    for (let j = Math.floor(top); j < gy; j++) cell(i, j, Z.near);
  }
  // per-zone props on the near layer
  if (Z.deco === 'crypt') for (const [cx, kind] of [[8, 0], [22, 1], [40, 0], [84, 1], [104, 0], [114, 1]]) {
    if (kind) { for (let j = 0; j < 10; j++) cell(cx, 92 - j, '#20283a'); for (let i = -2; i <= 2; i++) cell(cx + i, 86, '#20283a'); }
    else for (let j = 0; j < 7; j++) for (let i = -2; i <= 2; i++) if (!(j === 6 && Math.abs(i) === 2)) cell(cx + i, 93 - j, j === 6 || i === -2 ? '#2a344a' : '#20283a');
  }
  if (Z.deco === 'cave') for (const cx of [10, 30, 96, 112]) for (let j = 0; j < 5; j++) { cell(cx, 100 - j, j < 3 ? '#4affe0' : '#a8fff0'); if (j < 3) { cell(cx - 1, 101 - j, '#2ab8a8'); cell(cx + 1, 101 - j, '#2ab8a8'); } }
  if (Z.deco === 'meadow') for (let i = 0; i < 120; i += 3) if (rnd_hash(i + 9) > 0.5) cell(i, 101 - Math.floor(rnd_hash(i) * 2), '#2e5a2a');
  if (Z.deco === 'abyss') for (const cx of [12, 34, 100, 116]) for (let j = 0; j < 14; j++) cell(cx + (j > 8 ? 0 : Math.round(Math.sin(j) * 0.6)), 100 - j, j > 10 ? '#7a2a6a' : Z.far);
  // ground
  for (let j = gy; j < VIEW_H / 2; j++) for (let i = 0; i < 120; i++) {
    const d = j - gy, th = RND_BAYER[(j % 4) * 4 + (i % 4)];
    let col = d < 2 ? Z.top : d < 10 ? (d - 2) * 2 > th ? Z.mid : Z.top : (d - 10) * 0.7 > th ? Z.low : Z.mid;
    if (d === 0 && rnd_hash(i * 7) > 0.7) col = Z.mid;
    if (d > 3 && rnd_hash(i * 31 + j * 17) > 0.93) col = Z.low;
    cell(i, j, col);
  }
  if (Z.deco === 'meadow') for (let i = 0; i < 120; i += 2) if (rnd_hash(i * 1.3) > 0.4) { cell(i, gy - 1, '#5c9c3c'); if (rnd_hash(i) > 0.7) cell(i, gy - 2, '#8ad04a'); }
  if (Z.deco === 'volcano') for (let n = 0; n < 9; n++) {
    let i = Math.floor(rnd_hash(n * 7 + 1) * 110) + 4, j = gy + 3 + Math.floor(rnd_hash(n * 3) * 26);
    for (let k = 0; k < 6; k++) { cell(i, j, k % 2 ? '#ff7a1f' : '#c8321c'); i += rnd_hash(n * 9 + k) > 0.5 ? 1 : -1; j += k % 2; }
  }
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, RND_GROUND, 240, 2);
  return c;
}

// Pure: map a client point through the canvas box to internal coords and
// test it against the monster's box. Exported for tests and for Task 6.
function rnd_hit(rect, cx, cy, box) {
  if (!rect || !rect.width || !rect.height) return false;
  const x = (cx - rect.left) * VIEW_W / rect.width, y = (cy - rect.top) * VIEW_H / rect.height;
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

function rnd_monsterLayout(id) {
  const s = SPRITES[id];
  const w = s.w * RND_PX, h = s.h * RND_PX;
  const fly = id === 'mob2' || id === 'boss2' ? (id === 'boss2' ? 26 : 34) : 0;
  return { w, h, fly, x: MONSTER_POS.x - w / 2, y: RND_GROUND - h - fly };
}

export function createRenderer(canvas) {
  let ctx = null, scale = 1;
  const cache = {}, pcache = {};
  const pix = (id) => pcache[id] || (pcache[id] = rnd_pixels(SPRITES[id]));
  const bake = (id) => cache[id] || (cache[id] = rnd_bake(pix(id)));
  const halos = {}, zoneBgs = {};
  let forgeBg = null, glows = null;
  let lastT = null, now = 0;

  const parts = [];      // pixel particles
  const texts = [];      // floating texts
  let lane = 0, critLane = 0; // rotating damage-number lanes
  const rings = [];      // expanding shockwave rings
  const bolts = [];      // short-lived lightning polylines
  const fl = { a: 0, t0: 0, dur: 0, color: '#fff' };
  const sh = { amp: 0, t0: 0, dur: 0 };
  const sword = { id: null, popT: -9, hiddenUntil: -1, flashT: -9 };
  const mon = { ref: null, id: 'mob1', spawnT: -9, hitT: -9, lag: 1, lastFrac: 1 };
  let auraAcc = 0, ambAcc = 0, emberAcc = 0, nextBolt = 0;

  function part(x, y, vx, vy, color, life, size, g, drag) {
    parts.push({ x, y, vx, vy, color, life, max: life, size: size || 2, g: g == null ? 0 : g, drag: drag || 0 });
  }
  function pick(c) { return Array.isArray(c) ? c[Math.floor(Math.random() * c.length)] : c; }
  function swordDraw() { // top-left + size of the current sword on screen
    const s = SPRITES[sword.id || 'sword0'];
    const bob = Math.round(Math.sin(now * 2) * 3);
    return { s, x: Math.round(SWORD_POS.x - s.w), y: Math.round(SWORD_POS.y - s.h + bob) };
  }

  const fx = {
    flash(power = 1, color = '#ffffff') {
      fl.a = Math.min(0.85, 0.25 + 0.35 * power); fl.t0 = now; fl.dur = 0.12 + 0.22 * power; fl.color = color;
    },
    shake(power = 1) {
      sh.amp = Math.max(sh.amp * Math.max(0, 1 - (now - sh.t0) / (sh.dur || 1)), Math.min(9, 2 + 3 * power));
      sh.t0 = now; sh.dur = 0.22 + 0.15 * power;
    },
    burst(x, y, color = '#ffffff', n = 20, speed = 80) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.75);
        part(x, y, Math.cos(a) * v, Math.sin(a) * v - speed * 0.25, pick(color), 0.45 + Math.random() * 0.5,
          Math.random() < 0.25 ? 4 : 2, speed * 2.2, 1.5);
      }
    },
    // opts.slot: a live text in the same slot is replaced instead of stacked.
    // opts.z: draw layer (higher on top; crits use 2).
    floatText(x, y, text, opts = {}) {
      if (opts.slot) for (let i = texts.length - 1; i >= 0; i--) if (texts[i].slot === opts.slot) texts.splice(i, 1);
      texts.push({ x, y, text: String(text), color: opts.color || '#ffffff', size: opts.size || 12,
        life: opts.life || 0.9, t0: now, pop: !!opts.crit || !!opts.pop, rise: opts.rise == null ? 26 : opts.rise,
        slot: opts.slot || null, z: opts.z || (opts.crit ? 2 : 0) });
      if (texts.length > TEXT_MAX) texts.splice(0, texts.length - TEXT_MAX);
    },
    textsSnapshot() { return texts.map((t) => ({ text: t.text, slot: t.slot, x: t.x, y: t.y, z: t.z })); },
    damage(dmg, crit) {
      const L = rnd_monsterLayout(mon.id);
      const top = Math.max(50, L.y);
      if (crit) { // own band just above the normal numbers, alternating sides, drawn on top
        const x = Math.max(290, Math.min(VIEW_W - 44, MONSTER_POS.x + RND_CRIT_LANES[critLane++ % RND_CRIT_LANES.length]));
        fx.floatText(x, top - 2, formatNum(dmg) + '!', { color: '#ffe84a', size: 18, crit: true, rise: 26, life: 1.1, z: 2 });
      } else {
        const [lx, ly] = RND_LANES[lane++ % RND_LANES.length];
        const x = Math.max(280, Math.min(VIEW_W - 34, MONSTER_POS.x + lx));
        fx.floatText(x, top + 18 + ly, formatNum(dmg), { color: '#ffffff', size: 12, rise: 14, life: 0.8 });
      }
    },
    hitMonster() {
      mon.hitT = now;
      const L = rnd_monsterLayout(mon.id);
      for (let i = 0; i < 4; i++) part(MONSTER_POS.x + (Math.random() - 0.5) * L.w * 0.6, L.y + L.h * (0.3 + Math.random() * 0.5),
        (Math.random() - 0.5) * 120, -40 - Math.random() * 60, pick(['#ffffff', '#fff59a']), 0.25, 2, 300);
    },
    kill(isBoss, gold) {
      const b = pix(mon.id), L = rnd_monsterLayout(mon.id), step = isBoss ? 2 : 1;
      for (let i = 0; i < b.px.length; i += step) {
        const p = b.px[i]; if (p.o && Math.random() < 0.6) continue;
        const px = L.x + p.x * RND_PX, py = L.y + p.y * RND_PX;
        const dx = px - MONSTER_POS.x, dy = py - (L.y + L.h / 2);
        const d = Math.hypot(dx, dy) || 1, v = 40 + Math.random() * (isBoss ? 160 : 110);
        part(px, py, dx / d * v, dy / d * v - 60, p.c, 0.5 + Math.random() * 0.5, 2, 260, 1);
      }
      fx.burst(MONSTER_POS.x, L.y + L.h / 2, ['#ffe84a', '#ffd23a', '#fff6c0'], isBoss ? 40 : 12, isBoss ? 160 : 90);
      // gold sits above the damage band and replaces the previous kill's gold
      if (gold != null) fx.floatText(MONSTER_POS.x, Math.max(30, Math.max(50, L.y) - 24), '+' + formatNum(gold) + 'G',
        { color: '#ffd23a', size: isBoss ? 16 : 12, pop: true, rise: 12, life: 1.0, slot: 'gold', z: 1 });
      if (isBoss) { fx.flash(0.8, '#fff6c0'); fx.shake(1.5); rings.push({ x: MONSTER_POS.x, y: L.y + L.h / 2, t0: now, dur: 0.6, r: 90, color: '#ffe84a' }); }
      mon.ref = undefined; // hide the corpse until the next spawn
    },
    success(lv = 1) {
      const tier = RND_TIER[SWORDS.indexOf(swordOf(lv))] || RND_TIER[0];
      const col = tier.aura || [tier.name, '#ffffff', '#ffe84a'];
      const big = lv >= 15;
      fx.burst(SWORD_POS.x, SWORD_POS.y, col, (16 + lv * 4) * (big ? 2.5 : 1), 70 + lv * 6 + (big ? 80 : 0));
      rings.push({ x: SWORD_POS.x, y: SWORD_POS.y, t0: now, dur: 0.45 + lv * 0.01, r: 40 + lv * 3, color: pick(col) });
      if (big) { fx.flash(1.2, '#ffffff'); fx.shake(0.8); rings.push({ x: SWORD_POS.x, y: SWORD_POS.y, t0: now + 0.08, dur: 0.8, r: 230, color: '#ffffff' }); }
      sword.flashT = now;
      fx.floatText(SWORD_POS.x, SWORD_POS.y - 52, `+${lv} 강화 성공!`, { color: big ? '#ffe84a' : '#8aff8a', size: big ? 16 : 13, pop: true, rise: 18, life: 1.2, slot: 'sword', z: 1 });
    },
    down(lv) {
      fx.burst(SWORD_POS.x, SWORD_POS.y + 20, ['#6a6a7a', '#4a4a5a', '#8a8a9a'], 14, 50);
      fx.shake(0.3);
      fx.floatText(SWORD_POS.x, SWORD_POS.y - 52, lv == null ? '강화 하락…' : `+${lv} 하락…`, { color: '#9ab0d0', size: 13, rise: 12, life: 1.1, slot: 'sword', z: 1 });
    },
    protect() {
      rings.push({ x: SWORD_POS.x, y: SWORD_POS.y, t0: now, dur: 0.6, r: 60, color: '#6ad8ff' });
      fx.burst(SWORD_POS.x, SWORD_POS.y, ['#ffffff', '#6ad8ff', '#2f6fe0'], 24, 90);
      fx.floatText(SWORD_POS.x, SWORD_POS.y - 52, '방지권이 검을 지켰다!', { color: '#6ad8ff', size: 12, pop: true, rise: 14, life: 1.3, slot: 'sword', z: 1 });
    },
    shatter(spriteId) {
      const id = spriteId || sword.id || 'sword0', b = pix(id), s = SPRITES[id];
      const ox = Math.round(SWORD_POS.x - s.w), oy = Math.round(SWORD_POS.y - s.h + Math.round(Math.sin(now * 2) * 3));
      for (const p of b.px) {
        if (p.o && Math.random() < 0.5) continue;
        const px = ox + p.x * RND_PX, py = oy + p.y * RND_PX;
        const dx = px - SWORD_POS.x, dy = py - SWORD_POS.y, d = Math.hypot(dx, dy) || 1;
        const v = 50 + Math.random() * 170;
        part(px, py, dx / d * v + (Math.random() - 0.5) * 40, dy / d * v - 90 - Math.random() * 60, p.c,
          0.9 + Math.random() * 0.8, 2, 420, 0.4);
      }
      fx.burst(SWORD_POS.x, SWORD_POS.y, ['#ffffff', '#ffd23a', '#ff7a1f'], 30, 140);
      fx.shake(2); fx.flash(0.9, '#ff3a3a');
      sword.hiddenUntil = now + 1.1;
      fx.floatText(SWORD_POS.x, SWORD_POS.y - 52, '파괴!', { color: '#ff4a4a', size: 20, pop: true, rise: 10, life: 1.4, slot: 'sword', z: 1 });
    },
  };

  function resize(maxW, maxH) {
    const box = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
    const aw = maxW || box.width || VIEW_W;
    const ah = maxH || (typeof window !== 'undefined' ? window.innerHeight * 0.62 : VIEW_H);
    const k = Math.max(1, Math.floor(Math.min(aw / VIEW_W, ah / VIEW_H)));
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    scale = Math.max(1, Math.round(k * dpr));
    canvas.width = VIEW_W * scale; canvas.height = VIEW_H * scale;
    if (canvas.style) {
      canvas.style.width = VIEW_W * k + 'px'; canvas.style.height = VIEW_H * k + 'px';
      canvas.style.imageRendering = 'pixelated';
    }
    if (ctx) ctx.imageSmoothingEnabled = false;
    return k;
  }

  function monsterHitTest(clientX, clientY) {
    const L = rnd_monsterLayout(mon.id), pad = 8;
    const box = { x: Math.min(L.x - pad, MONSTER_POS.x - 40), y: Math.min(L.y - pad, MONSTER_POS.y - 44) };
    box.w = Math.max(L.x + L.w + pad, MONSTER_POS.x + 40) - box.x;
    box.h = Math.max(L.y + L.h + pad, MONSTER_POS.y + 44) - box.y;
    return rnd_hit(canvas.getBoundingClientRect(), clientX, clientY, box);
  }

  // ---------------------------------------------------------------- drawing
  function drawFire(c, fx0, fy0) {
    const f = SPRITES.furnace, hole = f.hole;
    for (let j = hole.y; j < hole.y + hole.h; j++) for (let i = hole.x; i < hole.x + hole.w; i++) {
      if (f.rows[j][i] !== 'm') continue;
      const hr = (hole.y + hole.h - 1 - j) / hole.h;
      const cx = Math.abs(i - (hole.x + hole.w / 2)) / (hole.w / 2);
      const fh = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(now * 9 + i * 1.7)) * (0.5 + 0.5 * Math.sin(now * 5.3 + i * 0.6))
        + 0.12 * Math.sin(now * 14 + i * 3.1) - cx * 0.3;
      if (hr > fh) continue;
      const q = hr / Math.max(0.05, fh);
      c.fillStyle = q < 0.3 ? '#fff6c0' : q < 0.55 ? '#ffd23a' : q < 0.8 ? '#ff7a1f' : '#c8321c';
      c.fillRect(fx0 + i * RND_PX, fy0 + j * RND_PX, RND_PX, RND_PX);
    }
  }

  function drawSword(c, tierIdx) {
    const tier = RND_TIER[tierIdx] || RND_TIER[0];
    const { s, x, y } = swordDraw(), b = bake(sword.id);
    const W2 = s.w * RND_PX, H2 = s.h * RND_PX;
    if (now < sword.hiddenUntil) return;
    // rays behind (tiers 8-9)
    if (tier.rays) {
      const n = 10;
      for (let r = 0; r < n; r++) {
        const a = now * 0.4 + r * Math.PI * 2 / n;
        const col = tier.rays === 'rainbow' ? RND_RAINBOW[r % 6] : tier.rays;
        c.fillStyle = col;
        for (let d = 30; d < 76; d += 2) {
          c.globalAlpha = 0.32 * (1 - (d - 30) / 46) * (0.7 + 0.3 * Math.sin(now * 3 + r));
          const w = 1 + Math.floor(d / 22);
          for (let k = -w; k <= w; k += 1) {
            const px = SWORD_POS.x + Math.cos(a) * d - Math.sin(a) * k * 2, py = SWORD_POS.y + Math.sin(a) * d + Math.cos(a) * k * 2;
            c.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, 2, 2);
          }
        }
      }
      c.globalAlpha = 1;
    }
    // pulsing halo
    if (tier.glow) {
      const col = tier.glow === 'rainbow' ? RND_RAINBOW[Math.floor(now * 4) % 6] : tier.glow;
      const key = sword.id + col;
      const h = halos[key] || (halos[key] = rnd_halo(s, col));
      c.globalAlpha = 0.55 + 0.45 * Math.sin(now * 3.2);
      c.drawImage(h, x - 4 * RND_PX, y - 4 * RND_PX, h.width * RND_PX, h.height * RND_PX);
      c.globalAlpha = 1;
    }
    // pop-in scale after a new sword appears
    const pt = now - sword.popT;
    if (pt < 0.25) {
      const k = 1 + 0.25 * Math.sin(pt / 0.25 * Math.PI);
      c.drawImage(b.img, Math.round(SWORD_POS.x - W2 * k / 2), Math.round(SWORD_POS.y - H2 * k / 2), Math.round(W2 * k), Math.round(H2 * k));
    } else c.drawImage(b.img, x, y, W2, H2);
    // white flash right after enhancing
    const ft = now - sword.flashT;
    if (ft < 0.3) { c.globalAlpha = 1 - ft / 0.3; c.drawImage(b.white, x, y, W2, H2); c.globalAlpha = 1; }
    // glint sweeping from pommel to tip every few seconds
    if (tier.glint) {
      const period = tierIdx >= 7 ? 2.2 : 3.4, gt = (now % period) / 0.55;
      if (gt < 1) {
        const u0 = Math.floor(gt * (s.w + s.h));
        c.fillStyle = '#ffffff';
        for (let u = u0 - 1; u <= u0 + 1; u++) {
          c.globalAlpha = u === u0 ? 0.85 : 0.4;
          for (const [px, py] of b.along[u] || []) c.fillRect(x + px * RND_PX, y + py * RND_PX, RND_PX, RND_PX);
        }
        c.globalAlpha = 1;
      }
    }
    // twinkling sparkles on the blade
    if (tier.sparkle) {
      for (let k = 0; k < 3; k++) {
        const ph = now * 1.6 + k * 0.37, idx = Math.floor(ph), fr = ph - idx;
        const p = b.body[Math.floor(rnd_hash(idx * 7 + k * 101) * b.body.length)];
        const sx = x + p.x * RND_PX, sy = y + p.y * RND_PX, r = fr < 0.5 ? (fr < 0.25 ? 1 : 2) : (fr < 0.75 ? 1 : 0);
        if (!r) continue;
        c.fillStyle = tier.sparkle[k % tier.sparkle.length];
        c.fillRect(sx, sy - r * 2, 2, r * 4 + 2); c.fillRect(sx - r * 2, sy, r * 4 + 2, 2);
      }
    }
  }

  function emitAura(tierIdx, dt) {
    const tier = RND_TIER[tierIdx];
    if (!tier || !tier.aura || now < sword.hiddenUntil) return;
    const { x, y } = swordDraw(), b = pix(sword.id);
    auraAcc += dt * (8 + tierIdx * 3);
    while (auraAcc >= 1) {
      auraAcc -= 1;
      const p = b.body[Math.floor(Math.random() * b.body.length)];
      const px = x + p.x * RND_PX, py = y + p.y * RND_PX;
      if (tier.snow) part(px + (Math.random() - 0.5) * 30, py - 10, (Math.random() - 0.5) * 10, 14 + Math.random() * 16, pick(tier.aura), 1.2, 2, 0, 0);
      else if (tier.rise) part(px, py, (Math.random() - 0.5) * 16, -25 - Math.random() * 35, pick(tier.aura), 0.6 + Math.random() * 0.5, 2, -10, 0);
      else part(px + (Math.random() - 0.5) * 8, py + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, pick(tier.aura), 0.5 + Math.random() * 0.4, 2, 0, 1);
    }
    if (tier.bolts && now >= nextBolt) {
      nextBolt = now + 0.35 + Math.random() * 0.7;
      const p = b.body[Math.floor(Math.random() * b.body.length)];
      let bx = x + p.x * RND_PX, by = y + p.y * RND_PX;
      const pts = [[bx, by]], a = Math.random() * Math.PI * 2;
      for (let k = 0; k < 5; k++) { bx += Math.cos(a) * 7 + (Math.random() - 0.5) * 10; by += Math.sin(a) * 7 + (Math.random() - 0.5) * 10; pts.push([bx, by]); }
      bolts.push({ pts, t0: now, dur: 0.14 });
    }
  }

  function drawMonster(c, state) {
    const m = state.monster;
    if (!m) return null;
    const id = monsterSpriteId(state.stage, m.isBoss);
    if (m !== mon.ref) { // a new monster spawned
      if (mon.ref !== m) { mon.spawnT = now; mon.lag = m.hp / m.maxHp; }
      mon.ref = m; mon.id = id;
    }
    mon.id = id;
    const b = bake(id), L = rnd_monsterLayout(id);
    const breathe = Math.sin(now * (m.isBoss ? 2 : 2.8));
    let sy = 1 + 0.06 * breathe, sx = 1 - 0.03 * breathe;
    const st = now - mon.spawnT;
    if (st < 0.3) { const k = st / 0.3; sy *= 0.4 + 0.6 * k + Math.sin(k * Math.PI) * 0.2; sx *= 1.3 - 0.3 * k; }
    const hitting = now - mon.hitT < 0.1;
    const jx = hitting ? Math.round((Math.random() - 0.5) * 6) : 0, jy = hitting ? Math.round((Math.random() - 0.5) * 4) : 0;
    const hover = L.fly ? Math.round(Math.sin(now * 3.4) * 4) : 0;
    const dw = Math.round(L.w * sx), dh = Math.round(L.h * sy);
    const dx = Math.round(MONSTER_POS.x - dw / 2) + jx, dyy = RND_GROUND - L.fly - dh + hover + jy;
    // shadow
    c.fillStyle = 'rgba(0,0,0,0.35)';
    const shw = Math.round(L.w * 0.7 / 2) * 2 - (L.fly ? 8 + hover * 2 : 0);
    c.fillRect(Math.round(MONSTER_POS.x - shw / 2), RND_GROUND - 2, shw, 4);
    c.fillRect(Math.round(MONSTER_POS.x - shw / 2) + 4, RND_GROUND - 4, shw - 8, 2);
    // boss aura
    if (m.isBoss) {
      const key = id + 'boss', h = halos[key] || (halos[key] = rnd_halo(SPRITES[id], '#ff2a4a'));
      c.globalAlpha = 0.35 + 0.3 * Math.sin(now * 4);
      c.drawImage(h, dx - 4 * RND_PX * sx, dyy - 4 * RND_PX * sy, h.width * RND_PX * sx, h.height * RND_PX * sy);
      c.globalAlpha = 1;
    }
    c.drawImage(hitting ? b.white : b.img, dx, dyy, dw, dh);
    return { x: dx, y: dyy, w: dw, h: dh, m, id };
  }

  function drawHud(c, state, box) {
    const t = RND_TIER[SWORDS.indexOf(swordOf(state.lv))] || RND_TIER[0];
    const sw = swordOf(state.lv);
    let nameCol = t.name;
    if (t.glow === 'rainbow') nameCol = RND_RAINBOW[Math.floor(now * 6) % 6];
    rnd_text(c, `+${state.lv} ${sw.name}`, 120, 16, nameCol, 14);
    // stage label + boss timer
    const kills = Math.min(state.kills, KILLS_PER_STAGE);
    rnd_text(c, `스테이지 ${state.stage} (${kills}/${KILLS_PER_STAGE})`, 360, 16, '#ffffff', 12);
    if (state.cleared) {
      rnd_text(c, '모든 스테이지 정복!', 360, 130, '#ffe84a', 16);
      return;
    }
    const m = state.monster;
    if (m && m.isBoss) {
      const frac = Math.max(0, m.timer) / BOSS_TIME, low = m.timer < 5;
      const blink = low && Math.floor(now * 6) % 2;
      rnd_bar(c, 300, 30, 120, 4, frac, blink ? ['#ffffff', '#ffffff'] : low ? ['#ff3a3a', '#ff8a8a'] : ['#ff9a1f', '#ffd23a'], '#2a1a1a');
      rnd_text(c, `${Math.max(0, m.timer).toFixed(1)}초`, 428, 32, low ? '#ff6a6a' : '#ffd23a', 10, 'left');
    }
    if (box) {
      const bw = m.isBoss ? 140 : 80, frac = Math.max(0, m.hp) / m.maxHp;
      rnd_bar(c, MONSTER_POS.x - bw / 2, RND_GROUND + 10, bw, 6, frac, m.isBoss ? ['#d81e3a', '#ff6a7a', '#8a0e22'] : ['#c8321c', '#ff7a4a', '#7a1a10'], '#1e0e10', mon.lag, '#ffe8c0');
      const z = MONSTERS[monsterZone(state.stage) - 1];
      rnd_text(c, `${m.isBoss ? z.boss.name : z.mob.name}  ${formatNum(Math.max(0, m.hp))}`, MONSTER_POS.x, RND_GROUND + 26,
        m.isBoss ? '#ff8a9a' : '#e8e0f0', 10);
      if (m.isBoss) rnd_text(c, 'BOSS', 300, 46, '#ff4a5a', 11, 'left');
    }
  }

  function step(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.g > 200 && p.y > RND_GROUND + 18) { p.y = RND_GROUND + 18; p.vy *= -0.3; p.vx *= 0.6; }
    }
    for (let i = texts.length - 1; i >= 0; i--) if (now - texts[i].t0 > texts[i].life) texts.splice(i, 1);
    for (let i = rings.length - 1; i >= 0; i--) if (now - rings[i].t0 > rings[i].dur) rings.splice(i, 1);
    for (let i = bolts.length - 1; i >= 0; i--) if (now - bolts[i].t0 > bolts[i].dur) bolts.splice(i, 1);
    if (parts.length > 2500) parts.splice(0, parts.length - 2500);
  }

  function ambient(z, dt) {
    const kind = RND_ZONES[z - 1].amb;
    ambAcc += dt * (kind === 'fog' ? 3 : 6);
    while (ambAcc >= 1) {
      ambAcc -= 1;
      const x = 244 + Math.random() * 232;
      if (kind === 'firefly') part(x, 120 + Math.random() * 80, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 10, pick(['#d8ff6a', '#a8ff4a']), 2 + Math.random() * 2, 2, 0, 0);
      else if (kind === 'drip') part(x, 6 + Math.random() * 30, 0, 20, '#6a8ad0', 2.2, 2, 90, 0);
      else if (kind === 'fog') part(240 - 10, 150 + Math.random() * 60, 14 + Math.random() * 10, 0, 'rgba(200,210,230,0.18)', 9, 6, 0, 0);
      else if (kind === 'ember') part(x, RND_GROUND + Math.random() * 40, (Math.random() - 0.5) * 14, -20 - Math.random() * 30, pick(['#ff7a1f', '#ffd23a', '#c8321c']), 2 + Math.random() * 2, 2, -4, 0);
      else part(x, RND_GROUND + Math.random() * 30, (Math.random() - 0.5) * 20, -14 - Math.random() * 20, pick(['#b46aff', '#7a2a6a', '#ff4a8a']), 2.5 + Math.random() * 2, 2, -2, 0);
    }
    // forge embers rising out of the furnace
    emberAcc += dt * 5;
    while (emberAcc >= 1) {
      emberAcc -= 1;
      part(36 + Math.random() * 30, 140 + Math.random() * 30, (Math.random() - 0.3) * 14, -20 - Math.random() * 30, pick(['#ffd23a', '#ff7a1f', '#ff5a1a']), 1.4 + Math.random(), 2, -6, 0);
    }
  }

  function draw(state, t) {
    if (!ctx) {
      if (!canvas.getContext) return;
      ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (!canvas.width || canvas.width === 300) resize();
    }
    const dt = lastT == null ? 0 : Math.max(0, Math.min(0.1, t - lastT));
    lastT = t; now = t;
    const c = ctx;
    const tierIdx = Math.max(0, SWORDS.indexOf(swordOf(state.lv)));
    const sid = SWORDS[tierIdx].spriteId;
    if (sid !== sword.id) { if (sword.id) sword.popT = Math.max(now, sword.hiddenUntil); sword.id = sid; }
    if (sword.hiddenUntil > now) sword.popT = sword.hiddenUntil;
    const z = monsterZone(state.stage);

    step(dt); emitAura(tierIdx, dt); ambient(z, dt);
    if (state.monster) mon.lag += (state.monster.hp / state.monster.maxHp - mon.lag) * Math.min(1, dt * 4);
    if (state.monster && mon.lag < state.monster.hp / state.monster.maxHp) mon.lag = state.monster.hp / state.monster.maxHp;

    // shake offset (whole internal pixels)
    let ox = 0, oy = 0;
    const sp = now - sh.t0;
    if (sp < sh.dur) { const a = sh.amp * (1 - sp / sh.dur); ox = Math.round((Math.random() - 0.5) * 2 * a); oy = Math.round((Math.random() - 0.5) * 2 * a); }
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = RND_OUT; c.fillRect(0, 0, VIEW_W, VIEW_H);
    c.setTransform(scale, 0, 0, scale, ox * scale, oy * scale);

    // backgrounds
    if (!forgeBg) { forgeBg = rnd_forgeBg(bake); glows = [rnd_glow(70, '#3a1606'), rnd_glow(78, '#3a1606'), rnd_glow(86, '#3a1606'), rnd_glow(60, '#241010')]; }
    const zb = zoneBgs[z] || (zoneBgs[z] = rnd_zoneBg(z));
    c.drawImage(forgeBg, 0, 0);
    c.drawImage(zb, 240, 0);

    // forge fire + flickering light
    const fs = SPRITES.furnace, fx0 = -6, fy0 = RND_GROUND - fs.h * RND_PX + 4;
    drawFire(c, fx0, fy0);
    c.globalCompositeOperation = 'lighter';
    const fi = Math.floor(now * 7 + Math.sin(now * 13) * 2) % 3;
    const g = glows[(fi + 3) % 3];
    c.globalAlpha = 0.8 + 0.2 * Math.sin(now * 17);
    c.drawImage(g, 42 - g.width / 2, 176 - g.height / 2);
    c.globalAlpha = 0.5 + 0.15 * Math.sin(now * 11 + 1);
    c.drawImage(glows[3], SWORD_POS.x - 60, RND_GROUND - 70);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';

    // anvil
    const an = SPRITES.anvil;
    c.drawImage(bake('anvil').img, SWORD_POS.x - an.w, RND_GROUND - an.h * RND_PX, an.w * RND_PX, an.h * RND_PX);
    drawSword(c, tierIdx);

    // divider pillar
    c.fillStyle = RND_OUT; c.fillRect(236, 0, 8, VIEW_H);
    c.fillStyle = '#3e3440'; c.fillRect(238, 0, 2, VIEW_H);
    c.fillStyle = '#2a2230'; c.fillRect(240, 0, 2, VIEW_H);

    // hunting ground
    c.save(); c.beginPath(); c.rect(244, 0, 236, VIEW_H); c.clip();
    if (state.monster && state.monster.isBoss) {
      c.fillStyle = '#ff1a3a';
      const a = 0.08 + 0.06 * Math.sin(now * 4);
      for (let i = 0; i < 6; i++) { c.globalAlpha = a * (1 - i / 6); c.fillRect(244, i * 2, 236, 2); c.fillRect(244, VIEW_H - 2 - i * 2, 236, 2); c.fillRect(244 + i * 2, 0, 2, VIEW_H); c.fillRect(478 - i * 2, 0, 2, VIEW_H); }
      c.globalAlpha = 1;
    }
    const box = state.cleared ? null : drawMonster(c, state);
    c.restore();

    // rings
    for (const r of rings) {
      const k = (now - r.t0) / r.dur; if (k < 0) continue;
      const rad = r.r * Math.sqrt(k), n = Math.max(12, Math.floor(rad * 0.8));
      c.fillStyle = r.color; c.globalAlpha = 1 - k;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; c.fillRect(Math.round((r.x + Math.cos(a) * rad) / 2) * 2, Math.round((r.y + Math.sin(a) * rad) / 2) * 2, 2, 2); }
      c.globalAlpha = 1;
    }
    // bolts
    for (const bo of bolts) {
      c.fillStyle = (now - bo.t0) < bo.dur / 2 ? '#ffffff' : '#fff59a';
      for (let i = 1; i < bo.pts.length; i++) {
        const [x0, y0] = bo.pts[i - 1], [x1, y1] = bo.pts[i], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
        for (let k = 0; k <= n; k++) c.fillRect(Math.round((x0 + (x1 - x0) * k / n) / 2) * 2, Math.round((y0 + (y1 - y0) * k / n) / 2) * 2, 2, 2);
      }
    }
    // particles
    for (const p of parts) {
      c.globalAlpha = Math.min(1, p.life / p.max * 2.5);
      c.fillStyle = p.color;
      c.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    c.globalAlpha = 1;

    drawHud(c, state, box);

    // floating texts
    const order = texts.length > 1 ? texts.slice().sort((a, b) => a.z - b.z) : texts; // stable: newer on top within a layer
    for (const tx of order) {
      const k = Math.max(0, (now - tx.t0) / tx.life);
      const y = Math.round(tx.y - tx.rise * (1 - Math.pow(1 - k, 2)));
      const size = tx.pop ? Math.round(tx.size * (k < 0.12 ? 1 + 0.6 * (1 - k / 0.12) : 1)) : tx.size;
      c.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      rnd_text(c, tx.text, Math.round(tx.x), y, tx.color, size);
    }
    c.globalAlpha = 1;

    // flash overlay (no shake offset)
    c.setTransform(scale, 0, 0, scale, 0, 0);
    const fk = (now - fl.t0) / fl.dur;
    if (fk >= 0 && fk < 1 && fl.a > 0) { c.globalAlpha = fl.a * (1 - fk); c.fillStyle = fl.color; c.fillRect(0, 0, VIEW_W, VIEW_H); c.globalAlpha = 1; }
  }

  return { draw, fx, monsterHitTest, resize };
}
