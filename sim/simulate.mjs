// Balance simulator: plays 200 seeds with a fixed "reasonable player" policy and
// prints summary stats. Run: npm run sim
import { makeRng } from '../src/rng.js';
import { newState, tryEnhance, click, tick, buyAuto, buyShop, retreat, swordOf } from '../src/logic.js';
import { enhanceOdds, enhanceCost, autoCost, SWORDS, SHOP, MAX_LV, STAGES, KILLS_PER_STAGE } from '../src/balance.js';
import { formatNum } from '../src/format.js';

const SEEDS = 200;
const CAP_MIN = 300;
const DT = 0.1;
const CLICK_EVERY = 0.2;   // 5 clicks/s
const REACT = 0.3;         // at most one purchase/enhance per 0.3 s
const MILESTONES = [10, 20, 30, 40, 50];
const SHARD_ORDER = ['protect', 'atk', 'luck', 'gold'];
const PROTECT_MAX = SHOP.find((x) => x.id === 'protect').max;
const shopItem = (id) => SHOP.find((x) => x.id === id);

function canBuyShop(s, id) {
  const it = shopItem(id);
  if (id === 'protect' ? s.protect >= it.max : s.shopLv[id] >= it.max) return false;
  return s.shards >= it.cost(s.shopLv[id]);
}

// One purchase/enhance decision. Returns true if an action was taken.
function act(s, rng, p) {
  // Shards: protect -> atk -> luck -> gold (first affordable).
  for (const id of SHARD_ORDER) if (canBuyShop(s, id)) { buyShop(s, id); return true; }
  if (s.lv < MAX_LV) {
    const cost = enhanceCost(s.lv);
    if (s.gold >= cost) {
      // risky enhance: protect ticket preferred (bought above if affordable)
      const r = tryEnhance(s, rng);
      if (r.result === 'success') p.gate = true;
      if (r.result === 'destroy') p.destroyLvs.push(p.prevLv);
      return true;
    }
  }
  const ac = autoCost(s.autoLv);
  if (s.gold >= ac && (s.lv >= MAX_LV || ac < 0.5 * enhanceCost(s.lv))) { buyAuto(s); return true; }
  return false;
}

function runSeed(seed) {
  const rng = makeRng(seed);
  const s = newState();
  const p = { gate: true, destroyLvs: [], prevLv: 0 };
  const reach = {};
  const tierAt = { [swordOf(0).spriteId]: 0 };
  let nextClick = 0, nextAct = 0, maxHit = 0;
  const dmg = { click: [0, 0], auto: [0, 0] }; // [first half(<45m), second half]
  const capT = CAP_MIN * 60;
  while (!s.cleared && s.playTime < capT) {
    const t = s.playTime;
    const half = t < 45 * 60 ? 0 : 1;
    // boss gating: after a failed boss, farm until an enhance success
    if (s.monster && s.monster.isBoss && !p.gate) retreat(s);
    if (t >= nextAct - 1e-9) {
      p.prevLv = s.lv;
      if (act(s, rng, p)) nextAct = t + REACT;
      const sp = swordOf(s.lv).spriteId;
      if (!(sp in tierAt)) tierAt[sp] = t;
    }
    if (s.monster && s.monster.isBoss && !p.gate) retreat(s);
    if (t >= nextClick - 1e-9) {
      nextClick = t + CLICK_EVERY;
      const r = click(s, rng);
      dmg.click[half] += r.dmg; if (r.dmg > maxHit) maxHit = r.dmg;
      for (const e of r.events) if (e.type === 'stage') reach[e.stage] ??= s.playTime;
      if (r.events.some((e) => e.type === 'kill' && e.isBoss)) p.gate = true;
    }
    if (s.cleared) break;
    const evs = tick(s, DT, rng);
    for (const e of evs) {
      if (e.type === 'hit') { dmg.auto[half] += e.dmg; if (e.dmg > maxHit) maxHit = e.dmg; }
      else if (e.type === 'stage') reach[e.stage] ??= s.playTime;
      else if (e.type === 'bossFail') p.gate = false;
    }
  }
  return { seed, done: s.cleared, time: s.playTime / 60, destroys: s.stats.destroys, bestLv: s.bestLv,
    enhances: s.stats.enhances, reach, tierAt, maxHit, dmg, autoLv: s.autoLv, perm: s.perm, destroyLvs: p.destroyLvs };
}

const q = (arr, f) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(f * (a.length - 1) + 0.5))]; };
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

const t0 = Date.now();
const res = [];
for (let seed = 1; seed <= SEEDS; seed++) res.push(runSeed(seed));
const done = res.filter((r) => r.done);
const times = done.map((r) => r.time);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const out = [];
out.push(`# Sword Forge balance sim (${SEEDS} seeds, cap ${CAP_MIN} min)`);
out.push('');
out.push(`ending time (min): median ${fmt(q(times, 0.5))}, p10 ${fmt(q(times, 0.1))}, p90 ${fmt(q(times, 0.9))}  (min ${fmt(Math.min(...times))}, max ${fmt(Math.max(...times))})`);
out.push(`unfinished seeds (>${CAP_MIN} min): ${SEEDS - done.length}`);
out.push(`avg destroys: ${avg(res.map((r) => r.destroys)).toFixed(2)}  (0-destroy seeds: ${res.filter((r) => r.destroys === 0).length}, max ${Math.max(...res.map((r) => r.destroys))})`);
const allDl = res.flatMap((r) => r.destroyLvs);
out.push(`destroyed-at level median ${q(allDl, 0.5) ?? '-'}, range ${allDl.length ? Math.min(...allDl) + '..' + Math.max(...allDl) : '-'}`);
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
out.push('');
out.push('sword tier first reached, median min:');
for (const sw of SWORDS) {
  const ts = res.map((r) => r.tierAt[sw.spriteId]).filter((x) => x !== undefined).map((x) => x / 60);
  out.push(`  +${String(sw.minLv).padStart(2)} ${sw.name.padEnd(6)} ${fmt(q(ts, 0.5)).padStart(6)}  (n=${ts.length})`);
}
out.push('');
const share = (h) => avg(res.map((r) => { const a = r.dmg.auto[h], c = r.dmg.click[h]; return a + c > 0 ? a / (a + c) : 0; }));
out.push(`auto damage share: first 45 min ${(share(0) * 100).toFixed(0)}%, after ${(share(1) * 100).toFixed(0)}%`);
out.push(`max hit: median ${formatNum(q(res.map((r) => r.maxHit), 0.5))}`);
out.push(`final autoLv median ${q(res.map((r) => r.autoLv), 0.5)}; perm atk median +${(q(res.map((r) => r.perm.atk), 0.5) * 100).toFixed(0)}%, luck median +${(q(res.map((r) => r.perm.luck), 0.5) * 100).toFixed(0)}%p`);
out.push('');
out.push(`(sim took ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
console.log(out.join('\n'));
