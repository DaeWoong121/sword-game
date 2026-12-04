import test from 'node:test';
import assert from 'node:assert/strict';
import { uiSortInv, uiBatchList, uiJosa, uiTraitLines, uiRatePct, uiRevealSchedule, UI_TRAIT_MARK, uiRankOf } from '../src/ui.js';
import { newState } from '../src/logic.js';
import { RARITIES, WEAPONS, TRAIT_TYPES } from '../src/balance.js';
import { ORDER } from '../build.mjs';

const inv = [
  { uid: 1, id: 'rusty_sword', lv: 7 },
  { uid: 2, id: 'starfall_blade', lv: 0 },
  { uid: 3, id: 'silver_sword', lv: 3 },
  { uid: 4, id: 'old_dagger', lv: 7 },
  { uid: 5, id: 'iron_sword', lv: 4 },
];

test('sort by rarity then level, and by level then rarity', () => {
  assert.deepEqual(uiSortInv(inv, 'rarity').map((x) => x.uid), [2, 3, 5, 1, 4]);
  assert.deepEqual(uiSortInv(inv, 'lv').map((x) => x.uid), [1, 4, 5, 3, 2]);
  assert.equal(inv[0].uid, 1, 'input not mutated');
});

test('batch sell takes only common/uncommon +0..+4 that are not equipped', () => {
  const s = newState();
  s.inv = [
    { uid: 1, id: 'rusty_sword', lv: 0 }, { uid: 2, id: 'wind_knife', lv: 4 }, { uid: 3, id: 'old_dagger', lv: 5 },
    { uid: 4, id: 'silver_sword', lv: 0 }, { uid: 5, id: 'wood_club', lv: 2 },
  ];
  s.equip = 5;
  assert.deepEqual(uiBatchList(s).map((x) => x.uid), [1, 2]);
});

test('josa after +N', () => {
  const want = { 0: '이', 1: '이', 2: '가', 3: '이', 4: '가', 5: '가', 6: '이', 7: '이', 8: '이', 9: '가', 10: '이', 12: '가', 15: '가', 20: '이', 25: '가' };
  for (const [n, j] of Object.entries(want)) assert.equal(uiJosa(+n), j, 'lv ' + n);
});

test('every weapon has trait text and every trait type a mark', () => {
  for (const w of WEAPONS) {
    const lines = uiTraitLines(w.id);
    assert.ok(lines.length >= 1 && lines.every((l) => /\d/.test(l.text)), w.id);
  }
  for (const t of TRAIT_TYPES) assert.ok(UI_TRAIT_MARK[t], t);
  assert.equal(uiRankOf('golddragon_fang'), RARITIES.length - 1);
});

test('rate text', () => {
  assert.equal(uiRatePct(0.5225), '52.25%');
  assert.equal(uiRatePct(0.012), '1.2%');
  assert.equal(uiRatePct(0.0025), '0.25%');
  assert.equal(uiRatePct(0.00003), '0.003%');
  assert.equal(uiRatePct(0.00035), '0.035%');
  assert.equal(uiRatePct(0.62065), '62.065%');
  assert.equal(uiRatePct(0), '0%');
});

test('reveal sound schedule follows the hit-stops', () => {
  const one = uiRevealSchedule([{ id: 'x', rarity: 'common' }]);
  assert.equal(one.reveals.length, 1);
  assert.ok(one.reveals[0].at > 0.5 && one.reveals[0].at < 1);
  const leg = uiRevealSchedule([{ id: 'x', rarity: 'legend' }]);
  assert.equal(leg.freezes.length, 1);
  assert.ok(Math.abs(leg.reveals[0].at - (leg.freezes[0].at + leg.freezes[0].dur)) < 1e-9, 'burst sound after the freeze');
  const res = Array.from({ length: 11 }, (_, i) => ({ id: 'x', rarity: i === 4 ? 'mythic' : 'common' }));
  const multi = uiRevealSchedule(res);
  assert.equal(multi.reveals.length, 11);
  for (let i = 1; i < 11; i++) assert.ok(multi.reveals[i].at > multi.reveals[i - 1].at);
  assert.ok(multi.reveals[4].at - multi.reveals[3].at > 0.5, 'the mythic reveal waits for its freeze');
  assert.ok(multi.reveals[10].at <= multi.end);
});

test('build order has ui before main and gacha after logic', () => {
  assert.ok(ORDER.indexOf('ui') > ORDER.indexOf('render') && ORDER.indexOf('ui') < ORDER.indexOf('main'));
  assert.ok(ORDER.indexOf('gacha') > ORDER.indexOf('logic'));
});

// ---- 도감 screen model and celebration lines
import { uiCodexModel, uiCodexLines, uiTraitShort, uiPct } from '../src/ui.js';
import { codexRecord } from '../src/logic.js';
import { WEAPONS as UI_W, RARITIES as UI_R } from '../src/balance.js';

