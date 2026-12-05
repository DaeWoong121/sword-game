import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES } from '../src/balance.js';
import { newState, spawnMonster, click } from '../src/logic.js';
import { pull } from '../src/gacha.js';
import { serialize, deserialize } from '../src/save.js';
import { RANK_URL, RANK_KEY, RANK_LEGACY_BEST_LEVEL_MAX, rankLegacyRecord, rankRecordFromState, validateNickname, rankTimeProblem, rankBestRarity, submitRanking, RANK_UPDATE_NEEDED, RANK_BAD_TOKEN,
  fetchRankings, fetchRankPosition, rankPositionInRows, rankFormatTime, rankRarity } from '../src/ranking.js';

const rankIdx = (id) => RARITIES.findIndex((r) => r.id === id);

// ---- record
test('rankRecordFromState maps the run to one table row', () => {
  const s = newState();
  s.playTime = 3723.6; s.bestLv = 17;
  s.stats.destroys = 12; s.stats.pulls = 85; s.stats.bestRarity = rankIdx('legend');
  s.inv = [{ uid: 1, id: 'iron_sword', lv: 3 }];
  assert.deepEqual(rankRecordFromState(s, '대장장이'), {
    nickname: '대장장이', clear_seconds: 3724, destroys: 12, best_level: 17, best_rarity: 'legend', pulls: 85,
    clear_weapon: null, clear_rarity: null, clear_level: null,
  });
});
test('rankRecordFromState: held weapons count for best rarity, counts clamp to the table ranges', () => {
  const s = newState();
  s.playTime = 700; s.bestLv = 99; s.stats.destroys = 5000; s.stats.pulls = 2e6; s.stats.bestRarity = 1;
  s.inv = [{ uid: 1, id: 'starfall_blade', lv: 0 }];
  const r = rankRecordFromState(s, 'a');
  assert.equal(r.best_rarity, 'mythic');
  assert.equal(r.destroys, 999); assert.equal(r.pulls, 100000); assert.equal(r.best_level, 30);
  assert.equal(rankLegacyRecord(r).best_level, 25);
  const bare = rankRecordFromState(newState(), 'b');
  assert.equal(bare.best_rarity, 'common'); // never pulled: lowest allowed value
  assert.equal(Object.keys(bare).sort().join(), 'best_level,best_rarity,clear_level,clear_rarity,clear_seconds,clear_weapon,destroys,nickname,pulls');
  assert.equal(Object.keys(rankLegacyRecord(bare)).sort().join(), 'best_level,best_rarity,clear_seconds,destroys,nickname,pulls');
});
test('rankTimeProblem: 10 min .. 10 h', () => {
  assert.equal(rankTimeProblem(480), null);   // 8-minute clears are allowed
  assert.equal(rankTimeProblem(1), null);
  assert.equal(rankTimeProblem(36001), null);
  assert.match(rankTimeProblem(0), /올바르지/);
  assert.match(rankTimeProblem(NaN), /올바르지/);
});

// ---- nickname
test('validateNickname trims and accepts 1..12 characters', () => {
  assert.deepEqual(validateNickname('  불꽃망치  '), { ok: true, value: '불꽃망치' });
  assert.deepEqual(validateNickname('abcdefghijkl'), { ok: true, value: 'abcdefghijkl' });
  assert.equal(validateNickname('가나다라마바사아자차카타').ok, true); // 12 Hangul
  assert.equal(validateNickname('😀'.repeat(12)).ok, true); // counted as characters, not UTF-16 units
});
test('validateNickname rejects empty, too long and control characters', () => {
  for (const s of ['', '   ', null, undefined]) assert.deepEqual(validateNickname(s), { ok: false, reason: '닉네임을 입력하세요' });
  assert.deepEqual(validateNickname('abcdefghijklm'), { ok: false, reason: '닉네임은 12자까지예요' });
  for (const s of ['a\u0000b', 'a\nb', 'tab\there', 'a\u007fb', 'zero\u200bwidth', 'bidi\u202eX'])
    assert.deepEqual(validateNickname(s), { ok: false, reason: '닉네임에 쓸 수 없는 문자가 있어요' }, JSON.stringify(s));
});

