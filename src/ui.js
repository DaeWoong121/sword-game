// UI helpers shared by the screen (main.js): pure rules for the inventory and
// gacha panels (tested in node) plus small DOM-only helpers (pixel icons).
// Top-level names are prefixed ui because the build concatenates every module.
import { RARITIES, TRAIT_LABELS, weaponById } from './balance.js';
import { gachaTimeline } from './render.js';
import { SPRITES } from './sprites.js';

const UI_RARITY_IDX = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));
export function uiRarityOf(id) { const w = weaponById(id); return RARITIES[UI_RARITY_IDX[w ? w.rarity : 'common']]; }
export function uiRankOf(id) { const w = weaponById(id); return w ? UI_RARITY_IDX[w.rarity] : 0; }

// Inventory order: 'rarity' (rarity, then level) or 'lv' (level, then rarity). Stable by uid.
export function uiSortInv(inv, mode) {
  return inv.slice().sort((a, b) => mode === 'lv'
    ? b.lv - a.lv || uiRankOf(b.id) - uiRankOf(a.id) || a.uid - b.uid
    : uiRankOf(b.id) - uiRankOf(a.id) || b.lv - a.lv || a.uid - b.uid);
}

// Batch sell: 커먼 / 언커먼 at +0 ~ +UI_BATCH_MAX_LV that are not equipped.
export const UI_BATCH_RARITIES = ['common', 'uncommon'];
export const UI_BATCH_MAX_LV = 4;
export function uiBatchList(state) {
  return state.inv.filter((it) => it.uid !== state.equip && it.lv <= UI_BATCH_MAX_LV
    && UI_BATCH_RARITIES.includes((weaponById(it.id) || {}).rarity));
}

// Subject particle after "+N" read aloud (일, 이, 삼 ... 십): 이 or 가.
export function uiJosa(n) {
  n = Math.abs(Math.floor(n || 0));
  if (n === 0) return '이'; // 영
  const d = n % 10;
  if (d === 0) return '이'; // 십 / 이십 ...
  return [2, 4, 5, 9].includes(d) ? '가' : '이';
}

export function uiTraitLines(id) {
  const w = weaponById(id);
  return w ? w.traits.map((t) => ({ type: t.type, text: TRAIT_LABELS[t.type](t.value) })) : [];
}
// One-letter trait marks for the inventory cells.
export const UI_TRAIT_MARK = {
  power: ['공', '#ff8a5a'], crit: ['치', '#ffe84a'], gold: ['금', '#ffd23a'], rapid: ['속', '#6ad8ff'],
  safe: ['안', '#7cf08a'], boss: ['보', '#ff5a7a'], luck: ['운', '#8affd8'], shard: ['편', '#c08aff'],
};

// Probability as text: 0.5225 -> '52.25%', 0.012 -> '1.2%'.
// Two decimals; rates under 0.01% keep two significant digits (0.003%).
export function uiRatePct(rate) {
  const pct = rate * 100;
  return String(pct > 0 && pct < 0.01 ? Number(pct.toPrecision(2)) : Math.round(rate * 10000) / 100) + '%';
}

// Real-time schedule (s) of a gacha opening for the sounds, from the renderer's
// timeline: freezes (hit-stops) delay everything after them.
export function uiRevealSchedule(results) {
  const tl = gachaTimeline(results);
  const real = (at) => at + tl.freezes.reduce((s, f, j) => s + (f <= at ? tl.freezeDur[j] : 0), 0);
  const freezes = tl.freezes.map((at, j) => ({ at: real(at) - tl.freezeDur[j], dur: tl.freezeDur[j], rank: tl.freezeRank[j] }));
  const reveals = tl.n > 1 ? tl.reveals.map((at, i) => ({ at: real(at), rank: tl.ranks[i], i })) : [{ at: real(tl.open), rank: tl.ranks[0], i: 0 }];
  return { land: 0.25, open: tl.n > 1 ? tl.open : real(tl.open), freezes, reveals, end: tl.realEnd };
}

// ---- DOM helpers (browser only)
const UI_ICON_URLS = new Map();
// Weapon sprite as a 1x PNG data URL (crisp with image-rendering: pixelated).
export function uiSpriteURL(spriteId) {
  let u = UI_ICON_URLS.get(spriteId);
  if (u) return u;
  const s = SPRITES[spriteId] || SPRITES.fist;
  const c = document.createElement('canvas');
  c.width = s.w; c.height = s.h;
  const x = c.getContext('2d');
  s.rows.forEach((row, y) => { for (let i = 0; i < s.w; i++) { const ch = row[i]; if (ch !== '.') { x.fillStyle = s.pal[ch]; x.fillRect(i, y, 1, 1); } } });
  u = c.toDataURL();
  UI_ICON_URLS.set(spriteId, u);
  return u;
}
export function uiSpriteSize(spriteId) { const s = SPRITES[spriteId] || SPRITES.fist; return [s.w, s.h]; }
