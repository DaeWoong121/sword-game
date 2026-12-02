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
