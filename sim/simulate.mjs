// Balance simulator (v2: gacha weapons). Plays seeds with a realistic player policy
// at 3, 2 and 5 clicks/s and prints summary stats. Run: npm run sim
//   SIM_CPS=3          only this click rate
//   SIM_SEEDS=200      seeds for the 3 clicks/s run; SIM_SEEDS_ALT=100 for 2 and 5 clicks/s
//   SIM_OFFSET=200     start at seed 1+OFFSET (hold-out check)
//   SIM_SHARE=0.55     share of gold income the player sets aside for tickets
//   SIM_REBUILD=0      never switch to a weaker but higher-rarity weapon
//   SIM_TICKETS=literal  brief's ticket rule verbatim (stalls; see RESULT.md)
//   SIM_DEBUG=1        correlations + fastest/slowest seeds
//   SIM_GS_SEC=60      gold shop: buy a level costing <= this many seconds of income (0 = never)
//   SIM_TRACE=300      log the first seed's state every 10 s for the first N s
//
// Policy (task-4 brief; public API only, and only what the player sees):
//  - the free ticket is pulled at once; held tickets (boss rewards) are pulled at once.
//  - tickets are bought from a "ticket purse": SIM_SHARE of every gold gain (kills, sales)
//    is set aside for tickets, the rest is for enhancing / auto. 10 tickets when the purse
//    holds the 10-pack price (11 weapons; weakest spares are sold to make room), else 1 ticket if
//    ticketPrice <= 1.5 x the equipped weapon's enhance cost; after SIM_SINGLES (10) singles
//    the player saves for the next 10-pull (11 weapons) instead. Bare hands: all gold buys tickets.
//    (The brief's rule verbatim spends every coin on tickets once an enhance costs more than
//    a ticket, so the player never saves for an enhance and never finishes; the purse keeps
//    the brief's two buy conditions but caps how much of the income they eat.)
//  - weapons are scored by farming DPS: weaponPower x expected crit factor (crit trait) x
//    (CPS + auto rate x rapid trait), with the gold trait counted at half (gold = growth).
//    safe/luck/shard traits are ignored when choosing (they only help while enhancing).
//    A pulled weapon is equipped if it scores higher, or if it has a higher base score and
//    enhancing it back to the current score costs <= half of the current weapon's next
//    enhance (a player who pulls a better rarity rebuilds it). After a destroy the player
//    re-picks the best-scoring weapon (the game auto-equips by raw weaponPower).
//  - inventory >= 15: sell lowest score first (never the equipped one, never the best
//    boss weapon).
//  - bosses: before a challenge the player swaps to the weapon with the best boss DPS
//    (score without gold, x boss trait) and swaps back to the farming weapon afterwards.
//  - enhance / protect / shard shop / auto: v1 policy. After a destroy go to recommendedStage.
//  - 파괴 방지권 (content2): the toggle is on whenever the equipped weapon is +10 or more and off
//    below it (cheap levels are not worth a ticket), so a held ticket is spent on every destroy
//    roll at +10+. Tickets come from the shard shop (bought first, up to the holding cap), boss
//    first clears and the 도감 (+10/+20/+30 milestones, completed rarity sets).
//  - 도감: nothing to do — discoveries and rewards are automatic; the codex attack bonus is in
//    clickDamage/autoDps, so it counts in every boss estimate (weapon choice is by relative
//    power, which the global codex multiplier does not change).
//  - bosses: bossReady and (CPS x clickDamage + autoDps) x boss trait x 30 s >= boss hp -> challengeBoss,
//    else keep farming. Boss hp is unknown before the first fight: the first time a boss is
//    ready the player challenges, sees the hp bar and retreats if it is hopeless.
//    Auto-advance stays on. One action per 0.3 s.
//  - gold shop (골드 강화): right after the shard shop, the player buys the cheapest gold-shop
//    level whose cost is <= SIM_GS_SEC (60) seconds of their recent kill income (last 60 s)
//    and fits in the gold not set aside for tickets. 상인의 인맥 only once the player has bought
//    a ticket. (A player buys an upgrade that pays for itself within minutes.)
//  - gacha pace: every bought ticket raises the next price (ticketPrice(ticketsBought)), so the
//    purse is what limits pulls: no extra pacing rule (the old one-visit-per-60 s limit of the
//    fixed price is gone). When a new zone multiplies the income the player buys a burst until
//    the price catches up, then about one ticket per minute or two. Held tickets (free / boss)
//    are pulled at once, bare hands buy at once. Every opening blocks clicks and actions for
//    its reveal (single 1.5 s, 10-pull 3 s) plus 1 s when spares are sold.
import { pathToFileURL } from 'node:url';
import { makeRng } from '../src/rng.js';
import { newState, curLv, equipped, weaponPower, traitTotal, tryEnhance, click, tick, buyAuto, buyShop, retreat, buyGoldShop, codexProgress, codexBonus,
  setStage, clickDamage, autoDps, hitsToKill, recommendedStage, bossReady, challengeBoss } from '../src/logic.js';
