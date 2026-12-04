import { MAX_LV, enhanceOdds, enhanceCost, shardsOnDestroy,
  STAGES, KILLS_PER_STAGE, BOSS_TIME, CLICK_MULT, CRIT_CHANCE, CRIT_MULT,
  monsterHp, monsterGold, autoCost, autoRate, swordAtk, SHOP,
  RARITIES, BARE_ATK, weaponById, weaponTrait, bossTickets,
  JACKPOT_MULT, goldShopCost, goldShopEffect, goldShopMaxLv, goldShopItem,
  WEAPONS, BOSS_PROTECT, CODEX_FIND_ATK, CODEX_MILESTONES, CODEX_MILESTONE_PROTECT, CODEX_SET } from './balance.js';
import { isRebirth, stageCap, rbNew, REBIRTH_FROM, modeAtkMult, modeGoldMult, modeAutoMult, modeLuck, modeCrit, modeCritMult, maxLvOf, codexMilestonesFor } from './mode.js';

// mode: 'speedrun' (default; the original game) or 'rebirth' (adds state.rb, see mode.js).
export function newState(mode = 'speedrun') {
  const s = {
    gold: 0, shards: 0, tickets: 1, pity: 0, ticketsBought: 0,
    inv: [], equip: null, nextUid: 1,
    bestLv: 0, protect: 0, useProtect: true,
    perm: { atk: 0, gold: 0, luck: 0 },
    shopLv: { protect: 0, atk: 0, gold: 0, luck: 0 },
    goldShop: { hand: 0, pouch: 0, merchant: 0, charm: 0 },
    autoLv: 0, autoAcc: 0, stage: 1, maxStage: 1, kills: 0, monster: null,
    autoAdvance: true, playTime: 0,
    // bestRarity: highest rarity rank (0 common .. 6 mythic) ever pulled or held, -1 = none yet
    // protects: 파괴 방지권 used (destroys blocked)
    stats: { enhances: 0, destroys: 0, bosses: 0, pulls: 0, legends: 0, bestRarity: -1, protects: 0 },
    // 도감: { [weaponId]: { found: true, best: highest level it ever reached } }
    codex: {},
    // clearWeapon: the equipped weapon { id, lv } when the stage 50 boss fell ({ id: 'fist', lv: 0 }
    // when bare-handed; null before the clear, or for a save from before content2)
    cleared: false, clearWeapon: null, rankSubmitted: false, version: 2,
    mode: mode === 'rebirth' ? 'rebirth' : 'speedrun',
  };
  if (s.mode === 'rebirth') s.rb = rbNew();
  return s;
}

// ---- Weapons / inventory ----
// Inventory item: { uid, id, lv }. state.equip is the equipped item's uid (or null).
export function equipped(state) {
  if (state.equip == null) return null;
  return state.inv.find((it) => it.uid === state.equip) || null;
}
export function curLv(state) { const it = equipped(state); return it ? it.lv : 0; }
export function weaponPower(item) {
  const w = weaponById(item.id);
  const r = RARITIES.find((x) => x.id === w.rarity);
  return r.mult * (1 + weaponTrait(item.id, 'power')) * swordAtk(item.lv);
}
// Sum of the equipped weapon's trait values of `type` (0 if none / bare hands).
export function traitTotal(state, type) {
  const it = equipped(state);
  return it ? weaponTrait(it.id, type) : 0;
}
// Equip the inventory item with the highest weaponPower (null if inventory empty).
export function autoEquipBest(state) {
  let best = null, bp = -Infinity;
  for (const it of state.inv) { const p = weaponPower(it); if (p > bp) { bp = p; best = it; } }
  state.equip = best ? best.uid : null;
  return best;
}

