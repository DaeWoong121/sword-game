// Balance tables, tuned by sim/simulate.mjs (see sim/RESULT.md).
export const MAX_LV = 30;

// ---- Weapons (v2: gacha) ---- tuned by the Task 5b sim (sim/RESULT.md).
// rate: gacha chance (sums to 1); mult: power multiplier; sellBase: sell price at +0.
// Mults stay close together (~1.35x per step, under half an enhance level) so the run
// time tolerates gacha luck; the rarer weapons stand out by their stronger traits.
export const RARITIES = [
  { id: 'common',   name: '커먼',   mult: 1,    rate: 0.62065, color: '#b8b8b8', sellBase: 4 },
  { id: 'uncommon', name: '언커먼', mult: 1.35, rate: 0.250, color: '#5fd35f', sellBase: 6 },
  { id: 'rare',     name: '레어',   mult: 1.85, rate: 0.086, color: '#4fa3ff', sellBase: 10 },
  { id: 'epic',     name: '에픽',   mult: 2.5,  rate: 0.030, color: '#c070ff', sellBase: 40 },
  { id: 'unique',   name: '유니크', mult: 3.4,  rate: 0.010, color: '#ffd84a', sellBase: 100 },
  { id: 'legend',   name: '레전드', mult: 4.6,  rate: 0.003, color: '#ff8a1c', sellBase: 200 },
  { id: 'mythic',   name: '미스틱', mult: 6.3,  rate: 0.00035, color: '#ff3cc8', sellBase: 400 },
];

// Every weapon has traits {type, value}[]: one per weapon, two on mythic weapons.
// Within a rarity the 6 weapons use 6 different types; values grow with rarity.
//  power: weaponPower x (1 + v)        crit: + v crit chance
//  gold:  gold gain + v                rapid: auto attack speed x (1 + v)
//  safe:  destroy chance - v           luck: success chance + v
//         (safe + shop luck never take destroy below half the base; success <= 1 - destroy)
//  boss:  damage to bosses x (1 + v)   shard: shards on destroy x (1 + v)
export const TRAIT_TYPES = ['power', 'crit', 'gold', 'rapid', 'safe', 'boss', 'luck', 'shard'];
const pctOf = (v) => Math.round(v * 1000) / 10;
export const TRAIT_LABELS = {
  power: (v) => `공격력 +${pctOf(v)}%`,
  crit: (v) => `치명타 확률 +${pctOf(v)}%`,
  gold: (v) => `골드 획득 +${pctOf(v)}%`,
  rapid: (v) => `자동 공격 속도 +${pctOf(v)}%`,
  safe: (v) => `파괴 확률 −${pctOf(v)}%p`,
  boss: (v) => `보스에게 피해 +${pctOf(v)}%`,
  luck: (v) => `강화 성공 확률 +${pctOf(v)}%p`,
  shard: (v) => `파괴 시 파편 +${pctOf(v)}%`,
};
// Trait value by type and rarity rank (common .. mythic).
export const TRAIT_SCALE = {
  power: [0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5],
  crit:  [0.04, 0.05, 0.06, 0.08, 0.1, 0.12, 0.15],
  gold:  [0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8],
  rapid: [0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6],
  safe:  [0.01, 0.015, 0.02, 0.025, 0.03, 0.035, 0.04],
  boss:  [0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1],
  luck:  [0.02, 0.025, 0.03, 0.04, 0.05, 0.06, 0.08],
  shard: [0.3, 0.5, 0.7, 1, 1.3, 1.6, 2],
};
const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, unique: 4, legend: 5, mythic: 6 };
const wpn = (id, name, rarity, types, spriteId) =>
  ({ id, name, rarity, traits: types.map((type) => ({ type, value: TRAIT_SCALE[type][RARITY_RANK[rarity]] })), spriteId });
