// Online ranking (Supabase REST, table public.rankings): pure rules for the
// record and the nickname (tested in node) plus fetch wrappers with a timeout.
// The publishable key is public by design: the table only allows select/insert (RLS).
// Top-level names are prefixed rank / RANK because the build concatenates every module.
import { RARITIES, MAX_LV, weaponById, WEAPONS } from './balance.js';
import { REBIRTH_MAX_STAGE } from './mode.js';
import { codexProgress } from './logic.js';

export const RANK_URL = 'https://ezzrzmfpdhyjqtrdpapo.supabase.co';
export const RANK_KEY = 'sb_publishable_rW82Db1Zht-zAQZ7i2nsNw_fukUWnO1';
export const RANK_TIMEOUT_MS = 8000;
export const RANK_TOP = 20;
export const RANK_MIN_SECONDS = 1;     // no time limit: any finished run can be submitted
export const RANK_MAX_SECONDS = 2147483647; // Postgres int max
export const RANK_NICK_MAX = 12;
const RANK_COLS = 'nickname,clear_seconds,destroys,best_level,best_rarity,pulls,clear_weapon,clear_rarity,clear_level,created_at';
// Columns of the table before the content2 SQL script (see .superpowers/content2-a-report.md).
const RANK_LEGACY_COLS = 'nickname,clear_seconds,destroys,best_level,best_rarity,pulls,created_at';
export const RANK_NEW_FIELDS = ['clear_weapon', 'clear_rarity', 'clear_level'];

// The table before the content2 SQL script checks best_level between 0 and 25 (MAX_LV was
// 25) and has no clear_* columns. The script widens the check to 0..30 and adds the columns
// in one go, so a record is first sent in full (best_level up to MAX_LV); if the server says
// a column is missing (PGRST204 / 42703) it is sent again as rankLegacyRecord: no clear_*
// fields and best_level clamped to RANK_LEGACY_BEST_LEVEL_MAX.
export const RANK_LEGACY_BEST_LEVEL_MAX = 25;
const rankClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));

// Highest rarity rank (0..6) ever pulled or held now; -1 if the player never had a weapon.
export function rankBestRarity(state) {
  let best = state.stats && Number.isFinite(state.stats.bestRarity) ? state.stats.bestRarity : -1;
  for (const it of state.inv || []) {
    const w = weaponById(it.id);
    if (w) best = Math.max(best, RARITIES.findIndex((r) => r.id === w.rarity));
  }
  return Math.min(best, RARITIES.length - 1);
}

// One row for public.rankings (no id / created_at). Counts are clamped to the table's
// ranges; clear_seconds is not (see rankRecordProblem). clear_*: the weapon equipped when
// the stage 50 boss fell (state.clearWeapon); bare hands send clear_weapon 'fist' (rarity null,
// level 0) so the table can tell them from rows without the information (all null).
export const RANK_FIST = 'fist';
export function rankRecordFromState(state, nickname) {
  const st = state.stats || {};
  const cw = state.clearWeapon, w = cw && weaponById(cw.id);
  return {
    nickname: String(nickname),
    clear_seconds: Math.round(Number(state.playTime) || 0),
    destroys: rankClamp(st.destroys, 0, 999),
    best_level: rankClamp(state.bestLv, 0, MAX_LV),
    best_rarity: RARITIES[Math.max(0, rankBestRarity(state))].id,
    pulls: rankClamp(st.pulls, 0, 100000),
    clear_weapon: w ? w.id : cw && cw.id === RANK_FIST ? RANK_FIST : null,
    clear_rarity: w ? w.rarity : null,
    clear_level: w ? rankClamp(cw.lv, 0, MAX_LV) : cw && cw.id === RANK_FIST ? 0 : null,
  };
}
// The record for the table before the content2 script (see RANK_LEGACY_BEST_LEVEL_MAX).
export function rankLegacyRecord(record) {
  const out = {};
  for (const k of Object.keys(record)) if (!RANK_NEW_FIELDS.includes(k)) out[k] = record[k];
  if ('best_level' in out) out.best_level = rankClamp(out.best_level, 0, RANK_LEGACY_BEST_LEVEL_MAX);
  return out;
}
// Supabase codes for "that column does not exist": PostgREST schema cache / Postgres.
const RANK_MISSING_COLUMN = ['PGRST204', '42703'];
async function rankErrorCode(res) {
  try { const b = await res.clone().json(); return b && typeof b.code === 'string' ? b.code : ''; } catch { return ''; }
}

