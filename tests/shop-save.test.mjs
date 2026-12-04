import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP, INV_MAX, PITY, MAX_LV } from '../src/balance.js';
import { newState, buyShop, tryEnhance } from '../src/logic.js';
import { serialize, deserialize, saveToStorage, loadFromStorage } from '../src/save.js';

// v2: equip one common weapon (rusty_sword: common x1, gold trait only, so power = swordAtk(lv)).
const arm = (s, lv) => { s.inv = [{ uid: 1, id: 'rusty_sword', lv }]; s.equip = 1; s.nextUid = 2; return s; };

const shop = (id) => SHOP.find((x) => x.id === id);

test('SHOP has four entries with Korean names', () => {
  assert.deepEqual(SHOP.map((x) => x.id), ['protect', 'atk', 'gold', 'luck']);
  for (const x of SHOP) { assert.ok(x.name && x.desc); assert.ok(x.cost(0) > 0); assert.ok(x.cost(3) > x.cost(0)); }
});
test('buyShop spends shards and raises perm', () => {
  const s = newState(); s.shards = 1e6;
  const c = shop('atk').cost(0);
  assert.equal(buyShop(s, 'atk'), true);
  assert.equal(s.shards, 1e6 - c);
  assert.equal(s.perm.atk, shop('atk').gain);
  assert.equal(s.shopLv.atk, 1);
  buyShop(s, 'gold'); assert.equal(s.perm.gold, shop('gold').gain);
  buyShop(s, 'luck'); assert.equal(s.perm.luck, shop('luck').gain);
  buyShop(s, 'protect'); assert.equal(s.protect, 1);
});
test('buyShop with too few shards changes nothing', () => {
  const s = newState(); s.shards = shop('atk').cost(0) - 1;
  const before = structuredClone(s);
  assert.equal(buyShop(s, 'atk'), false);
  assert.deepEqual(s, before);
  assert.equal(buyShop(s, 'nope'), false);
});
test('buyShop respects max', () => {
  const s = newState(); s.shards = 1e12;
  for (let i = 0; i < shop('luck').max; i++) assert.equal(buyShop(s, 'luck'), true);
  const before = structuredClone(s);
  assert.equal(buyShop(s, 'luck'), false);
  assert.deepEqual(s, before);
  for (let i = 0; i < shop('protect').max; i++) assert.equal(buyShop(s, 'protect'), true);
  assert.equal(buyShop(s, 'protect'), false);
  assert.equal(s.protect, shop('protect').max);
});
test('perm, shopLv and shards survive destruction', () => {
  const s = newState(); s.shards = 1e6; buyShop(s, 'atk'); buyShop(s, 'luck');
  s.gold = 1e12; arm(s, 15); s.perm.luck = 0;
  const perm = structuredClone(s.perm), shopLv = structuredClone(s.shopLv);
  const r = tryEnhance(s, () => 0.9999);
  assert.equal(r.result, 'destroy');
  assert.deepEqual(s.perm, perm); assert.deepEqual(s.shopLv, shopLv); assert.ok(s.shards > 0);
});