export const WEAPONS = [
  wpn('rusty_sword',        '녹슨 검',         'common',   ['gold'],  'sword0'),
  wpn('old_dagger',         '낡은 단검',       'common',   ['crit'],  'wpn_dagger'),
  wpn('wood_club',          '나무 몽둥이',     'common',   ['power'], 'wpn_club'),
  wpn('copper_pick',        '구리 곡괭이',     'common',   ['shard'], 'wpn_pickaxe'),
  wpn('iron_sword',         '철검',            'uncommon', ['safe'],  'sword1'),
  wpn('steel_sword',        '강철 검',         'uncommon', ['luck'],  'sword2'),
  wpn('hunter_axe',         '사냥꾼의 도끼',   'uncommon', ['boss'],  'wpn_axe'),
  wpn('wind_knife',         '바람 단도',       'uncommon', ['rapid'], 'wpn_windknife'),
  wpn('silver_sword',       '은빛 검',         'rare',     ['safe'],  'sword3'),
  wpn('knight_spear',       '기사의 창',       'rare',     ['boss'],  'wpn_spear'),
  wpn('flame_sword',        '불꽃의 검',       'rare',     ['power'], 'sword4'),
  wpn('needle_rapier',      '바늘 레이피어',   'rare',     ['crit'],  'wpn_rapier'),
  wpn('frost_sword',        '서리의 검',       'epic',     ['crit'],  'sword5'),
  wpn('thunder_sword',      '번개의 검',       'epic',     ['rapid'], 'sword6'),
  wpn('gold_hammer',        '황금 망치',       'epic',     ['gold'],  'wpn_hammer'),
  wpn('dice_blade',         '주사위 칼날',     'epic',     ['luck'],  'wpn_diceblade'),
  wpn('dragon_slayer',      '용살검',          'unique',   ['boss'],  'sword7'),
  wpn('fortune_staff',      '행운의 지팡이',   'unique',   ['luck'],  'wpn_staff'),
  wpn('crusher_greatsword', '파쇄의 대검',     'unique',   ['power'], 'wpn_greatsword'),
  wpn('crystal_scythe',     '수정 낫',         'unique',   ['shard'], 'wpn_scythe'),
  wpn('sky_blade',          '천공의 검',       'legend',   ['rapid'], 'sword8'),
  wpn('dawn_holy',          '여명의 성검',     'legend',   ['safe'],  'sword9'),
  wpn('midas_blade',        '미다스의 검',     'legend',   ['gold'],  'wpn_midas'),
  wpn('shadow_fang',        '그림자 송곳니',   'legend',   ['crit'],  'wpn_shadowfang'),
  wpn('starfall_blade',     '별똥별 대검',     'mythic',   ['power', 'boss'], 'myth_starfall'),
  wpn('void_reaper',        '공허의 낫',       'mythic',   ['rapid', 'shard'], 'myth_void'),
  wpn('eternity_lance',     '영겁의 성창',     'mythic',   ['safe', 'luck'], 'myth_lance'),
  wpn('golddragon_fang',    '황금룡의 이빨',   'mythic',   ['gold', 'shard'], 'myth_dragonfang'),
  // content2: 2 more per rarity (6 each, 42 in all). Appended so the first 28 keep their
  // order; CODEX_ORDER lists all 42 grouped by rarity for the 도감.
  wpn('kitchen_knife',      '부엌칼',          'common',   ['rapid'], 'wpn_kitchenknife'),
  wpn('stone_hammer',       '돌망치',          'common',   ['boss'],  'wpn_stonehammer'),
  wpn('bronze_mace',        '청동 철퇴',       'uncommon', ['power'], 'wpn_mace'),
  wpn('thorn_whip',         '가시 채찍',       'uncommon', ['crit'],  'wpn_whip'),
  wpn('twin_daggers',       '쌍둥이 단검',     'rare',     ['rapid'], 'wpn_twindagger'),
  wpn('clover_saber',       '네잎 세이버',     'rare',     ['luck'],  'wpn_saber'),
  wpn('aegis_blade',        '수호자의 검',     'epic',     ['safe'],  'wpn_aegis'),
  wpn('jewel_axe',          '보석 도끼',       'epic',     ['shard'], 'wpn_jewelaxe'),
  wpn('blood_katana',       '핏빛 카타나',     'unique',   ['crit'],  'wpn_katana'),
  wpn('bastion_blade',      '철벽의 검',       'unique',   ['safe'],  'wpn_bastion'),
  wpn('titan_maul',         '거인의 철퇴',     'legend',   ['power'], 'wpn_titanmaul'),
  wpn('demon_bane',         '마왕 토벌창',     'legend',   ['boss'],  'wpn_demonbane'),
  wpn('genesis_blade',      '창세의 검',       'mythic',   ['power', 'crit'], 'myth_genesis'),
  wpn('chrono_needle',      '시간의 바늘',     'mythic',   ['rapid', 'luck'], 'myth_chrono'),
];
// All weapons grouped by rarity (common first), in WEAPONS order inside a rarity.
export const CODEX_ORDER = RARITIES.flatMap((r) => WEAPONS.filter((w) => w.rarity === r.id).map((w) => w.id));
// Sum of the trait values of `type` on weapon id (0 if none or unknown).
export function weaponTrait(id, type) {
  const w = weaponById(id);
  return w ? w.traits.reduce((a, t) => a + (t.type === type ? t.value : 0), 0) : 0;
}
export function weaponById(id) { return WEAPONS.find((w) => w.id === id); }

