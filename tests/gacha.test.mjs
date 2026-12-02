import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES, WEAPONS, PITY, weaponById, sellPrice, enhanceSpent, ticketPrice, bossTickets, INV_MAX, BARE_TICKET_PRICE, monsterHp, BARE_ATK, monsterGold } from '../src/balance.js';
import { newState, click, challengeBoss } from '../src/logic.js';
import { makeRng } from '../src/rng.js';
const RARE_UP=['rare','epic','unique','legend','mythic'], UNIQUE_UP=['unique','legend','mythic'];
import { pull, buyTickets, ticketCost, equip, sell, needsConfirm, rollRarity } from '../src/gacha.js';

test('first free pull gives a weapon and equips it', () => { const s=newState(); const r=pull(s,1,makeRng(1)); assert.ok(r.ok); assert.equal(s.tickets,0); assert.equal(s.inv.length,1); assert.equal(s.equip, s.inv[0].uid); assert.equal(s.stats.pulls,1); });
test('no tickets', () => { const s=newState(); s.tickets=0; assert.deepEqual(pull(s,1,makeRng(1)), {ok:false, reason:'tickets'}); });
test('inventory too full for 10-pull (needs 11 slots) changes nothing', () => { const s=newState(); s.tickets=10; s.inv=Array.from({length:10},(_,i)=>({uid:i+1,id:WEAPONS[0].id,lv:0})); s.nextUid=11; const before=JSON.stringify(s); assert.deepEqual(pull(s,10,makeRng(1)), {ok:false, reason:'full'}); assert.equal(JSON.stringify(s), before); });
test('10-pull always has rare or better', () => { for (let seed=1; seed<=300; seed++){ const s=newState(); s.tickets=10; const r=pull(s,10,makeRng(seed)); assert.equal(r.items.length,11); assert.ok(r.items.some(it=>RARE_UP.includes(weaponById(it.id).rarity))); } });
test('pity guarantees unique+ on the PITY-th pull', () => { const s=newState(); s.tickets=PITY; const got=[]; for(let i=0;i<PITY;i++){ s.inv=[]; got.push(weaponById(pull(s,1,()=>0.999).items[0].id).rarity); } assert.deepEqual(got.slice(0,PITY-1).every(r=>r==='common'), true); assert.ok(UNIQUE_UP.includes(got[PITY-1])); assert.equal(s.pity, 0); });
test('rollRarity bands', () => { assert.equal(rollRarity(()=>0.999,{}),'common'); assert.equal(rollRarity(()=>0,{}),'mythic'); assert.ok(UNIQUE_UP.includes(rollRarity(()=>0.999,{pityHit:true}))); assert.ok(RARE_UP.includes(rollRarity(()=>0.999,{guaranteeRare:true}))); });
test('rates roughly match over 20000 single pulls', () => {
  const rng=makeRng(7), cnt={}; const s=newState();
  for(let i=0;i<20000;i++){ s.tickets=1; s.inv=[]; s.pity=0; // raw rates (pity tested separately)
    const r=pull(s,1,rng); const k=weaponById(r.items[0].id).rarity; cnt[k]=(cnt[k]||0)+1; }
  for(const r of RARITIES){ const c=cnt[r.id]||0, f=c/20000;
    if (r.rate*20000 < 20) { assert.ok(c <= Math.max(3, r.rate*20000*4), `${r.id} ${c}`); continue; } // too rare to sample: only bound it
    const tol=r.rate<0.01?0.6:r.rate<0.1?0.35:0.2; assert.ok(Math.abs(f-r.rate)<=r.rate*tol, `${r.id} ${f}`); }
});
test('ticket price rises with every ticket bought, never with the stage', () => {
  for (let n=1; n<=300; n++) assert.ok(ticketPrice(n) > ticketPrice(n-1), `n ${n}`);
  assert.equal(ticketPrice(undefined), ticketPrice(0));
  const a=newState(), b=newState(); b.maxStage=50; assert.equal(ticketCost(a,1), ticketCost(b,1));
});
test('gacha rates sum to 1 and each rarity is no more likely than the one below it', () => {
  assert.ok(Math.abs(RARITIES.reduce((a,r)=>a+r.rate,0) - 1) < 1e-9);
  for (let i=1; i<RARITIES.length; i++) assert.ok(RARITIES[i].rate <= RARITIES[i-1].rate, `${RARITIES[i].id} ${RARITIES[i].rate} > ${RARITIES[i-1].id}`);
});
test('buyTickets spends gold, refuses when poor', () => {
  const s=newState(); s.maxStage=5; s.inv=[{uid:1,id:WEAPONS[0].id,lv:0}]; s.equip=1; s.nextUid=2; const p=ticketPrice(0);
  assert.equal(buyTickets(s,1),false); assert.equal(s.tickets,1); assert.equal(s.ticketsBought,0);
  s.gold=p; assert.equal(buyTickets(s,1),true); assert.equal(s.tickets,2); assert.equal(s.gold,0); assert.equal(s.ticketsBought,1);
  const c10=ticketCost(s,10); s.gold=c10-1; assert.equal(buyTickets(s,10),false); assert.equal(s.ticketsBought,1);
  s.gold=c10; assert.equal(buyTickets(s,10),true); assert.equal(s.tickets,12); assert.equal(s.gold,0); assert.equal(s.ticketsBought,11);
});
test('sell equipped refused; sell other gives sellPrice', () => {
  const s=newState(); s.tickets=2; pull(s,1,makeRng(3)); pull(s,1,makeRng(4));
  const [a,b]=s.inv; assert.deepEqual(sell(s,s.equip),{ok:false,reason:'equipped'}); assert.deepEqual(sell(s,999),{ok:false,reason:'missing'});
  assert.equal(equip(s,b.uid),true); assert.equal(equip(s,999),false);
  const r=sell(s,a.uid); assert.ok(r.ok); assert.equal(r.gold, sellPrice(weaponById(a.id).rarity,a.lv)); assert.equal(s.gold,r.gold); assert.equal(s.inv.length,1);
});
test('sellPrice grows with lv', () => assert.ok(sellPrice('common',15) > sellPrice('common',10)*4));
test('needsConfirm', () => {
  const id=r=>WEAPONS.find(w=>w.rarity===r).id;
  assert.equal(needsConfirm({id:id('common'),lv:9}),false); assert.equal(needsConfirm({id:id('common'),lv:10}),true);
  assert.equal(needsConfirm({id:id('rare'),lv:0}),false); assert.equal(needsConfirm({id:id('epic'),lv:0}),true); assert.equal(needsConfirm({id:id('legend'),lv:0}),true); assert.equal(needsConfirm({id:id('mythic'),lv:0}),true); assert.equal(needsConfirm({id:id('unique'),lv:0}),true);
});
test('boss kill grants tickets', () => {
  const s=newState(); s.tickets=0; s.stage=10; s.kills=10; s.maxStage=10; s.perm.atk=1e9; challengeBoss(s);
  let r; do { r=click(s,()=>0.99); } while(!r.killed);
  const k=r.events.find(e=>e.type==='kill'); assert.equal(k.isBoss,true); assert.equal(k.tickets,bossTickets(10)); assert.equal(s.tickets,bossTickets(10)); assert.ok(bossTickets(10)>=1);
});
test('auto-equip only when nothing equipped', () => {
  const s=newState(); s.tickets=10; pull(s,1,makeRng(2)); const e=s.equip; pull(s,10,makeRng(5)); assert.equal(s.equip,e);
});
test('beaten boss gives no tickets again', () => {
  const s=newState(); s.tickets=0; s.stage=10; s.kills=10; s.maxStage=11; s.perm.atk=1e9; challengeBoss(s);
  let r; do { r=click(s,()=>0.99); } while(!r.killed);
  const k=r.events.find(e=>e.type==='kill'); assert.equal(k.isBoss,true); assert.equal(k.tickets,0); assert.equal(s.tickets,0); assert.equal(s.stage,11);
});
test('bare hands (no weapon at all) can buy a ticket at stage 1 in about 2 minutes at 3 clicks/s', () => {
  const s=newState(); s.maxStage=40; s.tickets=0; s.ticketsBought=30;
  assert.equal(ticketCost(s,1), Math.min(ticketPrice(30), BARE_TICKET_PRICE));
  const secs = ticketCost(s,1) / monsterGold(1,false) * Math.ceil(monsterHp(1,false)/BARE_ATK) / 3;
  assert.ok(secs <= 150, `secs=${secs}`);
  s.gold=ticketCost(s,1); assert.equal(buyTickets(s,1),true); assert.equal(s.tickets,1); assert.equal(s.gold,0);
  assert.equal(s.ticketsBought, 31, 'the bare-hands ticket counts as a purchase');
  s.inv=[{uid:1,id:WEAPONS[0].id,lv:0}]; assert.equal(ticketCost(s,1), ticketPrice(31));
});
test('ticket price cap: only bare hands + no ticket + single buy', () => {
  const f = newState(); f.maxStage = 40; // fresh game: 1 free ticket in hand
  assert.equal(f.tickets, 1); assert.equal(ticketCost(f,1), ticketPrice(0));
  const b = newState(); b.maxStage = 40; b.tickets = 0; b.gold = 1e13;
  assert.equal(ticketCost(b,1), Math.min(ticketPrice(0), BARE_TICKET_PRICE));
  assert.ok(ticketCost(b,1) <= 40);
  assert.equal(buyTickets(b,1), true); assert.equal(b.tickets, 1);
  assert.equal(ticketCost(b,1), ticketPrice(1), 'second buy (holding a ticket) is full price');
  const g0 = b.gold; buyTickets(b,1); assert.equal(g0 - b.gold, ticketPrice(1));
  const t = newState(); t.maxStage = 40; t.tickets = 0; let sum = 0;
  for (let i = 0; i < 10; i++) sum += ticketPrice(i);
  assert.equal(ticketCost(t,10), Math.round(sum*0.9), 'no cap on the 10-pack');
});
test('pulling +0 weapons to sell never pays: expected +0 sell value < ticket price', () => {
  // the cheapest ticket ever is the first one (prices only rise), so checking it covers all
  const ev = RARITIES.reduce((a,r)=>a + r.rate*sellPrice(r.id,0), 0);
  assert.ok(ev < ticketPrice(0), `${ev} vs ${ticketPrice(0)}`);
  assert.ok(ev < BARE_TICKET_PRICE, 'even the bare-hands ticket');
  for (const id of ['common','uncommon','rare']) assert.ok(sellPrice(id,0) <= 0.3*ticketPrice(0), id);
});
test('selling refunds part of the enhance gold, never more (no enhance-and-sell profit)', () => {
  for (const r of RARITIES) for (let lv = 1; lv <= 25; lv++) {
    assert.ok(sellPrice(r.id, lv) > sellPrice(r.id, lv - 1));
    assert.ok(sellPrice(r.id, lv) - sellPrice(r.id, 0) < enhanceSpent(lv), `${r.id} +${lv}`);
  }
});
test('10-pull gives 11 weapons (10 + 1 bonus): uids, stats, tickets, pity per item', () => {
  const s=newState(); s.tickets=10; s.inv=Array.from({length:9},(_,i)=>({uid:i+1,id:WEAPONS[0].id,lv:0})); s.nextUid=10; s.pity=PITY-5;
  const r=pull(s,10,()=>0.999); assert.ok(r.ok); assert.equal(r.items.length,11); assert.equal(s.inv.length,20); assert.equal(s.tickets,0);
  assert.deepEqual(r.items.map(it=>it.uid), [10,11,12,13,14,15,16,17,18,19,20]); assert.equal(s.nextUid,21); assert.equal(s.stats.pulls,11);
  assert.ok(UNIQUE_UP.includes(weaponById(r.items[4].id).rarity)); // pity hit on the 5th item
  assert.equal(s.pity, 6);
  assert.ok(RARE_UP.includes(weaponById(r.items[10].id).rarity) || r.items.slice(0,10).some(it=>RARE_UP.includes(weaponById(it.id).rarity)));
});
test('10-pull guarantee lands on the 11th item when the first 10 miss', () => {
  const s=newState(); s.tickets=10; const r=pull(s,10,()=>0.999); assert.equal(r.items.length,11);
  assert.ok(r.items.slice(0,10).every(it=>weaponById(it.id).rarity==='common'));
  assert.ok(RARE_UP.includes(weaponById(r.items[10].id).rarity));
});
test('pity resets only on unique+; epic does not reset it', () => {
  const s=newState(); s.tickets=1; s.pity=10;
  const epicR = 1 - RARITIES.slice(0,4).reduce((a,r)=>a+r.rate,0) + 0.001; // just inside the epic band (from the top)
  const r=pull(s,1,(()=>{let i=0; return ()=> i++===0 ? epicR : 0.5;})());
  assert.equal(weaponById(r.items[0].id).rarity,'epic'); assert.equal(s.pity,11);
});
test('stats.legends counts legend and mythic pulls', () => {
  const s=newState(); s.tickets=1; pull(s,1,()=>0); assert.equal(weaponById(s.inv[0].id).rarity,'mythic'); assert.equal(s.stats.legends,1);
});
