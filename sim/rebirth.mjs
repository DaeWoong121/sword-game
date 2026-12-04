// Rebirth-mode (환생모드) balance sim: chains 8 lives per seed at 3 clicks/s with the
// speedrun player policy of sim/simulate.mjs (runSeed) inside each life. Run: npm run sim
// (after the speedrun sim) or node sim/rebirth.mjs.
//   SIM_RB_SEEDS=30   seeds (each plays SIM_RB_LIVES lives)
//   SIM_RB_OFFSET=30  start at seed 1+OFFSET (hold-out check)
//   SIM_RB_LIVES=8    lives per seed
//   SIM_RB_CPS=3      clicks per second
//   SIM_RB_STALL=5    환생 when no new best stage for this many minutes (after stage 50)
//
// Policy between lives (and before the first): spend every 환생석 in the 환생 상점, always on the
// item with the lowest cost / weight (RB_WEIGHT: attack and gold first, start items after),
// until nothing is affordable.
// 환생 rule: once 환생 is possible (stage 50 reached) the player keeps going while the best
// stage still rises; when it has not risen for SIM_RB_STALL minutes (progress below
// 1 / SIM_RB_STALL stages per minute) the player is at the wall and does the 환생.
// A life also ends at RB_CAP_MIN minutes.
import { pathToFileURL } from 'node:url';
import { runSeed } from './simulate.mjs';
import { newRebirthGame, doRebirth, buyRebirthShop, rebirthStones, canRebirth } from '../src/rebirth.js';
import { REBIRTH_SHOP, rbCost, rbShopMaxed } from '../src/mode.js';
import { codexProgress } from '../src/logic.js';

const SEEDS = Number(process.env.SIM_RB_SEEDS) || 30;
const OFFSET = Number(process.env.SIM_RB_OFFSET) || 0;
const LIVES = Number(process.env.SIM_RB_LIVES) || 8;
const CPS = Number(process.env.SIM_RB_CPS) || 3;
const STALL_MIN = Number(process.env.SIM_RB_STALL) || 5;
const RB_CAP_MIN = 240;
// crit / critdmg are weighted by their small effect (+0.1%p crit is ~1/30 of a 단련 level, +2% crit
// damage ~1/5); 보관함 확장 does not help the sim's player (it sells down to 14 weapons anyway), so it
// is bought only when it is very cheap next to the rest.
export const RB_WEIGHT = { train: 1, blood: 1, gale: 0.6, crit: 0.05, critdmg: 0.25, craft: 0.5, legacy: 0.6, bless: 0.35, inherit: 0.6, vault: 0.05 };

export function spendStones(s) {
  let n = 0;
  for (;;) {
    let best = null, bv = Infinity;
    for (const it of REBIRTH_SHOP) {
      const c = rbCost(it.id, s.rb.shop[it.id]);
      if (c <= s.rb.stones && !rbShopMaxed(it.id, s.rb.shop[it.id]) && c / RB_WEIGHT[it.id] < bv) { bv = c / RB_WEIGHT[it.id]; best = it.id; }
    }
    if (!best || !buyRebirthShop(s, best)) return n;
    n++;
  }
}

// One seed: LIVES lives. Returns per-life { t50 (min, undefined if never), maxStage, stones, time (min) }.
export function runRebirthSeed(seed) {
  let s = newRebirthGame();
  const lives = [];
  for (let life = 1; life <= LIVES; life++) {
    spendStones(s);
    const shop = { ...s.rb.shop };
    let best = 0, lastUp = 0;
    const stop = (st, t) => {
      if (st.maxStage > best) { best = st.maxStage; lastUp = t; }
      return canRebirth(st) && t - lastUp >= STALL_MIN * 60;
    };
    const r = runSeed(seed * 100 + life, CPS, { state: s, stop, capMin: RB_CAP_MIN });
    s = r.state;
    const stones = rebirthStones(s);
    lives.push({ t50: r.reach[50] === undefined ? undefined : r.reach[50] / 60, maxStage: s.maxStage, stones, time: s.playTime / 60,
      shop, codex: codexProgress(s).found, bestLv: s.bestLv, charm: s.goldShop.charm || 0 });
    const next = doRebirth(s);
    if (!next) break; // never reached 50 within the cap
    s = next;
  }
  return lives;
}