// ---- 도감 (codex) ----
// Record weapon `id` at level `lv` (discovery on pull, best level on enhance) and pay the
// rewards it unlocks (see CODEX_* in balance.js). Returns the events, in order:
//  { type: 'codexNew', id, rarity, atk }                    first time this weapon is obtained
//  { type: 'codexSet', rarity, atk, protect }               the last weapon of a rarity was found
//  { type: 'codexMilestone', id, lv, protect }              best level first reached +10/+20/+30
// Each reward is paid once: found never reverts and best never goes down.
export function codexRecord(state, id, lv = 0) {
  const w = weaponById(id);
  if (!w) return [];
  if (!state.codex || typeof state.codex !== 'object') state.codex = {};
  const ev = [];
  let e = state.codex[id];
  if (!e) {
    e = state.codex[id] = { found: true, best: 0 };
    ev.push({ type: 'codexNew', id, rarity: w.rarity, atk: CODEX_FIND_ATK });
    if (WEAPONS.every((x) => x.rarity !== w.rarity || state.codex[x.id])) {
      const set = CODEX_SET[w.rarity];
      state.protect += set.protect;
      ev.push({ type: 'codexSet', rarity: w.rarity, atk: set.atk, protect: set.protect });
    }
  }
  for (const m of codexMilestonesFor(state, lv)) { // rebirth mode: +40, +50, ... too
    if (!(e.best >= m)) {
      state.protect += CODEX_MILESTONE_PROTECT;
      ev.push({ type: 'codexMilestone', id, lv: m, protect: CODEX_MILESTONE_PROTECT });
    }
  }
  if (!(e.best >= lv)) e.best = lv;
  return ev;
}
const CODEX_TOTALS = Object.fromEntries(RARITIES.map((r) => [r.id, WEAPONS.filter((w) => w.rarity === r.id).length]));
// { found, total, byRarity: { [rarityId]: { found, total, complete } } }
export function codexProgress(state) {
  const byRarity = {};
  for (const r of RARITIES) byRarity[r.id] = { found: 0, total: CODEX_TOTALS[r.id], complete: false };
  let found = 0;
  const c = state.codex || {};
  for (const id in c) {
    const w = c[id] && weaponById(id);
    if (!w) continue;
    found++; byRarity[w.rarity].found++;
  }
  for (const r of RARITIES) byRarity[r.id].complete = byRarity[r.id].found >= byRarity[r.id].total;
  return { found, total: WEAPONS.length, byRarity };
}
// Attack bonus of the codex (fraction: 0.3 = +30%): CODEX_FIND_ATK per found weapon plus
// each completed rarity set's bonus. Damage is multiplied by (1 + atk).
// Cached per codex object by its entry count (entries are only ever added): it is read on every hit.
const codexBonusCache = new WeakMap();
export function codexBonus(state) {
  const c = state.codex;
  if (!c || typeof c !== 'object') return { atk: 0 };
  let n = 0;
  for (const _ in c) n++;
  const hit = codexBonusCache.get(c);
  if (hit && hit.n === n) return { atk: hit.atk };
  const p = codexProgress(state);
  let atk = p.found * CODEX_FIND_ATK;
  for (const r of RARITIES) if (p.byRarity[r.id].complete) atk += CODEX_SET[r.id].atk;
  atk = Math.round(atk * 1e6) / 1e6;
  codexBonusCache.set(c, { n, atk });
  return { atk };
}

// Odds for the next attempt on the equipped weapon (used by tryEnhance and the UI).
// Shop luck and the safe trait lower destroy, but never below half the base value;
// shop luck and the luck trait raise success, capped so the destroy floor always holds.
export function effectiveOdds(state) {
  const o = enhanceOdds(curLv(state));
  const luck = state.perm.luck || 0;
  const destroy = Math.max(o.destroy * 0.5, o.destroy - luck - traitTotal(state, 'safe'));
  const up = luck + traitTotal(state, 'luck') + modeLuck(state); // 장인의 손 (rebirth): success only
  if (o.success + up >= 1 - destroy) return { success: 1 - destroy, down: 0, destroy };
  const success = o.success + up;
  return { success, down: Math.max(0, 1 - success - destroy), destroy };
}

