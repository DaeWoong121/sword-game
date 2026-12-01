// Balance tables. Values are provisional; Task 4 tunes them via simulation.
export const MAX_LV = 25;

export const SWORDS = [
  { minLv: 0,  name: '녹슨 검',       spriteId: 'sword0' },
  { minLv: 3,  name: '철검',          spriteId: 'sword1' },
  { minLv: 6,  name: '강철 검',       spriteId: 'sword2' },
  { minLv: 9,  name: '은빛 검',       spriteId: 'sword3' },
  { minLv: 12, name: '불꽃의 검',     spriteId: 'sword4' },
  { minLv: 15, name: '서리의 검',     spriteId: 'sword5' },
  { minLv: 18, name: '번개의 검',     spriteId: 'sword6' },
  { minLv: 21, name: '용살검',        spriteId: 'sword7' },
  { minLv: 23, name: '천공의 검',     spriteId: 'sword8' },
  { minLv: 25, name: '전설의 검',     spriteId: 'sword9' },
];

// 0~2: safe. 3~5: may drop a level. 6+: may be destroyed, rising with level.
export function enhanceOdds(lv) {
  if (lv <= 2) return { success: 1, down: 0, destroy: 0 };
  const success = Math.max(0.15, 0.95 - 0.035 * (lv - 2));
  const destroy = lv < 6 ? 0 : Math.min(0.3, 0.02 + 0.0125 * (lv - 6));
  const down = 1 - success - destroy;
  return { success, down, destroy };
}

export function enhanceCost(lv) { return Math.round(30 * Math.pow(1.4, lv)); }

export function swordAtk(lv) { return Math.round(5 * Math.pow(1.3, lv)); }

export function shardsOnDestroy(lv) { return lv < 6 ? 0 : Math.floor(Math.pow(lv - 5, 1.5)); }

// ---- Hunting / stages / economy (provisional; Task 4 tunes) ----
export const STAGES = 50;
export const KILLS_PER_STAGE = 10;
export const BOSS_TIME = 30; // seconds
export const CLICK_MULT = 1;
export const CRIT_CHANCE = 0.15;
export const CRIT_MULT = 3;

export function monsterHp(stage, isBoss) {
  const hp = 12 * Math.pow(1.13, stage - 1);
  return Math.round(isBoss ? hp * 10 : hp);
}
export function monsterGold(stage, isBoss) {
  const g = 3 * Math.pow(1.12, stage - 1);
  return Math.round(isBoss ? g * 10 : g);
}
export function autoCost(autoLv) { return Math.round(50 * Math.pow(1.5, autoLv)); }
// attacks per second; 0 when no auto upgrades
export function autoRate(autoLv) { return autoLv <= 0 ? 0 : 1 + 0.05 * (autoLv - 1); }

// ---- Shard shop (provisional; Task 4 tunes) ----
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
