import { newState } from './logic.js';
import { STAGES, MAX_LV } from './balance.js';

export const SAVE_KEY = 'swordforge.v1';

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

export function deserialize(str) {
  const out = newState();
  let d;
  try { d = JSON.parse(str); } catch { return out; }
  if (!isObj(d) || d.version !== 1) return out;
  for (const k of Object.keys(out)) {
    if (k === 'version' || !(k in d)) continue;
    const v = d[k], def = out[k];
    if (k === 'monster') {
      if (v === null) out.monster = null;
      else if (isObj(v) && isNum(v.hp) && isNum(v.maxHp) && typeof v.isBoss === 'boolean' && isNum(v.timer)) {
        out.monster = { hp: v.hp, maxHp: v.maxHp, isBoss: v.isBoss, timer: v.timer };
      }
    } else if (typeof def === 'number') {
      if (isNum(v)) out[k] = v;
    } else if (typeof def === 'boolean') {
      if (typeof v === 'boolean') out[k] = v;
    } else if (isObj(def)) {
      out[k] = merge(def, v);
    }
  }
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(v)));
  out.stage = clampInt(out.stage, 1, STAGES);
  out.maxStage = clampInt(out.maxStage, 1, STAGES);
  out.lv = clampInt(out.lv, 0, MAX_LV);
  out.bestLv = clampInt(out.bestLv, 0, MAX_LV);
  if (!(out.maxStage >= out.stage)) out.maxStage = out.stage; // saves from before stage select
  return out;
}

export function saveToStorage(state) {
  try { globalThis.localStorage.setItem(SAVE_KEY, serialize(state)); return true; }
  catch { return false; }
}

export function loadFromStorage() {
  try {
    const raw = globalThis.localStorage.getItem(SAVE_KEY);
    return raw == null ? newState() : deserialize(raw);
  } catch { return newState(); }
}