export function tryEnhance(state, rng) {
  const item = equipped(state);
  if (!item) return { result: 'noweapon', lv: 0 };
  if (item.lv >= maxLvOf(state)) return { result: 'max', lv: item.lv };
  const cost = enhanceCost(item.lv);
  if (state.gold < cost) return { result: 'nogold', lv: item.lv };
  state.gold -= cost;
  state.stats.enhances++;

  const { success, destroy } = effectiveOdds(state);
  const r = rng();
  if (r < success) {
    item.lv++;
    if (item.lv > state.bestLv) state.bestLv = item.lv;
    return { result: 'success', lv: item.lv, codex: codexRecord(state, item.id, item.lv) };
  }
  if (r < 1 - destroy) {
    item.lv--;
    return { result: 'down', lv: item.lv };
  }
  if (state.useProtect && state.protect > 0) {
    state.protect--;
    state.stats.protects = (state.stats.protects || 0) + 1;
    return { result: 'protected', lv: item.lv };
  }
  state.shards += Math.floor(shardsOnDestroy(item.lv) * (1 + traitTotal(state, 'shard')));
  state.stats.destroys++;
  state.inv.splice(state.inv.indexOf(item), 1);
  state.equip = null; // no auto-equip: the player picks the next weapon in the 보관함
  return { result: 'destroy', lv: 0, lost: { id: item.id, lv: item.lv }, equipped: null };
}

// ---- Hunting ----
// Bosses are never spawned automatically; pass isBoss=true (see challengeBoss).
export function spawnMonster(state, isBoss = false) {
  const hp = monsterHp(state.stage, isBoss);
  state.monster = { hp, maxHp: hp, isBoss, timer: isBoss ? BOSS_TIME : 0 };
  return state.monster;
}

// Base hit of the equipped weapon (bare hands if none), with the atk upgrade and the codex bonus.
function baseHit(state) {
  const it = equipped(state);
  return (it ? weaponPower(it) : BARE_ATK) * (1 + state.perm.atk) * (1 + codexBonus(state).atk) * modeAtkMult(state);
}
export function clickDamage(state) {
  return baseHit(state) * CLICK_MULT;
}
// Auto attacks per second, with the weapon's rapid trait.
function autoSpeed(state) {
  return autoRate(state.autoLv) * (1 + traitTotal(state, 'rapid')) * modeAutoMult(state);
}
export function autoDps(state) {
  return autoSpeed(state) * baseHit(state);
}

// Kills stay at KILLS_PER_STAGE so the boss can be challenged again at once.
function failBoss(state, events) {
  state.kills = KILLS_PER_STAGE;
  state.monster = null;
  events.push({ type: 'bossFail' });
}

function advanceStage(state, events) {
  state.stage++;
  state.kills = 0;
  if (state.stage > (state.maxStage || 1)) state.maxStage = state.stage;
  if (isRebirth(state) && state.rb && state.stage > state.rb.bestStage) state.rb.bestStage = state.stage;
  events.push({ type: 'stage', stage: state.stage });
}

// Gold multiplier of a kill: shard shop, weapon trait and the gold shop's 부자의 손길.
export function goldMult(state) {
  return (1 + state.perm.gold + traitTotal(state, 'gold') + goldShopEffect('hand', gsLv(state, 'hand'))) * modeGoldMult(state);
}
// Chance that a kill pays JACKPOT_MULT x gold (행운의 주머니).
export function jackpotChance(state) { return goldShopEffect('pouch', gsLv(state, 'pouch')); }
function gsLv(state, id) { return (state.goldShop && state.goldShop[id]) || 0; }

