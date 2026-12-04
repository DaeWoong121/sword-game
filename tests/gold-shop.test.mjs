import test from 'node:test';
import assert from 'node:assert/strict';
import { GOLD_SHOP, JACKPOT_MULT, goldShopCost, goldShopEffect, goldShopMaxLv, monsterGold, ticketPrice,
  BARE_TICKET_PRICE, WEAPONS } from '../src/balance.js';
import { newState, buyGoldShop, click, goldMult, jackpotChance } from '../src/logic.js';
import { ticketCost, buyTickets } from '../src/gacha.js';
import { serialize, deserialize } from '../src/save.js';

const arm = (s) => { s.inv = [{ uid: 1, id: 'wood_club', lv: 0 }]; s.equip = 1; s.nextUid = 2; return s; }; // no gold trait
// A normal monster that dies on the next click.
const weak = (s) => { s.monster = { hp: 1e-9, maxHp: 1, isBoss: false, timer: 0 }; return s; };

test('GOLD_SHOP: four items with Korean names, hand has no cap', () => {
  assert.deepEqual(GOLD_SHOP.map((x) => x.id), ['hand', 'pouch', 'merchant', 'charm']);
  for (const x of GOLD_SHOP) assert.ok(/[가-힣]/.test(x.name) && /[가-힣]/.test(x.desc));
  assert.equal(goldShopMaxLv('hand'), Infinity);
  assert.equal(goldShopMaxLv('pouch'), 15);
  assert.equal(goldShopMaxLv('merchant'), 10);
  assert.equal(goldShopMaxLv('charm'), 13);
});

test('goldShopCost grows every level (hand x1.6)', () => {
  for (const x of GOLD_SHOP) for (let lv = 0; lv < 20; lv++) assert.ok(goldShopCost(x.id, lv + 1) > goldShopCost(x.id, lv), `${x.id} ${lv}`);
  for (let lv = 0; lv < 10; lv++) assert.ok(Math.abs(goldShopCost('hand', lv + 1) / goldShopCost('hand', lv) - 1.6) < 0.01);
  assert.equal(goldShopCost('nope', 0), Infinity);
});

test('goldShopEffect: +15%/lv hand, +2%p/lv pouch capped 30%, -4%/lv merchant capped 40%', () => {
  assert.equal(goldShopEffect('hand', 0), 0);
  assert.equal(goldShopEffect('hand', 4), 0.6);
  assert.equal(goldShopEffect('hand', 40), 6);
  assert.equal(goldShopEffect('pouch', 3), 0.06);
  assert.equal(goldShopEffect('pouch', 99), 0.3);
  assert.equal(goldShopEffect('merchant', 5), 0.2);
  assert.equal(goldShopEffect('merchant', 99), 0.4);
});

test('buyGoldShop spends gold and raises the level; too poor or maxed changes nothing', () => {
  const s = newState(); s.gold = goldShopCost('hand', 0);
  assert.equal(buyGoldShop(s, 'hand'), true);
  assert.equal(s.gold, 0); assert.equal(s.goldShop.hand, 1);
  let before = structuredClone(s);
  assert.equal(buyGoldShop(s, 'hand'), false); assert.deepEqual(s, before);
  assert.equal(buyGoldShop(s, 'nope'), false);
  s.gold = 1e300;
  for (let i = 0; i < 15; i++) assert.equal(buyGoldShop(s, 'pouch'), true);
  before = structuredClone(s);
  assert.equal(buyGoldShop(s, 'pouch'), false); assert.deepEqual(s, before);
  for (let i = 0; i < 10; i++) assert.equal(buyGoldShop(s, 'merchant'), true);
  assert.equal(buyGoldShop(s, 'merchant'), false);
  assert.equal(jackpotChance(s), 0.3);
});

test('부자의 손길 raises kill gold', () => {
  const s = arm(newState()); s.goldShop.hand = 4;
  assert.equal(goldMult(s), 1.6);
  const r = click(weak(s), () => 0.99);
  assert.equal(r.gold, Math.round(monsterGold(1, false) * 1.6));
});

