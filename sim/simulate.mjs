// Balance simulator (v2: gacha weapons). Plays seeds with a realistic player policy
// at 3, 2 and 5 clicks/s and prints summary stats. Run: npm run sim
//   SIM_CPS=3          only this click rate
//   SIM_SEEDS=200      seeds for the 3 clicks/s run; SIM_SEEDS_ALT=100 for 2 and 5 clicks/s
//   SIM_OFFSET=200     start at seed 1+OFFSET (hold-out check)
//   SIM_SHARE=0.55     share of gold income the player sets aside for tickets
//   SIM_REBUILD=0      never switch to a weaker but higher-rarity weapon
//   SIM_TICKETS=literal  brief's ticket rule verbatim (stalls; see RESULT.md)
//   SIM_DEBUG=1        correlations + fastest/slowest seeds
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
//  - a pulled weapon is equipped if its weaponPower is higher, or if it has a higher base
//    multiplier and enhancing it back to the current power costs <= half of the current
//    weapon's next enhance (a player who pulls a better rarity rebuilds it).
//  - inventory >= 15: sell lowest weaponPower first (never the equipped one).
//  - enhance / protect / shard shop / auto: v1 policy. After a destroy go to recommendedStage.
//  - bosses: bossReady and (CPS x clickDamage + autoDps) x 30 s >= boss hp -> challengeBoss,
//    else keep farming. Boss hp is unknown before the first fight: the first time a boss is
//    ready the player challenges, sees the hp bar and retreats if it is hopeless.
//    Auto-advance stays on. One action per 0.3 s.
import { makeRng } from '../src/rng.js';
import { newState, curLv, equipped, weaponPower, tryEnhance, click, tick, buyAuto, buyShop, retreat,
  setStage, clickDamage, autoDps, hitsToKill, recommendedStage, bossReady, challengeBoss } from '../src/logic.js';
import { pull, pullCount, buyTickets, ticketCost, sell, equip } from '../src/gacha.js';
import { enhanceCost, autoCost, SHOP, MAX_LV, BOSS_TIME, INV_MAX, weaponById, RARITIES, swordAtk } from '../src/balance.js';
import { formatNum } from '../src/format.js';

const SEEDS = Number(process.env.SIM_SEEDS) || 200;
const OFFSET = Number(process.env.SIM_OFFSET) || 0;
const SEEDS_ALT = Number(process.env.SIM_SEEDS_ALT) || 100;
const ONLY_CPS = Number(process.env.SIM_CPS) || 0;
const LITERAL = process.env.SIM_TICKETS === 'literal';
const REBUILD = process.env.SIM_REBUILD !== '0';
const SINGLES_THEN_TEN = Number(process.env.SIM_SINGLES) || 10;
const TICKET_SHARE = Number(process.env.SIM_SHARE) || 0.55;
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
const baseMult = (it) => { const w = weaponById(it.id); return w.mult * RARITIES[rank(w.rarity)].mult; };

function canBuyShop(s, id) {
  const it = shopItem(id);
  if (id === 'protect' ? s.protect >= it.max : s.shopLv[id] >= it.max) return false;
  return s.shards >= it.cost(s.shopLv[id]);
}

// Gold to rebuild `it` from its level until it out-powers `power` (Infinity if it never does).
function rebuildCost(it, power) {
  let c = 0;
  for (let lv = it.lv; lv <= MAX_LV; lv++) {
    if (baseMult(it) * swordAtk(lv) >= power) return c;
    c += enhanceCost(lv);
  }
  return Infinity;
}

function sellDown(s, p, keep) {
  while (s.inv.length > keep) {
    let worst = null;
    for (const it of s.inv) if (it.uid !== s.equip && (!worst || weaponPower(it) < weaponPower(worst))) worst = it;
    if (!worst) return;
    const r = sell(s, worst.uid);
    if (!r.ok) return;
    p.sold++; p.soldGold += r.gold; p.purse += r.gold * (s.equip == null ? 1 : TICKET_SHARE);
  }
}

