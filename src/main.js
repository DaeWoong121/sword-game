// Screen wiring: DOM panels (tabs: 강화 / 뽑기 / 보관함 / 도감 / 상점), input, the rAF
// loop, saving, sound, the gacha opening and the ending.
import { MAX_LV, SHOP, KILLS_PER_STAGE, PITY, RARITIES, enhanceCost, autoCost, autoRate,
  shardsOnDestroy, weaponById, weaponTrait, sellPrice, GOLD_SHOP, JACKPOT_MULT, goldShopCost, goldShopEffect, goldShopMaxLv } from './balance.js';
import { formatNum } from './format.js';
import { newState, equipped, weaponPower, autoEquipBest, tryEnhance, effectiveOdds, click, tick, buyAuto, buyShop,
  setStage, retreat, clickDamage, autoDps, recommendedStage, hitsToKill, bossReady, challengeBoss, setAutoAdvance,
  buyGoldShop, spawnMonster, codexRecord } from './logic.js';
import { pull, pullCount, ticketCost, buyTickets, equip, sell, needsConfirm, gachaRates } from './gacha.js';
import { SAVE_KEY, saveToStorage, loadFromStorage, loadMode, saveMode, clearSave } from './save.js';
import { rankRecordFromState, validateNickname, rankTimeProblem, submitRanking, fetchRankings, fetchRankPosition,
  rankFormatTime, rankRarity, rankClearWeapon, rankBestRarity,
  rankPasswordProblem, rbRankRecord, rbRankIsBetter, rbRankCompare, submitRebirthRanking, fetchRebirthRankings, RB_RANK_NOT_READY } from './ranking.js';
import { isRebirth, MODE_NAMES, REBIRTH_SHOP, REBIRTH_FROM, rbCost, rbEffect, rbLapLook, maxLvOf, lvLabel, rbShopMaxed, invMax } from './mode.js';
import { canRebirth, rebirthGain, rebirthStonesAt, doRebirth, buyRebirthShop, rebirthShopLine, REBIRTH_RESETS, REBIRTH_KEEPS,
  REBIRTH_DEMON_BONUS, REBIRTH_DEMON_FIRST } from './rebirth.js';
import { createRenderer, MONSTER_POS, SWORD_POS } from './render.js';
import { createAudio } from './audio.js';
import { uiSpriteSize, uiSortInv, uiBatchList, uiJosa, uiTraitLines, uiRatePct, uiRevealSchedule, uiSpriteURL, uiRankOf, uiRarityOf,
  UI_TRAIT_MARK, UI_BATCH_MAX_LV, uiCodexModel, uiCodexLines, uiTraitShort, uiSilhouetteURL, uiPct, uiClickGate, UI_CLICK_MAX, uiClickHintDue } from './ui.js';