// Bare-hands click damage: stage-1 monsters (3 x swordAtk(0) = 3000 hp) die in 5 clicks.
export const BARE_ATK = 600;
export const INV_MAX = 20;
export const PITY = 50;

// The top of the ladder is stretched: up to +LV_K a level is worth x2.2 attack (and costs
// about x2.2 more), above it each level is worth a bit less (lvPow grows slower), so +30
// is about the power the old +25 cap had and the late game is a longer, finer ladder.
// lvPow(lv) = lv - LV_C x max(0, lv - LV_K)^2, increasing on 0..MAX_LV.
export const LV_K = 10, LV_C = 0.014;
// Past +MAX_LV (only the rebirth mode goes there) the curve continues as a straight line with
// its slope at +MAX_LV (0.44 power levels, x1.41 attack per level), so attack and cost keep
// growing smoothly and stay finite (tested to +999).
const LV_TOP = MAX_LV - LV_C * (MAX_LV - LV_K) * (MAX_LV - LV_K), LV_SLOPE = 1 - 2 * LV_C * (MAX_LV - LV_K);
export function lvPow(lv) {
  if (lv > MAX_LV) return LV_TOP + LV_SLOPE * (lv - MAX_LV);
  const x = Math.max(0, lv - LV_K); return lv - LV_C * x * x;
}
// Inverse of lvPow (for p >= 0): the level whose lvPow is p.
export function lvForPow(p) {
  if (p <= LV_K) return p;
  const y = p - LV_K; // solve x - LV_C x^2 = y, x = lv - LV_K (smaller root)
  return LV_K + (1 - Math.sqrt(1 - 4 * LV_C * y)) / (2 * LV_C);
}

// 0~2: safe. 3~4: may drop a level. +5 and up: may be destroyed: 5% at +5, rising
// linearly (DESTROY_SHAPE 1) to 30% at +30, so the 파괴 방지권 matter from the mid game on.
// Success and down split the rest around a drift (success - down) that falls 7%p per level
// to a DRIFT_MIN floor at about +15: from there an attempt is ~41-48% success, ~30-35% down,
// and a protected climb from +0 to +27 takes ~125 attempts with ~19 destroy rolls.
export const DESTROY_FROM = 5, DESTROY_LO = 0.05, DESTROY_HI = 0.30, DESTROY_SHAPE = 1;
export const DRIFT_MIN = 0.12, DRIFT_STEP = 0.07;
// Above +MAX_LV (rebirth mode only: the speedrun stops at +MAX_LV) the odds are fixed at
// From the +30 -> +31 attempt (rebirth mode only): starts at 25% success / 25% down / 50% destroy,
// then every level moves 0.5%p from success to destroy until 5% / 25% / 70% (+70 and above).
export const OVER_CAP_ODDS = { success: 0.25, down: 0.25, destroy: 0.5 };
export const OVER_CAP_STEP = 0.005, OVER_CAP_MIN_SUCCESS = 0.05;
export function overCapOdds(lv) {
  const shift = Math.min(OVER_CAP_ODDS.success - OVER_CAP_MIN_SUCCESS, OVER_CAP_STEP * Math.max(0, lv - MAX_LV));
  return { success: OVER_CAP_ODDS.success - shift, down: OVER_CAP_ODDS.down, destroy: OVER_CAP_ODDS.destroy + shift };
}
export function enhanceOdds(lv) {
  if (lv >= MAX_LV) return overCapOdds(lv);
  if (lv <= 2) return { success: 1, down: 0, destroy: 0 };
  const destroy = lv < DESTROY_FROM ? 0
    : DESTROY_LO + (DESTROY_HI - DESTROY_LO) * Math.pow((lv - DESTROY_FROM) / (MAX_LV - DESTROY_FROM), DESTROY_SHAPE);
  const drift = Math.min(1 - destroy, Math.max(DRIFT_MIN, 1 - DRIFT_STEP * (lv - 2)));
  const success = (1 - destroy + drift) / 2;
  return { success, down: 1 - success - destroy, destroy };
}