// ---- bestRarity tracking + save
test('pull updates stats.bestRarity to the highest rarity ever pulled', () => {
  const s = newState(); s.tickets = 3;
  assert.equal(s.stats.bestRarity, -1);
  const seq = [0.99999, 0.5, 0.5]; // rollRarity(common), pickWeapon
  let i = 0;
  pull(s, 1, () => seq[i++ % seq.length]);
  assert.equal(s.stats.bestRarity, rankIdx('common'));
  i = 0; const top = [0, 0]; // r=0 -> mythic
  pull(s, 1, () => top[i++ % 2]);
  assert.equal(s.stats.bestRarity, rankIdx('mythic'));
  // selling / destroying the mythic later keeps the record
  s.inv = s.inv.filter((it) => it.id !== s.inv[1].id);
  assert.equal(rankBestRarity(s), rankIdx('mythic'));
  i = 0;
  pull(s, 1, () => seq[i++ % seq.length]);
  assert.equal(s.stats.bestRarity, rankIdx('mythic'), 'a lower pull never lowers it');
});
test('save keeps bestRarity and rankSubmitted; bad values are clamped', () => {
  const s = newState();
  s.stats.bestRarity = 4; s.rankSubmitted = true;
  const t = deserialize(serialize(s));
  assert.equal(t.stats.bestRarity, 4); assert.equal(t.rankSubmitted, true);
  const d = JSON.parse(serialize(s)); d.stats.bestRarity = 99; d.rankSubmitted = 'yes';
  const u = deserialize(JSON.stringify(d));
  assert.equal(u.stats.bestRarity, RARITIES.length - 1); assert.equal(u.rankSubmitted, false);
  d.stats.bestRarity = -7;
  assert.equal(deserialize(JSON.stringify(d)).stats.bestRarity, -1);
});
test('older saves without bestRarity default from the inventory', () => {
  const s = newState();
  s.inv = [{ uid: 1, id: 'rusty_sword', lv: 0 }, { uid: 2, id: 'frost_sword', lv: 4 }, { uid: 3, id: 'iron_sword', lv: 0 }];
  s.equip = 2; s.nextUid = 4;
  const d = JSON.parse(serialize(s)); delete d.stats.bestRarity; delete d.rankSubmitted;
  const t = deserialize(JSON.stringify(d));
  assert.equal(t.stats.bestRarity, rankIdx('epic'));
  assert.equal(t.rankSubmitted, false);
  d.inv = []; d.equip = null;
  assert.equal(deserialize(JSON.stringify(d)).stats.bestRarity, -1);
  // a saved value is kept as is; the record still counts what is held
  const e = JSON.parse(serialize(s)); e.stats.bestRarity = 0;
  const v = deserialize(JSON.stringify(e));
  assert.equal(v.stats.bestRarity, 0);
  assert.equal(rankRecordFromState(v, 'x').best_rarity, 'epic');
});

// ---- helpers
test('rankFormatTime / rankPositionInRows / rankRarity', () => {
  assert.equal(rankFormatTime(3723), '1:02:03');
  assert.equal(rankFormatTime(600), '0:10:00');
  assert.equal(rankFormatTime(36000), '10:00:00');
  const rows = [100, 200, 300].map((c) => ({ clear_seconds: c }));
  assert.equal(rankPositionInRows(rows, 50), 1);
  assert.equal(rankPositionInRows(rows, 200), 2);
  assert.equal(rankPositionInRows(rows, 999), 4); // list not full
  assert.equal(rankPositionInRows(rows, 999, 3), null); // full list, all faster
  assert.equal(rankRarity('epic').name, '에픽');
  assert.equal(rankRarity('nope'), null);
});

// ---- fetch wrappers (stubbed globalThis.fetch)
function stubFetch(impl) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    calls.push({ url, init }); return impl(url, init);
  };
  return { calls, restore: () => { globalThis.fetch = orig; } };
}
const jsonRes = (status, body, headers = {}) => new Response(body == null ? null : JSON.stringify(body),
  { status, headers: Object.assign({ 'content-type': 'application/json' }, headers) });
const rec = { nickname: '하나', clear_seconds: 4000, destroys: 3, best_level: 18, best_rarity: 'epic', pulls: 60 };

