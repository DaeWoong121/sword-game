import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WEAPONS } from '../src/balance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('landing page weapon map (명예의 전당 클리어 무기) matches WEAPONS', () => {
  const m = /const WPN = (\{.*?\});/.exec(html);
  assert.ok(m, 'WPN map present');
  assert.deepEqual(JSON.parse(m[1]), Object.fromEntries(WEAPONS.map((w) => [w.id, [w.name, w.rarity]])));
});
test('landing page counts: 42 weapons, +30, 6 per rarity, the 42-weapon codex image', () => {
  assert.match(html, /무기 <b>42종<\/b>/);
  assert.match(html, /<b>\+30강<\/b>/);
  assert.match(html, /42종 무기 도감/);
  assert.equal((html.match(/<span>6종<\/span>/g) || []).length, 7);
  assert.doesNotMatch(html, /28종|4종<\/span>/);
  assert.match(html, /assets\/weapons\.png" width="1832" height="824"/);
});