// Tiny pixel icons as crisp SVG.
const UI_ICONS = {
  coin: [['..kkkk..', '.kYYYYk.', 'kYWYYYyk', 'kYWYYYyk', 'kYYYYYyk', 'kYYYYyyk', '.kyyyyk.', '..kkkk..'],
    { k: '#5a3410', Y: '#ffd23a', W: '#fff6c0', y: '#c88a1a' }],
  shard: [['...kk...', '..kWVk..', '.kWVVvk.', 'kWVVVvvk', 'kVVVvvvk', '.kVvvvk.', '..kvvk..', '...kk...'],
    { k: '#2a1240', V: '#c08aff', W: '#f0dcff', v: '#7a4ad0' }],
  shield: [['kkkkkkkk', 'kCWCCCck', 'kWCCCCck', 'kCCCCCck', '.kCCCck.', '.kCCcck.', '..kcck..', '...kk...'],
    { k: '#0e2040', C: '#6ad8ff', W: '#e8fbff', c: '#2f6fe0' }],
  crown: [['k..kk..k', 'YkkYYkkY', 'YYYWYYYY', 'YYYYYYYy', 'kYRYYRyk', 'kyyyyyyk', 'kkkkkkkk', '........'],
    { k: '#5a3410', Y: '#ffd23a', W: '#fff6c0', y: '#c88a1a', R: '#ff4a5a' }],
  stone: [['...kk...', '..kCCk..', '.kCWCck.', 'kCWCCcck', 'kCCCccck', '.kCcccK.', '..kcck..', '...kk...'],
    { k: '#062a34', C: '#6af0e0', W: '#e8fffa', c: '#2aa8b8', K: '#062a34' }],
  ticket: [['........', 'kkkkkkkk', 'kPWPdPPk', '.PPPkPP.', '.PPPdPP.', 'kPPPkPPk', 'kpppdppk', 'kkkkkkkk'],
    { k: '#3a0a24', P: '#ff7ab8', W: '#ffe0f0', p: '#c03a80', d: '#ffd0e8' }],
};
function ui_icon(name, size = 16, cls = '') {
  const [rows, pal] = UI_ICONS[name];
  let r = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[ch]}"/>`; }));
  return `<svg class="px ${cls}" viewBox="0 0 8 8" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}

function ui_pct(x) {
  if (x <= 0) return '0%';
  if (x >= 1) return '100%';
  return (Math.round(x * 1000) / 10).toFixed(1) + '%';
}
// Gold shop effect line: now -> next (or the capped value).
function ui_goldShopLine(id, lv, full) {
  const pct = (v) => (Math.round(v * 1000) / 10) + '%';
  const now = goldShopEffect(id, lv), next = goldShopEffect(id, lv + 1);
  const fmt = id === 'hand' ? (v) => `골드 +${pct(v)}` : id === 'pouch' ? (v) => `대박 확률 ${pct(v)}`
    : id === 'charm' ? (v) => `미스틱 ${uiRatePct(v + RARITIES[RARITIES.length - 1].rate)}` : (v) => `뽑기권 −${pct(v)}`;
  const tail = id === 'pouch' ? ` (골드 ×${JACKPOT_MULT})` : '';
  if (id === 'charm') return full ? `${fmt(now)} · 최대` : `${fmt(now)} → ${fmt(next).replace(/^미스틱 /, '')}`;
  return full ? `${fmt(now)}${tail} · 최대` : `${fmt(now)} → ${fmt(next).replace(/^[^+−0-9]*/, '')}${tail}`;
}
function ui_time(sec) {
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return [h, m, s % 60].map((v) => String(v).padStart(2, '0')).join(':');
}
// Integer zoom so a sprite fills a box of `box` px without blurring (at least 1x).
function ui_iconScale(spriteId, box) { const [w, h] = uiSpriteSize(spriteId); return Math.max(1, Math.floor(box / Math.max(w, h))); }
function ui_cellImgStyle(spriteId) { // fits a 46 px cell: integer zoom, or a smooth shrink for big sprites
  const [w, h] = uiSpriteSize(spriteId);
  return Math.max(w, h) > 46 ? `width:${Math.round(w * 44 / Math.max(w, h))}px;image-rendering:auto` : `width:${w * ui_iconScale(spriteId, 46)}px`;
}
const ui_esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function ui_traitChips(id) {
  return uiTraitLines(id).map((l) => `<span class="trait" style="--tc:${UI_TRAIT_MARK[l.type][1]}">${ui_esc(l.text)}</span>`).join('');
}
// 38 px 도감 icon: integer zoom, or a smooth shrink for big sprites.
function ui_cxImgStyle(spriteId) {
  const [w, h] = uiSpriteSize(spriteId), m = Math.max(w, h);
  return m > 38 ? `width:${Math.round(w * 38 / m)}px;image-rendering:auto` : `width:${w * Math.max(1, Math.floor(38 / m))}px`;
}
// Rarity name as a coloured span (mythic: rainbow).
function ui_rarSpan(R) {
  return R ? `<span${R.id === 'mythic' ? ' class="rainbow"' : ''} style="color:${R.color}">${ui_esc(R.name)}</span>` : '—';
}
function ui_nameHtml(item) {
  const w = weaponById(item.id);
  return `<span class="plus">${lvLabel(item.lv)}</span><span class="nm">${ui_esc(w.name)}</span>`; // '+42 ★' past +30 (rebirth)
}

function main_boot() {
  const $ = (id) => document.getElementById(id);
  const rng = Math.random;
  // Game mode: the last one played (swordforge.mode), or none on the first visit: then the
  // mode-select screen is shown and the game does not run (no play time) until one is picked.
  let mode = loadMode();
  let state = loadFromStorage(mode || 'speedrun');
  let choosing = !mode;

  // ---- saving: a one-time write/read probe; if storage does not work (or a
  // later save fails) a persistent notice tells the player progress is lost.
  const warnSave = () => { $('saveWarn').hidden = false; };
  function storageWorks() {
    try {
      const k = SAVE_KEY + '.probe', v = String(Date.now());
      localStorage.setItem(k, v);
      const ok = localStorage.getItem(k) === v;
      localStorage.removeItem(k);
      return ok;
    } catch { return false; }
  }
  function save() { if (choosing) return true; const ok = saveToStorage(state); if (!ok) warnSave(); return ok; }
  if (!storageWorks()) warnSave();

  const canvas = $('view');
  const renderer = createRenderer(canvas);
  const fx = renderer.fx;
  const audio = createAudio();

  // ---- 빛 효과 줄이기 (comfort setting): saved per browser; unset = follow prefers-reduced-motion
  const LOWFX_KEY = 'swordforge.lowfx';
  function loadLowFx() {
    try { const v = localStorage.getItem(LOWFX_KEY); if (v === '1' || v === '0') return v === '1'; } catch { /* storage blocked */ }
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
  }
  function applyLowFx(on, persist) {
    renderer.setLowFx(on);
    document.body.classList.toggle('lowfx', on);
    $('lowFxChk').checked = on;
    if (persist) { try { localStorage.setItem(LOWFX_KEY, on ? '1' : '0'); } catch { /* storage blocked */ } }
  }
  applyLowFx(loadLowFx(), false);
  $('lowFxChk').addEventListener('change', (e) => applyLowFx(e.target.checked, true));

  // ---- small DOM helpers that only touch the DOM when a value changes
  const memo = new WeakMap();
  function put(el, key, v, apply) {
    let m = memo.get(el);
    if (!m) memo.set(el, (m = new Map()));
    if (m.get(key) !== v) { m.set(key, v); apply(v); }
  }
  const text = (el, v) => put(el, ':t', v, () => { el.textContent = v; });
  const html = (el, v) => put(el, ':h', v, () => { el.innerHTML = v; });
  const dis = (el, v) => put(el, ':d', v, () => { el.disabled = v; });
  const cls = (el, c, on) => put(el, ':c' + c, on, () => el.classList.toggle(c, on));
  const css = (el, prop, v) => put(el, ':s' + prop, v, () => el.style.setProperty(prop, v));
  const show = (el, on) => cls(el, 'show', on);

  $('goldIcon').innerHTML = ui_icon('coin', 18);
  $('shardIcon').innerHTML = ui_icon('shard', 18);
  $('ticketIcon').innerHTML = ui_icon('ticket', 18);
  $('ticketIcon2').innerHTML = ui_icon('ticket', 26);
  $('costIcon').innerHTML = ui_icon('coin', 14);
  $('buy1Icon').innerHTML = ui_icon('coin', 12);
  $('buy10Icon').innerHTML = ui_icon('coin', 12);
  $('sellIcon').innerHTML = ui_icon('coin', 12);
  $('endIcon').innerHTML = ui_icon('crown', 48);
  $('rbStoneIcon').innerHTML = ui_icon('stone', 16);
  $('rbcIcon').innerHTML = ui_icon('stone', 28);
  $('msRbIcon').innerHTML = ui_icon('stone', 32);
  $('msSpIcon').innerHTML = ui_icon('crown', 32);

  // ---- probability table: every rarity, its colour and chance (gachaRates: with the 미스틱 부적).
  // Rebuilt by update() whenever the 미스틱 부적 level changes.
  function rateTableHtml(rates) {
    const maxRate = Math.max(...rates.map((r) => r.rate));
    return RARITIES.map((R, i) => { const r = rates[i].rate; return `<span class="rn" style="--rc:${R.color}">${R.name}</span>`
      + `<span class="rb" style="--rc:${R.color}"><i style="width:${Math.max(1, Math.sqrt(r / maxRate) * 100)}%"></i></span>`
      + `<span class="rp">${uiRatePct(r)}</span>`; }).join('');
  }

  // ---- tabs
  const TABS = ['enhance', 'gacha', 'inv', 'codex', 'shop', 'rebirth'];
  let tab = '';
  const newUids = new Set(); // pulled since the inventory was last looked at
  const newCodex = new Set(); // weapon ids discovered since the 도감 was last looked at
  function setTab(t) {
    if (!TABS.includes(t) || t === tab || (t === 'rebirth' && !isRebirth(state))) return;
    if (tab === 'inv') newUids.clear(); // NEW marks were seen
    if (tab === 'codex') newCodex.clear();
    tab = t;
    for (const k of TABS) { $(k).classList.toggle('on', k === t); $('tab_' + k).classList.toggle('on', k === t); }
    disarmSell(); disarmBatch();
    update();
  }
  for (const k of TABS) $('tab_' + k).addEventListener('click', () => setTab(k));
  $('goGacha').addEventListener('click', () => setTab(state.inv.length ? 'inv' : 'gacha'));

  // ---- shop list (built once)
  const shopEls = {};
  for (const item of SHOP) {
    const row = document.createElement('div');
    row.className = 'item';
    row.innerHTML = `<div class="iname">${item.id === 'protect' ? ui_icon('shield', 14) : ''}${item.name}<span class="ilv"></span></div>
      <div class="idesc">${item.desc}</div><button class="btn" data-shop="${item.id}">${ui_icon('shard', 14)}<span></span></button>`;
    $('shopList').appendChild(row);
    const btn = row.querySelector('button');
    btn.id = 'shop_' + item.id;
    const lv = row.querySelector('.ilv'); lv.id = 'shoplv_' + item.id;
    const cost = btn.querySelector('span'); cost.id = 'shopcost_' + item.id;
    shopEls[item.id] = { btn, lv, cost };
    btn.addEventListener('click', () => {
      if (buyShop(state, item.id)) { audio.sfx('buy'); setMsg(`${item.name} 구매!`, 'c-cyan'); update(); }
    });
  }

  // ---- gold shop list (built once): level, effect now -> next, gold cost
  const goldShopEls = {};
  for (const item of GOLD_SHOP) {
    const row = document.createElement('div');
    row.className = 'item gitem';
    row.title = item.desc;
    row.innerHTML = `<div class="iname">${item.name}<span class="ilv"></span></div>
      <div class="idesc"></div><button class="btn">${ui_icon('coin', 14)}<span></span></button>`;
    $('goldShopList').appendChild(row);
    const btn = row.querySelector('button');
    btn.id = 'gshop_' + item.id;
    const lv = row.querySelector('.ilv'); lv.id = 'gshoplv_' + item.id;
    const eff = row.querySelector('.idesc'); eff.id = 'gshopeff_' + item.id;
    const cost = btn.querySelector('span'); cost.id = 'gshopcost_' + item.id;
    goldShopEls[item.id] = { btn, lv, eff, cost };
    btn.addEventListener('click', () => {
      if (buyGoldShop(state, item.id)) { audio.sfx('buy'); setMsg(`${item.name} Lv ${state.goldShop[item.id]}!`, 'c-gold'); update(); }
    });
  }

  // ---- event queue: logic results are applied to fx inside the animation frame
  const queue = [];
  const push = (evs, src) => { for (const e of evs) queue.push(src ? Object.assign({ src }, e) : e); };

  let msgTimer = 0;
  function setMsg(s, c, ...hints) {
    const el = $('enhMsg');
    el.textContent = s; el.className = 'msg ' + c;
    for (const h of hints) { const sp = document.createElement('span'); sp.className = 'hint'; sp.textContent = h; el.appendChild(sp); }
    void el.offsetWidth; el.classList.add('pop');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.classList.remove('pop'); }, 400);
  }
  // short notes under the gacha / inventory buttons; null = default text
  const notes = { gachaMsg: null, invMsg: null };
  function note(id, s, color, ms = 3500) {
    const n = { s, color, until: performance.now() + ms };
    notes[id] = n;
  }
  function drawNote(id, fallback, fallbackColor) {
    const n = notes[id], live = n && performance.now() < n.until;
    const el = $(id);
    text(el, live ? n.s : fallback || '');
    css(el, 'color', live ? n.color || '' : fallbackColor || '');
  }

  // ---- gacha: one opening at a time. A pull is queued (gachaPending) and the
  // overlay starts in the next frame; until it is closed, pull/buy/sell stay off.
  let gachaPending = false, gachaRun = null;
  const gachaTimers = [];
  const gachaBusy = () => gachaPending || fx.gachaShown();
  function clearGachaSounds() { for (const t of gachaTimers.splice(0)) clearTimeout(t); }
  function scheduleGachaSounds(results) {
    clearGachaSounds();
    const sc = uiRevealSchedule(results), at = (s, f) => gachaTimers.push(setTimeout(f, s * 1000));
    at(sc.land, () => audio.sfx('chestLand'));
    at(sc.open, () => audio.sfx('chestOpen'));
    for (const f of sc.freezes) at(f.at, () => audio.sfx('riser', f.dur, f.rank >= RARITIES.length - 1));
    for (const r of sc.reveals) at(r.at, () => audio.sfx('reveal', r.rank, r.i));
  }
  function startGacha(items, first, codex = [], autoEq = false) {
    if (!items.length) return;
    gachaPending = true;
    for (const it of items) newUids.add(it.uid);
    queue.push({ type: 'gacha', items, first, codex, autoEq });
    notes.gachaMsg = null;
    disarmSell(); disarmBatch();
    update();
  }
  function doPull(n) {
    if (gachaBusy()) return;
    const first = state.stats.pulls === 0 && !equipped(state);
    const autoEq = !equipped(state) && state.inv.length === 0; // pull() equips on an empty 보관함 only
    const r = pull(state, n, rng);
    if (!r.ok) {
      if (r.reason === 'full') note('gachaMsg', `보관함 빈칸이 부족해요 (${pullCount(n)}칸 필요) — 보관함에서 판매하세요`, 'var(--bad)');
      else note('gachaMsg', '뽑기권이 부족해요 — 골드로 구매하세요', 'var(--bad)');
      return;
    }
    startGacha(r.items, first, r.codex || [], autoEq);
  }
  // 도감 events (see codexRecord): canvas banners, in order; milestones also under the weapon.
  function celebrateCodex(events) {
    const lines = uiCodexLines(events);
    if (!lines.length) return;
    for (const e of events) if (e.type === 'codexNew') newCodex.add(e.id);
    for (const l of lines) {
      const col = l.kind === 'set' ? l.color : l.kind === 'milestone' ? '#6ad8ff' : '#7cf08a';
      banner(56, l.text, { color: col, size: l.kind === 'set' ? 18 : 15, pop: true, rise: 8, life: 1.7 }, 1.1,
        { text: l.sub, color: l.kind === 'new' ? '#ffd0b0' : '#bff4ff', size: 12, pop: true });
      if (l.kind === 'milestone') fx.floatText(SWORD_POS.x, SWORD_POS.y + 112, `${l.text}: ${l.sub}`, { color: '#6ad8ff', size: 12, pop: true, rise: 10, life: 2.2, slot: 'swordSub', z: 1 });
    }
    setTimeout(() => audio.sfx('ticket'), 250);
  }
  function gachaDone(run) { // the reveal finished (or was skipped): tell what came out
    celebrateCodex(run.codex || []);
    const best = run.items.reduce((b, it) => (uiRankOf(it.id) > uiRankOf(b.id) ? it : b), run.items[0]);
    const R = uiRarityOf(best.id), w = weaponById(best.id);
    const eq = equipped(state), ep = eq ? weaponPower(eq) : 0;
    const stronger = run.items.some((it) => (!eq || it.uid !== eq.uid) && weaponPower(it) > ep);
    const head = run.items.length > 1 ? `${run.items.length}개 획득! 최고 ${R.name} ${w.name}` : `${R.name} ${w.name} 획득!`;
    const eqw = run.autoEq && eq ? weaponById(eq.id) : null; // the 보관함 was empty: the best pulled weapon was equipped
    note('gachaMsg', head + (eqw ? ` · ${eqw.name} 장착` : '') + (stronger ? ' · 보관함에서 장착하세요 ▲' : ''), R.color, 6000);
    if (run.first) {
      setTab('enhance');
      setMsg(`첫 무기 ${w.name} 장착!`, 'c-ok', '몬스터를 클릭하거나 스페이스바로 사냥해 골드를 모으고 강화하세요');
    } else if (eqw) setMsg(`${eqw.name} 장착!`, 'c-ok', '보관함이 비어 있어서 뽑은 무기를 바로 장착했어요');
  }
  function skipGacha() {
    if (!fx.gachaShown()) return;
    if (fx.gachaActive() && gachaRun) {
      clearGachaSounds();
      audio.sfx('reveal', Math.max(...gachaRun.items.map((it) => uiRankOf(it.id))), 0);
    }
    fx.gachaSkip();
  }

  $('pull1').addEventListener('click', () => doPull(1));
  $('pull10').addEventListener('click', () => doPull(10));
  function doBuy(n) {
    if (gachaBusy()) return;
    const cost = ticketCost(state, n);
    if (!buyTickets(state, n)) { note('gachaMsg', '골드가 부족해요', 'var(--bad)'); return; }
    audio.sfx('ticket');
    note('gachaMsg', `뽑기권 ${n}장 구매! (−${formatNum(cost)}G)`, '#ff9ad0', 2500);
    update();
  }
  $('buy1').addEventListener('click', () => doBuy(1));
  $('buy10').addEventListener('click', () => doBuy(10));

  // ---- inventory: sort, select, equip, sell (two clicks for valuable ones), batch sell
  let sortMode = 'rarity', selUid = null;
  let sellArm = null, sellArmTimer = 0, batchArm = false, batchArmTimer = 0;
  function disarmSell() { sellArm = null; clearTimeout(sellArmTimer); }
  function disarmBatch() { batchArm = false; clearTimeout(batchArmTimer); }
  $('sortSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-sort]');
    if (!b) return;
    sortMode = b.dataset.sort;
    for (const x of $('sortSeg').children) x.classList.toggle('on', x === b);
    update();
  });
  $('invGrid').addEventListener('click', (e) => {
    const c = e.target.closest('.cell[data-uid]');
    if (!c) return;
    selUid = Number(c.dataset.uid);
    disarmSell();
    update();
  });
  function selected() {
    return state.inv.find((it) => it.uid === selUid) || equipped(state) || uiSortInv(state.inv, sortMode)[0] || null;
  }
  $('equipBtn').addEventListener('click', () => {
    const it = selected();
    if (!it || state.equip === it.uid) return;
    if (equip(state, it.uid)) {
      audio.sfx('equip');
      const w = weaponById(it.id);
      note('invMsg', `${w.name} +${it.lv} 장착!`, uiRarityOf(it.id).color, 2500);
      update();
    }
  });
  $('sellBtn').addEventListener('click', () => {
    const it = selected();
    if (!it || state.equip === it.uid || gachaBusy()) return;
    if (needsConfirm(it) && sellArm !== it.uid) {
      sellArm = it.uid; clearTimeout(sellArmTimer);
      sellArmTimer = setTimeout(() => { sellArm = null; update(); }, 3000);
      update();
      return;
    }
    const w = weaponById(it.id), r = sell(state, it.uid);
    disarmSell();
    if (r.ok) {
      audio.sfx('sell');
      newUids.delete(it.uid);
      note('invMsg', `${w.name} +${it.lv} 판매 · +${formatNum(r.gold)}G`, 'var(--gold)', 2500);
      selUid = null;
      update();
    }
  });
  $('batchSell').addEventListener('click', () => {
    if (gachaBusy()) return;
    const list = uiBatchList(state);
    if (!list.length) return;
    if (!batchArm) {
      batchArm = true; clearTimeout(batchArmTimer);
      batchArmTimer = setTimeout(() => { batchArm = false; update(); }, 3000);
      update();
      return;
    }
    disarmBatch();
    let gold = 0, n = 0;
    for (const it of list) { const r = sell(state, it.uid); if (r.ok) { gold += r.gold; n++; newUids.delete(it.uid); } }
    if (n) { audio.sfx('sell'); note('invMsg', `${n}개 일괄 판매 · +${formatNum(gold)}G`, 'var(--gold)', 3000); }
    if (!state.inv.some((it) => it.uid === selUid)) selUid = null;
    update();
  });

  // ---- input
  const clickTimes = []; // accepted attack clicks (ms), see uiClickGate
  let clickHintAt = -Infinity, attackClicks = 0; // attackClicks: accepted, for the smoke test
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (fx.gachaShown()) { e.preventDefault(); skipGacha(); return; } // click skips / closes the opening
    if (gachaPending || state.cleared || choosing) return;
    if (!renderer.monsterHitTest(e.clientX, e.clientY)) return;
    e.preventDefault();
    attackInput(e);
  });
  // One attack from a mouse click or the Space key: trusted events only, and both share
  // the anti-autoclicker budget (UI_CLICK_MAX per second in all).
  function attackInput(e) {
    if (!e.isTrusted) return false; // script-made events never attack
    const now = performance.now();
    if (!uiClickGate(clickTimes, now)) {
      if (uiClickHintDue(clickHintAt, now)) {
        clickHintAt = now;
        fx.floatText(MONSTER_POS.x, 250, '클릭이 너무 빨라요 (초당 ' + UI_CLICK_MAX + '회까지)', { color: '#ffb0a0', size: 11, rise: 6, life: 1.4, slot: 'clickHint', z: 2 });
      }
      return false;
    }
    attackClicks++;
    push(click(state, rng).events, 'click');
    return true;
  }
  // Space attacks like a click: not while typing, not under an overlay (its buttons keep Space),
  // never on key repeat (holding Space is one attack). During a gacha reveal it skips it.
  const isSpace = (e) => e.code === 'Space' || e.key === ' ';
  const typing = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  const overlayOpen = () => ['modeSelect', 'rankModal', 'rbConfirm', 'ending'].some((id) => $(id).classList.contains('show'))
    || $('settingsMenu').classList.contains('open');
  document.addEventListener('keydown', (e) => {
    if (!isSpace(e) || typing(e.target) || overlayOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); // no page scroll, no button activation
    if (e.repeat || !e.isTrusted) return;
    if (fx.gachaShown()) { skipGacha(); return; }
    if (gachaPending || state.cleared || choosing) return;
    attackInput(e);
  });
  document.addEventListener('keyup', (e) => { if (isSpace(e) && !typing(e.target) && !overlayOpen()) e.preventDefault(); });
  canvas.addEventListener('pointermove', (e) => {
    const hit = fx.gachaShown() || (!state.cleared && renderer.monsterHitTest(e.clientX, e.clientY));
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  $('enhanceBtn').addEventListener('click', () => {
    if (state.cleared || gachaPending || fx.gachaActive()) return;
    if (fx.gachaShown()) fx.gachaSkip(); // close the result hold so the forge is visible
    const it = equipped(state);
    if (!it) { setMsg('무기가 없어요', 'c-bad', '맨손이에요 — 뽑기권을 사서 무기를 뽑으세요'); return; }
    const oldLv = it.lv, w = weaponById(it.id), shards0 = state.shards;
    const r = tryEnhance(state, rng);
    if (r.codex && r.codex.length) celebrateCodex(r.codex);
    if (r.result === 'max') { setMsg('이미 최대 강화입니다', 'c-dim'); return; }
    if (r.result === 'nogold') { setMsg('골드가 부족합니다', 'c-bad'); return; }
    const gained = state.shards - shards0;
    queue.push({ type: 'enh', result: r.result, lv: r.lv, oldLv, oldSprite: w.spriteId, gained });
    if (r.result === 'success') setMsg(`강화 성공! +${oldLv} → +${r.lv}`, 'c-ok');
    else if (r.result === 'down') setMsg(`강화 실패… +${oldLv} → +${r.lv}`, 'c-down');
    else if (r.result === 'protected') setMsg(`방지권이 +${oldLv} ${w.name}을(를) 지켰다! (남은 ${state.protect}장)`, 'c-cyan');
    else {
      const head = `${w.name} +${oldLv}${uiJosa(oldLv)} 파괴됐어요` + (gained ? ` · 파편 +${gained}` : '');
      // no auto-equip: the player picks the next weapon in the 보관함
      if (state.inv.length) setMsg(head, 'c-bad', '보관함에서 무기를 장착하세요', '◀ 추천 스테이지에서 다시 키우세요');
      else setMsg(head, 'c-bad', '맨손이에요 — 뽑기권을 사서 무기를 뽑으세요', '◀ 추천 스테이지에서 다시 키우세요');
      if (selUid != null && !state.inv.some((x) => x.uid === selUid)) selUid = null;
    }
    update();
  });

  // holding Enter/Space on a focused button must not auto-repeat actions
  document.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });

  $('autoBtn').addEventListener('click', () => { if (buyAuto(state)) { audio.sfx('buy'); update(); } });
  $('stagePrev').addEventListener('click', () => { if (setStage(state, state.stage - 1)) update(); });
  $('stageNext').addEventListener('click', () => { if (setStage(state, state.stage + 1)) update(); });
  $('stageRec').addEventListener('click', () => { if (setStage(state, recommendedStage(state))) update(); });
  $('retreatBtn').addEventListener('click', () => { if (retreat(state)) { queue.push({ type: 'retreat' }); update(); } });
  $('bossBtn').addEventListener('click', () => { if (challengeBoss(state)) update(); });
  $('useProtect').addEventListener('change', (e) => { state.useProtect = e.target.checked; save(); update(); });
  $('advBtn').addEventListener('click', () => { setAutoAdvance(state, !state.autoAdvance); update(); });

  $('soundBtn').addEventListener('click', () => {
    const on = audio.toggle();
    $('soundBtn').textContent = on ? '소리 ON' : '소리 OFF';
    $('soundBtn').classList.toggle('on', on);
    if (on) audio.sfx('buy');
  });

  // settings menu with an in-page two-click reset
  let resetArmed = 0;
  function disarm() { resetArmed = 0; const b = $('resetBtn'); b.textContent = '처음부터 다시'; b.classList.remove('danger'); }
  function toggleMenu(open) {
    $('settingsMenu').classList.toggle('open', open);
    $('top').classList.toggle('menuOpen', open);
    if (!open) disarm();
  }
  $('settingsBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(!$('settingsMenu').classList.contains('open')); });
  $('settingsMenu').addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => toggleMenu(false));
  $('resetBtn').addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = setTimeout(disarm, 3000);
      $('resetBtn').textContent = '정말? 한 번 더 클릭';
      $('resetBtn').classList.add('danger');
      return;
    }
    clearTimeout(resetArmed);
    reset();
    toggleMenu(false);
  });

  // ---- ending overlay
  function showEnding() {
    text($('endTime'), ui_time(state.playTime));
    text($('endBest'), '+' + state.bestLv);
    text($('endEnh'), formatNum(state.stats.enhances));
    text($('endDes'), formatNum(state.stats.destroys));
    text($('endPulls'), formatNum(state.stats.pulls));
    text($('endLegends'), formatNum(state.stats.legends));
    const cwi = state.clearWeapon, cww = cwi && weaponById(cwi.id), cwr = cww ? uiRarityOf(cww.id) : null;
    html($('endWeapon'), cww ? `<span style="color:${cwr.color}"${cwr.id === 'mythic' ? ' class="rainbow"' : ''}>+${cwi.lv} ${ui_esc(cww.name)}</span> (${ui_esc(cwr.name)})`
      : cwi && cwi.id === 'fist' ? '맨손' : '—');
    const br = rankBestRarity(state);
    html($('endRarity'), br >= 0 ? ui_rarSpan(RARITIES[br]) : '—');
    rankFormRefresh();
    $('ending').classList.add('show');
  }
  const hideEnding = () => $('ending').classList.remove('show');
  $('restartBtn').addEventListener('click', () => reset());
  $('endClose').addEventListener('click', hideEnding);
  $('endRank').addEventListener('click', () => rankOpen('speedrun'));

  // ---- online ranking: the TOP 20 modal (header 랭킹 button) and the ending's
  // submit form. Text from the server is only ever set with textContent.
  let rankReq = 0, rankMine = null, rankBusy = false, rankDoneMsg = null, rankView = 'speedrun', rbRankMine = null, rbRankRows = null;
  const rankShown = () => $('rankModal').classList.contains('show');
  function rankState(msg, bad = false) {
    const el = $('rankState');
    el.textContent = msg;
    el.classList.toggle('show', !!msg);
    el.classList.toggle('bad', bad);
    $('rankTable').classList.toggle('empty', !!msg);
    $('rbRankTable').classList.toggle('empty', !!msg);
  }
  function rbRankRender(rows) {
    const tb = $('rbRankRows');
    tb.replaceChildren();
    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      if (i < 3) tr.className = 'p' + (i + 1);
      if (rbRankMine && r.nickname === rbRankMine.nickname) tr.classList.add('me');
      const td = (c, t) => { const e = document.createElement('td'); e.className = c; e.textContent = t; tr.appendChild(e); return e; };
      td('pos', String(i + 1));
      td('nick', r.nickname).title = r.nickname;
      td('stg', String(r.best_stage));
      td('rbn', `${formatNum(r.rebirths)}회`);
      td('cdx', `${r.codex}/42`);
      tb.appendChild(tr);
    });
  }
  function rankSetView(v) {
    rankView = v === 'rebirth' ? 'rebirth' : 'speedrun';
    const rb = rankView === 'rebirth';
    $('rankTabSpeed').classList.toggle('on', !rb); $('rankTabRebirth').classList.toggle('on', rb);
    $('rankTabSpeed').setAttribute('aria-selected', String(!rb)); $('rankTabRebirth').setAttribute('aria-selected', String(rb));
    $('rankTable').hidden = rb; $('rbRankTable').hidden = !rb;
    $('rankSub').textContent = rb ? '최고 스테이지가 높은 순 · 같으면 환생이 적은 순' : '클리어 시간이 빠른 순';
  }
  $('rankTabSpeed').addEventListener('click', () => { if (rankView !== 'speedrun') { rankSetView('speedrun'); rankLoad(); } });
  $('rankTabRebirth').addEventListener('click', () => { if (rankView !== 'rebirth') { rankSetView('rebirth'); rankLoad(); } });
  function rankRender(rows) {
    const tb = $('rankRows');
    tb.replaceChildren();
    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      if (i < 3) tr.className = 'p' + (i + 1);
      if (rankMine && r.nickname === rankMine.nickname && r.clear_seconds === rankMine.clear_seconds) tr.classList.add('me');
      const td = (c, t) => { const e = document.createElement('td'); e.className = c; e.textContent = t; tr.appendChild(e); return e; };
      td('pos', String(i + 1));
      td('nick', r.nickname).title = r.nickname;
      td('time', rankFormatTime(r.clear_seconds));
      td('des', formatNum(r.destroys));
      td('lv', '+' + r.best_level);
      const R = rankRarity(r.best_rarity), rar = document.createElement('span'); // span: the row tint must not hide the rainbow
      rar.textContent = R ? R.name : r.best_rarity;
      if (R && R.id === 'mythic') rar.className = 'rainbow';
      else rar.style.color = R ? R.color : 'var(--dim)';
      td('rar', '').appendChild(rar);
      const cw = rankClearWeapon(r), cell = td('cw', ''), sp = document.createElement('span');
      if (cw.kind === 'weapon') {
        if (cw.lv != null) { const l = document.createElement('span'); l.className = 'cl'; l.textContent = '+' + cw.lv; cell.append(l, ' '); }
        sp.textContent = cw.name;
        if (cw.rarity.id === 'mythic') sp.className = 'rainbow'; else sp.style.color = cw.rarity.color;
        cell.title = `${cw.rarity.name} ${cw.name}` + (cw.lv != null ? ` +${cw.lv}` : '');
      } else if (cw.kind === 'fist') { sp.textContent = '맨손'; sp.className = 'bare'; }
      else { sp.textContent = '—'; sp.className = 'na'; cell.title = '클리어 무기가 기록되기 전의 기록이에요'; }
      cell.appendChild(sp);
      td('pulls', formatNum(r.pulls));
      tb.appendChild(tr);
    });
  }
  async function rankLoad() {
    const id = ++rankReq;
    $('rankRows').replaceChildren();
    $('rbRankRows').replaceChildren();
    rankState('랭킹을 불러오는 중…');
    $('rankRetry').disabled = true;
    if (rankView === 'rebirth') {
      const r = await fetchRebirthRankings();
      if (id !== rankReq || !rankShown()) return;
      $('rankRetry').disabled = false;
      if (!r.ok) rankState(r.missing ? RB_RANK_NOT_READY : r.error, !r.missing);
      else if (!r.rows.length) rankState('아직 등록된 환생 기록이 없어요 — 환생 탭에서 첫 기록을 올려 보세요!');
      else { rankState(''); rbRankRows = r.rows; rbRankRender(r.rows); }
      return;
    }
    const r = await fetchRankings();
    if (id !== rankReq || !rankShown()) return;
    $('rankRetry').disabled = false;
    if (!r.ok) rankState(r.error, true);
    else if (!r.rows.length) rankState('아직 등록된 기록이 없어요 — 첫 번째 전설이 되어 보세요!');
    else { rankState(''); rankRender(r.rows); }
  }
  function rankOpen(view) {
    toggleMenu(false);
    rankSetView(typeof view === 'string' ? view : modeOfState());
    $('rankModal').classList.add('show');
    $('rankClose').focus();
    rankLoad();
  }
  function rankClose() { rankReq++; $('rankModal').classList.remove('show'); }
  $('rankBtn').addEventListener('click', (e) => { e.stopPropagation(); rankOpen(); });
  $('rankClose').addEventListener('click', rankClose);
  $('rankRetry').addEventListener('click', rankLoad);
  $('rankModal').addEventListener('click', (e) => { if (e.target === $('rankModal')) rankClose(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && rankShown()) rankClose(); });

  // "이 브라우저에 기억": nickname + password in localStorage, only while a form's box is checked.
  const RANK_CRED_KEY = 'swordforge.rankcred';
  function credLoad() {
    try { const c = JSON.parse(localStorage.getItem(RANK_CRED_KEY) || 'null'); return c && typeof c.n === 'string' && typeof c.p === 'string' ? c : null; } catch { return null; }
  }
  function credSave(remember, nick, pass) {
    try { if (remember) localStorage.setItem(RANK_CRED_KEY, JSON.stringify({ n: nick, p: pass })); else localStorage.removeItem(RANK_CRED_KEY); } catch { /* storage blocked */ }
  }
  (function credPrefill() {
    const c = credLoad();
    if (!c) return;
    for (const pre of ['rank', 'rbRank']) { $(pre + 'Name').value = c.n; $(pre + 'Pass').value = c.p; $(pre + 'Rem').checked = true; }
  })();
  function rankMsg(msg, kind = '') { const el = $('rankMsg'); el.textContent = msg; el.className = 'rankMsg ' + kind; }
  function rankFormRefresh() {
    const sec = Math.round(state.playTime), problem = rankTimeProblem(sec), done = !!state.rankSubmitted;
    $('rankName').disabled = done || !!problem || rankBusy;
    $('rankPass').disabled = $('rankName').disabled; $('rankRem').disabled = $('rankName').disabled;
    $('rankSubmit').disabled = done || !!problem || rankBusy;
    if (rankBusy) return;
    if (done) rankMsg(rankDoneMsg || '이번 기록은 랭킹에 등록했어요', 'ok');
    else if (problem) rankMsg(problem, 'bad');
    else rankMsg(`클리어 시간 ${rankFormatTime(sec)} · 닉네임과 비밀번호를 적고 랭킹에 등록하세요`);
  }
  async function rankSubmitRun() {
    if (rankBusy || state.rankSubmitted || !state.cleared) return;
    const problem = rankTimeProblem(Math.round(state.playTime));
    if (problem) { rankMsg(problem, 'bad'); return; }
    const v = validateNickname($('rankName').value);
    if (!v.ok) { rankMsg(v.reason, 'bad'); $('rankName').focus(); return; }
    $('rankName').value = v.value;
    const pass = $('rankPass').value;
    if (rankPasswordProblem(pass)) { rankMsg(rankPasswordProblem(pass), 'bad'); $('rankPass').focus(); return; }
    const record = rankRecordFromState(state, v.value), run = state;
    rankBusy = true;
    rankFormRefresh();
    rankMsg('등록하는 중…', 'busy');
    const r = await submitRanking(record, { password: pass });
    if (state !== run) return; // the game was reset meanwhile
    if (!r.ok) { rankBusy = false; rankFormRefresh(); rankMsg(r.error, 'bad'); return; }
    credSave($('rankRem').checked, v.value, pass);
    state.rankSubmitted = true;
    rankMine = record;
    save();
    rankMsg('등록됐어요! 순위 확인 중…', 'ok');
    const p = await fetchRankPosition(record.clear_seconds);
    if (state !== run) return;
    rankBusy = false;
    rankDoneMsg = !p.ok ? '등록됐어요! (순위는 랭킹 보기에서 확인하세요)'
      : p.position ? `등록됐어요! 지금 ${p.position}위` : '등록됐어요! (TOP 20 밖)';
    rankFormRefresh();
  }
  $('rankSubmit').addEventListener('click', rankSubmitRun);
  for (const id of ['rankName', 'rankPass']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); rankSubmitRun(); } });

  // Clears everything that belongs to the screen, not to the save (after a reset, a 환생 or
  // a mode switch the state object is replaced).
  function resetTransient() {
    queue.length = 0;
    banners.length = 0;
    clearTimeout(endTimer); endTimer = 0;
    wasBoss = false;
    clearGachaSounds();
    while (fx.gachaShown()) fx.gachaSkip();
    gachaPending = false; gachaRun = null;
    newUids.clear(); selUid = null; disarmSell(); disarmBatch();
    notes.gachaMsg = null; notes.invMsg = null;
    rankBusy = false; rankDoneMsg = null; $('rankName').value = '';
    rbRankBusy = false; rbConfirmClose();
    hideEnding();
    lastTickets = state.tickets;
  }
  function reset() {
    clearSave(modeOfState());
    state = newState(modeOfState());
    resetTransient();
    save();
    setMsg('맨손으로 다시 시작!', 'c-dim', '몬스터를 클릭하거나 스페이스바로 공격해요');
    setTab('gacha');
    update();
  }
  function modeOfState() { return isRebirth(state) ? 'rebirth' : 'speedrun'; }

  // ---- game modes: mode-select screen (first visit, or 설정 → 모드 변경)
  function applyMode() {
    const rb = isRebirth(state);
    document.body.classList.toggle('mode-rebirth', rb);
    document.body.classList.toggle('mode-speedrun', !rb);
    $('modeName').textContent = MODE_NAMES[modeOfState()];
    $('modeName').classList.toggle('sp', !rb);
    document.querySelector('h1 small').textContent = rb ? '환생모드 · REBIRTH' : 'SWORD · FORGE';
    $('resetBtn').textContent = rb ? '환생모드 처음부터' : '처음부터 다시';
    if (!rb && tab === 'rebirth') setTab('enhance');
  }
  function modeStatus(m) {
    const s = m === modeOfState() && !choosing ? state : loadFromStorage(m);
    if (m === 'rebirth') {
      const best = Math.max(s.rb ? s.rb.bestStage : 1, s.maxStage || 1);
      return s.rb && (s.rb.count || s.playTime > 0) ? `이어하기 · 환생 ${s.rb.count}회 · 최고 스테이지 ${best}` : '새로 시작';
    }
    if (s.cleared) return `클리어! · ${ui_time(s.playTime)}`;
    return s.playTime > 0 || s.stats.pulls > 0 || s.maxStage > 1 ? `이어하기 · 스테이지 ${s.stage} · ${ui_time(s.playTime)}` : '새로 시작';
  }
  function showModeSelect(canClose) {
    toggleMenu(false);
    $('msRbState').textContent = modeStatus('rebirth');
    $('msSpState').textContent = modeStatus('speedrun');
    $('modeSelect').classList.toggle('canClose', !!canClose);
    $('modeSelect').classList.add('show');
    if (canClose) (isRebirth(state) ? $('modeRebirth') : $('modeSpeedrun')).focus(); // first visit: no default pick
  }
  const hideModeSelect = () => $('modeSelect').classList.remove('show');
  function switchMode(m) {
    m = m === 'rebirth' ? 'rebirth' : 'speedrun';
    if (rankBusy || rbRankBusy) return; // a ranking submit must finish on its own save first
    hideModeSelect();
    if (!choosing && m === modeOfState()) return; // same mode: nothing to do
    save(); // the mode we leave
    choosing = false;
    mode = m;
    saveMode(m);
    state = loadFromStorage(m);
    resetTransient();
    applyMode();
    tab = '';
    setTab(!equipped(state) && !state.inv.length && (state.tickets > 0 || state.stats.pulls === 0) ? 'gacha' : 'enhance');
    setMsg(m === 'rebirth' ? '환생모드! 50스테이지부터 환생할 수 있어요' : '스피드런 모드! 마왕을 가장 빠르게 쓰러뜨리세요', 'c-dim', '몬스터를 클릭하거나 스페이스바로 공격해요');
    save();
    update();
    if (state.cleared) showEnding();
  }
  $('modeRebirth').addEventListener('click', () => switchMode('rebirth'));
  $('modeSpeedrun').addEventListener('click', () => switchMode('speedrun'));
  $('modeClose').addEventListener('click', () => { if (!choosing) hideModeSelect(); });
  $('modeBtn').addEventListener('click', () => {
    if (rankBusy || rbRankBusy) { toggleMenu(false); setMsg('랭킹 등록 중이에요 — 끝나면 모드를 바꿀 수 있어요', 'c-bad'); return; }
    showModeSelect(true);
  });

  // ---- 환생 tab: 환생 button + confirm, 환생 상점, 환생 ranking submit
  const rbShopEls = {};
  for (const item of REBIRTH_SHOP) {
    const row = document.createElement('div');
    row.className = 'item rbItem';
    row.title = item.desc;
    row.innerHTML = `<div class="iname">${item.name}<span class="ilv"></span>${item.next === 'life' ? '<span class="tg">다음 삶부터</span>' : ''}</div>
      <div class="idesc"></div><button class="btn">${ui_icon('stone', 14)}<span></span></button>`;
    $('rbShopList').appendChild(row);
    const btn = row.querySelector('button');
    btn.id = 'rbshop_' + item.id;
    const lv = row.querySelector('.ilv'), eff = row.querySelector('.idesc'), cost = btn.querySelector('span');
    rbShopEls[item.id] = { btn, lv, eff, cost };
    btn.addEventListener('click', () => {
      if (buyRebirthShop(state, item.id)) { audio.sfx('buy'); setMsg(`${item.name} Lv ${state.rb.shop[item.id]}!`, 'c-cyan'); save(); update(); }
    });
  }
  let rbArm = 0;
  const rbConfirmShown = () => $('rbConfirm').classList.contains('show');
  function rbDisarm() { clearTimeout(rbArm); rbArm = 0; const b = $('rbcGo'); b.textContent = '환생하기'; b.classList.remove('danger'); }
  function rbConfirmClose() { rbDisarm(); $('rbConfirm').classList.remove('show'); }
  function rbConfirmOpen() {
    if (!canRebirth(state)) return;
    const g = rebirthGain(state), next = doRebirth(state); // doRebirth is pure: a preview of the new life
    $('rbcGain').textContent = formatNum(g.total);
    $('rbcBreak').textContent = `환생석: 최고 스테이지 ${state.maxStage} → ${formatNum(g.base)}`
      + (g.demon ? ` · 마왕 격파 +${g.demon}` : '') + (g.first ? ` · 첫 격파 +${g.first}` : '');
    const li = (arr) => arr.map((t) => { const e = document.createElement('li'); e.textContent = t; return e; });
    $('rbcReset').replaceChildren(...li(REBIRTH_RESETS));
    $('rbcKeep').replaceChildren(...li(REBIRTH_KEEPS));
    $('rbcStart').textContent = `새 삶 시작: 골드 ${formatNum(next.gold)} · 뽑기권 ${next.tickets}장`
      + ` · 골드 강화 ${Math.round(rbEffect('inherit', state.rb.shop.inherit) * 100)}% 유지 · 환생 ${next.rb.count}회째`;
    rbDisarm();
    toggleMenu(false);
    $('rbConfirm').classList.add('show');
    $('rbcCancel').focus();
  }
  let rbArmedAt = 0;
  function rbDo(e) {
    if (!canRebirth(state)) { rbConfirmClose(); return; }
    if (e && e.repeat) return;
    if (!rbArm) { // two clicks: the first only asks
      rbArmedAt = performance.now();
      rbArm = setTimeout(rbDisarm, 3000);
      $('rbcGo').textContent = '정말 환생할까요? 한 번 더 클릭';
      $('rbcGo').classList.add('danger');
      return;
    }
    if (performance.now() - rbArmedAt < 300) return; // a double click is not a confirmation
    const gain = rebirthGain(state).total, next = doRebirth(state);
    rbConfirmClose();
    if (!next) return;
    state = next;
    resetTransient();
    save();
    audio.sfx('ending');
    fx.flash(1, '#bff8ff');
    banner(80, `환생! ${state.rb.count}회째 삶`, { color: '#9af4ff', size: 18, pop: true, rise: 8, life: 2 }, 1.2,
      { text: `환생석 +${formatNum(gain)} · 환생 탭의 상점에서 쓰세요`, color: '#bff4ff', size: 12, pop: true });
    setMsg(`환생! 환생석 +${formatNum(gain)}`, 'c-cyan', '환생 상점에서 영구 강화를 사세요');
    tab = '';
    setTab('rebirth');
    update();
  }
  $('rebirthBtn').addEventListener('click', rbConfirmOpen);
  $('rbcGo').addEventListener('click', rbDo);
  $('rbcGo').addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });
  $('rbcCancel').addEventListener('click', rbConfirmClose);
  $('rbConfirm').addEventListener('click', (e) => { if (e.target === $('rbConfirm')) rbConfirmClose(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && rbConfirmShown()) rbConfirmClose(); });

  let rbRankBusy = false;
  function rbRankMsg(msg, kind = '') { const el = $('rbRankMsg'); el.textContent = msg; el.className = 'rankMsg ' + kind; }
  async function rbRankSubmit() {
    if (rbRankBusy || !isRebirth(state)) return;
    const v = validateNickname($('rbRankName').value);
    if (!v.ok) { rbRankMsg(v.reason, 'bad'); $('rbRankName').focus(); return; }
    $('rbRankName').value = v.value;
    const pass = $('rbRankPass').value;
    if (rankPasswordProblem(pass)) { rbRankMsg(rankPasswordProblem(pass), 'bad'); $('rbRankPass').focus(); return; }
    const rec = rbRankRecord(state, v.value);
    if (!rbRankIsBetter(rec, state.rb.rankStage, state.rb.rankRebirths)) { rbRankMsg('이미 등록한 기록이에요 — 더 높이 올라가면 다시 등록할 수 있어요'); return; }
    rbRankBusy = true;
    rbRankMsg('등록하는 중…', 'busy');
    update();
    const before = rbRankCompare(rec, rbRankRows); // against the last fetched list, if any
    const r = await submitRebirthRanking(rec, { password: pass });
    rbRankBusy = false;
    if (!isRebirth(state)) return; // the mode was switched meanwhile
    if (!r.ok) { rbRankMsg(r.error, r.missing ? '' : 'bad'); update(); return; }
    credSave($('rbRankRem').checked, v.value, pass);
    state.rb.rankStage = rec.best_stage; state.rb.rankRebirths = rec.rebirths;
    rbRankMine = rec;
    save();
    rbRankRows = null; // stale now
    if (before === 'better') rbRankMsg(`기록이 갱신됐어요! 최고 스테이지 ${rec.best_stage} · 환생 ${rec.rebirths}회`, 'ok');
    else if (before === 'worse' || before === 'same') rbRankMsg('기존 기록이 더 좋아요 — 랭킹에는 그대로 남아요');
    else rbRankMsg(`등록됐어요! 최고 스테이지 ${rec.best_stage} · 환생 ${rec.rebirths}회`, 'ok');
    update();
  }
  $('rbRankSubmit').addEventListener('click', rbRankSubmit);
  for (const id of ['rbRankName', 'rbRankPass']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); rbRankSubmit(); } });
  $('rbRankOpen').addEventListener('click', () => rankOpen('rebirth'));

  // ---- canvas banners: one at a time; a held banner (보스 격파!, 시간 초과!)
  // stays up for `hold` seconds before the next one replaces it.
  const banners = [];
  let bannerHold = 0, endTimer = 0;
  const banner = (y, str, opts, hold = 0, sub = null) => banners.push({ y, str, opts, hold, sub });
  function flushBanners(t) {
    while (banners.length && t >= bannerHold) {
      const b = banners.shift();
      fx.floatText(MONSTER_POS.x, b.y, b.str, Object.assign({ slot: 'banner', z: 3 }, b.opts));
      if (b.sub) {
        const sub = typeof b.sub === 'string' ? { text: b.sub } : b.sub;
        fx.floatText(MONSTER_POS.x, b.y + 18 + (sub.dy || 0), sub.text, { color: sub.color || '#ffd0b0', size: sub.size || 11, rise: 10,
          life: b.opts.life, pop: !!sub.pop, slot: 'bannerSub', z: 3 });
      }
      bannerHold = t + b.hold;
    }
  }

  // ---- fx mapping (called only from inside the frame)
  function flush() {
    const evs = queue.splice(0), demon = evs.some((e) => e.type === 'demon');
    for (const ev of evs) {
      switch (ev.type) {
        case 'hit':
          fx.damage(ev.dmg, ev.crit); fx.hitMonster();
          audio.sfx('hit', ev.crit, ev.src !== 'click');
          break;
        case 'kill':
          fx.kill(ev.isBoss, ev.jackpot ? null : ev.gold);
          audio.sfx('kill', ev.isBoss);
          if (ev.jackpot) { // 행운의 주머니: big gold text + coin burst
            fx.jackpot(ev.gold);
            audio.sfx('jackpot');
          }
          if (ev.isBoss && demon) { // 환생모드 stage 50: the 마왕 banner carries the gifts too
            const gift = [ev.tickets ? `뽑기권 +${ev.tickets}` : '', ev.protect ? `방지권 +${ev.protect}` : ''].filter(Boolean).join(' · ');
            const d = evs.find((e) => e.type === 'demon');
            const bonus = `환생석 +${REBIRTH_DEMON_BONUS + (d.first ? REBIRTH_DEMON_FIRST : 0)} (환생할 때)`;
            banner(88, '마왕 격파!', { color: '#9af4ff', size: 20, pop: true, rise: 10, life: 2.2 }, 1.6,
              { text: gift ? `${bonus} · ${gift}` : bonus, color: '#bff4ff', size: 13, pop: true, dy: 4 });
            fx.flash(1, '#bff8ff'); fx.shake(0.8);
            if (ev.tickets) setTimeout(() => audio.sfx('ticket'), 450);
          } else if (ev.isBoss) {
            const gift = [ev.tickets ? `뽑기권 +${ev.tickets}` : '', ev.protect ? `방지권 +${ev.protect}` : ''].filter(Boolean).join(' · ');
            const sub = gift ? { text: gift, color: '#ff9ad0', size: 15, pop: true, dy: 4 } : null;
            banner(92, '보스 격파!', { color: '#ffe84a', size: 18, pop: true, rise: 10, life: 1.6 }, 1.0, sub);
            if (ev.tickets) setTimeout(() => audio.sfx('ticket'), 450);
          }
          break;
        case 'stage':
          banner(70, `스테이지 ${ev.stage}`, { color: '#ffe6c0', size: 14, pop: true, rise: 8, life: 1.4 },
            0, ev.stage % 50 === 1 && rbLapLook(ev.stage) ? { text: `${rbLapLook(ev.stage).name} 땅에 들어섰다`, color: rbLapLook(ev.stage).tint } : null);
          audio.sfx('stage');
          break;
        case 'bossFail':
          banner(84, '시간 초과!', { color: '#ff5a5a', size: 18, pop: true, rise: 10, life: 2.2 }, 1.2, '무기를 강화하고 다시 도전하세요');
          setMsg('시간 초과! 무기를 강화하고 다시 도전하세요', 'c-bad');
          fx.shake(0.6);
          audio.sfx('bossFail');
          break;
        case 'retreat':
          banner(92, '후퇴…', { color: '#9ab0d0', size: 14, rise: 10, life: 1.2 });
          break;
        case 'demon':
          audio.sfx('ending');
          setMsg('마왕 격파! 51스테이지부터 끝없는 스테이지가 이어져요', 'c-cyan', `환생 탭에서 언제든 환생할 수 있어요 (환생석 +${REBIRTH_DEMON_BONUS + (ev.first ? REBIRTH_DEMON_FIRST : 0)} 보너스)`);
          break;
        case 'ending':
          audio.sfx('ending');
          clearTimeout(endTimer);
          endTimer = setTimeout(() => { endTimer = 0; showEnding(); }, 900);
          break;
        case 'gacha': {
          const fresh = new Set(ev.codex.filter((e) => e.type === 'codexNew').map((e) => e.id)); // first copy of each is NEW
          const results = ev.items.map((it) => ({ id: it.id, rarity: weaponById(it.id).rarity, isNew: fresh.delete(it.id) }));
          fx.gacha(results);
          gachaPending = false;
          gachaRun = { items: ev.items, first: ev.first, codex: ev.codex, autoEq: ev.autoEq };
          scheduleGachaSounds(results);
          break;
        }
        case 'enh':
          if (ev.result === 'success') { fx.success(ev.lv); audio.sfx('success', ev.lv); }
          else if (ev.result === 'down') { fx.down(ev.lv); audio.sfx('down'); }
          else if (ev.result === 'protected') { fx.protect(); audio.sfx('protect'); }
          else if (ev.result === 'destroy') {
            fx.shatter(ev.oldSprite); audio.sfx('destroy');
            if (ev.gained) fx.floatText(SWORD_POS.x, SWORD_POS.y + 112, `파편 +${ev.gained}`, { color: '#c08aff', size: 13, pop: true, rise: 10, life: 1.8, slot: 'swordSub', z: 1 });
          }
          break;
      }
    }
  }

  // ---- panels
  let lastTickets = state.tickets;
  function weaponIcon(box, spriteId, rar) {
    const img = box.querySelector('img');
    put(img, ':src', spriteId, () => { img.src = uiSpriteURL(spriteId); const k = ui_iconScale(spriteId, 60); img.style.width = uiSpriteSize(spriteId)[0] * k + 'px'; });
    css(box, '--rc', rar ? rar.color : '#2a2029');
    css(box, '--rg', rar ? rar.color : 'transparent');
    cls(box, 'r6', !!rar && rar.id === 'mythic');
  }
  function rarityName(el, item) {
    const R = item ? uiRarityOf(item.id) : null;
    put(el, ':col', R ? R.id : '', () => {
      el.classList.toggle('rainbow', !!R && R.id === 'mythic');
      el.style.color = R ? (R.id === 'mythic' ? '' : R.color) : 'var(--dim)';
    });
  }
  function rarityTag(el, item) {
    const R = item ? uiRarityOf(item.id) : null;
    text(el, R ? R.name : '맨손');
    css(el, '--rc', R ? R.color : '#6c5f62');
    cls(el, 'myth', !!R && R.id === 'mythic');
  }

  function update() {
    const s = state, busy = gachaBusy();
    const eq = equipped(s), w = eq ? weaponById(eq.id) : null;
    const eqPower = eq ? weaponPower(eq) : 0;
    text($('gold'), formatNum(s.gold));
    text($('shards'), formatNum(s.shards));
    text($('tickets'), formatNum(s.tickets));
    text($('playTime'), ui_time(s.playTime));
    if (s.tickets > lastTickets) { const b = $('ticketBox'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    lastTickets = s.tickets;

    // ---- enhance tab: the equipped weapon (or bare hands)
    weaponIcon($('eqIcon'), w ? w.spriteId : 'fist', eq ? uiRarityOf(eq.id) : null);
    html($('swordName'), eq ? ui_nameHtml(eq) : '<span class="nm">맨손</span>');
    rarityName($('swordName'), eq);
    rarityTag($('eqRarity'), eq);
    html($('eqTraits'), eq ? ui_traitChips(eq.id) : `<span class="trait" style="--tc:var(--dim)">${s.inv.length ? '보관함에서 무기를 장착하세요' : '무기를 뽑으면 강화할 수 있어요'}</span>`);
    show($('bareNote'), !eq);
    // nothing equipped: pick from the 보관함 if it has weapons (no auto-equip), else pull one
    text($('bareText'), s.inv.length ? '장착한 무기가 없어요 — 보관함에서 무기를 장착하세요' : '맨손이에요 — 뽑기권을 사서 무기를 뽑으세요');
    text($('goGacha'), s.inv.length ? '보관함 ▶' : '뽑기 ▶');
    text($('best'), '+' + s.bestLv);
    text($('atk'), formatNum(clickDamage(s)));
    const lv = eq ? eq.lv : 0, atMax = lv >= maxLvOf(s), none = !eq || atMax;
    const o = none ? { success: 0, down: 0, destroy: 0 } : effectiveOdds(s);
    text($('oddsSuccess'), none ? '-' : ui_pct(o.success));
    text($('oddsDown'), none ? '-' : ui_pct(o.down));
    text($('oddsDestroy'), none ? '-' : ui_pct(o.destroy));
    cls($('oddsDownBox'), 'zero', o.down <= 0);
    cls($('oddsDestroyBox'), 'zero', o.destroy <= 0);
    put($('barS'), ':w', o.success, (v) => { $('barS').style.width = v * 100 + '%'; });
    put($('barD'), ':w', o.down, (v) => { $('barD').style.width = v * 100 + '%'; });
    put($('barX'), ':w', o.destroy, (v) => { $('barX').style.width = v * 100 + '%'; });
    const sod = eq ? Math.floor(shardsOnDestroy(lv) * (1 + weaponTrait(eq.id, 'shard'))) : 0;
    text($('destroyHint'), !eq ? '' : atMax ? '최대 강화 달성' : o.destroy > 0 ? (sod ? `파괴 시 파편 +${sod}` : '파괴 주의') : lv < 3 ? '안전 구간 (+0~+2)' : '파괴 없음');
    html($('protectIcons'), `<span style="margin-right:4px">방지권</span>${ui_icon('shield', 18, s.protect ? '' : 'empty')}`
      + `<span class="pn${s.protect ? '' : ' zero'}">×${formatNum(s.protect)}</span>`);
    const up = $('useProtect');
    if (up.checked !== s.useProtect) up.checked = s.useProtect;
    text($('useProtectLbl'), `파괴 방지권 사용 (보유 ${s.protect}장)`);
    show($('protectWarn'), !s.useProtect && o.destroy > 0 && s.protect > 0);
    const cost = eq ? enhanceCost(lv) : 0, poor = !none && s.gold < cost;
    const eb = $('enhanceBtn');
    dis(eb, none || poor || s.cleared || gachaPending || fx.gachaActive());
    cls(eb, 'poor', poor);
    text(eb.querySelector('.lbl'), !eq ? '무기 없음' : atMax ? '최대 강화' : poor ? '골드 부족' : '강화하기');
    text($('cost'), none ? '-' : formatNum(cost));

    // ---- gacha tab
    const cap = invMax(s), free = cap - s.inv.length;
    put($('rateTable'), ':rates', (s.goldShop && s.goldShop.charm) || 0, () => { $('rateTable').innerHTML = rateTableHtml(gachaRates(s)); });
    const c1 = ticketCost(s, 1), c10 = ticketCost(s, 10);
    text($('ticketCount'), formatNum(s.tickets));
    text($('invFree'), `보관함 빈칸 ${free}`);
    text($('buy1Cost'), formatNum(c1));
    text($('buy10Cost'), formatNum(c10));
    text($('nextPrice'), formatNum(c1));
    dis($('buy1'), busy || s.gold < c1);
    dis($('buy10'), busy || s.gold < c10);
    dis($('pull1'), busy || s.tickets < 1 || free < 1);
    dis($('pull10'), busy || s.tickets < 10 || free < pullCount(10));
    text($('pull10').querySelector('small'), free < pullCount(10) ? `빈칸 부족 (${pullCount(10)}칸 필요)` : `(10장 → ${pullCount(10)}개)`);
    const onboard = !eq && s.stats.pulls === 0 && s.tickets > 0;
    show($('onboard'), onboard);
    cls($('pull1'), 'glow', !eq && !s.inv.length && s.tickets > 0); // with weapons in the 보관함: equip, not pull
    cls($('buy1'), 'glow', !eq && !s.inv.length && s.tickets === 0);
    const left = PITY - s.pity;
    text($('pityLeft'), `${left}회`);
    text($('pityShort'), `천장까지 ${left}회`);
    put($('pityBar'), ':w', s.pity, (v) => { $('pityBar').style.width = (v / PITY) * 100 + '%'; });
    drawNote('gachaMsg',
      onboard ? '' : free < 1 ? '보관함이 가득 찼어요 — 보관함에서 판매하세요'
        : free < pullCount(10) ? `보관함 빈칸 ${free}개 — 10연차는 ${pullCount(10)}칸이 필요해요` : '',
      'var(--ember)');

    // ---- inventory tab
    const sorted = uiSortInv(s.inv, sortMode);
    const sel = selected();
    text($('invCount'), `${s.inv.length}/${cap}`);
    cls($('invGrid'), 'scroll', cap > 25); // more than 5 rows: the grid scrolls inside its panel
    cls($('invCount'), 'full', free <= 0);
    if (tab === 'inv') {
      let cells = '';
      for (const it of sorted) {
        const ww = weaponById(it.id), R = uiRarityOf(it.id), mark = UI_TRAIT_MARK[ww.traits[0].type];
        const isEq = it.uid === s.equip, up = !isEq && weaponPower(it) > eqPower;
        cells += `<button class="cell r${uiRankOf(it.id)}${sel && sel.uid === it.uid ? ' sel' : ''}" data-uid="${it.uid}" style="--rc:${R.color}"`
          + ` title="${ui_esc(`${R.name} ${ww.name} +${it.lv}`)}"><img src="${uiSpriteURL(ww.spriteId)}" alt="" style="${ui_cellImgStyle(ww.spriteId)}">`
          + `<span class="tm" style="--tc:${mark[1]}">${mark[0]}${ww.traits.length > 1 ? '+' : ''}</span>`
          + (isEq ? '<span class="eq">장착</span>' : up ? '<span class="up" title="장착 무기보다 공격력이 높아요">▲</span>' : '')
          + (newUids.has(it.uid) ? '<span class="nw">NEW</span>' : '')
          + `<span class="lv">+${it.lv}</span></button>`;
      }
      for (let i = sorted.length; i < cap; i++) cells += '<div class="cell empty"></div>';
      html($('invGrid'), cells);
    }
    cls($('detEmpty'), 'show', !sel);
    $('detEmpty').style.display = sel ? 'none' : '';
    $('detBody').style.display = sel ? '' : 'none';
    if (sel) {
      const sw = weaponById(sel.id), isEq = sel.uid === s.equip;
      weaponIcon($('detIcon'), sw.spriteId, uiRarityOf(sel.id));
      html($('detName'), ui_nameHtml(sel));
      rarityName($('detName'), sel);
      rarityTag($('detRarity'), sel);
      text($('detAtk'), formatNum(weaponPower(sel) * (1 + s.perm.atk)));
      html($('detTraits'), ui_traitChips(sel.id));
      const eqB = $('equipBtn');
      dis(eqB, isEq);
      text(eqB, isEq ? '장착 중' : '장착');
      const sb = $('sellBtn'), armed = sellArm === sel.uid;
      dis(sb, isEq || busy);
      cls(sb, 'danger', armed);
      text(sb.querySelector('.t'), isEq ? '장착 중 판매 불가' : armed ? '정말 팔까요?' : '판매');
      $('sellIcon').style.display = isEq ? 'none' : '';
      $('sellPrice').style.display = isEq ? 'none' : '';
      text($('sellPrice'), formatNum(sellPrice(sw.rarity, sel.lv)));
    }
    const batch = uiBatchList(s), batchGold = batch.reduce((a, it) => a + sellPrice(weaponById(it.id).rarity, it.lv), 0);
    const bb = $('batchSell');
    dis(bb, busy || !batch.length);
    cls(bb, 'danger', batchArm && batch.length > 0);
    text(bb, !batch.length ? `일괄 판매할 무기 없음 (커먼·언커먼 +0~${UI_BATCH_MAX_LV})`
      : batchArm ? `정말 ${batch.length}개 팔까요? +${formatNum(batchGold)}G`
        : `커먼·언커먼 +0~${UI_BATCH_MAX_LV} 일괄 판매 (${batch.length}개 · ${formatNum(batchGold)}G)`);
    drawNote('invMsg', busy ? '뽑기 연출 중에는 판매할 수 없어요' : '', 'var(--dim)');

    // ---- 도감 tab
    if (tab === 'codex') {
      const m = uiCodexModel(s);
      text($('cxFound'), String(m.found));
      text($('cxTotal'), String(m.total));
      text($('cxAtk'), '+' + uiPct(m.atk));
      put($('cxBar'), ':w', m.found, (v) => { $('cxBar').style.width = (v / m.total) * 100 + '%'; });
      html($('cxSets'), m.groups.map((g) => `<span class="cxSet${g.complete ? ' done' : ''}${g.rarity.id === 'mythic' ? ' myth' : ''}" style="--rc:${g.rarity.color}"`
        + ` title="${ui_esc(`${g.rarity.name} ${g.found}/${g.total}`)}">${g.found}/${g.total}</span>`).join(''));
      html($('cxNote'), `새 무기 발견마다 공격력 +${uiPct(m.findAtk)} · 무기마다 +10/+20/+30 첫 달성 시 방지권 +1<br>`
        + `세트 완성 <b>${m.sets}/7</b>` + (m.next != null ? ` · 가장 가까운 세트까지 <b>${m.next}개</b>` : ' · 모든 세트 완성!'));
      let list = '';
      for (const g of m.groups) {
        const R = g.rarity, bonus = `공격력 +${uiPct(g.set.atk)} · 방지권 ${g.set.protect}`;
        list += `<div class="cxGrp" style="--rc:${R.color}"><div class="cxGh"><span>${ui_esc(R.name)}</span><span class="n">${g.found}/${g.total}</span>`
          + `<span class="bonus${g.complete ? ' done' : ''}">${g.complete ? '✓ 세트 ' + bonus : '세트: ' + bonus}</span></div><div class="cxGrid">`;
        for (const it of g.items) {
          const w = weaponById(it.id);
          const pips = it.pips.map((on, i) => `<i class="pip${on ? ' on' : ''}" title="+${(i + 1) * 10} 달성 보상${on ? ' 받음' : ''}"></i>`).join('');
          list += it.found
            ? `<div class="cx r${uiRankOf(it.id)}" data-cx="${it.id}" title="${ui_esc(`${R.name} ${it.name} · 최고 +${it.best}\n${uiTraitLines(it.id).map((l) => l.text).join('\n')}`)}">`
              + `<span class="ic"><img src="${uiSpriteURL(it.spriteId)}" alt="" style="${ui_cxImgStyle(it.spriteId)}"></span>`
              + `<span class="nm">${ui_esc(it.name)}</span><span class="tr">${w.traits.map((t) => ui_esc(uiTraitShort(t))).join(' · ')}</span>`
              + `<span class="lvRow"><span class="b">+${it.best}</span>${pips}</span>${newCodex.has(it.id) ? '<span class="nw">NEW</span>' : ''}</div>`
            : `<div class="cx off" data-cx="${it.id}" title="아직 발견하지 못한 ${ui_esc(R.name)} 무기">`
              + `<span class="ic"><img src="${uiSilhouetteURL(it.spriteId)}" alt="" style="${ui_cxImgStyle(it.spriteId)}"></span>`
              + `<span class="nm">???</span><span class="tr">미발견</span><span class="lvRow"><span class="b">—</span>${pips}</span></div>`;
        }
        list += '</div></div>';
      }
      html($('cxList'), list);
    }

    // ---- tab badges
    const bc = $('badge_codex');
    text(bc, newCodex.size ? '+' + newCodex.size : '');
    show(bc, newCodex.size > 0 && tab !== 'codex');
    cls(bc, 'new', true);
    const bg = $('badge_gacha');
    text(bg, s.tickets > 0 ? String(s.tickets) : '');
    show(bg, s.tickets > 0 && tab !== 'gacha');
    cls($('tab_gacha'), 'glow', tab !== 'gacha' && !eq && !s.inv.length && (s.tickets > 0 || s.gold >= c1));
    cls($('tab_inv'), 'glow', tab !== 'inv' && !eq && s.inv.length > 0);
    const strongerInInv = s.inv.some((it) => it.uid !== s.equip && weaponPower(it) > eqPower);
    const bi = $('badge_inv');
    const invBadge = tab === 'inv' ? '' : !eq && s.inv.length ? '장착' : newUids.size ? 'NEW' : free <= 0 ? '가득' : strongerInInv ? '▲' : '';
    text(bi, invBadge);
    show(bi, !!invBadge);
    cls(bi, 'warn', invBadge === '가득' || invBadge === '장착');
    cls(bi, 'new', invBadge === 'NEW' || invBadge === '▲');
    const shopReady = SHOP.some((it) => !(it.id === 'protect' ? s.protect >= it.max : s.shopLv[it.id] >= it.max) && s.shards >= it.cost(s.shopLv[it.id]))
      || GOLD_SHOP.some((it) => s.goldShop[it.id] < goldShopMaxLv(it.id) && s.gold >= goldShopCost(it.id, s.goldShop[it.id]));
    const bs = $('badge_shop');
    text(bs, '!');
    show(bs, shopReady && tab !== 'shop');
    cls(bs, 'new', true);

    // ---- hunt bar
    const boss = !!(s.monster && s.monster.isBoss);
    const ready = bossReady(s);
    text($('stageLabel'), `스테이지 ${s.stage}`);
    const lap = rbLapLook(s.stage);
    put($('stageLabel'), ':title', lap ? lap.name : '', (v) => { $('stageLabel').title = v ? `${v} 땅 (끝없는 스테이지)` : ''; });
    css($('stageLabel'), 'color', lap ? lap.tint : '');
    const rec = recommendedStage(s);
    // too strong: a normal monster here needs more than 10 clicks and a lower stage is recommended
    const tooHard = !boss && !s.cleared && rec < s.stage && hitsToKill(s, s.stage) > 10;
    const sub = s.cleared ? '정복 완료!' : boss ? `보스전 ${Math.max(0, s.monster.timer).toFixed(1)}초`
      : tooHard ? `너무 강해요 · 추천 ${rec}`
      : ready ? '보스 도전 가능!'
      : s.kills >= KILLS_PER_STAGE && !s.autoAdvance && s.stage >= s.maxStage ? '자동 진행 꺼짐 · 파밍 중'
      : `${s.kills}/${KILLS_PER_STAGE} 처치 · 최고 ${s.maxStage}`;
    text($('stageSub'), sub);
    cls($('stageSub'), 'boss', boss);
    cls($('stageSub'), 'warn', tooHard);
    cls($('stageSub'), 'ready', ready && !tooHard);
    dis($('stagePrev'), boss || s.cleared || s.stage <= 1);
    dis($('stageNext'), boss || s.cleared || s.stage >= (s.maxStage || 1));
    const rb = $('stageRec');
    dis(rb, boss || s.cleared || rec === s.stage);
    cls(rb, 'hint', tooHard);
    put(rb, ':title', rec, (v) => { rb.title = `추천 스테이지 ${v}로 이동 (몬스터를 5번 이하로 잡는 가장 높은 스테이지)`; });
    show($('retreatBtn'), boss && !s.cleared);
    const bb2 = $('bossBtn');
    show(bb2, !boss || s.cleared);
    dis(bb2, !ready);
    cls(bb2, 'ready', ready);
    const ab = $('advBtn');
    cls(ab, 'on', s.autoAdvance);
    html(ab, `자동 진행<b>${s.autoAdvance ? 'ON' : 'OFF'}</b>`);
    text($('clickDmg'), formatNum(clickDamage(s)));
    text($('autoDps'), s.autoLv ? formatNum(autoDps(s)) : '-');
    text($('autoLv'), 'Lv ' + s.autoLv);
    text($('autoRate'), s.autoLv ? `초당 ${autoRate(s.autoLv).toFixed(2)}회` : '꺼짐');
    const ac = autoCost(s.autoLv);
    text($('autoCost'), formatNum(ac) + 'G');
    text($('autoBtn').querySelector('.t'), s.autoLv ? '업그레이드' : '구매');
    dis($('autoBtn'), s.gold < ac || s.cleared);

    // ---- 환생모드: header row, 환생 tab
    if (isRebirth(s)) {
      const rb = s.rb, best = Math.max(rb.bestStage, s.maxStage), can = canRebirth(s), g = rebirthGain(s);
      text($('rbStones'), formatNum(rb.stones));
      text($('rbCount'), formatNum(rb.count));
      text($('rbBest'), String(best));
      text($('rbLife'), String(s.maxStage));
      text($('rbBest2'), String(best));
      text($('rbGain'), can ? '+' + formatNum(g.total) : '—');
      text($('rbStones2'), formatNum(rb.stones));
      const rbb = $('rebirthBtn');
      dis(rbb, !can || busy);
      cls(rbb, 'ready', can);
      text(rbb, can ? `환생하기 (환생석 +${formatNum(g.total)})` : `스테이지 ${REBIRTH_FROM}부터 환생`);
      html($('rbHint'), can
        ? `한 스테이지 더 가면 <b>+${formatNum(rebirthStonesAt(s.maxStage + 1) - g.base + (s.maxStage === REBIRTH_FROM ? REBIRTH_DEMON_BONUS + (rb.demonPaid ? 0 : REBIRTH_DEMON_FIRST) : 0))}</b> 더 · 깊이 갈수록 환생석이 크게 늘어요`
        : `이번 삶 최고 <b>${s.maxStage}</b> · 스테이지 ${REBIRTH_FROM}의 마왕 앞에 서면 환생할 수 있어요`);
      for (const item of REBIRTH_SHOP) {
        const e = rbShopEls[item.id], n = rb.shop[item.id], c = rbCost(item.id, n);
        text(e.lv, `Lv ${formatNum(n)}`);
        const maxed = rbShopMaxed(item.id, n); // 장인의 손 covering every level's down chance, 보관함 확장 at +80
        let k = n + 1; // the next level that changes the effect (축복 adds a ticket every 2 levels)
        while (rbEffect(item.id, k) === rbEffect(item.id, n) && k < n + 10) k++;
        html(e.eff, maxed ? `${ui_esc(rebirthShopLine(item.id, n, formatNum))} · <b>최대 효과</b>`
          : `${ui_esc(rebirthShopLine(item.id, n, formatNum))} → <b>${k > n + 1 ? `Lv ${k}: ` : ''}${ui_esc(rebirthShopLine(item.id, k, formatNum).replace(/^[^+0-9]*/, ''))}</b>`);
        text(e.cost, maxed ? '최대' : formatNum(c));
        dis(e.btn, maxed || rb.stones < c);
      }
      const rec = rbRankRecord(s, 'x');
      text($('rbRankMine'), `최고 스테이지 ${rec.best_stage} · 환생 ${rec.rebirths}회 · 도감 ${rec.codex}/42`);
      dis($('rbRankSubmit'), rbRankBusy || !rbRankIsBetter(rec, rb.rankStage, rb.rankRebirths));
      dis($('rbRankName'), rbRankBusy); dis($('rbRankPass'), rbRankBusy); dis($('rbRankRem'), rbRankBusy);
      if (!rbRankBusy && !$('rbRankMsg').textContent) rbRankMsg(rb.rankStage ? `등록한 기록: 스테이지 ${rb.rankStage} · 환생 ${rb.rankRebirths}회` : '닉네임과 비밀번호를 적고 언제든 기록을 올리세요');
      const shopBuy = REBIRTH_SHOP.some((it) => !rbShopMaxed(it.id, rb.shop[it.id]) && rb.stones >= rbCost(it.id, rb.shop[it.id]));
      const br = $('badge_rebirth');
      text(br, can ? '!' : shopBuy ? '+' : '');
      show(br, (can || shopBuy) && tab !== 'rebirth');
      cls(br, 'new', true);
    }

    // ---- shop: gold upgrades
    for (const item of GOLD_SHOP) {
      const e = goldShopEls[item.id];
      const n = s.goldShop[item.id], max = goldShopMaxLv(item.id), full = n >= max, c = goldShopCost(item.id, n);
      text(e.lv, max === Infinity ? `Lv ${n}` : `${n}/${max}`);
      text(e.eff, ui_goldShopLine(item.id, n, full));
      text(e.cost, full ? (item.id === 'charm' ? '최대' : 'MAX') : formatNum(c));
      dis(e.btn, full || s.gold < c);
    }
    // ---- shop: shard upgrades
    for (const item of SHOP) {
      const e = shopEls[item.id];
      const n = s.shopLv[item.id], full = item.id === 'protect' ? s.protect >= item.max : n >= item.max;
      const c = item.cost(n);
      text(e.lv, item.id === 'protect' ? `보유 ${s.protect}/${item.max}` : `${n}/${item.max}`);
      text(e.cost, full ? (item.id === 'protect' ? '가득' : 'MAX') : formatNum(c));
      dis(e.btn, full || s.shards < c);
    }
  }

  // ---- layout: integer pixel scale. Wide screens: everything visible without
  // scrolling. Below NARROW px: canvas stacked above the panels, page scrolls.
  const NARROW = 820;
  function layout() {
    const sideMin = 280, pad = 30;
    const hunt = $('hunt');
    const narrow = innerWidth < NARROW;
    document.body.classList.toggle('narrow', narrow);
    if (narrow) {
      renderer.resize(Math.max(1, innerWidth - 2 * 10), Math.max(270, innerHeight * 0.7));
      $('play').style.width = '';
      return;
    }
    const maxW = Math.max(480, innerWidth - sideMin - pad);
    const maxH = Math.max(270, innerHeight - hunt.offsetHeight - pad);
    renderer.resize(maxW, maxH);
    $('play').style.width = canvas.style.width;
    // side column as tall as the play column (tabs never change the layout)
    const zoom = parseFloat(getComputedStyle($('side')).zoom) || 1;
    $('side').style.height = Math.max(560, $('play').offsetHeight) / zoom + 'px';
  }
  addEventListener('resize', layout);
  layout();

  // ---- loop
  let running = false, raf = 0, last = null, drawn = false, wasBoss = false;
  function frame() {
    raf = 0;
    if (!running) return;
    const t = performance.now() / 1000;
    const dt = last == null ? 0 : t - last;
    last = t;
    if (!choosing) push(tick(state, dt, rng)); // nothing runs behind the mode-select screen
    if (!drawn) { renderer.draw(state, t); drawn = true; } // gives the renderer a time base before any fx
    const boss = !!(state.monster && state.monster.isBoss);
    if (boss && !wasBoss) {
      banner(70, '보스 등장!', { color: '#ff5a5a', size: 18, pop: true, rise: 6, life: 1.6 });
      fx.shake(0.8);
      audio.sfx('boss');
    }
    wasBoss = boss;
    flush();
    flushBanners(t);
    renderer.draw(state, t);
    if (gachaRun && !fx.gachaActive()) { const run = gachaRun; gachaRun = null; gachaDone(run); }
    update();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = null; raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { stop(); clearGachaSounds(); save(); }
    else start();
  });
  setInterval(save, 5000);
  addEventListener('beforeunload', save);
  addEventListener('pagehide', save);

  if (/test/.test(location.search)) window.__game = {
    get state() { return state; },
    set state(v) { state = v; },
    save,
    reset,
    setTab,
    showEnding,
    get mode() { return choosing ? null : modeOfState(); },
    get attackClicks() { return attackClicks; },
    switchMode,
    showModeSelect,
    // Test hook (smoke only): jump to stage n (reached), ready for its boss on a boss stage.
    jumpStage(n) {
      if (state.monster && state.monster.isBoss) return false;
      state.stage = n; state.maxStage = Math.max(state.maxStage, n); state.kills = n % 10 === 0 ? KILLS_PER_STAGE : 0; state.monster = null;
      if (isRebirth(state)) state.rb.bestStage = Math.max(state.rb.bestStage, n);
      update();
      return true;
    },
    // Test hook (smoke only): finish the current monster through the real kill logic (no DOM clicks).
    killMonster() {
      if (state.cleared) return null;
      if (!state.monster) spawnMonster(state);
      state.monster.hp = Math.min(state.monster.hp, 1e-9);
      const r = click(state, () => 0.99);
      push(r.events, 'click');
      return r.events.map((e) => e.type);
    },
    fx, // for the smoke test (banner and gacha checks)
    // Test hook (smoke test only): kill the current normal monster with a forced
    // 행운의 주머니 jackpot (through the real kill logic), so the fx can be checked.
    forceJackpot() {
      if (state.cleared || (state.monster && state.monster.isBoss)) return null;
      if (!state.monster) spawnMonster(state);
      const lv0 = state.goldShop.pouch;
      state.goldShop.pouch = Math.max(1, lv0);
      state.monster.hp = Math.min(state.monster.hp, 1e-9);
      const r = click(state, () => 0);
      state.goldShop.pouch = lv0;
      push(r.events, 'click');
      const k = r.events.find((e) => e.type === 'kill');
      return k ? { gold: k.gold, jackpot: k.jackpot } : null;
    },
    // Test hook (smoke test only): add these weapon ids as one free pull and play
    // the reveal, so legend/mythic openings can be checked without luck.
    forcePull(ids) {
      if (gachaBusy()) return null;
      const items = [], codex = [];
      for (const id of ids) {
        if (!weaponById(id) || state.inv.length >= invMax(state)) break;
        const it = { uid: state.nextUid++, id, lv: 0 };
        state.inv.push(it); items.push(it);
        codex.push(...codexRecord(state, id, 0));
      }
      if (!equipped(state) && items.length) autoEquipBest(state);
      startGacha(items, false, codex);
      return items.map((it) => it.uid);
    },
  };

  applyMode();
  setTab(!equipped(state) && !state.inv.length && (state.tickets > 0 || state.stats.pulls === 0) ? 'gacha' : 'enhance');
  update();
  if (choosing) showModeSelect(false);
  else if (state.cleared) showEnding();
  if (location.hash === '#ranking') rankOpen('speedrun'); // landing page: 게임에서 전체 랭킹 보기
  if (document.visibilityState !== 'hidden') start();
}

main_boot();