function doPull(s, rng, p, n, t) {
  if (INV_MAX - s.inv.length < pullCount(n)) sellDown(s, p, INV_MAX - pullCount(n));
  const r = pull(s, n, rng);
  if (!r.ok) return false;
  if (n === 10) { p.tens++; p.singles = 0; }
  for (const it of r.items) {
    p.pulls++;
    if (t < 1800) p.pulls30++; if (t < 3600) p.pulls60++;
    if (p.pulls === 2) p.secondPull = t;
    const rid = rarityOf(it);
    if (rid === 'epic' || rid === 'legend') p.firstEpic ??= t;
    if (rid === 'legend') p.firstLegend ??= t;
    const cur = equipped(s);
    if (!cur) { equip(s, it.uid); continue; }
    const cp = weaponPower(cur);
    if (weaponPower(it) > cp || (REBUILD && baseMult(it) > baseMult(cur) && rebuildCost(it, cp) <= 0.5 * enhanceCost(cur.lv))) {
      if (weaponPower(it) <= cp) { p.rebuilds++; p.relocate = true; }
      equip(s, it.uid);
    }
  }
  if (s.inv.length >= SELL_AT) sellDown(s, p, SELL_AT - 1);
  return true;
}

// One purchase/enhance/stage decision. Returns true if an action was taken.
function act(s, rng, p, t) {
  const bare = s.equip == null;
  // held tickets (free first ticket, boss rewards)
  if (s.tickets > 0) return doPull(s, rng, p, s.tickets >= 10 ? 10 : 1, t);
  // Stage select: after a destroy, or if this stage needs > 8 hits, drop to the
  // recommended stage; climb back toward maxStage as the weapon recovers.
  if (!(s.monster && s.monster.isBoss)) {
    const target = recommendedStage(s);
    const drop = (p.relocate || hitsToKill(s, s.stage) > 8) && target < s.stage;
    p.relocate = false;
    if ((drop || target > s.stage) && setStage(s, target)) { p.moves++; return true; }
  }
  for (const id of SHARD_ORDER) if (canBuyShop(s, id)) { buyShop(s, id); return true; }
  const tp = ticketCost(s, 1);
  const ec = curLv(s) < MAX_LV ? enhanceCost(curLv(s)) : Infinity;
  if (LITERAL) p.purse = s.gold;
  p.purse = Math.min(p.purse, s.gold);
  // tickets
  if (!bare && p.purse >= ticketCost(s, 10)) { // sells the weakest spares to make room
    const g0 = s.gold;
    if (buyTickets(s, 10)) { p.purse -= g0 - s.gold; p.ticketGold += g0 - s.gold; return doPull(s, rng, p, 10, t); }
  }
  if (p.purse >= tp && (bare || (tp <= 1.5 * ec && p.singles < SINGLES_THEN_TEN))) {
    p.singles++;
    const g0 = s.gold;
    if (buyTickets(s, 1)) { p.purse -= g0 - s.gold; p.ticketGold += g0 - s.gold; if (p.snap.length > 6) p.tpMin.push((g0 - s.gold) / ((p.killGold - p.snap[p.snap.length - 7]) || 1)); return doPull(s, rng, p, 1, t); }
  }
  if (bare) return false;
  // if tickets are dear next to the enhance, the purse may pay for the enhance
  const free = tp > 1.5 * ec ? s.gold : s.gold - p.purse;
  if (curLv(s) < MAX_LV && free >= ec) {
    const lv0 = curLv(s);
    const r = tryEnhance(s, rng);
    p.purse = Math.min(p.purse, s.gold);
    p.firstEnh ??= t;
    if (r.result === 'destroy') { p.relocate = true; p.destroyLvs.push(lv0); p.destroyZone[Math.min(4, Math.floor((s.stage - 1) / 10))]++; }
    return true;
  }
  const ac = autoCost(s.autoLv);
  if (s.gold - p.purse >= ac && (curLv(s) >= MAX_LV || ac < 0.5 * ec)) { buyAuto(s); p.purse = Math.min(p.purse, s.gold); return true; }
  return false;
}

