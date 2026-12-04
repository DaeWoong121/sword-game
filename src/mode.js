// Game modes: 'speedrun' (the original game: stages 1..50, the ending, clear-time ranking)
// and 'rebirth' (환생모드: endless stages, 환생 for 환생석, a permanent 환생 상점).
// Every rule that differs between the modes goes through the small pure helpers here, so
// logic.js stays one game: in the speedrun they return the neutral value (x1, +0, STAGES),
// which keeps the speedrun bit-for-bit what it was (tests and sim/RESULT.md guard this).
// Top-level names are prefixed mode / rb / REBIRTH because the build concatenates every module.
import { STAGES, MAX_LV, CODEX_MILESTONES, INV_MAX, enhanceOdds } from './balance.js';

export const MODE_IDS = ['speedrun', 'rebirth'];
export const MODE_NAMES = { speedrun: '스피드런 모드', rebirth: '환생모드' };
export function modeOf(state) { return state && state.mode === 'rebirth' ? 'rebirth' : 'speedrun'; }
export function isRebirth(state) { return modeOf(state) === 'rebirth'; }

// 환생 is possible from this stage (the 마왕 stage); the endless stages stop at REBIRTH_MAX_STAGE.
export const REBIRTH_FROM = STAGES;
export const REBIRTH_MAX_STAGE = 999;
// Highest stage a state can reach: STAGES (speedrun) or REBIRTH_MAX_STAGE (rebirth).
export function stageCap(state) { return isRebirth(state) ? REBIRTH_MAX_STAGE : STAGES; }
// Highest enhance level: MAX_LV (speedrun) or REBIRTH_MAX_LV (rebirth: no practical cap).
export const REBIRTH_MAX_LV = 999;
export function maxLvOf(state) { return isRebirth(state) ? REBIRTH_MAX_LV : MAX_LV; }
// 도감 milestone levels reached by `lv`: +10/+20/+30, and in the rebirth mode every +10 above.
export function codexMilestonesFor(state, lv) {
  const out = CODEX_MILESTONES.filter((m) => lv >= m);
  if (isRebirth(state)) for (let m = MAX_LV + 10; m <= lv; m += 10) out.push(m);
  return out;
}
// ★ per full +10 above +MAX_LV: +42 -> '★', +55 -> '★★' ('' up to +39).
export function lvStars(lv) { const n = Math.floor(((lv || 0) - MAX_LV) / 10); return n > 0 ? '★'.repeat(Math.min(n, 99)) : ''; }
// '+42 ★' / '+27'
export function lvLabel(lv) { const s = lvStars(lv); return `+${lv}${s ? ' ' + s : ''}`; }

// ---- 환생 상점 (bought with 환생석, permanent, no level cap) ----
// cost(lv) = round(base x growth^lv) + lv (lv = levels bought so far). Effects are small per level and
// grow without a cap, but stay finite at any level (test: lv 1000):
//  train:   attack x (1 + 5% x lv)
//  blood:   gold x (1 + 5% x lv)
//  legacy:  start gold of a new life: 300 x lv^2
//  bless:   start tickets of a new life: +1 every 2 levels
//  craft:   enhance success +0.2%p x lv (the destroy chance is untouched, so the
//           50%-of-base destroy floor holds; success never exceeds 1 - destroy)
//  gale:    auto attack speed x (1 + 3% x lv)
//  inherit: share of each gold-shop level kept into a new life: 1 - 0.97^lv (-> 100%)
//  crit:    crit chance +0.1%p x lv (small on purpose; the total crit chance stops at 100%)
//  critdmg: crit damage x (1 + 2% x lv) on top of the base x3
//  vault:   보관함 +1 slot x lv, at most RB_VAULT_MAX levels (20 -> 100 slots; the grid scrolls)
// next: when the effect applies ('now' at once, 'life' from the next life on).
export const REBIRTH_SHOP = [
  { id: 'train', name: '단련', desc: '공격력이 영구히 올라요', base: 4, growth: 1.13, next: 'now' },
  { id: 'blood', name: '상인의 피', desc: '골드 획득이 영구히 늘어요', base: 4, growth: 1.13, next: 'now' },
  { id: 'gale', name: '질풍', desc: '자동 공격이 빨라져요', base: 5, growth: 1.15, next: 'now' },
  { id: 'crit', name: '급소 간파', desc: '치명타 확률이 조금 올라요', base: 4, growth: 1.12, next: 'now' },
  { id: 'critdmg', name: '치명 일격', desc: '치명타 피해가 올라요', base: 4, growth: 1.12, next: 'now' },
  { id: 'craft', name: '장인의 손', desc: '강화 성공 확률이 올라요 (파괴 확률은 그대로)', base: 6, growth: 1.17, next: 'now' },
  { id: 'legacy', name: '유산', desc: '새 삶을 골드를 들고 시작해요', base: 3, growth: 1.17, next: 'life' },
  { id: 'bless', name: '축복', desc: '새 삶을 뽑기권을 더 들고 시작해요 (2레벨마다 +1장)', base: 5, growth: 1.21, next: 'life' },
  { id: 'inherit', name: '계승', desc: '새 삶에 골드 강화 레벨 일부를 가져가요', base: 8, growth: 1.18, next: 'life' },
  { id: 'vault', name: '보관함 확장', desc: '보관함 칸이 늘어나요 (최대 +80칸)', base: 3, growth: 1.07, next: 'now' },
];
export const RB_VAULT_MAX = 80;
export const REBIRTH_SHOP_IDS = REBIRTH_SHOP.map((x) => x.id);
export function rbShopItem(id) { return REBIRTH_SHOP.find((x) => x.id === id); }
const rbFin = (v) => (Number.isFinite(v) ? v : Number.MAX_VALUE);
export function rbCost(id, lv) {
  const it = rbShopItem(id);
  if (!it) return Infinity;
  const n = Math.max(0, Math.floor(lv || 0));
  return rbFin(Math.round(it.base * Math.pow(it.growth, n)) + n); // + n: every level dearer than the last
}
// Effect of `lv` levels (see REBIRTH_SHOP): a fraction for train/blood/craft/gale/inherit,
// gold for legacy, a ticket count for bless.
export function rbEffect(id, lv) {
  const n = Math.max(0, Math.floor(lv || 0));
  switch (id) {
    case 'train': case 'blood': return Math.round(0.05 * n * 1e6) / 1e6;
    case 'gale': return Math.round(0.03 * n * 1e6) / 1e6;
    case 'craft': return Math.round(0.002 * n * 1e6) / 1e6;
    case 'crit': return Math.round(0.001 * n * 1e6) / 1e6;
    case 'critdmg': return Math.round(0.02 * n * 1e6) / 1e6;
    case 'vault': return Math.min(RB_VAULT_MAX, n);
    case 'legacy': return 300 * n * n;
    case 'bless': return Math.floor(n / 2);
    case 'inherit': return 1 - Math.pow(0.97, n);
    default: return 0;
  }
}