import { pull, pullCount, buyTickets, ticketCost, sell, equip } from '../src/gacha.js';
import { GOLD_SHOP, goldShopCost, goldShopMaxLv, enhanceCost, autoCost, autoRate, SHOP, MAX_LV, BOSS_TIME, weaponById, weaponTrait, RARITIES, swordAtk,
  CRIT_CHANCE, CRIT_MULT, ticketPrice } from '../src/balance.js';
import { formatNum } from '../src/format.js';
import { maxLvOf, invMax, modeCrit, modeCritMult } from '../src/mode.js';

const SEEDS = Number(process.env.SIM_SEEDS) || 200;
const OFFSET = Number(process.env.SIM_OFFSET) || 0;
const SEEDS_ALT = Number(process.env.SIM_SEEDS_ALT) || 100;
const ONLY_CPS = Number(process.env.SIM_CPS) || 0;
const LITERAL = process.env.SIM_TICKETS === 'literal';
const REBUILD = process.env.SIM_REBUILD !== '0';
const SINGLES_THEN_TEN = Number(process.env.SIM_SINGLES) || 10;
const TICKET_SHARE = Number(process.env.SIM_SHARE) || 0.55;
const GS_SEC = process.env.SIM_GS_SEC === undefined ? 60 : Number(process.env.SIM_GS_SEC);
const RUNS = ONLY_CPS ? [[ONLY_CPS, SEEDS]] : [[3, SEEDS], [2, SEEDS_ALT], [5, SEEDS_ALT]];
const CAP_MIN = 300;
const DT = 0.1;
const REACT = 0.3;
const MILESTONES = [10, 20, 30, 40, 50];
const SHARD_ORDER = ['protect', 'atk', 'luck', 'gold'];
const SELL_AT = 15;
const shopItem = (id) => SHOP.find((x) => x.id === id);
const rarityOf = (it) => weaponById(it.id).rarity;
const rank = (rid) => RARITIES.findIndex((r) => r.id === rid);
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));
let CPS_NOW = 3; // click rate of the run in progress (the score depends on it)
// Level-free part of a weapon's score in state s (see policy header); boss: vs bosses.
const factor = (s, it, boss = false) => {
  const t = (k) => weaponTrait(it.id, k);
  const crit = 1 + (CRIT_MULT * modeCritMult(s) - 1) * Math.min(1, CRIT_CHANCE + t('crit') + modeCrit(s)); // 환생 상점 crit items: 0 / x1 in the speedrun
  const speed = CPS_NOW + autoRate(s.autoLv) * (1 + t('rapid'));
  return weaponPower({ id: it.id, lv: 0 }) / swordAtk(0) * crit * speed * (boss ? 1 + t('boss') : 1 + 0.5 * t('gold'));
};
const score = (s, it, boss = false) => factor(s, it, boss) * swordAtk(it.lv);
const bestBy = (s, f) => { let b = null; for (const it of s.inv) if (!b || f(it) > f(b)) b = it; return b; };
// Boss damage in 30 s with the equipped weapon (no crits, like the player's hp-bar estimate).
const bossDmg = (s, cps) => (cps * clickDamage(s) + autoDps(s)) * (1 + traitTotal(s, 'boss')) * BOSS_TIME;

function canBuyShop(s, id) {
  const it = shopItem(id);
  if (id === 'protect' ? s.protect >= it.max : s.shopLv[id] >= it.max) return false;
  return s.shards >= it.cost(s.shopLv[id]);
}

// Gold to rebuild `it` from its level until it out-scores `target` (Infinity if it never does).
function rebuildCost(s, it, target) {
  let c = 0;
  const f = factor(s, it);
  for (let lv = it.lv, top = Math.min(maxLvOf(s), it.lv + 40); lv <= top; lv++) { // speedrun: top = MAX_LV
    if (f * swordAtk(lv) >= target) return c;
    c += enhanceCost(lv);
  }
  return Infinity;
}

// 도감 events -> protect tickets earned, sets completed.
function noteCodex(p, evs, t) {
  for (const e of evs || []) {
    if (e.type === 'codexMilestone') p.protMile += e.protect;
    else if (e.type === 'codexSet') { p.protSet += e.protect; p.sets.push(e.rarity); }
  }
}

function sellDown(s, p, keep) {
  while (s.inv.length > keep) {
    let worst = null;
    const boss = bestBy(s, (it) => score(s, it, true));
    for (const it of s.inv) if (it.uid !== s.equip && it !== boss && (!worst || score(s, it) < score(s, worst))) worst = it;
    if (!worst) return;
    const r = sell(s, worst.uid);
    if (!r.ok) return;
    p.sold++; p.soldGold += r.gold; p.purse += r.gold * (s.equip == null ? 1 : TICKET_SHARE);
  }
}