// Cost grows a bit over 2x per power level (steeper early), so the low levels a
// destroyed sword must rebuild are cheap next to the gold of later stages. From +8 on it
// is divided by 1 + COST_EASE x (lv - 7): the harder odds need more attempts per level, and
// the gold to reach a given attack stays about what it was with the old 25-level ladder.
// The very first enhance is half price so it lands within the first minute.
export const COST_EASE = 0.06;
export function enhanceCost(lv) {
  if (lv === 0) return 50;
  const p = lvPow(lv);
  return Math.round(100 * Math.pow(p + 1, 2) * Math.pow(2, p) / (1 + COST_EASE * Math.max(0, lv - 7)));
}

// Steep growth (x2.2 per power level) with a cosmetic base so damage reads 만 → 억 → 조.
export function swordAtk(lv) { return Math.round(1000 * Math.pow(2.2, lvPow(lv))); }

// Shards (for the 파괴 방지권 and other shard-shop items) from a destroyed weapon.
export function shardsOnDestroy(lv) { return lv < DESTROY_FROM ? 0 : Math.floor(3.2 * Math.pow(lv - DESTROY_FROM + 1, 1.5)); }

// ---- Hunting / stages / economy ----
export const STAGES = 50;
export const KILLS_PER_STAGE = 10;
export const BOSS_TIME = 30; // seconds
export const CLICK_MULT = 1;
export const CRIT_CHANCE = 0.15;
export const CRIT_MULT = 3;