// Why this clear time cannot be submitted (null = fine).
export function rankTimeProblem(seconds) {
  if (!(seconds >= RANK_MIN_SECONDS) || !(seconds <= RANK_MAX_SECONDS)) return '기록 시간이 올바르지 않아요';
  return null;
}

// Control characters, plus zero-width / bidi marks that would make names look alike.
const RANK_BAD_CHARS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;
export function validateNickname(s) {
  const value = String(s == null ? '' : s).trim();
  if (!value) return { ok: false, reason: '닉네임을 입력하세요' };
  if (RANK_BAD_CHARS.test(value)) return { ok: false, reason: '닉네임에 쓸 수 없는 문자가 있어요' };
  if ([...value].length > RANK_NICK_MAX) return { ok: false, reason: `닉네임은 ${RANK_NICK_MAX}자까지예요` };
  return { ok: true, value };
}

// fetch with a timeout; never throws: { res } or { error } (friendly Korean text).
async function rankFetch(path, init, timeoutMs) {
  const f = globalThis.fetch;
  if (typeof f !== 'function') return { error: '오프라인 — 이 환경에서는 랭킹을 쓸 수 없어요' };
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false, timer = 0;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => { timedOut = true; if (ctl) ctl.abort(); resolve(null); }, timeoutMs);
  });
  try {
    const req = f(RANK_URL + path, Object.assign({}, init, ctl ? { signal: ctl.signal } : {}));
    const res = await Promise.race([req, timeout]);
    if (timedOut || !res) return { error: '서버 응답이 없어요 (시간 초과) — 잠시 후 다시 시도하세요' };
    return { res };
  } catch {
    if (timedOut) return { error: '서버 응답이 없어요 (시간 초과) — 잠시 후 다시 시도하세요' };
    return { error: '오프라인이거나 서버에 연결할 수 없어요' };
  } finally { clearTimeout(timer); }
}

// Friendly text for a non-2xx response (Supabase errors are JSON: { code, message, ... }).
async function rankHttpError(res) {
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  const code = body && typeof body.code === 'string' ? body.code : '';
  if (code === '23514' || code === '22001') return '기록이 허용 범위를 벗어나 등록할 수 없어요';
  if (res.status === 401 || res.status === 403) return `서버 오류 (${res.status}) — 접근이 거부됐어요`;
  if (res.status === 429) return '요청이 너무 많아요 — 잠시 후 다시 시도하세요';
  return `서버 오류 (${res.status}) — 잠시 후 다시 시도하세요`;
}

const rankHeaders = (extra) => Object.assign({ apikey: RANK_KEY }, extra);

// ---- nickname passwords (public.rank_owners, checked inside the submit_* RPCs; see .superpowers/rbrank-sql.md) ----
export const RANK_PASS_MIN = 4, RANK_PASS_MAX = 32;
export const RANK_WRONG_PASSWORD = '이 닉네임은 다른 비밀번호로 등록돼 있어요';
export const RANK_BAD_PASSWORD = '비밀번호는 4~32자로 해주세요';
export function rankPasswordProblem(pw) {
  const n = typeof pw === 'string' ? pw.length : 0;
  return n >= RANK_PASS_MIN && n <= RANK_PASS_MAX ? null : RANK_BAD_PASSWORD;
}
const RANK_MISSING_RPC = ['PGRST202', '42883'];
// { code, message } of an error body ('' when it is not JSON).
async function rankErrorInfo(res) {
  try {
    const b = await res.clone().json();
    return { code: b && typeof b.code === 'string' ? b.code : '', message: b && typeof b.message === 'string' ? b.message : '' };
  } catch { return { code: '', message: '' }; }
}
// The RPC itself is not there (the SQL was not run yet): PGRST202 / 42883 / a plain 404.
function rankRpcMissing(res, info) {
  return RANK_MISSING_RPC.includes(info.code) || (res.status === 404 && !RB_RANK_MISSING_TABLE.includes(info.code));
}
// Password errors raised by the functions (P0001 with the message WRONG_PASSWORD / BAD_PASSWORD), else null.
function rankPasswordError(info) {
  if (/WRONG_PASSWORD/.test(info.message)) return RANK_WRONG_PASSWORD;
  if (/BAD_PASSWORD/.test(info.message)) return RANK_BAD_PASSWORD;
  return null;
}
// POST one of the submit_* RPCs. Returns { res } on success, { fallback: true } when the function is
// missing, or { result } (a finished { ok:false, ... }).
async function rankRpc(name, body, timeoutMs, failure) {
  const { res, error } = await rankFetch('/rest/v1/rpc/' + name, {
    method: 'POST', headers: rankHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body),
  }, timeoutMs);
  if (error) return { result: { ok: false, error } };
  if (res.ok) return { res };
  const info = await rankErrorInfo(res);
  if (rankRpcMissing(res, info)) return { fallback: true };
  const pe = rankPasswordError(info);
  if (pe) return { result: { ok: false, error: pe, password: true } };
  return { result: await failure(res) };
}

