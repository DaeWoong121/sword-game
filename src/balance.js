// Balance tables, tuned by sim/simulate.mjs (see sim/RESULT.md).
export const MAX_LV = 25;

export const SWORDS = [
  { minLv: 0,  name: '녹슨 검',       spriteId: 'sword0' },
  { minLv: 3,  name: '철검',          spriteId: 'sword1' },
  { minLv: 6,  name: '강철 검',       spriteId: 'sword2' },
  { minLv: 8,  name: '은빛 검',       spriteId: 'sword3' },
  { minLv: 11, name: '불꽃의 검',     spriteId: 'sword4' },
  { minLv: 14, name: '서리의 검',     spriteId: 'sword5' },
  { minLv: 16, name: '번개의 검',     spriteId: 'sword6' },
  { minLv: 18, name: '용살검',        spriteId: 'sword7' },
  { minLv: 20, name: '천공의 검',     spriteId: 'sword8' },
  { minLv: 22, name: '전설의 검',     spriteId: 'sword9' },
];

// 0~2: safe. 3~6: may drop a level. 7+: may be destroyed (3% rising to an 11% cap at +17).
export function enhanceOdds(lv) {
  if (lv <= 2) return { success: 1, down: 0, destroy: 0 };
  const success = Math.max(0.4, 1 - 0.025 * (lv - 1));
  const destroy = lv < 7 ? 0 : Math.min(0.11, 0.03 + 0.008 * (lv - 7));
  const down = 1 - success - destroy;
  return { success, down, destroy };
}

// Cost grows a bit over 2x per level (steeper early). Because it outpaces the
// gold of the zone you farm in, rebuilding after a destroy costs about one
// zone's worth of the time already spent, never a full restart.
export function enhanceCost(lv) { return Math.round(85 * Math.pow(lv + 1, 2) * Math.pow(2, lv)); }

// Modest per-level growth (x1.32): a +0 sword must still be able to kill the
// normal monsters of whatever stage it was destroyed at (no stage regression).
export function swordAtk(lv) { return Math.round(10 * Math.pow(1.32, lv)); }

export function shardsOnDestroy(lv) { return lv < 6 ? 0 : Math.floor(Math.pow(lv - 5, 1.5)); }

// ---- Hunting / stages / economy ----
export const STAGES = 50;
export const KILLS_PER_STAGE = 10;
export const BOSS_TIME = 30; // seconds
export const CLICK_MULT = 1;
export const CRIT_CHANCE = 0.15;
export const CRIT_MULT = 3;

// Normal monsters take ~3-5 hits for a sword at the zone's expected level, yet a
// freshly destroyed +0 sword can still farm (stage 50 ≈ 45 s per kill at +0).
// Each boss is a wall tuned to a sword level: BOSS_GATE[k] is the level the
// stage 10(k+1) boss expects. Gold grows ~1.49x per stage (sim: ~90 min).
export const BOSS_GATE = [5, 10, 15, 19.5, 24];
export const BOSS_HITS = 150; // boss hp = swordAtk(gate) * BOSS_HITS * 1.25^k
export function monsterHp(stage, isBoss) {
  const hp = 30 * Math.pow(1.095, stage - 1) * Math.pow(1.0006, (stage - 1) ** 2);
  if (!isBoss) return Math.round(hp);
  const k = Math.max(0, Math.min(BOSS_GATE.length - 1, Math.floor(stage / 10) - 1));
  return Math.round(Math.max(hp * 10, swordAtk(BOSS_GATE[k]) * BOSS_HITS * Math.pow(1.25, k)));
}
export function monsterGold(stage, isBoss) {
  const g = Math.pow(1.49, stage - 1);
  return Math.round(isBoss ? g * 20 : g);
}
export function autoCost(autoLv) { return Math.round(3000 * Math.pow(1.5, autoLv)); }
// attacks per second; 0 when no auto upgrades
export function autoRate(autoLv) { return autoLv <= 0 ? 0 : 1 + 0.155 * (autoLv - 1); }

// ---- Shard shop ----
// cost(level): level = number of purchases so far. gain: effect per purchase.
// protect: max = tickets HELD at once; others: max = purchases.
export const SHOP = [
  { id: 'protect', name: '파괴 방지권', desc: '파괴될 때 1회 막아 줍니다 (최대 3장 보유)',
    cost: (n) => Math.round(8 * Math.pow(1.15, n)), max: 3 },
  { id: 'atk', name: '날카로움', desc: '공격력 +25%', gain: 0.25,
    cost: (n) => Math.round(5 * Math.pow(1.35, n)), max: 20 },
  { id: 'gold', name: '황금 손', desc: '골드 획득 +20%', gain: 0.2,
    cost: (n) => Math.round(5 * Math.pow(1.35, n)), max: 20 },
  { id: 'luck', name: '행운', desc: '강화 성공 확률 +1%p', gain: 0.01,
    cost: (n) => Math.round(10 * Math.pow(1.5, n)), max: 10 },
];