// Each boss is a wall tuned to a sword level: BOSS_GATE[k] is the level the
// stage 10(k+1) boss expects. Normal monsters of a zone climb from ZONE_HITS hits of
// the power that beat the previous wall to ZONE_END x the next wall at the boss stage,
// along (i/9)^ZONE_CURVE. With ZONE_CURVE ~1 (hp linear in the stage) each stage asks
// for about the same extra gold, because enhance costs grow about as fast as power:
// the stages are passed one by one while the weapon grows, instead of all at once and
// then a long stop in front of the boss. A destroyed sword drops to an earlier stage
// via setStage and climbs back.
// The first wall is low (+4): with few, dear early tickets a player meets the stage 10
// boss with a common or uncommon weapon.
// GATE_POW is the wall in power levels (lvPow); BOSS_GATE the enhance level that has it.
export const GATE_POW = [4, 9.35, 14.5, 19, 23.5];
export const BOSS_GATE = GATE_POW.map(lvForPow);
// Sized for the realistic 3 clicks/s (R8): 3 hits/s x 30 s = 90 gate-level hits;
// auto attacks and crits give the margin.
export const BOSS_HITS = 90; // boss hp = wall(k) * BOSS_HITS * BOSS_SCALE[k]
// Later bosses get more hp because auto attacks grow (the 20 boss comes before much auto);
// the last one less than before, so the stage 50 boss is not a second wall.
// content2: 40 and 50 lowered (2 -> 1.6, 2.1 -> 1.9): their dwell was the zone-time tail.
export const BOSS_SCALE = [1, 1, 1.5, 1.6, 1.9];
// v2: weapons from the gacha carry a rarity multiplier on top of swordAtk, so each
// wall also expects the rarity a player typically holds by then (gacha luck included).
// With the escalating ticket price a run has ~95 pulls (not ~900) and tickets take
// ~45% of the gold, so the late walls expect less rarity than before (sim-tuned).
// content2: the last wall is higher (5.0 -> 8.5, with more zone-5 gold) so the +30 ladder
// gets used: it sits at +29.2 for gate rarity (BOSS_GATE[4] ~ +28.1 x 8.5), so a run with an
// average weapon finishes around +26..+28 and a few low-rarity runs climb to +30.
export const GATE_RARITY = [1, 1.9, 2.6, 3.9, 8.5];
const wall = (k) => swordAtk(BOSS_GATE[k]) * GATE_RARITY[k];
// Power a zone is entered with: bare-hands-ish for zone 0, else the previous wall.
const zoneFrom = (z) => (z === 0 ? 1.5 * swordAtk(0) : wall(z - 1));
export const ZONE_HITS = 2, ZONE_END = 3, ZONE_CURVE = 1;
// Endless stages (rebirth mode only; the speedrun ends at STAGES): past STAGES a normal
// monster has ENDLESS_HP_G x the hp of the one before (stage 50's normal hp at stage 50),
// a boss ENDLESS_BOSS x the normal hp of its stage, and gold grows ENDLESS_GOLD_G per stage
// from stage 50's gold. Weapons stop at +MAX_LV, so the hp outgrows a run: the wall that
// makes a rebirth worth it (tuned by the rebirth sim, sim/RESULT.md).
export const ENDLESS_HP_G = 1.10, ENDLESS_BOSS = 60, ENDLESS_GOLD_G = 1.1;
function endlessHp(stage, isBoss) {
  const hp = monsterHp(STAGES, false) * Math.pow(ENDLESS_HP_G, stage - STAGES);
  return Math.round(isBoss ? hp * ENDLESS_BOSS : hp);
}
export function monsterHp(stage, isBoss) {
  if (stage > STAGES) return endlessHp(stage, isBoss);
  const z = Math.min(4, Math.floor((stage - 1) / 10)); // stages 1-10 -> zone 0, 11-20 -> 1, ...
  const i = (stage - 1) % 10, h0 = ZONE_HITS * zoneFrom(z), h9 = ZONE_END * wall(z);
  const hp = h0 + (h9 - h0) * Math.pow(i / 9, ZONE_CURVE);
  if (!isBoss) return Math.round(hp);
  const k = Math.max(0, Math.min(BOSS_GATE.length - 1, Math.floor(stage / 10) - 1));
  return Math.round(Math.max(hp * 10, wall(k) * BOSS_HITS * BOSS_SCALE[k]));
}
// Gold grows GOLD_GROWTH per stage on average, but inside a zone only GOLD_STEP per
// stage, so a lucky weapon that farms further into a zone earns less extra than
// beating the boss that opens the next zone (which pays a jump). GOLD_ZONE scales
// each 10-stage zone so every zone takes a similar time (sim: zone times in
// sim/RESULT.md). A boss kill pays 20 normal kills.
export const GOLD_GROWTH = 1.42, GOLD_STEP = 1.05, GOLD_BASE = 5;
// Zone 1 pays more so the first bought ticket (ticketPrice(0)) comes after ~4 min.
// content2 (cheaper protected climbs, codex attack, more shards -> more 날카로움): zones 2-4 pay
// less, zone 5 more for its higher wall.
export const GOLD_ZONE = [13, 9.2, 7.5, 6.2, 7.2];
export function monsterGold(stage, isBoss) {
  if (stage > STAGES) {
    const g = monsterGold(STAGES, false) * Math.pow(ENDLESS_GOLD_G, stage - STAGES);
    return Math.round(isBoss ? g * 20 : g);
  }
  const z = Math.min(4, Math.floor((stage - 1) / 10)), i = stage - 1 - 10 * z;
  const g = GOLD_BASE * Math.pow(GOLD_GROWTH, 10 * z) * Math.pow(GOLD_STEP, i) * GOLD_ZONE[z];
  return Math.round(isBoss ? g * 20 : g);
}
export function autoCost(autoLv) { return Math.round(3000 * Math.pow(1.5, autoLv)); }
// attacks per second; 0 when no auto upgrades. Grows fast enough that auto
// carries most of the damage mid/late game, so slower clickers are not punished.
export function autoRate(autoLv) { return autoLv <= 0 ? 0 : 1 + 0.21 * (autoLv - 1); }

