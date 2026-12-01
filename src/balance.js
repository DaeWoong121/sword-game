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

// 0~2: safe. 3~6: may drop a level. 7+: may be destroyed (9% rising to a 12% cap at +17).
export function enhanceOdds(lv) {
  if (lv <= 2) return { success: 1, down: 0, destroy: 0 };
  const success = Math.max(0.55, 1 - 0.017 * (lv - 1));
  const destroy = lv < 7 ? 0 : Math.min(0.12, 0.09 + 0.003 * (lv - 7));
  const down = 1 - success - destroy;
  return { success, down, destroy };
}

// Cost grows a bit over 2x per level (steeper early), so the low levels a
// destroyed sword must rebuild are cheap next to the gold of later stages.
// The very first enhance is half price so it lands within the first minute.
export function enhanceCost(lv) { return lv === 0 ? 50 : Math.round(100 * Math.pow(lv + 1, 2) * Math.pow(2, lv)); }

// Steep growth (x2.2 per level) with a cosmetic base so damage reads 만 → 억 → 조.
export function swordAtk(lv) { return Math.round(5000 * Math.pow(2.2, lv)); }

export function shardsOnDestroy(lv) { return lv < 6 ? 0 : Math.floor(1.2 * Math.pow(lv - 5, 1.5)); }

// ---- Hunting / stages / economy ----
export const STAGES = 50;
export const KILLS_PER_STAGE = 10;
export const BOSS_TIME = 30; // seconds
export const CLICK_MULT = 1;
export const CRIT_CHANCE = 0.15;
export const CRIT_MULT = 3;

// Each boss is a wall tuned to a sword level: BOSS_GATE[k] is the level the
// stage 10(k+1) boss expects. Normal monsters of the next zone are sized off
// that level: ~ZONE_HITS hits on arrival, growing ZONE_STEP per stage within the
// zone. A destroyed sword drops to an earlier stage via setStage and climbs back.
export const BOSS_GATE = [5, 10, 14.5, 19, 24];
// Sized for the realistic 3 clicks/s (R8): 3 hits/s x 30 s = 90 gate-level hits;
// auto attacks and crits give the margin.
export const BOSS_HITS = 90; // boss hp = swordAtk(gate) * BOSS_HITS * 1.25^k
const ZONE_HITS = 2, ZONE_STEP = 1.1;
export function monsterHp(stage, isBoss) {
  const z = Math.floor((stage - 1) / 10); // stages 1-10 -> zone 0, 11-20 -> 1, ...
  const base = z === 0 ? 3 * swordAtk(0) : ZONE_HITS * swordAtk(BOSS_GATE[z - 1]);
  const hp = base * Math.pow(ZONE_STEP, (stage - 1) % 10);
  if (!isBoss) return Math.round(hp);
  const k = Math.max(0, Math.min(BOSS_GATE.length - 1, Math.floor(stage / 10) - 1));
  return Math.round(Math.max(hp * 10, swordAtk(BOSS_GATE[k]) * BOSS_HITS * Math.pow(1.25, k)));
}
export function monsterGold(stage, isBoss) {
  const g = Math.pow(1.49, stage - 1);
  return Math.round(isBoss ? g * 20 : g);
}
export function autoCost(autoLv) { return Math.round(3000 * Math.pow(1.5, autoLv)); }
// attacks per second; 0 when no auto upgrades. Grows fast enough that auto
// carries most of the damage mid/late game, so slower clickers are not punished.
export function autoRate(autoLv) { return autoLv <= 0 ? 0 : 1 + 0.21 * (autoLv - 1); }

// ---- Shard shop ----
// cost(level): level = number of purchases so far. gain: effect per purchase.
// protect: max = tickets HELD at once; others: max = purchases.
export const SHOP = [
  { id: 'protect', name: '파괴 방지권', desc: '파괴될 때 1회 막아 줍니다 (최대 3장 보유)',
    cost: (n) => Math.round(12 * Math.pow(1.2, n)), max: 3 },
  { id: 'atk', name: '날카로움', desc: '공격력 +25%', gain: 0.25,
    cost: (n) => Math.round(5 * Math.pow(1.35, n)), max: 20 },
  { id: 'gold', name: '황금 손', desc: '골드 획득 +20%', gain: 0.2,
    cost: (n) => Math.round(5 * Math.pow(1.35, n)), max: 20 },
  { id: 'luck', name: '행운', desc: '성공 +1%p, 파괴 −1%p', gain: 0.01,
    cost: (n) => Math.round(10 * Math.pow(1.5, n)), max: 10 },
];
