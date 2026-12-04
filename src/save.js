import { newState } from './logic.js';
import { stageCap, rbNew, REBIRTH_SHOP_IDS, REBIRTH_MAX_STAGE, MODE_IDS, maxLvOf, invMax, RB_VAULT_MAX } from './mode.js';
import { STAGES, MAX_LV, swordAtk, CODEX_MILESTONES, CODEX_MILESTONE_PROTECT, PITY, KILLS_PER_STAGE, weaponById, GOLD_SHOP, goldShopMaxLv, RARITIES } from './balance.js';

// One save per mode: the speedrun keeps the original key (old saves continue there).
export const SAVE_KEY = 'swordforge.v2';
export const REBIRTH_SAVE_KEY = 'swordforge.rebirth.v1';
export const MODE_KEY = 'swordforge.mode'; // the last mode played ('speedrun' | 'rebirth')
export function saveKeyFor(mode) { return mode === 'rebirth' ? REBIRTH_SAVE_KEY : SAVE_KEY; }
const SAVE_GS_HAND_MAX = 1000;

// Pre-content2 attack curve (1000 x 2.2^lv), kept only for migrating old saves.
const svLegacyAtk = (lv) => Math.round(1000 * Math.pow(2.2, lv));
// Smallest level whose new attack is >= the old attack of `lv` (clamped 0..MAX_LV).
function svMigrateLv(lv) {
  const a = svLegacyAtk(lv);
  let n = 0;
  while (n < MAX_LV && swordAtk(n) < a) n++;
  return n;
}

export function serialize(state) { return JSON.stringify(state); }

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function merge(def, src) {
  if (!isObj(src)) return def;
  for (const k of Object.keys(def)) {
    if (k in src && isNum(src[k])) def[k] = src[k];
  }
  return def;
}

// mode: which game the save belongs to (the key it was read from); the state gets that mode.
export function deserialize(str, mode = 'speedrun') {
  const out = newState(mode === 'rebirth' ? 'rebirth' : 'speedrun');
  let d;
  try { d = JSON.parse(str); } catch { return out; }
  if (!isObj(d) || d.version !== 2) return out; // v1 saves start a new game
  for (const k of Object.keys(out)) {
    if (k === 'version' || k === 'mode' || k === 'rb' || !(k in d)) continue;
    const v = d[k], def = out[k];
    if (k === 'monster') {
      if (v === null) out.monster = null;
      else if (isObj(v) && isNum(v.hp) && isNum(v.maxHp) && typeof v.isBoss === 'boolean' && isNum(v.timer)) {
        out.monster = { hp: v.hp, maxHp: v.maxHp, isBoss: v.isBoss, timer: v.timer };
      }
    } else if (k === 'inv' || k === 'equip' || k === 'codex') {
      continue; // handled below
    } else if (typeof def === 'number') {
      if (isNum(v)) out[k] = v;
    } else if (typeof def === 'boolean') {
      if (typeof v === 'boolean') out[k] = v;
    } else if (isObj(def)) {
      out[k] = merge(def, v);
    }
  }
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(v)));
  out.stage = clampInt(out.stage, 1, stageCap(out));
  out.maxStage = clampInt(out.maxStage, 1, stageCap(out));
  out.tickets = clampInt(out.tickets, 0, Number.MAX_SAFE_INTEGER);
  out.pity = clampInt(out.pity, 0, PITY - 1);
  out.ticketsBought = clampInt(out.ticketsBought, 0, Number.MAX_SAFE_INTEGER); // missing in older saves: 0
  out.kills = clampInt(out.kills, 0, KILLS_PER_STAGE);
  if (!(out.maxStage >= out.stage)) out.maxStage = out.stage; // saves from before stage select
  // The rebirth record first: its 보관함 확장 sets how many items the inventory keeps.
  if (out.mode === 'rebirth') out.rb = svRebirth(d.rb, out.maxStage);
  // Inventory: keep at most invMax (20, + 보관함 확장 in the rebirth mode) well-formed items of known weapons with unique
  // integer uids >= 1, clamp lv, keep equip only if it exists, repair nextUid.
  if (Array.isArray(d.inv)) {
    const uids = new Set();
    for (const it of d.inv) {
      if (out.inv.length >= invMax(out)) break;
      if (!isObj(it) || it.uid < 1 || !Number.isInteger(it.uid) || uids.has(it.uid) || !weaponById(it.id) || !isNum(it.lv)) continue;
      uids.add(it.uid);
      out.inv.push({ uid: it.uid, id: it.id, lv: clampInt(it.lv, 0, maxLvOf(out)) }); // rebirth: past +30
    }
  }
  out.equip = out.inv.some((it) => it.uid === d.equip) ? d.equip : null; // null stays null (no auto-equip)
  out.nextUid = Math.max(clampInt(out.nextUid, 1, Number.MAX_SAFE_INTEGER), ...out.inv.map((it) => it.uid + 1));
  out.bestLv = clampInt(out.bestLv, 0, maxLvOf(out));
  // Saves without a codex predate the content update's attack curve: remap levels so the
  // attack power is kept (otherwise old +20 would be 3x weaker, +25 12x).
  const preCodex = !isObj(d.codex);
  if (preCodex) {
    for (const it of out.inv) it.lv = svMigrateLv(it.lv);
    out.bestLv = svMigrateLv(out.bestLv);
  }
  // 도감: known weapon ids with { found: true, best: 0..MAX_LV }; anything else is dropped.
  // Saves from before the codex (no codex object) start from the inventory, with no
  // retroactive rewards (the attack bonus follows from the codex itself).
  if (isObj(d.codex)) {
    for (const id of Object.keys(d.codex)) {
      const e = d.codex[id];
      if (!weaponById(id) || !isObj(e) || e.found !== true) continue;
      out.codex[id] = { found: true, best: isNum(e.best) ? clampInt(e.best, 0, maxLvOf(out)) : 0 };
    }
  } else {
    for (const it of out.inv) {
      const e = out.codex[it.id];
      if (!e) out.codex[it.id] = { found: true, best: it.lv };
      else if (e.best < it.lv) e.best = it.lv;
    }
    // Milestone 방지권 (+10/+20/+30) are paid once for the migrated best levels.
    for (const id in out.codex) for (const m of CODEX_MILESTONES) if (out.codex[id].best >= m) out.protect += CODEX_MILESTONE_PROTECT;
  }
  // Weapon the run was cleared with: a known weapon id and a level, else null.
  const cw = d.clearWeapon;
  out.clearWeapon = isObj(cw) && weaponById(cw.id) && isNum(cw.lv) ? { id: cw.id, lv: preCodex ? svMigrateLv(clampInt(cw.lv, 0, MAX_LV)) : clampInt(cw.lv, 0, MAX_LV) }
    : isObj(cw) && cw.id === 'fist' ? { id: 'fist', lv: 0 } : null; // 'fist': cleared bare-handed
  out.stats.protects = clampInt(out.stats.protects, 0, Number.MAX_SAFE_INTEGER);
  out.protect = clampInt(out.protect, 0, Number.MAX_SAFE_INTEGER);
  // Best rarity ever pulled (rank -1..6). Older saves without the field start from the inventory.
  if (isObj(d.stats) && isNum(d.stats.bestRarity)) out.stats.bestRarity = clampInt(out.stats.bestRarity, -1, RARITIES.length - 1);
  else out.stats.bestRarity = Math.max(-1, ...out.inv.map((it) => RARITIES.findIndex((r) => r.id === weaponById(it.id).rarity)));
  // Gold shop levels: integers >= 0, at most the item's max (hand has none: SAVE_GS_HAND_MAX).
  for (const it of GOLD_SHOP) {
    const v = out.goldShop[it.id];
    out.goldShop[it.id] = isNum(v) && v > 0 ? clampInt(v, 0, Math.min(goldShopMaxLv(it.id), SAVE_GS_HAND_MAX)) : 0;
  }
  return out;
}