// ---- Shard shop ----
// cost(level): level = number of purchases so far. gain: effect per purchase.
// protect: max = tickets HELD at once; others: max = purchases.
export const SHOP = [
  { id: 'protect', name: '파괴 방지권', desc: '파괴될 때 1회 막아 줍니다 (상점 구매는 5장 보유까지)',
    cost: (n) => Math.round(5 * Math.pow(1.05, n)), max: 5 },
  { id: 'atk', name: '날카로움', desc: '공격력 +25%', gain: 0.25,
    cost: (n) => Math.round(5 * Math.pow(1.35, n)), max: 20 },
  { id: 'gold', name: '황금 손', desc: '골드 획득 +20%', gain: 0.2,
    cost: (n) => Math.round(5 * Math.pow(1.35, n)), max: 20 },
  { id: 'luck', name: '행운', desc: '성공 +1%p, 파괴 −1%p', gain: 0.01,
    cost: (n) => Math.round(10 * Math.pow(1.5, n)), max: 10 },
];

// ---- Gacha economy ----
// Every bought ticket makes the next one dearer: price(n) = TICKET_BASE x TICKET_GROWTH^n,
// n = tickets bought so far (state.ticketsBought; the free first ticket and boss tickets do
// not count, the bare-hands ticket does). No stage term: income grows about x10^7 over a run,
// mostly in jumps when a new zone opens, and a geometric price follows it on its own. A new
// zone lets the player buy a burst of tickets, then the price settles at a minute or two of
// income until the next boss, so the total pulls per run stay in the low hundreds.
export const TICKET_BASE = 6500, TICKET_GROWTH = 1.25;
export function ticketPrice(bought = 0) {
  const n = Number.isFinite(bought) && bought > 0 ? Math.floor(bought) : 0;
  return Math.round(TICKET_BASE * Math.pow(TICKET_GROWTH, n));
}
// sellBase (a +0 weapon) stays far below a ticket even at stage 1, so pulling to
// sell never pays; enhanced weapons refund SELL_REFUND of the gold spent enhancing
// them (steep in lv). Never more than that, so enhance-and-sell cannot print gold.
export const SELL_REFUND = 0.8;
export function enhanceSpent(lv) { let c = 0; for (let l = 0; l < lv; l++) c += enhanceCost(l); return c; }
export function sellPrice(rarityId, lv) {
  const r = RARITIES.find((x) => x.id === rarityId);
  return Math.max(1, Math.round(r.sellBase + SELL_REFUND * enhanceSpent(lv)));
}
// With no weapon at all (every weapon destroyed or sold), a single ticket costs at
// most this, so bare hands at stage 1 can always buy one in about 2 minutes.
export const BARE_TICKET_PRICE = 40;
export function bossTickets(stage) { return stage >= 40 ? 3 : stage >= 20 ? 2 : 1; }
// Each boss's first clear also gives this many 파괴 방지권.
export const BOSS_PROTECT = 2;

// ---- 도감 (codex) ----
// Every weapon ever obtained is recorded (state.codex[id] = { found: true, best: lv }).
// Rewards are automatic and permanent:
//  - each discovered weapon: attack x (1 + CODEX_FIND_ATK) more (summed with the set bonuses
//    into one codex multiplier, separate from the shard shop's 날카로움);
//  - each weapon whose best level first reaches a CODEX_MILESTONES level: +CODEX_MILESTONE_PROTECT
//    파괴 방지권 (once per weapon per milestone);
//  - all 6 weapons of a rarity found: CODEX_SET[rarity] (attack bonus + 방지권, once).
// Protect tickets from rewards ignore the shop's holding cap.
export const CODEX_FIND_ATK = 0.01;
export const CODEX_MILESTONES = [10, 20, 30];
export const CODEX_MILESTONE_PROTECT = 1;
export const CODEX_SET = {
  common: { atk: 0.05, protect: 1 }, uncommon: { atk: 0.08, protect: 1 }, rare: { atk: 0.12, protect: 2 },
  epic: { atk: 0.18, protect: 2 }, unique: { atk: 0.25, protect: 3 }, legend: { atk: 0.35, protect: 3 },
  mythic: { atk: 0.5, protect: 5 },
};

