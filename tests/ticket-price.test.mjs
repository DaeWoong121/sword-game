import test from 'node:test';
import assert from 'node:assert/strict';
import { ticketPrice, TICKET_BASE, BARE_TICKET_PRICE, RARITIES, sellPrice, WEAPONS, bossTickets } from '../src/balance.js';
import { newState, click, challengeBoss } from '../src/logic.js';
import { pull, ticketCost, ticketUnitPrice, buyTickets } from '../src/gacha.js';
import { serialize, deserialize } from '../src/save.js';
import { makeRng } from '../src/rng.js';

const armed = () => { const s = newState(); s.tickets = 0; s.inv = [{ uid: 1, id: WEAPONS[0].id, lv: 0 }]; s.equip = 1; s.nextUid = 2; return s; };

test('price strictly increases with ticketsBought (single and 10-pack, any merchant level)', () => {
  assert.equal(ticketPrice(0), TICKET_BASE);
  for (const m of [0, 5, 10]) {
    const s = armed(); s.goldShop.merchant = m;
    let p1 = 0, p10 = 0;
    for (let n = 0; n <= 250; n++) {
      s.ticketsBought = n;
      const c1 = ticketCost(s, 1), c10 = ticketCost(s, 10);
      assert.ok(c1 > p1 && c10 > p10, `merchant ${m}, n ${n}: ${c1} ${c10}`);
      p1 = c1; p10 = c10;
    }
  }
});

test('the price does not depend on the stage', () => {
  const s = armed(); s.ticketsBought = 17;
  const c = [ticketCost(s, 1), ticketCost(s, 10)];
  for (const st of [1, 10, 11, 30, 50]) { s.maxStage = st; s.stage = st; assert.deepEqual([ticketCost(s, 1), ticketCost(s, 10)], c); }
});

test('10-pack = 0.9 x the sum of the next 10 single prices and advances the counter by 10', () => {
  for (const [n, m] of [[0, 0], [7, 0], [40, 3], [120, 10]]) {
    const s = armed(); s.ticketsBought = n; s.goldShop.merchant = m;
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += ticketUnitPrice(s, i);
    assert.equal(ticketCost(s, 10), Math.round(0.9 * sum));
    // same 10 tickets bought one by one cost the full sum
    const t = armed(); t.ticketsBought = n; t.goldShop.merchant = m; t.gold = sum;
    for (let i = 0; i < 10; i++) assert.equal(buyTickets(t, 1), true);
    assert.equal(t.gold, 0); assert.equal(t.ticketsBought, n + 10);
    s.gold = ticketCost(s, 10);
    assert.equal(buyTickets(s, 10), true);
    assert.equal(s.ticketsBought, n + 10); assert.equal(s.tickets, 10); assert.equal(s.gold, 0);
  }
});

test('shown price == charged price (the UI shows ticketCost)', () => {
  const rng = makeRng(11);
  for (let k = 0; k < 300; k++) {
    const s = newState();
    s.ticketsBought = Math.floor(rng() * 150); s.goldShop.merchant = Math.floor(rng() * 11);
    s.tickets = rng() < 0.3 ? 0 : Math.floor(rng() * 3);
    if (rng() < 0.7) { s.inv = [{ uid: 1, id: WEAPONS[0].id, lv: 0 }]; s.equip = 1; s.nextUid = 2; }
    const n = rng() < 0.5 ? 1 : 10, shown = ticketCost(s, n), b0 = s.ticketsBought;
    s.gold = shown + Math.floor(rng() * 1000);
    const g0 = s.gold;
    assert.equal(buyTickets(s, n), true);
    assert.equal(g0 - s.gold, shown);
    assert.equal(s.ticketsBought, b0 + n);
  }
});

test('free first ticket and boss tickets do not advance the counter', () => {
  const s = newState();
  pull(s, 1, makeRng(1));
  assert.equal(s.ticketsBought, 0);
  assert.equal(ticketCost(s, 1), ticketPrice(0));
  const b = newState(); b.tickets = 0; b.stage = 10; b.kills = 10; b.maxStage = 10; b.perm.atk = 1e9; challengeBoss(b);
  let r; do { r = click(b, () => 0.99); } while (!r.killed);
  assert.equal(b.tickets, bossTickets(10)); assert.equal(b.ticketsBought, 0);
});

test('bare-hands rule: at most 40 G, counts as a purchase, only for a single with no weapon and no ticket', () => {
  const s = newState(); s.tickets = 0; s.ticketsBought = 60; s.gold = BARE_TICKET_PRICE;
  assert.equal(ticketCost(s, 1), BARE_TICKET_PRICE);
  assert.ok(ticketCost(s, 10) > 10 * BARE_TICKET_PRICE, 'no cap on the 10-pack');
  assert.equal(buyTickets(s, 1), true);
  assert.equal(s.gold, 0); assert.equal(s.ticketsBought, 61);
  assert.equal(ticketCost(s, 1), ticketPrice(61), 'holding a ticket: full price');
});

test('save: ticketsBought roundtrips; old saves load with 0; bad values repaired', () => {
  const s = newState(); s.ticketsBought = 42;
  assert.equal(deserialize(serialize(s)).ticketsBought, 42);
  assert.deepEqual(deserialize(serialize(s)), s);
  const old = JSON.parse(serialize(newState())); delete old.ticketsBought; old.gold = 5;
  const o = deserialize(JSON.stringify(old));
  assert.equal(o.ticketsBought, 0); assert.equal(o.gold, 5);
  for (const [v, want] of [[-4, 0], [2.7, 2], ['9', 0], [null, 0], [true, 0]]) {
    const bad = JSON.parse(serialize(newState())); bad.ticketsBought = v;
    assert.equal(deserialize(JSON.stringify(bad)).ticketsBought, want, String(v));
  }
});

test('arbitrage: the expected +0 sell value is below every ticket price (max merchant, any count)', () => {
  const ev = RARITIES.reduce((a, r) => a + r.rate * sellPrice(r.id, 0), 0);
  const s = armed(); s.goldShop.merchant = 10;
  for (let n = 0; n <= 200; n += 5) { s.ticketsBought = n; assert.ok(ev < ticketCost(s, 1), `n ${n}`); }
});
