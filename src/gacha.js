import { RARITIES, WEAPONS, INV_MAX, PITY, weaponById, ticketPrice, sellPrice, BARE_TICKET_PRICE, goldShopEffect } from './balance.js';
import { weaponPower, codexRecord } from './logic.js';

const RARITY_IDS = RARITIES.map((r) => r.id);

// Rarity by cumulative rate from the top (mythic first); the last band is common.
// pityHit restricts to unique+, guaranteeRare to rare+ (rescaling r into that band).
export const PITY_RARITY = 'unique';
export function rollRarity(rng, { pityHit = false, guaranteeRare = false } = {}) {
  const minIdx = pityHit ? RARITY_IDS.indexOf(PITY_RARITY) : guaranteeRare ? RARITY_IDS.indexOf('rare') : 0;
  const allowed = RARITIES.slice(minIdx);
  const total = allowed.reduce((a, r) => a + r.rate, 0);
  const r = rng() * (minIdx > 0 ? total : 1);
  let acc = 0;
  for (let i = RARITIES.length - 1; i > minIdx; i--) {
    acc += RARITIES[i].rate;
    if (r < acc) return RARITIES[i].id;
  }
  return RARITIES[minIdx].id;
}

const rankOf = (id) => RARITY_IDS.indexOf(id);

function pickWeapon(rarityId, rng) {
  const list = WEAPONS.filter((w) => w.rarity === rarityId);
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

// A 10-pull (10 tickets) gives 11 weapons: 10 + 1 bonus.
export function pullCount(n) { return n === 10 ? 11 : n; }

export function pull(state, n, rng) {
  if (state.tickets < n) return { ok: false, reason: 'tickets' };
  const count = pullCount(n);
  if (INV_MAX - state.inv.length < count) return { ok: false, reason: 'full' };
  state.tickets -= n;
  // Auto-equip only on a truly fresh start: nothing equipped and no weapon in the 보관함.
  const autoEquip = !state.inv.some((it) => it.uid === state.equip) && state.inv.length === 0;
  const rolled = [];
  for (let i = 0; i < count; i++) {
    const pityHit = state.pity >= PITY - 1;
    let rid = rollRarity(rng, { pityHit });
    if (n === 10 && i === count - 1 && !rolled.some((x) => rankOf(x) >= rankOf('rare')) && rankOf(rid) < rankOf('rare')) {
      rid = rollRarity(rng, { pityHit, guaranteeRare: true });
    }
    state.pity = rankOf(rid) >= rankOf(PITY_RARITY) ? 0 : state.pity + 1;
    rolled.push(rid);
  }
  const codex = []; // 도감 events of this pull (see codexRecord), in pull order
  const items = rolled.map((rid) => {
    const w = pickWeapon(rid, rng);
    const item = { uid: state.nextUid++, id: w.id, lv: 0 };
    codex.push(...codexRecord(state, w.id, 0));
    state.inv.push(item);
    state.stats.pulls++;
    if (!(state.stats.bestRarity >= rankOf(rid))) state.stats.bestRarity = rankOf(rid);
    if (rankOf(rid) >= rankOf('legend')) state.stats.legends++; // legend+
    return item;
  });
  if (autoEquip) {
    let best = items[0];
    for (const it of items) if (weaponPower(it) > weaponPower(best)) best = it;
    state.equip = best.uid;
  }
  return { ok: true, items, codex };
}

// Price of the ticket `ahead` purchases from now (0 = the next one) after the gold shop's
// 상인의 인맥 discount. The price only depends on state.ticketsBought (see ticketPrice).
export function ticketUnitPrice(state, ahead = 0) {
  const disc = goldShopEffect('merchant', (state.goldShop && state.goldShop.merchant) || 0);
  return Math.max(1, Math.round(ticketPrice((state.ticketsBought || 0) + ahead) * (1 - disc)));
}
// Gold for n tickets: the sum of the next n unit prices; a 10-pack is 10% off that sum.
// A player with no weapon AND no ticket in hand pays at most BARE_TICKET_PRICE for a
// single ticket (the way out of a stuck bare-handed start); anything else is full price.
export function ticketCost(state, n) {
  if (n === 1) {
    const p = ticketUnitPrice(state);
    return state.inv.length === 0 && state.tickets === 0 ? Math.min(p, BARE_TICKET_PRICE) : p;
  }
  let sum = 0;
  for (let i = 0; i < n; i++) sum += ticketUnitPrice(state, i);
  return n === 10 ? Math.round(sum * 0.9) : sum;
}

// Every bought ticket (bare-hands one included) raises the price of the next.
export function buyTickets(state, n) {
  const cost = ticketCost(state, n);
  if (!(state.gold >= cost)) return false;
  state.gold -= cost;
  state.tickets += n;
  state.ticketsBought = (state.ticketsBought || 0) + n;
  return true;
}

export function equip(state, uid) {
  if (!state.inv.some((it) => it.uid === uid)) return false;
  state.equip = uid;
  return true;
}

export function sell(state, uid) {
  const item = state.inv.find((it) => it.uid === uid);
  if (!item) return { ok: false, reason: 'missing' };
  if (state.equip === uid) return { ok: false, reason: 'equipped' };
  const gold = sellPrice(weaponById(item.id).rarity, item.lv);
  state.gold += gold;
  state.inv.splice(state.inv.indexOf(item), 1);
  return { ok: true, gold };
}

export function needsConfirm(item) {
  return item.lv >= 10 || rankOf(weaponById(item.id).rarity) >= rankOf('epic');
}