const q = (arr, f) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(f * (a.length - 1) + 0.5))]; };
const fmt = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

export function rebirthSummary() {
  const t0 = Date.now();
  const all = [];
  for (let seed = 1 + OFFSET; seed <= SEEDS + OFFSET; seed++) all.push(runRebirthSeed(seed));
  const out = [`## 환생모드 — ${SEEDS} seeds${OFFSET ? ` (from ${OFFSET + 1})` : ''} x ${LIVES} lives, ${CPS} clicks/s, 환생 after ${STALL_MIN} min without a new best stage`, ''];
  out.push('| life | time to 50 (min) med [p10-p90] | max stage med [p10-p90] | 환생석 med | life length (min) med | total time (min) med | codex med |');
  out.push('|---|---|---|---|---|---|---|');
  const rows = [];
  for (let k = 0; k < LIVES; k++) {
    const L = all.map((x) => x[k]).filter(Boolean);
    const t50 = L.map((l) => (l.t50 === undefined ? Infinity : l.t50));
    const ms = L.map((l) => l.maxStage), st = L.map((l) => l.stones), tm = L.map((l) => l.time);
    const tot = all.filter((x) => x.length > k).map((x) => x.slice(0, k + 1).reduce((a, l) => a + l.time, 0));
    const row = { life: k + 1, t50: q(t50, 0.5), ms: q(ms, 0.5), st: q(st, 0.5), tm: q(tm, 0.5), tot: q(tot, 0.5) };
    rows.push(row);
    out.push(`| ${k + 1} | ${fmt(row.t50)} [${fmt(q(t50, 0.1))}-${fmt(q(t50, 0.9))}] | ${row.ms} [${q(ms, 0.1)}-${q(ms, 0.9)}] | ${row.st} | ${fmt(row.tm)} | ${fmt(row.tot)} | ${q(L.map((l) => l.codex), 0.5)} |`);
  }
  const shopEnd = all.map((x) => x[x.length - 1].shop);
  out.push('');
  out.push('환생 상점 levels in the last life (median): ' + REBIRTH_SHOP.map((it) => `${it.name} ${q(shopEnd.map((s) => s[it.id]), 0.5)}`).join(', '));
  const charm = all.flatMap((x) => x.map((l) => l.charm));
  out.push(`골드 강화 미스틱 부적 at the end of a life: median ${q(charm, 0.5)}, p90 ${q(charm, 0.9)}, max ${Math.max(...charm)} (of 13); last life median ${q(all.map((x) => x[x.length - 1].charm), 0.5)}`);
  const r = rows;
  const shrink = r.every((x, i) => i === 0 || x.t50 < r[i - 1].t50);
  out.push('');
  out.push('Targets: ' + [
    `life 1 reaches 50 in 60-95 min -> ${fmt(r[0].t50)} ${r[0].t50 >= 60 && r[0].t50 <= 95 ? '✓' : '✗'}`,
    `time to 50 shrinks every life -> ${shrink ? '✓' : '✗'}`,
    `life 5 reaches 50 in 15-35 min -> ${fmt(r[4] && r[4].t50)} ${r[4] && r[4].t50 >= 15 && r[4].t50 <= 35 ? '✓' : '✗'}`,
    `life 8 max stage >= life 3 + 10 -> ${r[7] && r[7].ms} vs ${r[2].ms} ${r[7] && r[7].ms >= r[2].ms + 10 ? '✓' : '✗'}`,
    `total time of ${LIVES} lives -> ${fmt(r[LIVES - 1] && r[LIVES - 1].tot)} min`,
  ].join(' · '));
  out.push('');
  out.push(`(rebirth sim took ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(rebirthSummary());