test('행운의 주머니: jackpot uses rng, pays x10 and marks the kill event', () => {
  const s = arm(newState()); s.goldShop.pouch = 5; // 10%
  let r = click(weak(s), () => 0.05); // crit roll and jackpot roll both 0.05 < 0.1
  const k = r.events.find((e) => e.type === 'kill');
  assert.equal(k.jackpot, true);
  assert.equal(k.gold, Math.round(monsterGold(1, false) * JACKPOT_MULT));
  r = click(weak(s), () => 0.5);
  const k2 = r.events.find((e) => e.type === 'kill');
  assert.equal(k2.jackpot, false);
  assert.equal(k2.gold, monsterGold(1, false));
});

test('no pouch: kill draws no extra rng (old behaviour unchanged)', () => {
  const s = arm(newState());
  let n = 0;
  click(weak(s), () => { n++; return 0.5; });
  assert.equal(n, 1); // crit roll only
});

test('상인의 인맥 lowers the ticket price; bare-hands cap unchanged', () => {
  const s = arm(newState()); s.maxStage = 30; s.ticketsBought = 12;
  s.goldShop.merchant = 5;
  assert.equal(ticketCost(s, 1), Math.round(ticketPrice(12) * 0.8));
  let sum = 0; for (let i = 0; i < 10; i++) sum += Math.round(ticketPrice(12 + i) * 0.8);
  assert.equal(ticketCost(s, 10), Math.round(sum * 0.9));
  s.gold = ticketCost(s, 1); assert.equal(buyTickets(s, 1), true); assert.equal(s.gold, 0); assert.equal(s.ticketsBought, 13);
  s.goldShop.merchant = 10;
  assert.equal(ticketCost(s, 1), Math.round(ticketPrice(13) * 0.6));
  const b = newState(); b.maxStage = 40; b.tickets = 0; b.goldShop.merchant = 3;
  assert.equal(ticketCost(b, 1), Math.min(Math.round(ticketPrice(0) * 0.88), BARE_TICKET_PRICE));
});

test('pulling +0 weapons to sell never pays even at the max merchant discount', async () => {
  const { RARITIES, sellPrice } = await import('../src/balance.js');
  const ev = RARITIES.reduce((a, r) => a + r.rate * sellPrice(r.id, 0), 0);
  for (const st of [1, 10, 25, 50]) {
    const s = newState(); s.maxStage = st; s.goldShop.merchant = 10; s.inv = [{ uid: 1, id: WEAPONS[0].id, lv: 0 }]; s.equip = 1;
    assert.ok(ev < ticketCost(s, 1), `stage ${st}`);
  }
});

test('save: goldShop roundtrips; a v2 save without it loads with zeros; bad values are repaired', () => {
  const s = newState(); s.goldShop = { hand: 7, pouch: 3, merchant: 2, charm: 4 };
  assert.deepEqual(deserialize(serialize(s)).goldShop, s.goldShop);
  const old = JSON.parse(serialize(newState())); delete old.goldShop; old.gold = 777;
  const o = deserialize(JSON.stringify(old));
  assert.deepEqual(o.goldShop, { hand: 0, pouch: 0, merchant: 0, charm: 0 });
  assert.equal(o.gold, 777);
  const bad = JSON.parse(serialize(newState()));
  bad.goldShop = { hand: 2.7, pouch: 99, merchant: -3, charm: 99 };
  assert.deepEqual(deserialize(JSON.stringify(bad)).goldShop, { hand: 2, pouch: 15, merchant: 0, charm: 13 });
  bad.goldShop = 'x';
  assert.deepEqual(deserialize(JSON.stringify(bad)).goldShop, { hand: 0, pouch: 0, merchant: 0, charm: 0 });
  bad.goldShop = { hand: 1e9, pouch: 'a', merchant: null };
  const d = deserialize(JSON.stringify(bad)).goldShop;
  assert.ok(d.hand <= 1000 && Number.isInteger(d.hand)); assert.equal(d.pouch, 0); assert.equal(d.merchant, 0);
});

test('balance: ticket price never falls as tickets are bought; normal hp climbs inside every zone', async () => {
  const { monsterHp, STAGES } = await import('../src/balance.js');
  for (let n = 1; n <= 200; n++) assert.ok(ticketPrice(n) >= ticketPrice(n - 1), `ticket ${n}`);
  for (let st = 2; st <= STAGES; st++) if ((st - 1) % 10 !== 0) assert.ok(monsterHp(st, false) > monsterHp(st - 1, false), `hp ${st}`);
});
