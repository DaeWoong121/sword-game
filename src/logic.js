import { MAX_LV, SWORDS, enhanceOdds, enhanceCost, shardsOnDestroy } from './balance.js';

export function newState() {
  return {
    gold: 0, shards: 0, lv: 0, bestLv: 0, protect: 0,
    perm: { atk: 0, gold: 0, luck: 0 },
    autoLv: 0, stage: 1, kills: 0, monster: null, playTime: 0,
    stats: { enhances: 0, destroys: 0, bosses: 0 },
    cleared: false, version: 1,
  };
}

export function swordOf(lv) {
  let found = SWORDS[0];
  for (const s of SWORDS) if (s.minLv <= lv) found = s;
  return found;
}

export function tryEnhance(state, rng) {
  if (state.lv >= MAX_LV) return { result: 'max', lv: state.lv };
  const cost = enhanceCost(state.lv);
  if (state.gold < cost) return { result: 'nogold', lv: state.lv };
  state.gold -= cost;
  state.stats.enhances++;

  const o = enhanceOdds(state.lv);
  const luck = state.perm.luck || 0;
  const success = Math.min(1, o.success + luck);
  const destroy = Math.max(0, o.destroy - luck);
  const r = rng();
  let result;
  if (r < success) {
    result = 'success';
    state.lv++;
    if (state.lv > state.bestLv) state.bestLv = state.lv;
  } else if (r < Math.min(1, 1 - destroy)) {
    result = 'down';
    state.lv--;
  } else if (state.protect > 0) {
    result = 'protected';
    state.protect--;
  } else {
    result = 'destroy';
    state.shards += shardsOnDestroy(state.lv);
    state.lv = 0;
    state.stats.destroys++;
  }
  return { result, lv: state.lv };
}