function doPull(s, rng, p, n, t) {
  if (invMax(s) - s.inv.length < pullCount(n)) sellDown(s, p, invMax(s) - pullCount(n));
  const sold0 = p.sold;
  const r = pull(s, n, rng);
  if (!r.ok) return false;
  noteCodex(p, r.codex, t);
  p.busyUntil = t + (n === 10 ? 3 : 1.5);
  if (n === 10) { p.tens++; p.singles = 0; }
  for (const it of r.items) {
    p.pulls++;
    if (t < 1800) p.pulls30++; if (t < 3600) p.pulls60++;
    if (p.pulls === 2) p.secondPull = t;
    const rk = RANK[rarityOf(it)];
    if (rk >= RANK.epic) p.firstEpic ??= t;
    if (rk >= RANK.unique) p.firstUnique ??= t;
    if (rk >= RANK.legend) p.firstLegend ??= t;
    if (rk >= RANK.mythic) p.firstMythic ??= t;
    const cur = equipped(s);
    if (!cur) { equip(s, it.uid); continue; }
    const cp = score(s, cur);
    if (score(s, it) > cp || (REBUILD && factor(s, it) > factor(s, cur) && rebuildCost(s, it, cp) <= 0.5 * enhanceCost(cur.lv))) {
      if (score(s, it) <= cp) { p.rebuilds++; p.relocate = true; }
      equip(s, it.uid);
    }
  }
  if (s.inv.length >= SELL_AT) sellDown(s, p, SELL_AT - 1);
  if (p.sold > sold0) p.busyUntil += 1;
  return true;
}

// One purchase/enhance/stage decision. Returns true if an action was taken.
function act(s, rng, p, t) {
  if (process.env.SIM_TRACE && t < Number(process.env.SIM_TRACE) && Math.floor(t / 10) !== p.lastTr) { p.lastTr = Math.floor(t / 10); console.log(`t=${t.toFixed(0)} st=${s.stage}/${s.maxStage} gold=${Math.round(s.gold)} purse=${Math.round(p.purse)} lv=${curLv(s)} tp=${ticketCost(s, 1)} ec=${enhanceCost(curLv(s))} pulls=${p.pulls} auto=${s.autoLv} gs=${JSON.stringify(s.goldShop)}`); }
  const bare = s.equip == null;
  if (s.monster && s.monster.isBoss && p.farmUid != null) return false; // focused on a swapped boss fight
  // held tickets (free first ticket, boss rewards)
  if (s.tickets > 0) return doPull(s, rng, p, s.tickets >= 10 ? 10 : 1, t);
  // after a destroy (game auto-equips by weaponPower) or a boss fight: equip the best farmer
  if (p.reEquip && !(s.monster && s.monster.isBoss)) {
    p.reEquip = false;
    const b = p.farmUid != null && s.inv.some((it) => it.uid === p.farmUid) ? s.inv.find((it) => it.uid === p.farmUid) : bestBy(s, (it) => score(s, it));
    p.farmUid = null;
    if (b && b.uid !== s.equip) { equip(s, b.uid); return true; }
  }
  // Stage select: after a destroy, or if this stage needs > 8 hits, drop to the
  // recommended stage; climb back toward maxStage as the weapon recovers.
  if (!(s.monster && s.monster.isBoss)) {
    const target = recommendedStage(s);
    const drop = (p.relocate || hitsToKill(s, s.stage) > 8) && target < s.stage;
    p.relocate = false;
    if ((drop || target > s.stage) && setStage(s, target)) { p.moves++; return true; }
  }
  for (const id of SHARD_ORDER) if (canBuyShop(s, id)) { buyShop(s, id); if (id === 'protect') p.protShop++; return true; }
  if (GS_SEC > 0) { // gold shop: cheapest level that costs <= GS_SEC s of recent kill income
    const n = p.snap.length, inc60 = n > 6 ? p.killGold - p.snap[n - 7] : p.killGold * 60 / Math.max(10, t);
    let best = null, bc = Infinity;
    for (const g of GOLD_SHOP) {
      const lv = s.goldShop[g.id];
      if (lv >= goldShopMaxLv(g.id) || (g.id === 'merchant' && p.ticketGold <= 0)) continue;
      const c = goldShopCost(g.id, lv);
      if (c < bc) { bc = c; best = g.id; }
    }
    if (best && bc <= inc60 * GS_SEC / 60 && s.gold - Math.min(p.purse, s.gold) >= bc && buyGoldShop(s, best)) {
      p.gsBuys++; p.gsBy[best]++; return true;
    }
  }
  const tp = ticketCost(s, 1);
  // capped: at the mode's top level, or (환생모드) past +MAX_LV with no 방지권 in hand: at 50% destroy a
  // player does not risk a +30 weapon unprotected. In the speedrun this is just curLv >= MAX_LV.
  const capped = curLv(s) >= maxLvOf(s) || (curLv(s) >= MAX_LV && s.protect <= 0);
  const ec = !capped ? enhanceCost(curLv(s)) : Infinity;
  if (LITERAL) p.purse = s.gold;
  p.purse = Math.min(p.purse, s.gold);
  // tickets (the escalating price paces them; see the policy header)
  if (!bare && p.purse >= ticketCost(s, 10)) { // sells the weakest spares to make room
    const g0 = s.gold;
    if (buyTickets(s, 10)) { p.firstBuy ??= t; p.purse -= g0 - s.gold; if (p.snap.length > 6) p.tpMin.push((g0 - s.gold) / 10 / ((p.killGold - p.snap[p.snap.length - 7]) || 1)); p.ticketGold += g0 - s.gold; return doPull(s, rng, p, 10, t); }
  }
  if (p.purse >= tp && (bare || (tp <= 1.5 * ec && p.singles < SINGLES_THEN_TEN))) {
    p.singles++;
    const g0 = s.gold;
    if (buyTickets(s, 1)) { p.firstBuy ??= t; p.purse -= g0 - s.gold; p.ticketGold += g0 - s.gold; if (p.snap.length > 6) p.tpMin.push((g0 - s.gold) / ((p.killGold - p.snap[p.snap.length - 7]) || 1)); return doPull(s, rng, p, 1, t); }
  }
  if (bare) return false;
  // if tickets are dear next to the enhance, the purse may pay for the enhance
  const free = tp > 1.5 * ec ? s.gold : s.gold - p.purse;
  if (!capped && free >= ec) {
    const lv0 = curLv(s);
    s.useProtect = lv0 >= 10; // tickets are saved for +10 and up
    const r = tryEnhance(s, rng);
    if (r.codex) noteCodex(p, r.codex, t);
    p.purse = Math.min(p.purse, s.gold);
    p.firstEnh ??= t;
    if (r.result === 'destroy') { p.relocate = true; p.reEquip = true; p.farmUid = null; p.destroyLvs.push(lv0); p.destroyZone[Math.min(4, Math.floor((s.stage - 1) / 10))]++; }
    return true;
  }
  const ac = autoCost(s.autoLv);
  if (s.gold - p.purse >= ac && (capped || ac < 0.5 * ec)) { buyAuto(s); p.purse = Math.min(p.purse, s.gold); return true; }
  return false;
}

