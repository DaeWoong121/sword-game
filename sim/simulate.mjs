// Balance simulator: plays 200 seeds with two player policies at several click
// rates and prints summary stats for each. Run: npm run sim
//   SIM_CPS=3      only this click rate (default: smart @ 2/3/5 clicks/s, spec @ 3)
//   SIM_POLICY=smart|spec   only this policy
//  - spec:  the brief's policy verbatim (after a boss timeout, retries the boss after
//           every enhance success).
//  - smart: same, but only fights a boss it can expect to beat (realistic player).
import { makeRng } from '../src/rng.js';
import { newState, curLv, tryEnhance, click, tick, buyAuto, buyShop, retreat, setStage, swordOf, clickDamage, autoDps, hitsToKill, recommendedStage } from '../src/logic.js';
import { enhanceCost, autoCost, monsterHp, SWORDS, SHOP, MAX_LV, BOSS_TIME, CRIT_CHANCE, CRIT_MULT } from '../src/balance.js';
import { formatNum } from '../src/format.js';

const SEEDS = Number(process.env.SIM_SEEDS) || 200;
const ONLY_POLICY = process.env.SIM_POLICY, ONLY_CPS = Number(process.env.SIM_CPS) || 0;
// [policy, clicks per second] runs; R8: the realistic rate is 3 clicks/s.
const RUNS = [['smart', 3], ['smart', 2], ['smart', 5], ['spec', 3]]
  .map(([pol, cps]) => [pol, ONLY_CPS || cps])
  .filter(([pol], i, a) => (!ONLY_POLICY || pol === ONLY_POLICY) && a.findIndex((x) => x[0] === pol && x[1] === a[i][1]) === i);
const CAP_MIN = 300;
const DT = 0.1;
const REACT = 0.3;         // at most one purchase/enhance per 0.3 s
const MILESTONES = [10, 20, 30, 40, 50];
const SHARD_ORDER = ['protect', 'atk', 'luck', 'gold'];
const shopItem = (id) => SHOP.find((x) => x.id === id);

function canBuyShop(s, id) {
  const it = shopItem(id);
  if (id === 'protect' ? s.protect >= it.max : s.shopLv[id] >= it.max) return false;
  return s.shards >= it.cost(s.shopLv[id]);
}

const hitsAt = hitsToKill;
// TEMP (Task 1): with no weapon, hand the player a +0 common sword (stand-in for
// the free first pull / gacha until Task 4 reworks the sim policy).
function armIfEmpty(s) {
  if (s.inv.length) return;
  s.inv.push({ uid: s.nextUid, id: 'rusty_sword', lv: 0 });
  s.equip = s.nextUid++;
}
// The game's 추천 rule: highest reached stage whose normal monsters die in <= 5 hits.
const farmStage = recommendedStage;

// One purchase/enhance/stage decision. Returns true if an action was taken.
function act(s, rng, p) {
  // Stage select: after a destroy, or if this stage needs > 8 hits, drop to the
  // best farmable stage; climb back toward maxStage as the sword recovers.
  if (!(s.monster && s.monster.isBoss)) {
    const target = farmStage(s);
    const drop = (p.relocate || hitsAt(s, s.stage) > 8) && target < s.stage;
    p.relocate = false;
    if ((drop || target > s.stage) && setStage(s, target)) { p.moves++; return true; }
  }
  // Shards: protect -> atk -> luck -> gold (first affordable).
  for (const id of SHARD_ORDER) if (canBuyShop(s, id)) { buyShop(s, id); return true; }
  if (curLv(s) < MAX_LV) {
    const cost = enhanceCost(curLv(s));
    if (s.gold >= cost) {
      // risky enhance: protect ticket preferred (bought above if affordable)
      const r = tryEnhance(s, rng);
      if (r.result === 'success') p.gate = true;
      if (r.result === 'destroy') { armIfEmpty(s); p.relocate = true; p.destroyLvs.push(p.prevLv); p.destroyZone[Math.min(4, Math.floor((s.stage - 1) / 10))]++; }
      return true;
    }
  }
  const ac = autoCost(s.autoLv);
  if (s.gold >= ac && (curLv(s) >= MAX_LV || ac < 0.5 * enhanceCost(curLv(s)))) { buyAuto(s); return true; }
  return false;
}

