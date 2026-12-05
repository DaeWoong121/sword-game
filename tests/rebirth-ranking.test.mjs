import test from 'node:test';
import assert from 'node:assert/strict';
import { RANK_URL, RANK_KEY, rbRankRecord, rbRankIsBetter, rbRankDedupe, rbRankCompare, submitRebirthRanking, fetchRebirthRankings,
  RB_RANK_NOT_READY, RB_RANK_FETCH, RANK_UPDATE_NEEDED, RANK_BAD_TOKEN } from '../src/ranking.js';
import { newRebirthGame } from '../src/rebirth.js';

function stubFetch(impl) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (url, init) => { calls.push({ url, init }); return impl(url, init); };
  return { calls, restore: () => { globalThis.fetch = orig; } };
}
const jsonRes = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const row = (nickname, best_stage, rebirths, codex = 20, created_at = '2026-12-04T00:00:00Z') => ({ nickname, best_stage, rebirths, codex, created_at });

test('rbRankRecord: best stage ever, rebirths, codex count; clamped', () => {
  const s = newRebirthGame();
  s.maxStage = 70; s.rb.bestStage = 88; s.rb.count = 5;
  s.codex = { rusty_sword: { found: true, best: 0 }, iron_sword: { found: true, best: 4 }, bogus: { found: true, best: 1 } };
  assert.deepEqual(rbRankRecord(s, '환생자'), { nickname: '환생자', best_stage: 88, rebirths: 5, codex: 2 });
  s.maxStage = 95; assert.equal(rbRankRecord(s, 'a').best_stage, 95);
  s.rb.bestStage = 5000; s.rb.count = -2; assert.deepEqual([rbRankRecord(s, 'a').best_stage, rbRankRecord(s, 'a').rebirths], [999, 0]);
});

test('rbRankIsBetter: higher stage, or the same stage with fewer rebirths', () => {
  const r = { best_stage: 80, rebirths: 4 };
  assert.equal(rbRankIsBetter(r, 0, 0), true);
  assert.equal(rbRankIsBetter(r, 79, 1), true); assert.equal(rbRankIsBetter(r, 80, 5), true);
  assert.equal(rbRankIsBetter(r, 80, 4), false); assert.equal(rbRankIsBetter(r, 81, 9), false);
});

test('rbRankDedupe: best_stage desc, rebirths asc, one row per nickname, top N', () => {
  const rows = [row('a', 70, 3), row('b', 90, 9), row('a', 85, 6), row('c', 90, 2), row('d', 60, 0), row('c', 50, 1)];
  assert.deepEqual(rbRankDedupe(rows).map((r) => [r.nickname, r.best_stage, r.rebirths]), [['c', 90, 2], ['b', 90, 9], ['a', 85, 6], ['d', 60, 0]]);
  assert.equal(rbRankDedupe(rows, 2).length, 2);
});

test('submitRebirthRanking: RPC submit_rebirth_rank with p_token body (no nickname) and the publishable key', async () => {
  const f = stubFetch(() => Promise.resolve(new Response(null, { status: 204 })));
  try {
    const rec = { nickname: '하나', best_stage: 77, rebirths: 3, codex: 25 };
    assert.deepEqual(await submitRebirthRanking(rec, { token: 'tok-1' }), { ok: true, via: 'rpc' });
    assert.equal(f.calls.length, 1);
    const { url, init } = f.calls[0];
    assert.equal(url, RANK_URL + '/rest/v1/rpc/submit_rebirth_rank');
    assert.equal(init.method, 'POST'); assert.equal(init.headers.apikey, RANK_KEY); assert.equal(init.headers.Authorization, undefined);
    assert.equal(init.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(init.body), { p_token: 'tok-1', p_best_stage: 77, p_rebirths: 3, p_codex: 25 });
  } finally { f.restore(); }
});

test('submitRebirthRanking: function missing -> server update needed (no insert fallback); BAD_TOKEN -> badToken', async () => {
  const rec = { nickname: '하나', best_stage: 77, rebirths: 3, codex: 25 };
  for (const [status, body] of [[404, { code: 'PGRST202' }], [404, { code: '42883' }], [400, { code: '42883' }], [404, null]]) {
    const f = stubFetch(() => Promise.resolve(jsonRes(status, body)));
    try {
      assert.deepEqual(await submitRebirthRanking(rec, { token: 't' }), { ok: false, error: RANK_UPDATE_NEEDED, update: true });
      assert.equal(f.calls.length, 1);
    } finally { f.restore(); }
  }
  let f = stubFetch(() => Promise.resolve(jsonRes(400, { code: 'P0001', message: 'BAD_TOKEN' })));
  try {
    assert.deepEqual(await submitRebirthRanking(rec, { token: 't' }), { ok: false, error: RANK_BAD_TOKEN, badToken: true });
    assert.deepEqual(await submitRebirthRanking(rec, {}), { ok: false, error: RANK_BAD_TOKEN, badToken: true });
    assert.equal(f.calls.length, 1);
  } finally { f.restore(); }
});