// opts (rebirth sim, sim/rebirth.mjs): state: the life to play (default a new speedrun game);
// stop(s, t): end the life early (checked every 10 s of play); capMin: play-time cap in minutes.
export function runSeed(seed, CPS, opts = {}) {
  CPS_NOW = CPS;
  const CLICK_EVERY = 1 / CPS;
  const rng = makeRng(seed);
  const s = opts.state || newState();
  const p = { relocate: false, moves: 0, destroyLvs: [], destroyZone: [0, 0, 0, 0, 0], bossTries: 0, bossFights: 0, bossSwaps: 0, reEquip: false, farmUid: null,
    singles: 0, tens: 0, protShop: 0, protMile: 0, protSet: 0, protBoss: 0, sets: [], busyUntil: 0, snap: [], incAt: {}, priceAt: {}, priceT: [], gsBuys: 0, gsBy: { hand: 0, pouch: 0, merchant: 0, charm: 0 }, tpMin: [], logM: 0, pulls30: 0, pulls60: 0, purse: 0, killGold: 0, bossTk: 0, ticketGold: 0, pulls: 0, sold: 0, soldGold: 0, rebuilds: 0, bare: 0, bossHp: {} };
  const reach = {};
  let nextClick = 0, nextAct = 0, maxHit = 0;
  const bigAt = {};
  const noteHit = (d) => { if (d > maxHit) { maxHit = d; if (d >= 1e8) bigAt.eok ??= s.playTime; if (d >= 1e12) bigAt.jo ??= s.playTime; } };
  const earn = (evs) => { for (const e of evs) if (e.type === 'kill') p.killGold += e.gold, p.bossTk += e.tickets || 0, p.protBoss += e.protect || 0, p.purse += e.gold * (s.equip == null ? 1 : TICKET_SHARE); };
  const onEvents = (evs) => {
    for (const e of evs) {
      if (e.type === 'hit') noteHit(e.dmg);
      else if (e.type === 'stage') { if (reach[e.stage] === undefined) { const n = p.snap.length; p.incAt[e.stage] = n > 6 ? p.killGold - p.snap[n - 7] : p.killGold * 60 / Math.max(10, s.playTime); p.priceAt[e.stage] = ticketCost(s, 1); } reach[e.stage] ??= s.playTime; }
      else if (e.type === 'bossFail') p.bossTries++;
    }
    earn(evs);
  };
  const capT = (opts.capMin || CAP_MIN) * 60, stop = opts.stop;
  while (!s.cleared && s.playTime < capT) {
    const t = s.playTime;
    // boss: the player sees the boss hp bar once fighting; give up a hopeless fight
    if (s.monster && s.monster.isBoss && s.monster !== p.seenBoss) {
      p.seenBoss = s.monster;
      p.bossHp[s.stage] = s.monster.maxHp;
      if (bossDmg(s, CPS) < s.monster.maxHp) retreat(s);
    }
    const busy = t < p.busyUntil - 1e-9; // a gacha opening is on screen
    if (!busy && t >= nextAct - 1e-9) {
      let did = false;
      if (bossReady(s)) {
        const hp = p.bossHp[s.stage], cur = equipped(s), bb = bestBy(s, (it) => score(s, it, true));
        if (bb && cur && bb !== cur && score(s, bb, true) > score(s, cur, true)) { // try the boss weapon
          equip(s, bb.uid);
          if (hp === undefined || bossDmg(s, CPS) >= hp) { p.farmUid = cur.uid; p.reEquip = true; p.bossSwaps++; } else equip(s, cur.uid);
        }
        if (hp === undefined || bossDmg(s, CPS) >= hp) { challengeBoss(s); p.bossFights++; did = true; }
      }
      if (!did) did = act(s, rng, p, t);
      if (did) nextAct = t + REACT;
    }
    if (!busy && t >= nextClick - 1e-9) {
      nextClick = t + CLICK_EVERY;
      const r = click(s, rng);
      onEvents(r.events);
    }
    if (s.cleared) break;
    if (Math.round(s.playTime * 10) % 100 === 0) {
      if (stop && stop(s, s.playTime)) break;
      p.snap.push(p.killGold);
      // the next single's price in minutes of kill income (last 60 s), every 10 s of play
      const n = p.snap.length;
      if (n > 6 && s.equip != null) p.priceT.push([s.playTime, ticketCost(s, 1) / ((p.killGold - p.snap[n - 7]) || 1)]);
    }
    if (s.equip == null) p.bare += DT;
    else if (t < 1800) p.logM += Math.log(factor(s, equipped(s)) / factor(s, { id: 'rusty_sword' })) * DT / 1800;
    onEvents(tick(s, DT, rng));
  }
  return { seed, done: s.cleared, time: s.playTime / 60, destroys: s.stats.destroys, bestLv: s.bestLv,
    enhances: s.stats.enhances, reach, maxHit, autoLv: s.autoLv, perm: s.perm, destroyLvs: p.destroyLvs,
    destroyZone: p.destroyZone, bossFails: p.bossTries, bigAt, moves: p.moves, firstEnh: p.firstEnh,
    pulls: p.pulls, firstBuy: p.firstBuy, secondPull: p.secondPull, firstEpic: p.firstEpic, firstUnique: p.firstUnique, firstLegend: p.firstLegend, firstMythic: p.firstMythic, bossSwaps: p.bossSwaps, bare: p.bare,
    sold: p.sold, soldGold: p.soldGold, rebuilds: p.rebuilds, endRarity: s.equip == null ? 'none' : rarityOf(equipped(s)),
    tens: p.tens, tpMin: p.tpMin, priceT: p.priceT, bought: s.ticketsBought, priceAt: p.priceAt, logM: p.logM, legends: s.stats.legends, pulls30: p.pulls30, pulls60: p.pulls60, killGold: p.killGold, ticketGold: p.ticketGold, bossTk: p.bossTk, incAt: p.incAt, gsBuys: p.gsBuys, gsBy: p.gsBy, endT: s.playTime,
    protUsed: s.stats.protects, protShop: p.protShop, protMile: p.protMile, protSet: p.protSet, protBoss: p.protBoss, protLeft: s.protect,
    codexFound: codexProgress(s).found, codexAtk: codexBonus(s).atk, sets: p.sets, state: s };
}

