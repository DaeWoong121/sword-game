import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES, WEAPONS, PITY, weaponById, sellPrice, ticketPrice, bossTickets, INV_MAX } from '../src/balance.js';
import { newState, click, challengeBoss } from '../src/logic.js';
import { makeRng } from '../src/rng.js';
import { pull, buyTickets, equip, sell, needsConfirm, rollRarity } from '../src/gacha.js';

test('first free pull gives a weapon and equips it', () => { const s=newState(); const r=pull(s,1,makeRng(1)); assert.ok(r.ok); assert.equal(s.tickets,0); assert.equal(s.inv.length,1); assert.equal(s.equip, s.inv[0].uid); assert.equal(s.stats.pulls,1); });
test('no tickets', () => { const s=newState(); s.tickets=0; assert.deepEqual(pull(s,1,makeRng(1)), {ok:false, reason:'tickets'}); });
test('inventory too full for 10-pull changes nothing', () => { const s=newState(); s.tickets=10; s.inv=Array.from({length:15},(_,i)=>({uid:i+1,id:WEAPONS[0].id,lv:0})); s.nextUid=16; const before=JSON.stringify(s); assert.deepEqual(pull(s,10,makeRng(1)), {ok:false, reason:'full'}); assert.equal(JSON.stringify(s), before); });
test('10-pull always has rare or better', () => { for (let seed=1; seed<=300; seed++){ const s=newState(); s.tickets=10; const r=pull(s,10,makeRng(seed)); assert.equal(r.items.length,10); assert.ok(r.items.some(it=>['rare','epic','legend'].includes(weaponById(it.id).rarity))); } });
test('pity guarantees epic+ on the PITY-th pull', () => { const s=newState(); s.tickets=PITY; const got=[]; for(let i=0;i<PITY;i++){ s.inv=[]; got.push(weaponById(pull(s,1,()=>0.999).items[0].id).rarity); } assert.deepEqual(got.slice(0,PITY-1).every(r=>r==='common'), true); assert.ok(['epic','legend'].includes(got[PITY-1])); assert.equal(s.pity, 0); });
test('rollRarity bands', () => { assert.equal(rollRarity(()=>0.999,{}),'common'); assert.equal(rollRarity(()=>0,{}),'legend'); assert.ok(['rare','epic','legend'].includes(rollRarity(()=>0.999,{guaranteeRare:true}))); });
test('rates roughly match over 20000 single pulls', () => {
  const rng=makeRng(7), cnt={}; const s=newState();
  for(let i=0;i<20000;i++){ s.tickets=1; s.inv=[]; const r=pull(s,1,rng); const k=weaponById(r.items[0].id).rarity; cnt[k]=(cnt[k]||0)+1; }
  for(const r of RARITIES){ const f=(cnt[r.id]||0)/20000; const tol=['epic','legend'].includes(r.id)?0.5:0.2; assert.ok(Math.abs(f-r.rate)<=r.rate*tol, `${r.id} ${f}`); }
});
test('buyTickets spends gold, refuses when poor', () => {
  const s=newState(); s.maxStage=5; const p=ticketPrice(5);
  assert.equal(buyTickets(s,1),false); assert.equal(s.tickets,1);
  s.gold=p*10; assert.equal(buyTickets(s,1),true); assert.equal(s.tickets,2); assert.equal(s.gold,p*9);
  s.gold=Math.round(p*9); assert.equal(buyTickets(s,10),true); assert.equal(s.tickets,12); assert.equal(s.gold,0);
  assert.ok(ticketPrice(10)>ticketPrice(5));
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
  assert.equal(needsConfirm({id:id('rare'),lv:0}),false); assert.equal(needsConfirm({id:id('epic'),lv:0}),true); assert.equal(needsConfirm({id:id('legend'),lv:0}),true);
});
test('boss kill grants tickets', () => {
  const s=newState(); s.tickets=0; s.stage=10; s.kills=10; s.maxStage=10; s.perm.atk=1e9; challengeBoss(s);
  let r; do { r=click(s,()=>0.99); } while(!r.killed);
  const k=r.events.find(e=>e.type==='kill'); assert.equal(k.isBoss,true); assert.equal(k.tickets,bossTickets(10)); assert.equal(s.tickets,bossTickets(10)); assert.ok(bossTickets(10)>=1);
});
test('auto-equip only when nothing equipped', () => {
  const s=newState(); s.tickets=10; pull(s,1,makeRng(2)); const e=s.equip; pull(s,10,makeRng(5)); assert.equal(s.equip,e);
});
