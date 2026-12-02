// Balance tables, tuned by sim/simulate.mjs (see sim/RESULT.md).
export const MAX_LV = 25;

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
// Within a rarity the 4 weapons use 4 different types; values grow with rarity.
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
];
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

// 0~2: safe. 3~6: may drop a level. 7+: may be destroyed (11% rising to a 14.5% cap at +14).
export function enhanceOdds(lv) {
  if (lv <= 2) return { success: 1, down: 0, destroy: 0 };
  const success = Math.max(0.55, 1 - 0.017 * (lv - 1));
  const destroy = lv < 7 ? 0 : Math.min(0.145, 0.11 + 0.005 * (lv - 7));
  const down = 1 - success - destroy;
  return { success, down, destroy };
}

// Cost grows a bit over 2x per level (steeper early), so the low levels a
// destroyed sword must rebuild are cheap next to the gold of later stages.
// The very first enhance is half price so it lands within the first minute.
export function enhanceCost(lv) { return lv === 0 ? 50 : Math.round(100 * Math.pow(lv + 1, 2) * Math.pow(2, lv)); }

// Steep growth (x2.2 per level) with a cosmetic base so damage reads 만 → 억 → 조.
export function swordAtk(lv) { return Math.round(1000 * Math.pow(2.2, lv)); }

export function shardsOnDestroy(lv) { return lv < 6 ? 0 : Math.floor(2.4 * Math.pow(lv - 5, 1.5)); }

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
export const BOSS_GATE = [4, 9.35, 14.5, 19, 23.5];
// Sized for the realistic 3 clicks/s (R8): 3 hits/s x 30 s = 90 gate-level hits;
// auto attacks and crits give the margin.
export const BOSS_HITS = 90; // boss hp = wall(k) * BOSS_HITS * BOSS_SCALE[k]
// Later bosses get more hp because auto attacks grow (the 20 boss comes before much auto);
// the last one less than before, so the stage 50 boss is not a second wall.
export const BOSS_SCALE = [1, 1, 1.5, 2, 2.1];
// v2: weapons from the gacha carry a rarity multiplier on top of swordAtk, so each
// wall also expects the rarity a player typically holds by then (gacha luck included).
// With the escalating ticket price a run has ~95 pulls (not ~900) and tickets take
// ~45% of the gold, so the late walls expect less rarity than before (sim-tuned).
export const GATE_RARITY = [1, 1.9, 2.6, 3.9, 5.0];
const wall = (k) => swordAtk(BOSS_GATE[k]) * GATE_RARITY[k];
// Power a zone is entered with: bare-hands-ish for zone 0, else the previous wall.
const zoneFrom = (z) => (z === 0 ? 1.5 * swordAtk(0) : wall(z - 1));
export const ZONE_HITS = 2, ZONE_END = 3, ZONE_CURVE = 1;
export function monsterHp(stage, isBoss) {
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
export const GOLD_ZONE = [13, 10.5, 12.2, 9.4, 5.7];
export function monsterGold(stage, isBoss) {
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
  { id: 'protect', name: '파괴 방지권', desc: '파괴될 때 1회 막아 줍니다 (최대 3장 보유)',
    cost: (n) => Math.round(12 * Math.pow(1.2, n)), max: 3 },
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

// ---- Gold shop (bought with gold; separate from the shard shop) ----
// cost(lv) = base x growth^lv (lv = levels bought so far); effect(lv) = gain x lv, capped at max.
//  hand:     gold gain + effect (no cap)
//  pouch:    chance per kill that its gold is multiplied by JACKPOT_MULT
//  merchant: ticket price x (1 - effect); the bare-hands ticket cap stays as is
export const JACKPOT_MULT = 10;
export const GOLD_SHOP = [
  { id: 'hand', name: '부자의 손길', desc: '골드 획득량이 늘어나요', gain: 0.15, cap: Infinity, base: 300, growth: 1.6 },
  { id: 'pouch', name: '행운의 주머니', desc: `처치 시 확률로 골드 ×${JACKPOT_MULT} 대박!`, gain: 0.02, cap: 0.3, base: 1500, growth: 4 },
  { id: 'merchant', name: '상인의 인맥', desc: '뽑기권이 싸져요', gain: 0.04, cap: 0.4, base: 2000, growth: 5 },
];
export function goldShopItem(id) { return GOLD_SHOP.find((x) => x.id === id); }
// Levels that can be bought (Infinity for hand).
export function goldShopMaxLv(id) { const it = goldShopItem(id); return it ? (it.cap === Infinity ? Infinity : Math.round(it.cap / it.gain)) : 0; }
export function goldShopCost(id, lv) { const it = goldShopItem(id); return it ? Math.round(it.base * Math.pow(it.growth, lv)) : Infinity; }
export function goldShopEffect(id, lv) { const it = goldShopItem(id); return it ? Math.min(it.cap, Math.round(it.gain * (lv || 0) * 1e6) / 1e6) : 0; }