// ---- Gold shop (bought with gold; separate from the shard shop) ----
// cost(lv) = base x growth^lv (lv = levels bought so far); effect(lv) = gain x lv, capped at max.
//  hand:     gold gain + effect (no cap)
//  pouch:    chance per kill that its gold is multiplied by JACKPOT_MULT
//  merchant: ticket price x (1 - effect); the bare-hands ticket cap stays as is
//  charm:    the mythic gacha rate + effect (taken from the common rate). Its cap keeps the mythic
//            rate at MYTHIC_RATE_MAX at most: (0.1% - 0.035%) / 0.005%p = 13 levels. Very dear and
//            x4 per level, so a speedrun barely touches it (see gachaRatesFor).
export const JACKPOT_MULT = 10;
export const MYTHIC_RATE_MAX = 0.001; // 0.1%: the mythic rate can never be higher
export const CHARM_STEP = 0.00005; // +0.005%p per 미스틱 부적 level
const MYTHIC_BASE_RATE = RARITIES.find((r) => r.id === 'mythic').rate;
export const GOLD_SHOP = [
  { id: 'hand', name: '부자의 손길', desc: '골드 획득량이 늘어나요', gain: 0.15, cap: Infinity, base: 300, growth: 1.6 },
  { id: 'pouch', name: '행운의 주머니', desc: `처치 시 확률로 골드 ×${JACKPOT_MULT} 대박!`, gain: 0.02, cap: 0.3, base: 1500, growth: 4 },
  { id: 'merchant', name: '상인의 인맥', desc: '뽑기권이 싸져요', gain: 0.04, cap: 0.4, base: 2000, growth: 5 },
  { id: 'charm', name: '미스틱 부적', desc: '미스틱 확률이 올라요 (레벨당 +0.005%p, 최대 0.1%)', gain: CHARM_STEP,
    cap: Math.round((MYTHIC_RATE_MAX - MYTHIC_BASE_RATE) * 1e9) / 1e9, base: 1e12, growth: 4 },
];
export const GOLD_SHOP_IDS = GOLD_SHOP.map((x) => x.id);
export function goldShopItem(id) { return GOLD_SHOP.find((x) => x.id === id); }
// Levels that can be bought (Infinity for hand).
// floor (not round): a level may never take the effect past its cap (charm: the 0.1% mythic rule).
export function goldShopMaxLv(id) { const it = goldShopItem(id); return it ? (it.cap === Infinity ? Infinity : Math.floor(it.cap / it.gain + 1e-9)) : 0; }
export function goldShopCost(id, lv) { const it = goldShopItem(id); return it ? Math.round(it.base * Math.pow(it.growth, lv)) : Infinity; }
export function goldShopEffect(id, lv) { const it = goldShopItem(id); return it ? Math.min(it.cap, Math.round(it.gain * (lv || 0) * 1e9) / 1e9) : 0; }
// Gacha rates with `charmLv` 미스틱 부적 levels: [{ id, rate }] in RARITIES order, summing to 1.
// The mythic rate gains goldShopEffect('charm') (never above MYTHIC_RATE_MAX), the common rate
// pays for it; level 0 gives RARITIES' own rates untouched. rollRarity, the rate table and
// the sim all read the rates from here (through gacha.js gachaRates).
export function gachaRatesFor(charmLv) {
  const lv = Math.max(0, Math.min(goldShopMaxLv('charm'), Math.floor(Number(charmLv) || 0)));
  if (!lv) return RARITIES.map((r) => ({ id: r.id, rate: r.rate }));
  const mythic = Math.min(MYTHIC_RATE_MAX, Math.round((MYTHIC_BASE_RATE + goldShopEffect('charm', lv)) * 1e9) / 1e9);
  const add = mythic - MYTHIC_BASE_RATE;
  return RARITIES.map((r) => ({ id: r.id, rate: r.id === 'mythic' ? mythic : r.id === 'common' ? Math.round((r.rate - add) * 1e9) / 1e9 : r.rate }));
}