// The rebirth record (state.rb, see rbNew) from a save: counts are integers >= 0, shop levels
// of known items only, booleans as booleans; bestStage at least the life's maxStage.
function svRebirth(v, maxStage) {
  const rb = rbNew();
  if (!isObj(v)) { rb.bestStage = maxStage; return rb; }
  const int = (x, hi = Number.MAX_SAFE_INTEGER) => (isNum(x) && x > 0 ? Math.min(hi, Math.floor(x)) : 0);
  rb.count = int(v.count);
  rb.stones = isNum(v.stones) && v.stones > 0 ? Math.min(Number.MAX_VALUE, Math.floor(v.stones)) : 0;
  rb.bestStage = Math.max(maxStage, Math.min(REBIRTH_MAX_STAGE, int(v.bestStage) || 1));
  // Items missing from older saves (급소 간파, 치명 일격, 보관함 확장) start at 0.
  if (isObj(v.shop)) for (const id of REBIRTH_SHOP_IDS) rb.shop[id] = int(v.shop[id], id === 'vault' ? RB_VAULT_MAX : 100000);
  rb.demonRun = v.demonRun === true;
  rb.demonPaid = v.demonPaid === true;
  rb.totalTime = isNum(v.totalTime) && v.totalTime > 0 ? v.totalTime : 0;
  rb.stonesEarned = isNum(v.stonesEarned) && v.stonesEarned > 0 ? Math.floor(v.stonesEarned) : 0;
  rb.lastStones = int(v.lastStones);
  rb.lastStage = int(v.lastStage, REBIRTH_MAX_STAGE);
  rb.rankStage = int(v.rankStage, REBIRTH_MAX_STAGE);
  rb.rankRebirths = int(v.rankRebirths);
  return rb;
}

// Writes the state under its own mode's key (a rebirth state never touches the speedrun save).
export function saveToStorage(state) {
  try { globalThis.localStorage.setItem(saveKeyFor(state && state.mode), serialize(state)); return true; }
  catch { return false; }
}

export function loadFromStorage(mode = 'speedrun') {
  const m = mode === 'rebirth' ? 'rebirth' : 'speedrun';
  try {
    const raw = globalThis.localStorage.getItem(saveKeyFor(m));
    return raw == null ? newState(m) : deserialize(raw, m);
  } catch { return newState(m); }
}

// The last mode played, or null on the very first visit (the mode-select screen shows then).
export function loadMode() {
  try { const m = globalThis.localStorage.getItem(MODE_KEY); return MODE_IDS.includes(m) ? m : null; }
  catch { return null; }
}
export function saveMode(mode) {
  try { globalThis.localStorage.setItem(MODE_KEY, mode === 'rebirth' ? 'rebirth' : 'speedrun'); return true; }
  catch { return false; }
}
// Removes one mode's save (처음부터 다시); the other mode's save is untouched.
export function clearSave(mode) {
  try { globalThis.localStorage.removeItem(saveKeyFor(mode)); return true; } catch { return false; }
}