// 장인의 손 only turns 'down' into 'success', so it stops mattering once it covers the largest
// down chance of any level (36.5%p at +15): from there it is at its full effect and not sold.
export const RB_CRAFT_USEFUL = Math.max(...Array.from({ length: MAX_LV + 2 }, (_, lv) => enhanceOdds(lv).down));
// 보관함 확장 stops at RB_VAULT_MAX levels. Every other item has no cap.
export function rbShopMaxed(id, lv) {
  if (id === 'vault') return (lv || 0) >= RB_VAULT_MAX;
  return id === 'craft' && rbEffect('craft', lv) >= RB_CRAFT_USEFUL - 1e-9;
}

// The rebirth-only part of a state (state.rb): kept across lives.
//  count: rebirths done · stones: 환생석 held · bestStage: highest stage ever reached
//  shop: 환생 상점 levels · demonRun: the stage 50 마왕 fell in this life
//  demonPaid: the 마왕 첫 격파 bonus was paid (once ever) · totalTime: play seconds of past lives
//  stonesEarned: 환생석 ever earned · lastStones / lastStage: the last 환생
//  rankStage / rankRebirths: the record last sent to the 환생 ranking (0 = never)
export function rbNew() {
  return {
    count: 0, stones: 0, bestStage: 1, shop: Object.fromEntries(REBIRTH_SHOP_IDS.map((id) => [id, 0])),
    demonRun: false, demonPaid: false, totalTime: 0, stonesEarned: 0, lastStones: 0, lastStage: 0,
    rankStage: 0, rankRebirths: 0,
  };
}
export function rbLv(state, id) { return (isRebirth(state) && state.rb && state.rb.shop && state.rb.shop[id]) || 0; }

// Mode multipliers used by logic.js (1 / 0 in the speedrun).
export function modeAtkMult(state) { return isRebirth(state) ? 1 + rbEffect('train', rbLv(state, 'train')) : 1; }
export function modeGoldMult(state) { return isRebirth(state) ? 1 + rbEffect('blood', rbLv(state, 'blood')) : 1; }
export function modeAutoMult(state) { return isRebirth(state) ? 1 + rbEffect('gale', rbLv(state, 'gale')) : 1; }
export function modeLuck(state) { return isRebirth(state) ? rbEffect('craft', rbLv(state, 'craft')) : 0; }
export function modeCrit(state) { return isRebirth(state) ? rbEffect('crit', rbLv(state, 'crit')) : 0; }
export function modeCritMult(state) { return isRebirth(state) ? 1 + rbEffect('critdmg', rbLv(state, 'critdmg')) : 1; }
// 보관함 size: INV_MAX, plus the 보관함 확장 levels in the rebirth mode.
export function invMax(state) { return INV_MAX + (isRebirth(state) ? rbEffect('vault', rbLv(state, 'vault')) : 0); }

// Look of an endless stage: the five zones repeat every 50 stages; each lap (1 = stages
// 51..100, ...) gets its own tint and a name prefix. Lap 0 = the original stages 1..50.
export const REBIRTH_LAPS = [
  null,
  { name: '심연의', tint: '#3a6aff' },
  { name: '핏빛', tint: '#ff2a3a' },
  { name: '황혼의', tint: '#ffb02a' },
  { name: '독무의', tint: '#3aff7a' },
  { name: '공허의', tint: '#c04aff' },
];
export function rbLap(stage) { return stage > STAGES ? Math.floor((stage - 1) / STAGES) : 0; }
export function rbLapLook(stage) {
  const lap = rbLap(stage);
  if (!lap) return null;
  const L = REBIRTH_LAPS[1 + ((lap - 1) % (REBIRTH_LAPS.length - 1))];
  return { lap, name: L.name, tint: L.tint };
}
// Stage the zone art of `stage` repeats (1..STAGES).
export function rbZoneStage(stage) { return stage > STAGES ? ((stage - 1) % STAGES) + 1 : stage; }