// Submit a clear. With a password the RPC submit_speedrun_rank checks / claims the nickname and inserts the
// row (several rows per nickname are fine); while the function is missing the old direct insert is used.
export async function submitRanking(record, { timeoutMs = RANK_TIMEOUT_MS, password } = {}) {
  const rpc = await rankRpc('submit_speedrun_rank', {
    p_nickname: record.nickname, p_password: password, p_clear_seconds: record.clear_seconds, p_destroys: record.destroys,
    p_best_level: record.best_level, p_best_rarity: record.best_rarity, p_pulls: record.pulls,
    p_clear_weapon: record.clear_weapon, p_clear_rarity: record.clear_rarity, p_clear_level: record.clear_level,
  }, timeoutMs, async (res) => ({ ok: false, error: await rankHttpError(res) }));
  if (rpc.result) return rpc.result;
  if (rpc.res) return { ok: true, via: 'rpc' };
  const post = (body) => rankFetch('/rest/v1/rankings', {
    method: 'POST',
    headers: rankHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify(body),
  }, timeoutMs);
  let { res, error } = await post(record);
  if (error) return { ok: false, error };
  if (!res.ok && RANK_MISSING_COLUMN.includes(await rankErrorCode(res))) {
    ({ res, error } = await post(rankLegacyRecord(record))); // table without the clear_* columns
    if (error) return { ok: false, error };
    if (res.ok) return { ok: true, legacy: true, via: 'insert' };
  }
  if (!res.ok) return { ok: false, error: await rankHttpError(res) };
  return { ok: true, via: 'insert' };
}

// Keep only well-formed rows (the server is trusted, but the UI never assumes shape).
function rankCleanRow(r) {
  if (!r || typeof r !== 'object') return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    nickname: String(r.nickname == null ? '' : r.nickname),
    clear_seconds: n(r.clear_seconds), destroys: n(r.destroys), best_level: n(r.best_level),
    best_rarity: String(r.best_rarity == null ? '' : r.best_rarity), pulls: n(r.pulls),
    clear_weapon: r.clear_weapon == null ? null : String(r.clear_weapon),
    clear_rarity: r.clear_rarity == null ? null : String(r.clear_rarity),
    clear_level: r.clear_level == null || !Number.isFinite(Number(r.clear_level)) ? null : Number(r.clear_level),
    created_at: r.created_at == null ? '' : String(r.created_at),
  };
}

export async function fetchRankings({ limit = RANK_TOP, timeoutMs = RANK_TIMEOUT_MS } = {}) {
  const q = (cols) => `?select=${cols}&order=clear_seconds.asc,created_at.asc&limit=${rankClamp(limit, 1, 100)}`;
  const get = (cols) => rankFetch('/rest/v1/rankings' + q(cols), { method: 'GET', headers: rankHeaders() }, timeoutMs);
  let { res, error } = await get(RANK_COLS);
  if (error) return { ok: false, error };
  if (!res.ok && RANK_MISSING_COLUMN.includes(await rankErrorCode(res))) { // table without the clear_* columns
    ({ res, error } = await get(RANK_LEGACY_COLS));
    if (error) return { ok: false, error };
  }
  if (!res.ok) return { ok: false, error: await rankHttpError(res) };
  let data;
  try { data = await res.json(); } catch { return { ok: false, error: '서버 오류 — 랭킹을 읽지 못했어요' }; }
  if (!Array.isArray(data)) return { ok: false, error: '서버 오류 — 랭킹을 읽지 못했어요' };
  return { ok: true, rows: data.map(rankCleanRow).filter(Boolean) };
}