function kill(state, events, rng) {
  const m = state.monster;
  const pj = jackpotChance(state);
  const jackpot = pj > 0 && rng() < pj; // rng is drawn only once the pouch is bought
  const gold = Math.round(monsterGold(state.stage, m.isBoss) * goldMult(state) * (jackpot ? JACKPOT_MULT : 1));
  state.gold += gold;
  // Boss tickets only for the first clear (a beaten boss can be re-fought for gold, not tickets).
  // ...and BOSS_PROTECT 파괴 방지권 (protect: 0 on every other kill).
  const first = m.isBoss && state.stage >= (state.maxStage || 1);
  const tickets = first ? bossTickets(state.stage) : 0;
  const protect = first ? BOSS_PROTECT : 0;
  state.tickets += tickets;
  state.protect += protect;
  events.push({ type: 'kill', gold, isBoss: m.isBoss, tickets, protect, jackpot });
  state.monster = null;
  if (m.isBoss) {
    state.stats.bosses++;
    if (isRebirth(state)) {
      // 환생모드: no ending. The 마왕 (stage REBIRTH_FROM boss) pays 환생석 at the next 환생.
      if (state.stage === REBIRTH_FROM && first && state.rb) {
        events.push({ type: 'demon', first: !state.rb.demonPaid && !state.rb.demonRun });
        state.rb.demonRun = true;
      }
      if (state.stage < stageCap(state)) advanceStage(state, events);
    } else if (state.stage >= STAGES) {
      state.cleared = true;
      const it = equipped(state);
      state.clearWeapon = it ? { id: it.id, lv: it.lv } : { id: 'fist', lv: 0 };
      events.push({ type: 'ending' });
    } else {
      advanceStage(state, events);
    }
  } else {
    state.kills = Math.min(KILLS_PER_STAGE, state.kills + 1);
    if (state.kills >= KILLS_PER_STAGE && state.stage % 10 !== 0 && state.autoAdvance && state.stage < stageCap(state)) {
      advanceStage(state, events);
    }
  }
  return gold;
}

// Crit chance (base + crit trait + 급소 간파, at most 1) and crit damage multiplier (x3 x 치명 일격).
export function critChance(state) { return Math.min(1, CRIT_CHANCE + traitTotal(state, 'crit') + modeCrit(state)); }
export function critMult(state) { return CRIT_MULT * modeCritMult(state); }

function attack(state, base, rng, events) {
  if (!state.monster) spawnMonster(state);
  const crit = rng() < critChance(state);
  const dmg = base * (crit ? critMult(state) : 1) * (state.monster.isBoss ? 1 + traitTotal(state, 'boss') : 1);
  state.monster.hp -= dmg;
  events.push({ type: 'hit', dmg, crit });
  let killed = false, gold = 0;
  if (state.monster.hp <= 0) { killed = true; gold = kill(state, events, rng); }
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
  state.autoAcc = (state.autoAcc || 0) + autoSpeed(state) * dt;
  const dmg = baseHit(state);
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

export function setAutoAdvance(state, on) {
  state.autoAdvance = !!on;
}

// A boss can be challenged on a boss stage once its 10 kills are done.
export function bossReady(state) {
  return state.stage % 10 === 0 && state.kills >= KILLS_PER_STAGE && !state.cleared
    && !(state.monster && state.monster.isBoss);
}
export function challengeBoss(state) {
  if (!bossReady(state)) return false;
  spawnMonster(state, true);
  return true;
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

// Clicks (no crit) a normal monster of `stage` takes with the equipped weapon.
export function hitsToKill(state, stage) {
  return monsterHp(stage, false) / clickDamage(state);
}
export const RECOMMEND_HITS = 5;
// Recommended farming stage: the highest reached stage whose normal monster
// dies in <= RECOMMEND_HITS clicks (at least 1). The UI's 추천 button and the
// balance sim both use this rule.
export function recommendedStage(state) {
  for (let st = Math.min(stageCap(state), state.maxStage || 1); st > 1; st--) {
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

// Gold shop. Returns false (state untouched) if unknown, maxed, or too little gold.
export function buyGoldShop(state, id) {
  if (!goldShopItem(id)) return false;
  const lv = gsLv(state, id);
  if (lv >= goldShopMaxLv(id)) return false;
  const cost = goldShopCost(id, lv);
  if (!(state.gold >= cost)) return false;
  state.gold -= cost;
  state.goldShop = Object.assign({ hand: 0, pouch: 0, merchant: 0, charm: 0 }, state.goldShop);
  state.goldShop[id] = lv + 1;
  return true;
}