test('uiCodexModel: 7 groups of 6, found/best/pips, set progress and the attack bonus', () => {
  const s = newState();
  let m = uiCodexModel(s);
  assert.equal(m.groups.length, 7); assert.equal(m.found, 0); assert.equal(m.total, 42); assert.equal(m.atk, 0); assert.equal(m.next, 6);
  for (const g of m.groups) { assert.equal(g.items.length, 6); assert.ok(g.items.every((it) => !it.found && it.pips.every((p) => !p))); }
  for (const w of UI_W.filter((q) => q.rarity === 'common')) codexRecord(s, w.id, 0);
  codexRecord(s, 'starfall_blade', 0); codexRecord(s, 'starfall_blade', 21);
  m = uiCodexModel(s);
  assert.equal(m.found, 7); assert.equal(m.sets, 1); assert.equal(m.next, 5);
  assert.ok(Math.abs(m.atk - (0.07 + 0.05)) < 1e-9);
  const sf = m.groups[6].items.find((it) => it.id === 'starfall_blade');
  assert.equal(sf.best, 21); assert.deepEqual(sf.pips, [true, true, false]);
  assert.equal(m.groups[0].complete, true); assert.equal(m.groups[0].rarity.id, 'common');
});
test('uiCodexLines merges discoveries; sets and milestones get their own lines', () => {
  const ev = [{ type: 'codexNew', id: 'rusty_sword', rarity: 'common', atk: 0.01 }, { type: 'codexNew', id: 'old_dagger', rarity: 'common', atk: 0.01 },
    { type: 'codexSet', rarity: 'common', atk: 0.05, protect: 1 }, { type: 'codexMilestone', id: 'rusty_sword', lv: 20, protect: 1 }];
  assert.deepEqual(uiCodexLines(ev).map((l) => l.text + ' / ' + l.sub),
    ['도감 등록 ×2! / 공격력 +2%', '커먼 세트 완성! / 공격력 +5% · 방지권 +1', '+20 달성 보상 / 방지권 +1']);
  assert.deepEqual(uiCodexLines([ev[0]]).map((l) => l.text + ' / ' + l.sub), ['도감 등록! / 공격력 +1%']);
  assert.deepEqual(uiCodexLines([]), []);
  assert.equal(uiTraitShort({ type: 'safe', value: 0.04 }), '파괴 −4%p');
  assert.equal(uiTraitShort({ type: 'rapid', value: 0.6 }), '공속 +60%');
  assert.equal(uiPct(0.345), '34.5%');
  assert.equal(UI_R.length, 7);
});

test('click limiter: at most 10 attack clicks in any 1 s window, ignored clicks not counted', async () => {
  const { uiClickGate, uiClickHintDue, UI_CLICK_MAX } = await import('../src/ui.js');
  assert.equal(UI_CLICK_MAX, 10);
  const t = [];
  let ok = 0;
  for (let i = 0; i < 30; i++) if (uiClickGate(t, 1000 + i * 30)) ok++; // 30 clicks in 870 ms
  assert.equal(ok, 10);
  assert.equal(uiClickGate(t, 1999), false, 'the first click (1000 ms) is still in the window');
  assert.equal(uiClickGate(t, 2000), true, 'the first click left the window');
  const u = []; let n = 0;
  for (let ms = 0; ms < 10000; ms += 20) if (uiClickGate(u, ms)) n++; // 50 clicks/s for 10 s
  assert.equal(n, 100);
  const c = [], acc = []; // any 1 s window of the accepted clicks holds at most 10
  for (let ms = 0; ms < 3000; ms += 7) if (uiClickGate(c, ms)) acc.push(ms);
  for (const a of acc) assert.ok(acc.filter((x) => x >= a && x < a + 1000).length <= 10);
  const v = []; let w = 0;
  for (let i = 0; i < 40; i++) if (uiClickGate(v, i * 250)) w++; // 4 clicks/s: all count
  assert.equal(w, 40);
  assert.equal(uiClickGate([], NaN), false);
  assert.equal(uiClickHintDue(-Infinity, 0), true);
  assert.equal(uiClickHintDue(1000, 3000), false); assert.equal(uiClickHintDue(1000, 5000), true);
});

test('click limiter: mouse clicks and Space share one budget of 10 per second', async () => {
  const { uiClickGate } = await import('../src/ui.js');
  const shared = [];
  let mouse = 0, space = 0;
  for (let i = 0; i < 30; i++) { // alternating sources, 30 inputs in 600 ms
    if (uiClickGate(shared, i * 20)) { if (i % 2) space++; else mouse++; }
  }
  assert.equal(mouse + space, 10);
  assert.ok(mouse > 0 && space > 0);
  // separate budgets would have let 20 through: the game must use one array
  const a = [], b = [];
  let sep = 0;
  for (let i = 0; i < 30; i++) if (uiClickGate(i % 2 ? a : b, i * 20)) sep++;
  assert.equal(sep, 20);
});