const T = { token: 'tok-abc' };
const srec = Object.assign({}, rec, { clear_weapon: 'dawn_blade', clear_rarity: 'legend', clear_level: 27 });
test('submitRanking: RPC submit_speedrun_rank with p_token (no nickname, no password), publishable key in apikey only', async () => {
  const f = stubFetch(() => Promise.resolve(new Response(null, { status: 204 })));
  try {
    assert.deepEqual(await submitRanking(srec, T), { ok: true, via: 'rpc' });
    assert.equal(f.calls.length, 1);
    const { url, init } = f.calls[0];
    assert.equal(url, RANK_URL + '/rest/v1/rpc/submit_speedrun_rank');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.apikey, RANK_KEY);
    assert.equal(init.headers['Content-Type'], 'application/json');
    assert.ok(!('Authorization' in init.headers), 'no Bearer header');
    assert.deepEqual(JSON.parse(init.body), { p_token: 'tok-abc', p_clear_seconds: 4000, p_destroys: 3, p_best_level: 18, p_best_rarity: 'epic',
      p_pulls: 60, p_clear_weapon: 'dawn_blade', p_clear_rarity: 'legend', p_clear_level: 27 });
  } finally { f.restore(); }
});
test('submitRanking: BAD_TOKEN -> badToken; no token never reaches the network', async () => {
  const f = stubFetch(() => Promise.resolve(jsonRes(400, { code: 'P0001', message: 'BAD_TOKEN' })));
  try {
    assert.deepEqual(await submitRanking(srec, T), { ok: false, error: RANK_BAD_TOKEN, badToken: true });
    assert.equal(f.calls.length, 1);
    assert.deepEqual(await submitRanking(srec), { ok: false, error: RANK_BAD_TOKEN, badToken: true });
    assert.equal(f.calls.length, 1);
  } finally { f.restore(); }
});
test('submitRanking: function missing (PGRST202 / 42883 / bare 404) -> server update needed, no insert fallback', async () => {
  for (const [status, body] of [[404, { code: 'PGRST202', message: 'Could not find the function' }], [404, { code: '42883' }], [400, { code: '42883' }], [404, null]]) {
    const f = stubFetch(() => Promise.resolve(jsonRes(status, body)));
    try {
      assert.deepEqual(await submitRanking(srec, T), { ok: false, error: RANK_UPDATE_NEEDED, update: true });
      assert.equal(f.calls.length, 1);
      assert.match(f.calls[0].url, /\/rpc\/submit_speedrun_rank$/);
    } finally { f.restore(); }
  }
  assert.equal(RANK_UPDATE_NEEDED, '랭킹 서버 업데이트가 필요해요');
});
test('submitRanking: HTTP 4xx with Supabase error JSON -> friendly error', async () => {
  const f = stubFetch(() => Promise.resolve(jsonRes(400, { code: '23514', message: 'new row for relation "rankings" violates check constraint', details: null, hint: null })));
  try {
    const r = await submitRanking(rec, T);
    assert.equal(r.ok, false);
    assert.equal(r.error, '기록이 허용 범위를 벗어나 등록할 수 없어요');
    assert.equal(f.calls.length, 1);
  } finally { f.restore(); }
  const g = stubFetch(() => Promise.resolve(jsonRes(401, { message: 'Invalid API key' })));
  try { assert.match((await submitRanking(rec, T)).error, /서버 오류 \(401\)/); } finally { g.restore(); }
  const h = stubFetch(() => Promise.resolve(new Response('<html>bad gateway</html>', { status: 502 })));
  try { assert.match((await submitRanking(rec, T)).error, /서버 오류 \(502\)/); } finally { h.restore(); }
});
test('submitRanking / fetchRankings: network failure -> offline error', async () => {
  const f = stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
  try {
    assert.deepEqual(await submitRanking(rec, T), { ok: false, error: '오프라인이거나 서버에 연결할 수 없어요' });
    assert.deepEqual(await fetchRankings(), { ok: false, error: '오프라인이거나 서버에 연결할 수 없어요' });
  } finally { f.restore(); }
});
test('submitRanking / fetchRankings: timeout aborts the request', async () => {
  let aborted = 0;
  const hang = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => { aborted++; reject(new DOMException('aborted', 'AbortError')); });
  });
  const f = stubFetch(hang);
  try {
    const t0 = Date.now();
    const r = await submitRanking(rec, { timeoutMs: 40, token: 't' });
    assert.equal(r.ok, false); assert.match(r.error, /시간 초과/);
    assert.ok(Date.now() - t0 < 2000);
    const g = await fetchRankings({ timeoutMs: 40 });
    assert.equal(g.ok, false); assert.match(g.error, /시간 초과/);
    assert.equal(aborted, 2);
  } finally { f.restore(); }
  // a fetch that ignores the signal still times out
  const g = stubFetch(() => new Promise(() => {}));
  try { assert.match((await fetchRankings({ timeoutMs: 30 })).error, /시간 초과/); } finally { g.restore(); }
});
test('fetchRankings: GET TOP 20 ordered by clear time, rows cleaned', async () => {
  const rows = [
    { nickname: '<b>x</b>', clear_seconds: 900, destroys: 1, best_level: 20, best_rarity: 'mythic', pulls: 40, created_at: '2026-12-03T00:00:00Z' },
    { nickname: '둘', clear_seconds: '1000', destroys: null, best_level: 18, best_rarity: 'rare', pulls: 30, created_at: null },
  ];
  const f = stubFetch(() => Promise.resolve(jsonRes(200, rows)));
  try {
    const r = await fetchRankings();
    assert.equal(r.ok, true);
    assert.equal(r.rows.length, 2);
    assert.equal(r.rows[0].nickname, '<b>x</b>');
    assert.equal(r.rows[1].clear_seconds, 1000); assert.equal(r.rows[1].destroys, 0);
    const { url, init } = f.calls[0];
    assert.ok(url.startsWith(RANK_URL + '/rest/v1/rankings?select=nickname,clear_seconds,destroys,best_level,best_rarity,pulls,clear_weapon,clear_rarity,clear_level,created_at'));
    assert.equal(r.rows[0].clear_weapon, null); assert.equal(r.rows[0].clear_level, null);
    assert.match(url, /order=clear_seconds\.asc/); assert.match(url, /limit=20/);
    assert.equal(init.method, 'GET'); assert.equal(init.headers.apikey, RANK_KEY);
    assert.ok(!('Authorization' in init.headers));
  } finally { f.restore(); }
  const g = stubFetch(() => Promise.resolve(jsonRes(200, { not: 'a list' })));
  try { assert.equal((await fetchRankings()).ok, false); } finally { g.restore(); }
  const h = stubFetch(() => Promise.resolve(jsonRes(404, { code: '42P01', message: 'relation does not exist' })));
  try { assert.match((await fetchRankings()).error, /서버 오류 \(404\)/); } finally { h.restore(); }
});
test('fetchRankPosition: exact count from Content-Range, TOP list as fallback', async () => {
  const f = stubFetch(() => Promise.resolve(jsonRes(200, [{ clear_seconds: 700 }], { 'content-range': '0-0/41' })));
  try {
    assert.deepEqual(await fetchRankPosition(4000), { ok: true, position: 42 });
    assert.match(f.calls[0].url, /clear_seconds=lt\.4000/);
    assert.equal(f.calls[0].init.headers.Prefer, 'count=exact');
  } finally { f.restore(); }
  const g = stubFetch((url) => Promise.resolve(jsonRes(200, /lt\./.test(url) ? [] : [{ clear_seconds: 700 }, { clear_seconds: 5000 }])));
  try { assert.deepEqual(await fetchRankPosition(4000), { ok: true, position: 2 }); } finally { g.restore(); }
  const h = stubFetch(() => Promise.reject(new TypeError('offline')));
  try { assert.equal((await fetchRankPosition(4000)).ok, false); } finally { h.restore(); }
});