// Position of a clear time: 1 + the number of strictly faster records. Uses the
// exact count (Content-Range); if that header is unreadable, the TOP list (null =
// outside it).
export async function fetchRankPosition(seconds, { timeoutMs = RANK_TIMEOUT_MS } = {}) {
  const sec = Math.round(Number(seconds) || 0);
  const { res, error } = await rankFetch(`/rest/v1/rankings?select=clear_seconds&clear_seconds=lt.${sec}&limit=1`,
    { method: 'GET', headers: rankHeaders({ Prefer: 'count=exact' }) }, timeoutMs);
  if (error) return { ok: false, error };
  if (!res.ok) return { ok: false, error: await rankHttpError(res) };
  const m = /\/(\d+)\s*$/.exec((res.headers && res.headers.get && res.headers.get('content-range')) || '');
  if (m) return { ok: true, position: Number(m[1]) + 1 };
  const top = await fetchRankings({ timeoutMs });
  if (!top.ok) return top;
  return { ok: true, position: rankPositionInRows(top.rows, sec, RANK_TOP) };
}

// 1 + rows strictly faster than `seconds`, or null when the list is full and all are faster.
export function rankPositionInRows(rows, seconds, top = RANK_TOP) {
  const faster = rows.filter((r) => r.clear_seconds < seconds).length;
  return faster < rows.length || rows.length < top ? faster + 1 : null;
}

// 3723 -> '1:02:03'
export function rankFormatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// What a row says about the clear weapon: { kind: 'none' } (row from before the clear_* columns,
// or unknown id), { kind: 'fist' }, or { kind: 'weapon', name, lv, rarity: RARITIES entry }.
export function rankClearWeapon(row) {
  const id = row && row.clear_weapon;
  if (id === RANK_FIST) return { kind: 'fist' };
  const w = id ? weaponById(id) : null;
  if (!w) return { kind: 'none' };
  const lv = Number.isFinite(Number(row.clear_level)) && row.clear_level != null ? rankClamp(row.clear_level, 0, MAX_LV) : null;
  return { kind: 'weapon', id: w.id, name: w.name, lv, rarity: rankRarity(w.rarity) };
}
// Short text of rankClearWeapon: '+27 여명의 성검', '맨손', '—'.
export function rankClearText(row) {
  const c = rankClearWeapon(row);
  return c.kind === 'fist' ? '맨손' : c.kind === 'none' ? '—' : (c.lv != null ? `+${c.lv} ` : '') + c.name;
}

// Rarity of a row ({ name, color, id } of RARITIES), or null if unknown.
export function rankRarity(id) { return RARITIES.find((r) => r.id === id) || null; }

