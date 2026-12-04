// UI helpers shared by the screen (main.js): pure rules for the inventory and
// gacha panels (tested in node) plus small DOM-only helpers (pixel icons).
// Top-level names are prefixed ui because the build concatenates every module.
import { RARITIES, TRAIT_LABELS, weaponById, CODEX_ORDER, CODEX_MILESTONES, CODEX_SET, CODEX_FIND_ATK } from './balance.js';
import { codexProgress, codexBonus } from './logic.js';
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

// Short trait text for the 도감 cards: '공속 +60%', '파괴 −4%p'.
const UI_TRAIT_SHORT = { power: '공격', crit: '치명', gold: '골드', rapid: '공속', safe: '파괴', boss: '보스', luck: '성공', shard: '파편' };
export function uiTraitShort(t) {
  const v = Math.round(t.value * 1000) / 10;
  return `${UI_TRAIT_SHORT[t.type]} ${t.type === 'safe' ? '−' : '+'}${v}%${t.type === 'crit' || t.type === 'safe' || t.type === 'luck' ? 'p' : ''}`;
}

// 도감 screen model: per rarity (common first) its 6 weapons, found or not, and the set bonus.
// { found, total, atk (fraction), sets: n complete, next: weapons missing in the closest
//   incomplete set (null if all done), groups: [{ rarity, found, total, complete, set: {atk, protect},
//   items: [{ id, name, spriteId, found, best, pips: [bool x3] }] }] }
export function uiCodexModel(state) {
  const p = codexProgress(state), c = state.codex || {};
  const groups = RARITIES.map((r) => {
    const b = p.byRarity[r.id];
    const items = CODEX_ORDER.filter((id) => weaponById(id).rarity === r.id).map((id) => {
      const w = weaponById(id), e = c[id], found = !!(e && e.found);
      const best = found ? e.best || 0 : 0;
      return { id, name: w.name, spriteId: w.spriteId, found, best, pips: CODEX_MILESTONES.map((m) => found && best >= m) };
    });
    return { rarity: r, found: b.found, total: b.total, complete: b.complete, set: CODEX_SET[r.id], items };
  });
  const open = groups.filter((g) => !g.complete).map((g) => g.total - g.found);
  return { found: p.found, total: p.total, atk: codexBonus(state).atk, findAtk: CODEX_FIND_ATK,
    sets: groups.filter((g) => g.complete).length, next: open.length ? Math.min(...open) : null, groups };
}
// Percent text of a fraction: 0.34 -> '34%', 0.015 -> '1.5%'.
export function uiPct(x) { return `${Math.round(x * 1000) / 10}%`; }

// Celebration lines for 도감 events (see codexRecord), merged: several discoveries in one pull
// make one line. [{ text, sub, kind: 'new' | 'set' | 'milestone' }]
export function uiCodexLines(events) {
  const out = [], news = (events || []).filter((e) => e.type === 'codexNew');
  if (news.length) {
    const atk = news.reduce((a, e) => a + e.atk, 0);
    out.push({ kind: 'new', text: news.length > 1 ? `도감 등록 ×${news.length}!` : '도감 등록!', sub: `공격력 +${uiPct(atk)}` });
  }
  for (const e of events || []) {
    if (e.type === 'codexSet') {
      const R = RARITIES.find((r) => r.id === e.rarity);
      out.push({ kind: 'set', text: `${R.name} 세트 완성!`, sub: `공격력 +${uiPct(e.atk)} · 방지권 +${e.protect}`, color: R.color });
    } else if (e.type === 'codexMilestone') {
      out.push({ kind: 'milestone', text: `+${e.lv} 달성 보상`, sub: `방지권 +${e.protect}`, name: (weaponById(e.id) || {}).name });
    }
  }
  return out;
}

// Probability as text: 0.5225 -> '52.25%', 0.012 -> '1.2%'.
// Two decimals; rates under 0.01% keep two significant digits (0.003%).
export function uiRatePct(rate) {
  const pct = rate * 100;
  return String(pct > 0 ? Number(pct.toPrecision(5)) : 0) + '%'; // exact up to 5 digits: 62.065%, 0.035%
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
// Dark silhouette of a sprite (undiscovered 도감 entries).
export function uiSilhouetteURL(spriteId) {
  const key = '#sil:' + spriteId;
  let u = UI_ICON_URLS.get(key);
  if (u) return u;
  const s = SPRITES[spriteId] || SPRITES.fist;
  const c = document.createElement('canvas');
  c.width = s.w; c.height = s.h;
  const x = c.getContext('2d');
  s.rows.forEach((row, y) => { for (let i = 0; i < s.w; i++) { const ch = row[i]; if (ch !== '.') { x.fillStyle = ch === 'o' ? '#0a070c' : '#2c2432'; x.fillRect(i, y, 1, 1); } } });
  u = c.toDataURL();
  UI_ICON_URLS.set(key, u);
  return u;
}
export function uiSpriteSize(spriteId) { const s = SPRITES[spriteId] || SPRITES.fist; return [s.w, s.h]; }

// ---- anti-autoclicker: at most UI_CLICK_MAX attack clicks count in any UI_CLICK_WINDOW_MS.
// times: the accepted clicks' timestamps (ms, oldest first; the caller keeps the array).
// Returns true and records the click if it counts, false if it must be ignored (no damage,
// no gold, no sound). Ignored clicks are not recorded, so holding a fast clicker still
// lands exactly UI_CLICK_MAX hits per second.
export const UI_CLICK_MAX = 18, UI_CLICK_WINDOW_MS = 1000;
export function uiClickGate(times, now, max = UI_CLICK_MAX, windowMs = UI_CLICK_WINDOW_MS) {
  if (!Number.isFinite(now)) return false;
  while (times.length && !(now - times[0] < windowMs)) times.shift();
  if (times.length >= max) return false;
  times.push(now);
  return true;
}
// "클릭이 너무 빨라요" at most once per UI_CLICK_HINT_MS.
export const UI_CLICK_HINT_MS = 4000;
export function uiClickHintDue(lastAt, now, every = UI_CLICK_HINT_MS) { return !(now - lastAt < every); }