// ---- content2: best level up to +30, the clear weapon, and the legacy table
test('best_level: full record up to MAX_LV; the legacy record clamps to 25 and drops clear_*', () => {
  assert.equal(RANK_LEGACY_BEST_LEVEL_MAX, 25);
  const s = newState(); s.playTime = 4000;
  for (const [lv, full, legacy] of [[0, 0, 0], [25, 25, 25], [26, 26, 25], [30, 30, 25], [-3, 0, 0]]) {
    s.bestLv = lv;
    const r = rankRecordFromState(s, 'a');
    assert.equal(r.best_level, full, `full ${lv}`); assert.equal(rankLegacyRecord(r).best_level, legacy, `legacy ${lv}`);
  }
  s.clearWeapon = { id: 'dawn_holy', lv: 27 }; s.bestLv = 30;
  const r = rankRecordFromState(s, 'a');
  assert.equal(r.clear_weapon, 'dawn_holy'); assert.equal(r.clear_rarity, 'legend'); assert.equal(r.clear_level, 27);
  assert.deepEqual(rankLegacyRecord(r), { nickname: 'a', clear_seconds: 4000, destroys: 0, best_level: 25, best_rarity: 'common', pulls: 0 });
  s.clearWeapon = { id: 'gone', lv: 3 };
  assert.equal(rankRecordFromState(s, 'a').clear_weapon, null);
});
test('clearWeapon is snapshot when the stage 50 boss falls and survives a save', () => {
  const s = newState(); s.inv = [{ uid: 1, id: 'titan_maul', lv: 28 }]; s.equip = 1; s.nextUid = 2;
  s.stage = 50; s.maxStage = 50; s.kills = 10;
  assert.equal(s.clearWeapon, null);
  spawnMonster(s, true); s.monster.hp = 1;
  click(s, () => 0.99);
  assert.equal(s.cleared, true);
  assert.deepEqual(s.clearWeapon, { id: 'titan_maul', lv: 28 });
  s.inv[0].lv = 2; // later changes do not touch the snapshot
  assert.deepEqual(s.clearWeapon, { id: 'titan_maul', lv: 28 });
  assert.deepEqual(deserialize(serialize(s)).clearWeapon, { id: 'titan_maul', lv: 28 });
  const o = JSON.parse(serialize(s));
  for (const bad of [{ id: 'nope', lv: 3 }, { id: 'titan_maul' }, 'x', 5]) { o.clearWeapon = bad; assert.equal(deserialize(JSON.stringify(o)).clearWeapon, null); }
  o.clearWeapon = { id: 'titan_maul', lv: 99 }; assert.equal(deserialize(JSON.stringify(o)).clearWeapon.lv, 30);
  delete o.clearWeapon; assert.equal(deserialize(JSON.stringify(o)).clearWeapon, null);
});
test('fetchRankings: missing column -> retry with the legacy columns', async () => {
  let n = 0;
  const f = stubFetch(() => Promise.resolve(n++ === 0 ? jsonRes(400, { code: '42703', message: 'column rankings.clear_weapon does not exist' })
    : jsonRes(200, [{ nickname: 'a', clear_seconds: 900, destroys: 1, best_level: 20, best_rarity: 'rare', pulls: 4, created_at: '' }])));
  try {
    const r = await fetchRankings();
    assert.equal(r.ok, true); assert.equal(r.rows[0].clear_weapon, null);
    assert.equal(f.calls.length, 2);
    assert.match(f.calls[0].url, /clear_weapon/); assert.doesNotMatch(f.calls[1].url, /clear_weapon/);
  } finally { f.restore(); }
});

