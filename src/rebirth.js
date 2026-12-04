// 환생모드 rules (pure, tested in node): when a 환생 is possible, the 환생석 it pays, the new
// life it starts (what resets and what is kept) and the 환생 상점.
// Top-level names are prefixed rebirth / REBIRTH / rb because the build concatenates every module.
import { GOLD_SHOP, goldShopMaxLv } from './balance.js';
import { isRebirth, REBIRTH_FROM, REBIRTH_SHOP_IDS, rbNew, rbCost, rbEffect, rbShopItem, rbShopMaxed, RB_CRAFT_USEFUL } from './mode.js';
import { newState } from './logic.js';

// 환생석 for a life that reached `maxStage`: 0 below REBIRTH_FROM, REBIRTH_STONE_BASE at it,
// then x REBIRTH_STONE_GROWTH per stage past it (steep: deep lives pay much more).
// Beating the 마왕 (reaching REBIRTH_FROM + 1) adds REBIRTH_DEMON_BONUS every life and
// REBIRTH_DEMON_FIRST once ever.
export const REBIRTH_STONE_BASE = 10, REBIRTH_STONE_GROWTH = 1.08;
export const REBIRTH_DEMON_BONUS = 5, REBIRTH_DEMON_FIRST = 20;
export function rebirthStonesAt(maxStage) {
  const n = Math.floor(maxStage) - REBIRTH_FROM;
  if (!(n >= 0)) return 0;
  return Math.floor(REBIRTH_STONE_BASE * Math.pow(REBIRTH_STONE_GROWTH, n) + 2 * n);
}

export function canRebirth(state) { return isRebirth(state) && (state.maxStage || 1) >= REBIRTH_FROM; }

// What a 환생 now would pay: { base, demon, first, total } (all 0 when it is not possible).
export function rebirthGain(state) {
  if (!canRebirth(state)) return { base: 0, demon: 0, first: 0, total: 0 };
  const rb = state.rb || {};
  const demon = rb.demonRun ? REBIRTH_DEMON_BONUS : 0;
  const first = rb.demonRun && !rb.demonPaid ? REBIRTH_DEMON_FIRST : 0;
  const base = rebirthStonesAt(state.maxStage);
  return { base, demon, first, total: base + demon + first };
}
export function rebirthStones(state) { return rebirthGain(state).total; }

// What a 환생 resets and keeps (shown in the confirm dialog; doRebirth follows it).
export const REBIRTH_RESETS = ['스테이지', '골드', '무기·보관함·장착', '뽑기권과 가격', '골드 강화', '자동 공격', '파편·파편 상점', '파괴 방지권'];
export const REBIRTH_KEEPS = ['도감 (발견·보상·세트)', '환생석·환생 상점', '환생 횟수·최고 스테이지'];

// The start of a new life from the 환생 상점: start gold (유산), tickets (1 + 축복) and the
// share of the previous gold-shop levels kept (계승).
export function rebirthApplyStart(state, prevGoldShop = {}) {
  const lv = (id) => state.rb.shop[id] || 0;
  state.gold = rbEffect('legacy', lv('legacy'));
  state.tickets = 1 + rbEffect('bless', lv('bless'));
  const keep = rbEffect('inherit', lv('inherit'));
  for (const g of GOLD_SHOP) {
    const prev = Math.max(0, Math.floor(Number(prevGoldShop[g.id]) || 0));
    state.goldShop[g.id] = Math.min(goldShopMaxLv(g.id), Math.floor(prev * keep + 1e-9));
  }
  return state;
}

// A fresh 환생모드 game (first time in the mode): rb defaults, no shop effects yet.
export function newRebirthGame() { return newState('rebirth'); }

// 환생: returns the new life's state (the old state is not changed), or null if not possible.
// Resets everything of the run (REBIRTH_RESETS); keeps the 도감, the rb record (+1 count,
// + the stones of rebirthGain) and the two player settings (protect toggle, auto advance).
export function doRebirth(state) {
  if (!canRebirth(state)) return null;
  const gain = rebirthGain(state);
  const old = state.rb || rbNew();
  const n = newState('rebirth');
  n.rb = Object.assign(rbNew(), {
    count: (old.count || 0) + 1,
    stones: (old.stones || 0) + gain.total,
    bestStage: Math.max(old.bestStage || 1, state.maxStage || 1),
    shop: Object.fromEntries(REBIRTH_SHOP_IDS.map((id) => [id, (old.shop && old.shop[id]) || 0])),
    demonRun: false,
    demonPaid: !!(old.demonPaid || old.demonRun),
    totalTime: (old.totalTime || 0) + (state.playTime || 0),
    stonesEarned: (old.stonesEarned || 0) + gain.total,
    lastStones: gain.total,
    lastStage: state.maxStage || 1,
    rankStage: old.rankStage || 0,
    rankRebirths: old.rankRebirths || 0,
  });
  n.codex = JSON.parse(JSON.stringify(state.codex || {}));
  n.useProtect = state.useProtect !== false;
  n.autoAdvance = state.autoAdvance !== false;
  rebirthApplyStart(n, state.goldShop || {});
  return n;
}

// 환생 상점 purchase with 환생석. Returns false (state untouched) if unknown, too few stones, or
// at its cap (rbShopMaxed: 장인의 손 at its full effect, 보관함 확장 at +80); the others have no cap.
export function buyRebirthShop(state, id) {
  if (!isRebirth(state) || !state.rb || !rbShopItem(id)) return false;
  const lv = state.rb.shop[id] || 0, cost = rbCost(id, lv);
  if (rbShopMaxed(id, lv)) return false;
  if (!(state.rb.stones >= cost)) return false;
  state.rb.stones -= cost;
  state.rb.shop[id] = lv + 1;
  return true;
}

// Text of an item's effect at `lv` for the shop: '공격력 +25%', '시작 골드 7,500' (fmt formats numbers).
export function rebirthShopLine(id, lv, fmt = String) {
  const pct = (v) => `${Math.round(v * 1000) / 10}%`;
  const v = rbEffect(id, lv);
  switch (id) {
    case 'train': return `공격력 +${pct(v)}`;
    case 'blood': return `골드 +${pct(v)}`;
    case 'gale': return `자동 공격 +${pct(v)}`;
    case 'crit': return `치명 확률 +${Math.round(v * 1000) / 10}%p`;
    case 'critdmg': return `치명 피해 +${pct(v)}`;
    case 'vault': return `보관함 +${fmt(v)}칸`;
    case 'craft': return `성공 +${Math.round(Math.min(v, RB_CRAFT_USEFUL) * 1000) / 10}%p`; // shown up to its full effect
    case 'legacy': return `시작 골드 ${fmt(v)}`;
    case 'bless': return `시작 뽑기권 +${fmt(v)}장`;
    case 'inherit': return `골드 강화 ${pct(v)} 유지`;
    default: return '';
  }
}