function runSeed(seed, SMART, CPS) {
  const CLICK_EVERY = 1 / CPS;
  const rng = makeRng(seed);
  const s = newState();
  armIfEmpty(s);
  const p = { gate: true, relocate: false, moves: 0, destroyLvs: [], prevLv: 0, destroyZone: [0, 0, 0, 0, 0], bossTries: 0 };
  const reach = {};
  const tierAt = { [swordOf(0).spriteId]: 0 };
  let nextClick = 0, nextAct = 0, maxHit = 0;
  const dmg = { click: [0, 0, 0, 0, 0, 0], auto: [0, 0, 0, 0, 0, 0] }; // 15-min windows, last = 75m+
  const arrive = {}; // stage -> normal monster hp / click damage on first arrival
  const onStage = () => { arrive[s.stage] ??= hitsAt(s, s.stage); };
  const bigAt = {}; // 1e8 / 1e12 -> first time the biggest hit reached it
  const noteHit = (d) => { if (d > maxHit) { maxHit = d; if (d >= 1e8) bigAt.eok ??= s.playTime; if (d >= 1e12) bigAt.jo ??= s.playTime; } };
  const capT = CAP_MIN * 60;
  while (!s.cleared && s.playTime < capT) {
    const t = s.playTime;
    const half = Math.min(5, Math.floor(t / 900));
    // boss gating: after a failed boss, farm until an enhance success
    if (SMART && s.monster && s.monster.isBoss && s.monster !== p.seenBoss) {
      p.seenBoss = s.monster; // judge each new boss once, at first sight
      const dps = (CPS * clickDamage(s) + autoDps(s)) * (1 + CRIT_CHANCE * (CRIT_MULT - 1));
      // a maxed sword cannot improve by enhancing: keep retrying (auto attacks grow)
      p.gate = curLv(s) >= MAX_LV || dps * BOSS_TIME * 0.9 >= s.monster.maxHp;
    }
    if (s.monster && s.monster.isBoss && !p.gate) retreat(s);
    if (t >= nextAct - 1e-9) {
      p.prevLv = curLv(s);
      const n0 = s.stats.enhances;
      if (act(s, rng, p)) nextAct = t + REACT;
      if (n0 === 0 && s.stats.enhances > 0) p.firstEnh = t;
      const sp = swordOf(curLv(s)).spriteId;
      if (!(sp in tierAt)) tierAt[sp] = t;
    }
    if (s.monster && s.monster.isBoss && !p.gate) retreat(s);
    if (t >= nextClick - 1e-9) {
      nextClick = t + CLICK_EVERY;
      const r = click(s, rng);
      dmg.click[half] += r.dmg; noteHit(r.dmg);
      for (const e of r.events) if (e.type === 'stage') { reach[e.stage] ??= s.playTime; onStage(); }
      if (r.events.some((e) => e.type === 'kill' && e.isBoss)) p.gate = true;
    }
    if (s.cleared) break;
    const evs = tick(s, DT, rng);
    for (const e of evs) {
      if (e.type === 'hit') { dmg.auto[half] += e.dmg; noteHit(e.dmg); }
      else if (e.type === 'stage') { reach[e.stage] ??= s.playTime; onStage(); }
      else if (e.type === 'bossFail') { p.gate = curLv(s) >= MAX_LV; p.bossTries++; }
    }
  }
  return { seed, done: s.cleared, time: s.playTime / 60, destroys: s.stats.destroys, bestLv: s.bestLv,
    enhances: s.stats.enhances, reach, tierAt, maxHit, dmg, autoLv: s.autoLv, perm: s.perm, destroyLvs: p.destroyLvs, destroyZone: p.destroyZone, bossFails: p.bossTries, hitsAt: arrive, bigAt, moves: p.moves, firstEnh: p.firstEnh };
}

const q = (arr, f) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(f * (a.length - 1) + 0.5))]; };
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