test('bare-handed clear: clearWeapon fist -> clear_weapon "fist", level 0; rows read back as 맨손 / — / +lv name', async () => {
  const { rankClearWeapon, rankClearText, RANK_FIST } = await import('../src/ranking.js');
  const s = newState(); s.playTime = 4000; s.cleared = true; s.clearWeapon = { id: 'fist', lv: 0 };
  const r = rankRecordFromState(s, 'a');
  assert.equal(r.clear_weapon, RANK_FIST); assert.equal(r.clear_rarity, null); assert.equal(r.clear_level, 0);
  assert.deepEqual(deserialize(serialize(s)).clearWeapon, { id: 'fist', lv: 0 });
  assert.equal(rankClearText({ clear_weapon: 'fist', clear_rarity: null, clear_level: 0 }), '맨손');
  assert.equal(rankClearText({ clear_weapon: null, clear_rarity: null, clear_level: null }), '—');
  assert.equal(rankClearText({}), '—');
  assert.equal(rankClearText({ clear_weapon: 'nope', clear_level: 3 }), '—');
  assert.equal(rankClearText({ clear_weapon: 'dawn_holy', clear_rarity: 'legend', clear_level: 27 }), '+27 여명의 성검');
  const c = rankClearWeapon({ clear_weapon: 'genesis_blade', clear_level: 99 });
  assert.equal(c.kind, 'weapon'); assert.equal(c.lv, 30); assert.equal(c.rarity.id, 'mythic');
});
test('the stage 50 boss falling bare-handed records the fist', () => {
  const s = newState(); s.stage = 50; s.maxStage = 50; s.kills = 10;
  spawnMonster(s, true); s.monster.hp = 1e-9;
  click(s, () => 0.99);
  assert.equal(s.cleared, true);
  assert.deepEqual(s.clearWeapon, { id: 'fist', lv: 0 });
});