test('roundtrip', () => { const s = newState(); s.gold = 123; arm(s, 7); s.autoAdvance = false; s.monster = { hp: 5, maxHp: 9, isBoss: false, timer: 0 }; assert.deepEqual(deserialize(serialize(s)), s); });
test('corrupt json gives new game', () => assert.deepEqual(deserialize('{oops'), newState()));
test('non-object json gives new game', () => { for (const j of ['null', '5', '"x"', '[]']) assert.deepEqual(deserialize(j), newState()); });
test('wrong version gives new game', () => {
  assert.deepEqual(deserialize(JSON.stringify({ version: 1, gold: 5, lv: 7 })), newState()); // v1 save -> new game
  assert.deepEqual(deserialize(JSON.stringify({ version: 3, gold: 5 })), newState());
  assert.deepEqual(deserialize(JSON.stringify({ gold: 5 })), newState());
});
test('missing fields filled with defaults', () => {
  const d = deserialize(JSON.stringify({ version: 2, gold: 5 }));
  assert.equal(d.gold, 5); assert.deepEqual(d.inv, []); assert.equal(d.equip, null); assert.equal(d.tickets, 1);
  assert.deepEqual(d.perm, newState().perm);
  assert.deepEqual(d.shopLv, newState().shopLv);
});
test('invalid field types fall back to defaults', () => {
  const d = deserialize(JSON.stringify({ version: 2, gold: 'x', inv: 'x', equip: 9, shards: 7, perm: { atk: 'a', gold: 0.4, bogus: 1 }, stats: 3, monster: { hp: 'x' }, cleared: 'yes', evil: 1 }));
  const n = newState();
  assert.equal(d.gold, 0); assert.deepEqual(d.inv, []); assert.equal(d.equip, null); assert.equal(d.shards, 7);
  assert.equal(d.perm.atk, 0); assert.equal(d.perm.gold, 0.4); assert.equal('bogus' in d.perm, false);
  assert.deepEqual(d.stats, n.stats); assert.equal(d.monster, null); assert.equal(d.cleared, false);
  assert.equal('evil' in d, false);
});
test('v1 save gives new v2 game', () => {
  assert.deepEqual(deserialize(JSON.stringify({ version: 1, lv: 12, gold: 5 })), newState());
});
test('v2 roundtrip with inventory', () => {
  const s = newState(); s.tickets = 4; s.pity = 17; s.gold = 99;
  s.inv = [{ uid: 3, id: 'rusty_sword', lv: 5 }, { uid: 8, id: 'rusty_sword', lv: 25 }]; s.equip = 8; s.nextUid = 9;
  s.autoAdvance = false; s.kills = 6;
  assert.deepEqual(deserialize(serialize(s)), s);
});
test('bad inventory entries dropped, equip fixed, nextUid repaired', () => {
  const ok = { uid: 4, id: 'rusty_sword', lv: 99 };
  const d = deserialize(JSON.stringify({ version: 2, equip: 7, nextUid: 2, tickets: -3, pity: 500, autoAdvance: 'no',
    inv: [ok, { uid: 4, id: 'rusty_sword', lv: 1 }, { uid: 0, id: 'rusty_sword', lv: 1 }, { uid: 1.5, id: 'rusty_sword', lv: 1 },
      { uid: 6, id: 'nope', lv: 1 }, { uid: 7, id: 'rusty_sword', lv: 'x' }, null, 'x'] }));
  assert.deepEqual(d.inv, [{ uid: 4, id: 'rusty_sword', lv: MAX_LV }]);
  assert.equal(d.equip, null); assert.equal(d.nextUid, 5); // stale equip 7 -> unequipped (no auto-equip)
  assert.equal(d.tickets, 0); assert.equal(d.pity, PITY - 1); assert.equal(d.autoAdvance, true);
  const e = deserialize(JSON.stringify({ version: 2, equip: 4, inv: [ok] })); assert.equal(e.equip, 4);
});
test('inventory capped at INV_MAX', () => {
  const inv = Array.from({ length: INV_MAX + 5 }, (_, i) => ({ uid: i + 1, id: 'rusty_sword', lv: 0 }));
  const d = deserialize(JSON.stringify({ version: 2, inv }));
  assert.equal(d.inv.length, INV_MAX); assert.equal(d.nextUid, INV_MAX + 1);
});
test('storage roundtrip and throwing storage', (t) => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const set = (v) => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });
  t.after(() => { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; });
  const mem = {}; set({ getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } });
  const s = newState(); s.gold = 9;
  assert.equal(saveToStorage(s), true); assert.ok('swordforge.v2' in mem);
  assert.deepEqual(loadFromStorage(), s);
  mem['swordforge.v2'] = undefined; delete mem['swordforge.v2'];
  assert.deepEqual(loadFromStorage(), newState());
  set({ getItem() { throw 1; }, setItem() { throw 1; } });
  assert.equal(saveToStorage(newState()), false);
  assert.deepEqual(loadFromStorage(), newState());
});
test('v2 save keeps every weapon id (new 7-rarity weapons too) and drops removed ids', async () => {
  const { WEAPONS } = await import('../src/balance.js');
  const inv = WEAPONS.slice(0, INV_MAX - 1).map((w, i) => ({ uid: i + 1, id: w.id, lv: i % (MAX_LV + 1) }));
  const s = newState(); s.inv = [...inv, { uid: 50, id: 'mythic_gone', lv: 3 }]; s.equip = 50; s.nextUid = 51;
  const d = deserialize(serialize(s));
  assert.deepEqual(d.inv, inv); assert.equal(d.equip, null); // stale equip -> unequipped
  const t = newState(); t.inv = WEAPONS.slice(-INV_MAX).map((w, i) => ({ uid: i + 1, id: w.id, lv: 1 })); t.equip = 3; t.nextUid = 99;
  assert.deepEqual(deserialize(serialize(t)), t);
});

test('load with items but a missing/invalid equip keeps nothing equipped (no auto-equip)', () => {
  const s = newState(); arm(s, 3); s.inv.push({ uid: 2, id: s.inv[0].id, lv: 9 }); s.nextUid = 3;
  for (const eq of [null, 99]) {
    const o = JSON.parse(serialize(s)); o.equip = eq;
    const d = deserialize(JSON.stringify(o));
    assert.equal(d.equip, null); assert.equal(d.inv.length, 2);
  }
  assert.equal(deserialize(serialize(newState())).equip, null); // empty inventory stays unequipped
});

test('useProtect: roundtrips, defaults to true for old saves, rejects non-booleans', () => {
  const s = newState(); s.useProtect = false;
  assert.equal(deserialize(serialize(s)).useProtect, false);
  const old = JSON.parse(serialize(newState())); delete old.useProtect;
  assert.equal(deserialize(JSON.stringify(old)).useProtect, true);
  old.useProtect = 'no'; assert.equal(deserialize(JSON.stringify(old)).useProtect, true);
});
