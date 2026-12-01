import { MAX_LV, SWORDS, enhanceOdds, enhanceCost, shardsOnDestroy,
  STAGES, KILLS_PER_STAGE, BOSS_TIME, CLICK_MULT, CRIT_CHANCE, CRIT_MULT,
  monsterHp, monsterGold, autoCost, autoRate, swordAtk, SHOP } from './balance.js';

export function newState() {
  return {
    gold: 0, shards: 0, lv: 0, bestLv: 0, protect: 0,
    perm: { atk: 0, gold: 0, luck: 0 },
    shopLv: { protect: 0, atk: 0, gold: 0, luck: 0 },
    autoLv: 0, autoAcc: 0, stage: 1, maxStage: 1, kills: 0, monster: null, playTime: 0,
    stats: { enhances: 0, destroys: 0, bosses: 0 },
    cleared: false, version: 1,
  };
}

export function swordOf(lv) {
  let found = SWORDS[0];
  for (const s of SWORDS) if (s.minLv <= lv) found = s;
  return found;
}

// Odds for the next attempt with the luck upgrade applied (used by tryEnhance and the UI).
export function effectiveOdds(state) {
  const o = enhanceOdds(state.lv);
  const luck = state.perm.luck || 0;
  const success = Math.min(1, o.success + luck);
  const destroy = Math.min(1 - success, Math.max(0, o.destroy - luck));
  return { success, down: Math.max(0, 1 - success - destroy), destroy };
}

export function tryEnhance(state, rng) {
  if (state.lv >= MAX_LV) return { result: 'max', lv: state.lv };
  const cost = enhanceCost(state.lv);
  if (state.gold < cost) return { result: 'nogold', lv: state.lv };
  state.gold -= cost;
  state.stats.enhances++;

  const { success, destroy } = effectiveOdds(state);
  const r = rng();
  let result;
  if (r < success) {
    result = 'success';
    state.lv++;
    if (state.lv > state.bestLv) state.bestLv = state.lv;
  } else if (r < 1 - destroy) {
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

// ---- Hunting ----
export function spawnMonster(state) {
  const isBoss = state.kills >= KILLS_PER_STAGE && state.stage % 10 === 0;
  const hp = monsterHp(state.stage, isBoss);
  state.monster = { hp, maxHp: hp, isBoss, timer: isBoss ? BOSS_TIME : 0 };
  return state.monster;
}

export function clickDamage(state) {
  return swordAtk(state.lv) * (1 + state.perm.atk) * CLICK_MULT;
}
export function autoDps(state) {
  return autoRate(state.autoLv) * swordAtk(state.lv) * (1 + state.perm.atk);
}

function failBoss(state, events) {
  state.kills = 0;
  state.monster = null;
  events.push({ type: 'bossFail' });
}

function advanceStage(state, events) {
  state.stage++;
  state.kills = 0;
  if (state.stage > (state.maxStage || 1)) state.maxStage = state.stage;
  events.push({ type: 'stage', stage: state.stage });
}

function kill(state, events) {
  const m = state.monster;
  const gold = Math.round(monsterGold(state.stage, m.isBoss) * (1 + state.perm.gold));
  state.gold += gold;
  events.push({ type: 'kill', gold, isBoss: m.isBoss });
  state.monster = null;
  if (m.isBoss) {
    state.stats.bosses++;
    if (state.stage >= STAGES) {
      state.cleared = true;
      events.push({ type: 'ending' });
    } else {
      advanceStage(state, events);
    }
  } else {
    state.kills++;
    if (state.kills >= KILLS_PER_STAGE && state.stage % 10 !== 0) {
      advanceStage(state, events);
    }
  }
  return gold;
}

function attack(state, base, rng, events) {
  if (!state.monster) spawnMonster(state);
  const crit = rng() < CRIT_CHANCE;
  const dmg = base * (crit ? CRIT_MULT : 1);
  state.monster.hp -= dmg;
  events.push({ type: 'hit', dmg, crit });
  let killed = false, gold = 0;
  if (state.monster.hp <= 0) { killed = true; gold = kill(state, events); }
  return { dmg, crit, killed, gold };
}

export function click(state, rng) {
  if (state.cleared) return { dmg: 0, crit: false, killed: false, gold: 0, events: [] };
  const events = [];
  const r = attack(state, clickDamage(state), rng, events);
  r.events = events;
  return r;
}

export function tick(state, dt, rng) {
  if (state.cleared) return [];
  dt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
  const events = [];
  state.playTime += dt;
  if (!state.monster) spawnMonster(state);
  state.autoAcc = (state.autoAcc || 0) + autoRate(state.autoLv) * dt;
  const dmg = clickDamage(state) / CLICK_MULT;
  while (state.autoAcc >= 1 && !state.cleared) {
    state.autoAcc -= 1;
    attack(state, dmg, rng, events);
  }
  if (state.cleared) return events;
  if (state.monster && state.monster.isBoss) {
    state.monster.timer -= dt;
    if (state.monster.timer <= 0) failBoss(state, events);
  }
  return events;
}

export function buyAuto(state) {
  const cost = autoCost(state.autoLv);
  if (state.gold < cost) return false;
  state.gold -= cost;
  state.autoLv++;
  return true;
}

// Voluntarily give up a boss fight; no effect against normal monsters.
export function retreat(state) {
  if (!state.monster || !state.monster.isBoss) return false;
  failBoss(state, []);
  return true;
}

// Stage select: move to any reached stage (1..maxStage). Not during a boss
// fight or after the ending. Kills reset and a normal monster spawns.
export function setStage(state, n) {
  if (state.cleared || !Number.isInteger(n) || n < 1 || n > (state.maxStage || 1)) return false;
  if (state.monster && state.monster.isBoss) return false;
  state.stage = n;
  state.kills = 0;
  spawnMonster(state);
  return true;
}

// Clicks (no crit) a normal monster of `stage` takes at the current sword.
export function hitsToKill(state, stage) {
  return monsterHp(stage, false) / clickDamage(state);
}
export const RECOMMEND_HITS = 5;
// Recommended farming stage: the highest reached stage whose normal monster
// dies in <= RECOMMEND_HITS clicks (at least 1). The UI's 추천 button and the
// balance sim both use this rule.
export function recommendedStage(state) {
  for (let st = Math.min(STAGES, state.maxStage || 1); st > 1; st--) {
    if (hitsToKill(state, st) <= RECOMMEND_HITS) return st;
  }
  return 1;
}

// Shard shop. Returns false (state untouched) if unknown, maxed/full, or too few shards.
export function buyShop(state, id) {
  const item = SHOP.find((x) => x.id === id);
  if (!item) return false;
  if (id === 'protect' ? state.protect >= item.max : state.shopLv[id] >= item.max) return false;
  const cost = item.cost(state.shopLv[id]);
  if (state.shards < cost) return false;
  state.shards -= cost;
  state.shopLv[id]++;
  if (id === 'protect') state.protect++;
  else state.perm[id] += item.gain;
  return true;
}