function runSeed(seed, CPS) {
  const CLICK_EVERY = 1 / CPS;
  const rng = makeRng(seed);
  const s = newState();
  const p = { relocate: false, moves: 0, destroyLvs: [], destroyZone: [0, 0, 0, 0, 0], bossTries: 0, bossFights: 0,
    singles: 0, tens: 0, snap: [], tpMin: [], logM: 0, pulls30: 0, pulls60: 0, purse: 0, killGold: 0, bossTk: 0, ticketGold: 0, pulls: 0, sold: 0, soldGold: 0, rebuilds: 0, bare: 0, bossHp: {} };
  const reach = {};
  let nextClick = 0, nextAct = 0, maxHit = 0;
  const bigAt = {};
  const noteHit = (d) => { if (d > maxHit) { maxHit = d; if (d >= 1e8) bigAt.eok ??= s.playTime; if (d >= 1e12) bigAt.jo ??= s.playTime; } };
  const earn = (evs) => { for (const e of evs) if (e.type === 'kill') p.killGold += e.gold, p.bossTk += e.tickets || 0, p.purse += e.gold * (s.equip == null ? 1 : TICKET_SHARE); };
  const onEvents = (evs) => {
    for (const e of evs) {
      if (e.type === 'hit') noteHit(e.dmg);
      else if (e.type === 'stage') reach[e.stage] ??= s.playTime;
      else if (e.type === 'bossFail') p.bossTries++;
    }
    earn(evs);
  };
  const capT = CAP_MIN * 60;
  while (!s.cleared && s.playTime < capT) {
    const t = s.playTime;
    // boss: the player sees the boss hp bar once fighting; give up a hopeless fight
    if (s.monster && s.monster.isBoss && s.monster !== p.seenBoss) {
      p.seenBoss = s.monster;
      p.bossHp[s.stage] = s.monster.maxHp;
      if ((CPS * clickDamage(s) + autoDps(s)) * BOSS_TIME < s.monster.maxHp) retreat(s);
    }
    if (t >= nextAct - 1e-9) {
      let did = false;
      if (bossReady(s)) {
        const hp = p.bossHp[s.stage];
        if (hp === undefined || (CPS * clickDamage(s) + autoDps(s)) * BOSS_TIME >= hp) { challengeBoss(s); p.bossFights++; did = true; }
      }
      if (!did) did = act(s, rng, p, t);
      if (did) nextAct = t + REACT;
    }
    if (t >= nextClick - 1e-9) {
      nextClick = t + CLICK_EVERY;
      const r = click(s, rng);
      onEvents(r.events);
    }
    if (s.cleared) break;
    if (Math.round(s.playTime * 10) % 100 === 0) p.snap.push(p.killGold);
    if (s.equip == null) p.bare += DT;
    else if (t < 1800) p.logM += Math.log(baseMult(equipped(s))) * DT / 1800;
    onEvents(tick(s, DT, rng));
  }
  return { seed, done: s.cleared, time: s.playTime / 60, destroys: s.stats.destroys, bestLv: s.bestLv,
    enhances: s.stats.enhances, reach, maxHit, autoLv: s.autoLv, perm: s.perm, destroyLvs: p.destroyLvs,
    destroyZone: p.destroyZone, bossFails: p.bossTries, bigAt, moves: p.moves, firstEnh: p.firstEnh,
    pulls: p.pulls, secondPull: p.secondPull, firstEpic: p.firstEpic, firstLegend: p.firstLegend, bare: p.bare,
    sold: p.sold, soldGold: p.soldGold, rebuilds: p.rebuilds, endRarity: s.equip == null ? 'none' : rarityOf(equipped(s)),
    tens: p.tens, tpMin: p.tpMin, logM: p.logM, legends: s.stats.legends, pulls30: p.pulls30, pulls60: p.pulls60, killGold: p.killGold, ticketGold: p.ticketGold, bossTk: p.bossTk };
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
  out.push(`single ticket price in minutes of kill income (last 60 s): median ${fmt(q(tpm, 0.5))}, p10 ${fmt(q(tpm, 0.1))}, p90 ${fmt(q(tpm, 0.9))}`);
  const fe = defd(res.map((r) => r.firstEpic)), fl = defd(res.map((r) => r.firstLegend));
  out.push(`R7: first epic+ median ${fmt(q(fe, 0.5) / 60)} min (target <= 35); seeds with a legend before the ending ${(100 * res.filter((r) => r.done && r.firstLegend !== undefined).length / seeds).toFixed(0)}% (target >= 50%)`);
  out.push(`first epic+: median ${fmt(q(fe, 0.5) / 60)} min (${(100 * fe.length / seeds).toFixed(0)}% of seeds); first legend: median ${fmt(q(fl, 0.5) / 60)} min (${(100 * fl.length / seeds).toFixed(0)}% of seeds)`);
  const er = {}; for (const r of res) er[r.endRarity] = (er[r.endRarity] || 0) + 1;
  out.push(`equipped rarity at the end: ${RARITIES.map((r) => `${r.name} ${er[r.id] || 0}`).join(', ')}`);
  const medBy = (f) => { const t = done.filter(f).map((r) => r.time); return `${fmt(q(t, 0.5))} (n=${t.length})`; };
  out.push(`median ending by end rarity: ${RARITIES.map((r) => `${r.name} ${medBy((x) => x.endRarity === r.id)}`).join(', ')}`);
  out.push(`median ending by destroys: 0-2 ${medBy((r) => r.destroys <= 2)}, 3-5 ${medBy((r) => r.destroys >= 3 && r.destroys <= 5)}, 6+ ${medBy((r) => r.destroys >= 6)}`);
  const fen = defd(res.map((r) => r.firstEnh)), sp = defd(res.map((r) => r.secondPull));
  out.push(`first enhance: median ${fmt(q(fen, 0.5))} s, p90 ${fmt(q(fen, 0.9))} s; second pull: median ${fmt(q(sp, 0.5))} s, p90 ${fmt(q(sp, 0.9))} s`);
  const bare = res.map((r) => r.bare);
  out.push(`bare-hands time: median ${fmt(q(bare, 0.5))} s, p90 ${fmt(q(bare, 0.9))} s, max ${fmt(Math.max(...bare))} s`);
  out.push(`best enhance: median +${q(res.map((r) => r.bestLv), 0.5)}, max +${Math.max(...res.map((r) => r.bestLv))}; avg enhance attempts ${avg(res.map((r) => r.enhances)).toFixed(0)}`);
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
  if (process.env.SIM_DEBUG) for (const r of res.filter((x) => x.bare > 60)) out.push(`  bare seed ${r.seed}: ${fmt(r.bare)} s, done ${r.done}, destroys ${r.destroys}, pulls ${r.pulls}`);
  if (process.env.SIM_DEBUG) for (const r of [...done].sort((a, b) => a.time - b.time).filter((_, i, a) => i < 8 || i >= a.length - 8))
    out.push(`  seed ${r.seed}: ${fmt(r.time)} min, destroys ${r.destroys}, pulls ${r.pulls}, end ${r.endRarity}, epic@${fmt(r.firstEpic / 60)} legend@${fmt(r.firstLegend / 60)}, rebuilds ${r.rebuilds}, best +${r.bestLv}, reach ${MILESTONES.map((m) => fmt(r.reach[m] / 60)).join('/')}`);
  out.push('');
  out.push(`(sim took ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  return out.join('\n');
}

console.log(`# Sword Forge balance sim (v2)\n\n${RUNS.map(summary).join('\n\n')}`);