const q = (arr, f) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(f * (a.length - 1) + 0.5))]; };
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const defd = (a) => a.filter((x) => x !== undefined);

function summary([cps, seeds]) {
  const t0 = Date.now();
  const res = [];
  for (let seed = 1 + OFFSET; seed <= seeds + OFFSET; seed++) res.push(runSeed(seed, cps));
  const done = res.filter((r) => r.done);
  const times = done.map((r) => r.time);
  const out = [];
  out.push(`## ${cps} clicks/s — ${seeds} seeds, cap ${CAP_MIN} min${LITERAL ? ' (literal ticket rule)' : ''}`);
  out.push('');
  out.push(`ending time (min): median ${fmt(q(times, 0.5))}, p10 ${fmt(q(times, 0.1))}, p90 ${fmt(q(times, 0.9))}  (min ${fmt(Math.min(...times))}, max ${fmt(Math.max(...times))})`);
  out.push(`unfinished seeds (>${CAP_MIN} min): ${seeds - done.length}`);
  const ds = res.map((r) => r.destroys);
  out.push(`destroys: avg ${avg(ds).toFixed(2)}, p90 ${q(ds, 0.9)}, max ${Math.max(...ds)}, 0-destroy seeds ${ds.filter((d) => d === 0).length}; by zone ${[0, 1, 2, 3, 4].map((z) => avg(res.map((r) => r.destroyZone[z])).toFixed(2)).join(' / ')}`);
  const allDl = res.flatMap((r) => r.destroyLvs);
  out.push(`destroyed-at level median ${allDl.length ? q(allDl, 0.5) : '-'}, range ${allDl.length ? Math.min(...allDl) + '..' + Math.max(...allDl) : '-'}`);
  const pulls = res.map((r) => r.pulls);
  out.push(`pulls per run: median ${q(pulls, 0.5)}, p10 ${q(pulls, 0.1)}, p90 ${q(pulls, 0.9)} (by 30 min ${q(res.map((r) => r.pulls30), 0.5)}, by 60 min ${q(res.map((r) => r.pulls60), 0.5)}); sold median ${q(res.map((r) => r.sold), 0.5)}; 10-pulls avg ${avg(res.map((r) => r.tens)).toFixed(2)}; rebuild swaps avg ${avg(res.map((r) => r.rebuilds)).toFixed(2)}`);
  out.push(`gold split (avg share of kill gold): tickets ${(100 * avg(res.map((r) => r.ticketGold / r.killGold))).toFixed(0)}%, sales ${(100 * avg(res.map((r) => r.soldGold / r.killGold))).toFixed(0)}%; boss tickets avg ${avg(res.map((r) => r.bossTk)).toFixed(1)}`);
  const tpm = res.flatMap((r) => r.tpMin);
  out.push(`one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median ${fmt(q(tpm, 0.5))}, p10 ${fmt(q(tpm, 0.1))}, p90 ${fmt(q(tpm, 0.9))}`);
  const pt = res.flatMap((r) => r.priceT);
  const inBand = pt.filter(([, x]) => x >= 0.5 && x <= 5).length / pt.length;
  out.push(`next single's price in minutes of kill income, sampled every 10 s: median ${fmt(q(pt.map((x) => x[1]), 0.5))}, p10 ${fmt(q(pt.map((x) => x[1]), 0.1))}, p90 ${fmt(q(pt.map((x) => x[1]), 0.9))}; share of play time in 0.5-5 min ${(100 * inBand).toFixed(0)}% (below 0.5: ${(100 * pt.filter(([, x]) => x < 0.5).length / pt.length).toFixed(0)}%)`);
  out.push('  by 10 min of play, median/p90: ' + Array.from({ length: 12 }, (_, k) => {
    const g = pt.filter(([tt]) => tt >= 600 * k && tt < 600 * (k + 1)).map((x) => x[1]);
    return g.length ? `${10 * k}-${10 * k + 10}: ${q(g, 0.5).toFixed(2)}/${q(g, 0.9).toFixed(2)}` : null;
  }).filter(Boolean).join(', '));
  const bought = res.map((r) => r.bought);
  out.push(`tickets bought per run: median ${q(bought, 0.5)}, p10 ${q(bought, 0.1)}, p90 ${q(bought, 0.9)}; next single's price at the end median ${formatNum(q(res.map((r) => ticketPrice(r.bought)), 0.5))} G`);
  // first-X medians count seeds that never got X as "never" (+Infinity), so a median stays honest
  const firstMed = (k) => fmt(q(res.map((r) => (r[k] === undefined ? Infinity : r[k] / 60)), 0.5));
  const share = (k) => (100 * res.filter((r) => r[k] !== undefined).length / seeds).toFixed(0);
  out.push(`R8: first epic+ median ${firstMed('firstEpic')} min (<= 15); first unique+ median ${firstMed('firstUnique')} min (<= 40); legend+ in ${share('firstLegend')}% of runs (30-70%); mythic in ${share('firstMythic')}% of runs (3-8%)`);
  out.push(`first legend+ median ${firstMed('firstLegend')} min; epic+ in ${share('firstEpic')}%, unique+ in ${share('firstUnique')}% of runs; boss-weapon swaps avg ${avg(res.map((r) => r.bossSwaps)).toFixed(1)}`);
  const er = {}; for (const r of res) er[r.endRarity] = (er[r.endRarity] || 0) + 1;
  out.push(`equipped rarity at the end: ${RARITIES.map((r) => `${r.name} ${er[r.id] || 0}`).join(', ')}`);
  const medBy = (f) => { const t = done.filter(f).map((r) => r.time); return `${fmt(q(t, 0.5))} (n=${t.length})`; };
  out.push(`median ending by end rarity: ${RARITIES.map((r) => `${r.name} ${medBy((x) => x.endRarity === r.id)}`).join(', ')}`);
  out.push(`median ending by destroys: 0-2 ${medBy((r) => r.destroys <= 2)}, 3-5 ${medBy((r) => r.destroys >= 3 && r.destroys <= 5)}, 6+ ${medBy((r) => r.destroys >= 6)}`);
  const fen = defd(res.map((r) => r.firstEnh)), sp = defd(res.map((r) => r.secondPull));
  out.push(`first enhance: median ${fmt(q(fen, 0.5))} s, p90 ${fmt(q(fen, 0.9))} s; second pull: median ${fmt(q(sp, 0.5))} s, p90 ${fmt(q(sp, 0.9))} s`);
  const fb = defd(res.map((r) => r.firstBuy)).map((x) => x / 60);
  out.push(`first bought ticket: median ${fmt(q(fb, 0.5))} min, p10 ${fmt(q(fb, 0.1))}, p90 ${fmt(q(fb, 0.9))} (n=${fb.length})`);
  const bare = res.map((r) => r.bare);
  out.push(`bare-hands time: median ${fmt(q(bare, 0.5))} s, p90 ${fmt(q(bare, 0.9))} s, max ${fmt(Math.max(...bare))} s`);
  const bl = res.map((r) => r.bestLv);
  out.push(`best enhance: median +${q(bl, 0.5)}, p10 +${q(bl, 0.1)}, p90 +${q(bl, 0.9)}, max +${Math.max(...bl)}; runs reaching +25 ${bl.filter((x) => x >= 25).length}, +30 ${bl.filter((x) => x >= 30).length}; avg enhance attempts ${avg(res.map((r) => r.enhances)).toFixed(0)}`);
  const pu = res.map((r) => r.protUsed);
  out.push(`protect tickets used: median ${q(pu, 0.5)}, p10 ${q(pu, 0.1)}, p90 ${q(pu, 0.9)}, avg ${avg(pu).toFixed(1)}; earned avg: shop ${avg(res.map((r) => r.protShop)).toFixed(1)}, boss ${avg(res.map((r) => r.protBoss)).toFixed(1)}, codex milestones ${avg(res.map((r) => r.protMile)).toFixed(1)}, codex sets ${avg(res.map((r) => r.protSet)).toFixed(1)}; left at the end median ${q(res.map((r) => r.protLeft), 0.5)}`);
  const cf = res.map((r) => r.codexFound);
  const setShare = RARITIES.map((R) => `${R.name} ${(100 * res.filter((r) => r.sets.includes(R.id)).length / seeds).toFixed(0)}%`).join(', ');
  out.push(`codex found at the end: median ${q(cf, 0.5)}/42, p10 ${q(cf, 0.1)}, p90 ${q(cf, 0.9)}; codex attack bonus median +${(100 * q(res.map((r) => r.codexAtk), 0.5)).toFixed(0)}%; sets completed: ${setShare}`);
  out.push('');
  out.push('stage reach time, median min:');
  let prev = 0, worst = 0;
  const ms = MILESTONES.map((m) => { const ts = defd(res.map((r) => r.reach[m])).map((x) => x / 60); return [`stage ${m}`, q(ts, 0.5), ts.length]; });
  ms.push(['ending', q(times, 0.5), times.length]);
  for (const [name, med, n] of ms) {
    const gap = med - prev; worst = Math.max(worst, gap);
    out.push(`  ${name.padEnd(9)} ${fmt(med).padStart(6)}  (+${fmt(gap)}, n=${n})`);
    prev = med;
  }
  out.push(`  longest 10-stage gap: ${fmt(worst)} min`);
  // per-seed zone times: zone k = stages 10k-9..10k including its boss, i.e. from
  // beating boss 10(k-1) (first reach of stage 10k-9; zone 1 from the start) to
  // beating boss 10k (first reach of stage 10k+1; zone 5 to the ending)
  const zoneT = (r, z) => { const a = z === 0 ? 0 : r.reach[10 * z + 1], b = z === 4 ? (r.done ? r.endT : undefined) : r.reach[10 * z + 11]; return a === undefined || b === undefined ? undefined : (b - a) / 60; };
  const zoneRows = [0, 1, 2, 3, 4].map((z) => defd(res.map((r) => zoneT(r, z))));
  out.push('zone times per seed (boss to boss, min): ' + zoneRows.map((g, z) => `Z${z + 1} (${10 * z + 1}-${10 * z + 10}) med ${fmt(q(g, 0.5))} p90 ${fmt(q(g, 0.9))}`).join(' | '));
  out.push(`  longest zone: median ${fmt(Math.max(...zoneRows.map((g) => q(g, 0.5))))}, p90 ${fmt(Math.max(...zoneRows.map((g) => q(g, 0.9))))} min; per seed, the longest zone median ${fmt(q(res.filter((r) => r.done).map((r) => Math.max(...[0, 1, 2, 3, 4].map((z) => zoneT(r, z)))), 0.5))} min`);
  // dwell at each boss stage (first reach of 10k -> first reach of 10k+1 / the ending): how much of a zone is the wall
  out.push('  of which at the boss stage (reach 10k -> beat its boss), med/p90: ' + [10, 20, 30, 40, 50].map((st) => {
    const g = defd(res.map((r) => { const a = r.reach[st], b = st === 50 ? (r.done ? r.endT : undefined) : r.reach[st + 1]; return a === undefined || b === undefined ? undefined : (b - a) / 60; }));
    return `${st}: ${fmt(q(g, 0.5))}/${fmt(q(g, 0.9))}`;
  }).join(', '));
  const gapRows = ['stage 10', 'stage 20', 'stage 30', 'stage 40', 'stage 50', 'ending'];
  out.push('milestone gaps per seed (min): ' + gapRows.map((name, i) => {
    const g = res.filter((r) => i < 5 ? r.reach[MILESTONES[i]] !== undefined : r.done).map((r) => {
      const a = i === 0 ? 0 : r.reach[MILESTONES[i - 1]], b = i < 5 ? r.reach[MILESTONES[i]] : r.endT;
      return (b - a) / 60;
    });
    return `${name.replace('stage ', '→')} med ${fmt(q(g, 0.5))} p90 ${fmt(q(g, 0.9))}`;
  }).join(' | '));
  out.push(`gold shop purchases per run: median ${q(res.map((r) => r.gsBuys), 0.5)}, p10 ${q(res.map((r) => r.gsBuys), 0.1)}, p90 ${q(res.map((r) => r.gsBuys), 0.9)}; levels at the end median 황금 손길 ${q(res.map((r) => r.gsBy.hand), 0.5)}, 행운의 주머니 ${q(res.map((r) => r.gsBy.pouch), 0.5)}, 상인의 인맥 ${q(res.map((r) => r.gsBy.merchant), 0.5)}, 미스틱 부적 ${q(res.map((r) => r.gsBy.charm), 0.5)} (bought in ${res.filter((r) => r.gsBy.charm > 0).length}/${seeds} runs)`);
  out.push(`avg boss timeouts per run: ${avg(res.map((r) => r.bossFails)).toFixed(1)}`);
  const eok = defd(res.map((r) => r.bigAt.eok)).map((x) => x / 60), jo = res.filter((r) => r.done && r.bigAt.jo !== undefined);
  out.push(`max hit median ${formatNum(q(res.map((r) => r.maxHit), 0.5))}; first ≥1억 at median ${fmt(q(eok, 0.5))} min (n=${eok.length}); ≥1조 at median ${fmt(q(jo.map((r) => r.bigAt.jo / 60), 0.5))} min (${jo.length}/${done.length} finished seeds before the ending)`);
  out.push(`final autoLv median ${q(res.map((r) => r.autoLv), 0.5)}; perm atk median +${(q(res.map((r) => r.perm.atk), 0.5) * 100).toFixed(0)}%, luck median +${(q(res.map((r) => r.perm.luck), 0.5) * 100).toFixed(0)}%p; stage moves avg ${avg(res.map((r) => r.moves)).toFixed(1)}`);
  if (process.env.SIM_DEBUG) {
    const corr = (xs, ys) => { const mx = avg(xs), my = avg(ys); let a = 0, b = 0, c = 0; for (let i = 0; i < xs.length; i++) { a += (xs[i] - mx) * (ys[i] - my); b += (xs[i] - mx) ** 2; c += (ys[i] - my) ** 2; } return a / Math.sqrt(b * c); };
    const lt = done.map((r) => Math.log(r.time));
    out.push(`  corr(log time, avg log mult first 30 min) ${corr(done.map((r) => r.logM), lt).toFixed(2)}; corr(log time, destroys) ${corr(done.map((r) => r.destroys), lt).toFixed(2)}`);
    const third = [...done].sort((a, b) => a.logM - b.logM); const k = Math.floor(third.length / 3);
    out.push(`  median time by mult tercile (low/mid/high): ${[third.slice(0, k), third.slice(k, 2 * k), third.slice(2 * k)].map((g) => fmt(q(g.map((r) => r.time), 0.5)) + ' (M~' + Math.exp(q(g.map((r) => r.logM), 0.5)).toFixed(1) + ')').join(' / ')}`);
  }
  if (process.env.SIM_DEBUG) out.push('  60 s kill income when a stage is first reached (median), next single price then: ' + [2, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((st) => {
    const inc = q(defd(res.map((r) => r.incAt[st])), 0.5); return `${st}: ${formatNum(inc)} (${formatNum(q(defd(res.map((r) => r.priceAt[st])), 0.5))})`; }).join(', '));
  if (process.env.SIM_DEBUG) for (const r of res.filter((x) => x.destroys > 15)) out.push(`  many destroys seed ${r.seed}: ${r.destroys} at levels ${r.destroyLvs.join(',')}; protect used ${r.protUsed}`);
  if (process.env.SIM_DEBUG) for (const r of res.filter((x) => x.bare > 60)) out.push(`  bare seed ${r.seed}: ${fmt(r.bare)} s, done ${r.done}, destroys ${r.destroys}, pulls ${r.pulls}`);
  if (process.env.SIM_DEBUG) for (const r of [...done].sort((a, b) => a.time - b.time).filter((_, i, a) => i < 8 || i >= a.length - 8))
    out.push(`  seed ${r.seed}: ${fmt(r.time)} min, destroys ${r.destroys}, pulls ${r.pulls}, end ${r.endRarity}, epic@${fmt(r.firstEpic / 60)} legend@${fmt(r.firstLegend / 60)}, rebuilds ${r.rebuilds}, best +${r.bestLv}, reach ${MILESTONES.map((m) => fmt(r.reach[m] / 60)).join('/')}`);
  out.push('');
  out.push(`(sim took ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`# Sword Forge balance sim (v2)\n\n${RUNS.map(summary).join('\n\n')}`);
}