// ---- 환생모드 ranking (table public.rebirth_rankings, see .superpowers/rebirth-report.md) ----
// Best stage ever (desc), then fewer rebirths first. Records are sent any time from the 환생
// panel; the list keeps each nickname's best row only (the table may hold several).
export const RB_RANK_TABLE = 'rebirth_rankings';
const RB_RANK_COLS = 'nickname,best_stage,rebirths,codex,created_at';
// "relation/table does not exist": PostgREST schema cache / Postgres.
const RB_RANK_MISSING_TABLE = ['PGRST205', '42P01'];
export const RB_RANK_NOT_READY = '환생 랭킹 준비 중 — 곧 열려요';
// The row this state would send: best stage ever, rebirths done, weapons in the 도감.
export function rbRankRecord(state, nickname) {
  const rb = state.rb || {};
  return {
    nickname: String(nickname),
    best_stage: rankClamp(Math.max(rb.bestStage || 1, state.maxStage || 1), 1, REBIRTH_MAX_STAGE),
    rebirths: rankClamp(rb.count, 0, 100000),
    codex: rankClamp(codexProgress(state).found, 0, WEAPONS.length),
  };
}
// A better record than the last one sent (higher stage, or the same stage with fewer rebirths)?
export function rbRankIsBetter(rec, sentStage, sentRebirths) {
  if (!(sentStage > 0)) return true;
  return rec.best_stage > sentStage || (rec.best_stage === sentStage && rec.rebirths < sentRebirths);
}
// Order: best_stage desc, rebirths asc, older first; then one row per nickname (its best).
export function rbRankSort(rows) {
  return rows.slice().sort((a, b) => b.best_stage - a.best_stage || a.rebirths - b.rebirths || String(a.created_at).localeCompare(String(b.created_at)));
}
export function rbRankDedupe(rows, top = RANK_TOP) {
  const seen = new Set(), out = [];
  for (const r of rbRankSort(rows)) {
    if (seen.has(r.nickname)) continue;
    seen.add(r.nickname); out.push(r);
    if (out.length >= top) break;
  }
  return out;
}
function rbRankCleanRow(r) {
  if (!r || typeof r !== 'object') return null;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return { nickname: String(r.nickname == null ? '' : r.nickname), best_stage: n(r.best_stage), rebirths: n(r.rebirths), codex: n(r.codex),
    created_at: r.created_at == null ? '' : String(r.created_at) };
}
// Friendly error for a failed rebirth-ranking request; a missing table says the ranking is not ready.
async function rbRankError(res) {
  const code = await rankErrorCode(res);
  if (RB_RANK_MISSING_TABLE.includes(code)) return { error: RB_RANK_NOT_READY, missing: true };
  return { error: await rankHttpError(res) };
}
// RPC public.submit_rebirth_rank (see .superpowers/rbrank-sql.md): password-checked, one row per nickname, replaced only by a better record.
export const RB_RANK_RPC = 'submit_rebirth_rank';
// Compare a record with the fetched rows: 'new' (nickname not listed), 'better' (it replaces the row),
// 'same' / 'worse' (the stored row stays). Rows are the fetch result; null when the list is unknown.
export function rbRankCompare(rec, rows) {
  if (!Array.isArray(rows)) return null;
  const old = rows.find((r) => r.nickname === rec.nickname);
  if (!old) return 'new';
  if (rbRankIsBetter(rec, old.best_stage, old.rebirths)) return 'better';
  return rec.best_stage === old.best_stage && rec.rebirths === old.rebirths ? 'same' : 'worse';
}
async function rbRankInsert(record, timeoutMs) {
  const { res, error } = await rankFetch('/rest/v1/' + RB_RANK_TABLE, {
    method: 'POST',
    headers: rankHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify(record),
  }, timeoutMs);
  if (error) return { ok: false, error };
  if (!res.ok) {
    if (await rankErrorCode(res) === '23505') return { ok: false, error: '이미 있는 닉네임이에요 — 서버 업데이트 후 기록을 올릴 수 있어요' };
    return Object.assign({ ok: false }, await rbRankError(res));
  }
  return { ok: true, via: 'insert' };
}
export async function submitRebirthRanking(record, { timeoutMs = RANK_TIMEOUT_MS, password } = {}) {
  const rpc = await rankRpc(RB_RANK_RPC, {
    p_nickname: record.nickname, p_password: password, p_best_stage: record.best_stage, p_rebirths: record.rebirths, p_codex: record.codex,
  }, timeoutMs, async (res) => Object.assign({ ok: false }, await rbRankError(res)));
  if (rpc.result) return rpc.result;
  if (rpc.res) return { ok: true, via: 'rpc' };
  return rbRankInsert(record, timeoutMs); // the SQL was not run yet
}
// TOP `limit` nicknames (each at its best): reads RB_RANK_FETCH rows and dedupes them.
export const RB_RANK_FETCH = 100;
export async function fetchRebirthRankings({ limit = RANK_TOP, timeoutMs = RANK_TIMEOUT_MS } = {}) {
  const q = `?select=${RB_RANK_COLS}&order=best_stage.desc,rebirths.asc,created_at.asc&limit=${RB_RANK_FETCH}`;
  const { res, error } = await rankFetch('/rest/v1/' + RB_RANK_TABLE + q, { method: 'GET', headers: rankHeaders() }, timeoutMs);
  if (error) return { ok: false, error };
  if (!res.ok) return Object.assign({ ok: false }, await rbRankError(res));
  let data;
  try { data = await res.json(); } catch { return { ok: false, error: '서버 오류 — 랭킹을 읽지 못했어요' }; }
  if (!Array.isArray(data)) return { ok: false, error: '서버 오류 — 랭킹을 읽지 못했어요' };
  return { ok: true, rows: rbRankDedupe(data.map(rbRankCleanRow).filter(Boolean), rankClamp(limit, 1, 100)) };
}
