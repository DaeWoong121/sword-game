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