test('submitRebirthRanking: other errors stay friendly (range, 500, offline, missing table)', async () => {
  const rec = { nickname: 'a', best_stage: 50, rebirths: 0, codex: 1 };
  const T = { token: 't' };
  let f = stubFetch(() => Promise.resolve(jsonRes(400, { code: '23514' })));
  try { const r = await submitRebirthRanking(rec, T); assert.equal(r.ok, false); assert.match(r.error, /허용 범위/); assert.equal(f.calls.length, 1); } finally { f.restore(); }
  f = stubFetch(() => Promise.resolve(jsonRes(500, { code: 'XX000' })));
  try { const r = await submitRebirthRanking(rec, T); assert.match(r.error, /서버 오류 \(500\)/); assert.equal(f.calls.length, 1); } finally { f.restore(); }
  f = stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
  try { const r = await submitRebirthRanking(rec, T); assert.equal(r.ok, false); assert.equal(f.calls.length, 1); } finally { f.restore(); }
  f = stubFetch(() => Promise.resolve(jsonRes(404, { code: 'PGRST205' })));
  try { const r = await submitRebirthRanking(rec, T); assert.deepEqual(r, { ok: false, error: RB_RANK_NOT_READY, missing: true }); assert.equal(f.calls.length, 1); } finally { f.restore(); }
});

test('rbRankCompare: new / better / same / worse against the fetched rows', () => {
  const rows = [row('a', 80, 4)];
  assert.equal(rbRankCompare({ nickname: 'z', best_stage: 10, rebirths: 0 }, rows), 'new');
  assert.equal(rbRankCompare({ nickname: 'a', best_stage: 81, rebirths: 9 }, rows), 'better');
  assert.equal(rbRankCompare({ nickname: 'a', best_stage: 80, rebirths: 3 }, rows), 'better');
  assert.equal(rbRankCompare({ nickname: 'a', best_stage: 80, rebirths: 4 }, rows), 'same');
  assert.equal(rbRankCompare({ nickname: 'a', best_stage: 79, rebirths: 0 }, rows), 'worse');
  assert.equal(rbRankCompare({ nickname: 'a', best_stage: 99, rebirths: 0 }, null), null);
});

test('fetchRebirthRankings: ordered query, dedupes and cleans rows', async () => {
  const f = stubFetch(() => Promise.resolve(jsonRes(200, [row('x', 90, 1), row('x', 80, 0), row('<b>y</b>', '75', '2'), null, row('z', 70, 'q')])));
  try {
    const r = await fetchRebirthRankings();
    assert.equal(r.ok, true);
    assert.deepEqual(r.rows.map((x) => [x.nickname, x.best_stage, x.rebirths]), [['x', 90, 1], ['<b>y</b>', 75, 2], ['z', 70, 0]]);
    const u = f.calls[0].url;
    assert.ok(u.startsWith(RANK_URL + '/rest/v1/rebirth_rankings?select=nickname,best_stage,rebirths,codex,created_at'));
    assert.ok(u.includes('order=best_stage.desc,rebirths.asc,created_at.asc') && u.includes('limit=' + RB_RANK_FETCH));
  } finally { f.restore(); }
});

test('missing table (PGRST205 / 42P01): "환생 랭킹 준비 중" for fetch and submit', async () => {
  for (const [status, code] of [[404, 'PGRST205'], [400, '42P01']]) {
    const f = stubFetch(() => Promise.resolve(jsonRes(status, { code, message: 'relation "public.rebirth_rankings" does not exist' })));
    try {
      const a = await fetchRebirthRankings(), b = await submitRebirthRanking({ nickname: 'a', best_stage: 50, rebirths: 0, codex: 1 }, { token: 't' });
      assert.deepEqual(a, { ok: false, error: RB_RANK_NOT_READY, missing: true });
      assert.deepEqual(b, { ok: false, error: RB_RANK_NOT_READY, missing: true });
      assert.match(RB_RANK_NOT_READY, /환생 랭킹 준비 중/);
    } finally { f.restore(); }
  }
});

test('rebirth ranking errors stay friendly: offline, timeout, 500, bad JSON', async () => {
  let f = stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
  try { const r = await fetchRebirthRankings(); assert.equal(r.ok, false); assert.match(r.error, /오프라인|연결/); } finally { f.restore(); }
  f = stubFetch(() => new Promise(() => {}));
  try { const r = await fetchRebirthRankings({ timeoutMs: 30 }); assert.match(r.error, /시간 초과/); } finally { f.restore(); }
  f = stubFetch(() => Promise.resolve(jsonRes(500, { code: 'XX000' })));
  try { const r = await submitRebirthRanking({}, { token: 't' }); assert.match(r.error, /서버 오류 \(500\)/); assert.equal(r.missing, undefined); } finally { f.restore(); }
  f = stubFetch(() => Promise.resolve(new Response('nope', { status: 200 })));
  try { const r = await fetchRebirthRankings(); assert.match(r.error, /읽지 못했어요/); } finally { f.restore(); }
});