function summary([policy, cps]) {
const t0 = Date.now();
const res = [];
for (let seed = 1; seed <= SEEDS; seed++) res.push(runSeed(seed, policy === 'smart', cps));
const done = res.filter((r) => r.done);
const times = done.map((r) => r.time);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const out = [];
out.push(`## policy: ${policy} @ ${cps} clicks/s${policy === 'smart' ? ' (only fights winnable bosses — realistic player)' : ' (brief policy verbatim)'} — ${SEEDS} seeds, cap ${CAP_MIN} min`);
out.push('');
out.push(`ending time (min): median ${fmt(q(times, 0.5))}, p10 ${fmt(q(times, 0.1))}, p90 ${fmt(q(times, 0.9))}  (min ${fmt(Math.min(...times))}, max ${fmt(Math.max(...times))})`);
out.push(`unfinished seeds (>${CAP_MIN} min): ${SEEDS - done.length}`);
out.push(`avg destroys: ${avg(res.map((r) => r.destroys)).toFixed(2)}  (p10 ${q(res.map((r) => r.destroys), 0.1)}, p90 ${q(res.map((r) => r.destroys), 0.9)}, 0-destroy seeds: ${res.filter((r) => r.destroys === 0).length}, max ${Math.max(...res.map((r) => r.destroys))})`);
const byD = (lo, hi) => { const t = done.filter((r) => r.destroys >= lo && r.destroys <= hi).map((r) => r.time); return `${fmt(q(t, 0.5))} (n=${t.length})`; };
out.push(`median ending by destroys: 0-1 → ${byD(0, 1)}, 2-3 → ${byD(2, 3)}, 4-6 → ${byD(4, 6)}, 7+ → ${byD(7, 1e9)}`);
const allDl = res.flatMap((r) => r.destroyLvs);
out.push(`destroyed-at level median ${q(allDl, 0.5) ?? '-'}, range ${allDl.length ? Math.min(...allDl) + '..' + Math.max(...allDl) : '-'}`);
out.push(`first enhance at: median ${fmt(q(res.map((r) => r.firstEnh).filter((x) => x !== undefined), 0.5))} s, p90 ${fmt(q(res.map((r) => r.firstEnh).filter((x) => x !== undefined), 0.9))} s`);
out.push(`best enhance: median +${q(res.map((r) => r.bestLv), 0.5)}, max +${Math.max(...res.map((r) => r.bestLv))}`);
out.push(`avg enhance attempts: ${avg(res.map((r) => r.enhances)).toFixed(0)}`);
out.push('');
out.push('stage reach time, median min (all seeds that reached it):');
let prev = 0, worst = 0;
const ms = MILESTONES.map((m) => {
  const ts = res.map((r) => r.reach[m]).filter((x) => x !== undefined).map((x) => x / 60);
  return [`stage ${m}`, q(ts, 0.5), ts.length];
});
ms.push(['ending', q(times, 0.5), times.length]);
for (const [name, med, n] of ms) {
  const gap = med - prev; worst = Math.max(worst, gap);
  out.push(`  ${name.padEnd(9)} ${fmt(med).padStart(6)}  (+${fmt(gap)}, n=${n})`);
  prev = med;
}
out.push(`  longest 10-stage gap: ${fmt(worst)} min`);
out.push(`avg destroys by zone (stages 1-10, 11-20, ...): ${[0, 1, 2, 3, 4].map((z) => avg(res.map((r) => r.destroyZone[z])).toFixed(2)).join(' / ')}`);
out.push(`avg boss timeouts per run: ${avg(res.map((r) => r.bossFails)).toFixed(1)} (~${(avg(res.map((r) => r.bossFails)) * 0.5).toFixed(0)} min spent in lost boss fights)`);
out.push('');
out.push('sword tier first reached, median min:');
const tierMed = [];
for (const sw of SWORDS) {
  const ts = res.map((r) => r.tierAt[sw.spriteId]).filter((x) => x !== undefined).map((x) => x / 60);
  tierMed.push(q(ts, 0.5));
  out.push(`  +${String(sw.minLv).padStart(2)} ${sw.name.padEnd(6)} ${fmt(q(ts, 0.5)).padStart(6)}  (n=${ts.length})`);
}
const gaps = tierMed.slice(1).map((t, i) => t - tierMed[i]).filter(Number.isFinite);
out.push(`  minutes between tiers: ${gaps.map(fmt).join(', ')}  (median ${fmt(q(gaps, 0.5))}, max ${fmt(Math.max(...gaps))})`);
out.push('');
const share = (h) => { const rs = res.filter((r) => r.dmg.auto[h] + r.dmg.click[h] > 0); return avg(rs.map((r) => r.dmg.auto[h] / (r.dmg.auto[h] + r.dmg.click[h]))); };
out.push(`auto damage share by 15-min window (0-15, 15-30, ..., 75+): ${[0, 1, 2, 3, 4, 5].map((h) => (share(h) * 100).toFixed(0) + '%').join(' / ')}`);
out.push(`max hit: median ${formatNum(q(res.map((r) => r.maxHit), 0.5))}; biggest hit first ≥1억 at median ${fmt(q(res.map((r) => r.bigAt.eok).filter((x) => x !== undefined).map((x) => x / 60), 0.5))} min (n=${res.filter((r) => r.bigAt.eok !== undefined).length}), ≥1조 at ${fmt(q(res.map((r) => r.bigAt.jo).filter((x) => x !== undefined).map((x) => x / 60), 0.5))} min (n=${res.filter((r) => r.bigAt.jo !== undefined).length})`);
out.push(`avg stage-select moves per run: ${avg(res.map((r) => r.moves)).toFixed(1)}`);
out.push(`final autoLv median ${q(res.map((r) => r.autoLv), 0.5)}; perm atk median +${(q(res.map((r) => r.perm.atk), 0.5) * 100).toFixed(0)}%, luck median +${(q(res.map((r) => r.perm.luck), 0.5) * 100).toFixed(0)}%p`);
const zoneHits = [0, 1, 2, 3, 4].map((z) => {
  const per = res.map((r) => { const v = []; for (let st = z * 10 + 1; st <= z * 10 + 10; st++) if (r.hitsAt[st] !== undefined) v.push(r.hitsAt[st]); return v.length ? avg(v) : undefined; }).filter((x) => x !== undefined);
  return fmt(q(per, 0.5));
});
out.push(`normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: ${zoneHits.join(' / ')}`);
out.push('');
out.push(`(sim took ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
return out.join('\n');
}

console.log(`# Sword Forge balance sim\n\n${RUNS.map(summary).join('\n\n')}`);
