// Screen wiring: DOM panels, input, the rAF loop, saving, sound and the ending.
import { MAX_LV, SWORDS, SHOP, KILLS_PER_STAGE, enhanceCost, autoCost, autoRate, swordAtk, shardsOnDestroy } from './balance.js';
import { formatNum } from './format.js';
import { newState, swordOf, tryEnhance, effectiveOdds, click, tick, buyAuto, buyShop, setStage, retreat, clickDamage, autoDps, recommendedStage, hitsToKill } from './logic.js';
import { SAVE_KEY, saveToStorage, loadFromStorage } from './save.js';
import { createRenderer, MONSTER_POS, SWORD_POS } from './render.js';
import { createAudio } from './audio.js';

// Name colours per sword tier (same as the canvas label).
const UI_TIER_COLORS = ['#b9b2a6', '#dfe5ec', '#cfe0ee', '#e8f6ff', '#ffb43c', '#9ee4f8', '#fff59a', '#ff7a4a', '#ffe9a8', 'rainbow'];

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
function ui_time(sec) {
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return [h, m, s % 60].map((v) => String(v).padStart(2, '0')).join(':');
}

function main_boot() {
  const $ = (id) => document.getElementById(id);
  const rng = Math.random;
  let state = loadFromStorage();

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
  function save() { const ok = saveToStorage(state); if (!ok) warnSave(); return ok; }
  if (!storageWorks()) warnSave();

  const canvas = $('view');
  const renderer = createRenderer(canvas);
  const fx = renderer.fx;
  const audio = createAudio();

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

  $('goldIcon').innerHTML = ui_icon('coin', 18);
  $('shardIcon').innerHTML = ui_icon('shard', 18);
  $('costIcon').innerHTML = ui_icon('coin', 14);
  $('endIcon').innerHTML = ui_icon('crown', 48);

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

  // ---- event queue: logic results are applied to fx inside the animation frame
  const queue = [];
  const push = (evs, src) => { for (const e of evs) queue.push(src ? Object.assign({ src }, e) : e); };

  let msgTimer = 0;
  function setMsg(s, c, hint) {
    const el = $('enhMsg');
    el.textContent = s; el.className = 'msg ' + c;
    if (hint) { const h = document.createElement('span'); h.className = 'hint'; h.textContent = hint; el.appendChild(h); }
    void el.offsetWidth; el.classList.add('pop');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { el.classList.remove('pop'); }, 400);
  }

  // ---- input
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.cleared) return;
    if (!renderer.monsterHitTest(e.clientX, e.clientY)) return;
    e.preventDefault();
    push(click(state, rng).events, 'click');
  });
  canvas.addEventListener('pointermove', (e) => {
    const hit = !state.cleared && renderer.monsterHitTest(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  $('enhanceBtn').addEventListener('click', () => {
    if (state.cleared) return;
    const oldLv = state.lv, oldSprite = swordOf(oldLv).spriteId, shards0 = state.shards;
    const r = tryEnhance(state, rng);
    if (r.result === 'max') { setMsg('이미 최대 강화입니다', 'c-dim'); return; }
    if (r.result === 'nogold') { setMsg('골드가 부족합니다', 'c-bad'); return; }
    const gained = state.shards - shards0;
    queue.push({ type: 'enh', result: r.result, lv: r.lv, oldLv, oldSprite, gained });
    if (r.result === 'success') setMsg(`강화 성공! +${oldLv} → +${r.lv}`, 'c-ok');
    else if (r.result === 'down') setMsg(`강화 실패… +${oldLv} → +${r.lv}`, 'c-down');
    else if (r.result === 'protected') setMsg(`방지권이 +${oldLv} 검을 지켰다! (남은 ${state.protect}장)`, 'c-cyan');
    else setMsg(`+${oldLv} 검이 파괴되었다…` + (gained ? ` 파편 +${gained}` : ''), 'c-bad', '◀ 추천 스테이지에서 다시 키우세요');
    update();
  });

  // holding Enter/Space on a focused button must not auto-repeat enhance attempts
  document.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });

  $('autoBtn').addEventListener('click', () => { if (buyAuto(state)) { audio.sfx('buy'); update(); } });
  $('stagePrev').addEventListener('click', () => { if (setStage(state, state.stage - 1)) update(); });
  $('stageNext').addEventListener('click', () => { if (setStage(state, state.stage + 1)) update(); });
  $('stageRec').addEventListener('click', () => { if (setStage(state, recommendedStage(state))) update(); });
  $('retreatBtn').addEventListener('click', () => { if (retreat(state)) { queue.push({ type: 'retreat' }); update(); } });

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
    $('ending').classList.add('show');
  }
  const hideEnding = () => $('ending').classList.remove('show');
  $('restartBtn').addEventListener('click', () => reset());
  $('endClose').addEventListener('click', hideEnding);

  function reset() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* storage may be unavailable */ }
    state = newState();
    queue.length = 0;
    banners.length = 0;
    clearTimeout(endTimer); endTimer = 0;
    wasBoss = false;
    hideEnding();
    save();
    setMsg('새로운 녹슨 검으로 다시 시작!', 'c-dim');
    update();
  }

  // ---- canvas banners: one at a time; a held banner (보스 격파!, 시간 초과!)
  // stays up for `hold` seconds before the next one replaces it.
  const banners = [];
  let bannerHold = 0, endTimer = 0;
  const banner = (y, str, opts, hold = 0, sub = null) => banners.push({ y, str, opts, hold, sub });
  function flushBanners(t) {
    while (banners.length && t >= bannerHold) {
      const b = banners.shift();
      fx.floatText(MONSTER_POS.x, b.y, b.str, Object.assign({ slot: 'banner', z: 3 }, b.opts));
      if (b.sub) fx.floatText(MONSTER_POS.x, b.y + 18, b.sub, { color: '#ffd0b0', size: 11, rise: 10, life: b.opts.life, slot: 'bannerSub', z: 3 });
      bannerHold = t + b.hold;
    }
  }

  // ---- fx mapping (called only from inside the frame)
  function flush() {
    for (const ev of queue.splice(0)) {
      switch (ev.type) {
        case 'hit':
          fx.damage(ev.dmg, ev.crit); fx.hitMonster();
          audio.sfx('hit', ev.crit, ev.src !== 'click');
          break;
        case 'kill':
          fx.kill(ev.isBoss, ev.gold);
          audio.sfx('kill', ev.isBoss);
          if (ev.isBoss) banner(92, '보스 격파!', { color: '#ffe84a', size: 18, pop: true, rise: 10, life: 1.6 }, 1.0);
          break;
        case 'stage':
          banner(70, `스테이지 ${ev.stage}`, { color: '#ffe6c0', size: 14, pop: true, rise: 8, life: 1.4 });
          audio.sfx('stage');
          break;
        case 'bossFail':
          banner(84, '시간 초과!', { color: '#ff5a5a', size: 18, pop: true, rise: 10, life: 2.2 }, 1.2, '검을 강화하고 다시 도전하세요');
          setMsg('시간 초과! 검을 강화하고 다시 도전하세요', 'c-bad');
          fx.shake(0.6);
          audio.sfx('bossFail');
          break;
        case 'retreat':
          banner(92, '후퇴…', { color: '#9ab0d0', size: 14, rise: 10, life: 1.2 });
          break;
        case 'ending':
          audio.sfx('ending');
          clearTimeout(endTimer);
          endTimer = setTimeout(() => { endTimer = 0; showEnding(); }, 900);
          break;
        case 'enh':
          if (ev.result === 'success') { fx.success(ev.lv); audio.sfx('success', ev.lv); }
          else if (ev.result === 'down') { fx.down(ev.lv); audio.sfx('down'); }
          else if (ev.result === 'protected') { fx.protect(); audio.sfx('protect'); }
          else if (ev.result === 'destroy') {
            fx.shatter(ev.oldSprite); audio.sfx('destroy');
            if (ev.gained) fx.floatText(SWORD_POS.x, SWORD_POS.y + 34, `파편 +${ev.gained}`, { color: '#c08aff', size: 13, pop: true, rise: 14, life: 1.8, slot: 'swordSub', z: 1 });
          }
          break;
      }
    }
  }

  // ---- panels
  function update(t) {
    const s = state;
    text($('gold'), formatNum(s.gold));
    text($('shards'), formatNum(s.shards));
    text($('playTime'), ui_time(s.playTime));

    // enhance
    const sw = swordOf(s.lv), tier = Math.max(0, SWORDS.indexOf(sw)), col = UI_TIER_COLORS[tier];
    const nameEl = $('swordName');
    html(nameEl, `<span class="plus">+${s.lv}</span><span class="nm">${sw.name}</span>`);
    put(nameEl, ':col', col, () => { nameEl.classList.toggle('rainbow', col === 'rainbow'); nameEl.style.color = col === 'rainbow' ? '' : col; });
    text($('best'), '+' + s.bestLv);
    text($('atk'), formatNum(swordAtk(s.lv) * (1 + s.perm.atk)));
    const atMax = s.lv >= MAX_LV;
    const o = atMax ? { success: 0, down: 0, destroy: 0 } : effectiveOdds(s);
    text($('oddsSuccess'), atMax ? '-' : ui_pct(o.success));
    text($('oddsDown'), atMax ? '-' : ui_pct(o.down));
    text($('oddsDestroy'), atMax ? '-' : ui_pct(o.destroy));
    cls($('oddsDownBox'), 'zero', o.down <= 0);
    cls($('oddsDestroyBox'), 'zero', o.destroy <= 0);
    put($('barS'), ':w', o.success, (v) => { $('barS').style.width = v * 100 + '%'; });
    put($('barD'), ':w', o.down, (v) => { $('barD').style.width = v * 100 + '%'; });
    put($('barX'), ':w', o.destroy, (v) => { $('barX').style.width = v * 100 + '%'; });
    const sod = shardsOnDestroy(s.lv);
    text($('destroyHint'), atMax ? '전설의 경지' : o.destroy > 0 ? (sod ? `파괴 시 파편 +${sod}` : '') : s.lv < 3 ? '안전 구간 (+0~+2)' : '파괴 없음');
    let icons = '';
    for (let i = 0; i < 3; i++) icons += ui_icon('shield', 16, i < s.protect ? '' : 'empty');
    html($('protectIcons'), icons + `<span class="num">&nbsp;${s.protect}장</span>`);
    const cost = enhanceCost(s.lv), poor = !atMax && s.gold < cost;
    const eb = $('enhanceBtn');
    dis(eb, atMax || poor || s.cleared);
    cls(eb, 'poor', poor);
    text(eb.querySelector('.lbl'), atMax ? '최대 강화' : poor ? '골드 부족' : '강화하기');
    text($('cost'), atMax ? '-' : formatNum(cost));

    // hunt bar
    const boss = !!(s.monster && s.monster.isBoss);
    text($('stageLabel'), `스테이지 ${s.stage}`);
    const rec = recommendedStage(s);
    // too strong: a normal monster here needs more than 10 clicks and a lower stage is recommended
    const tooHard = !boss && !s.cleared && rec < s.stage && hitsToKill(s, s.stage) > 10;
    const sub = s.cleared ? '정복 완료!' : boss ? `보스전 ${Math.max(0, s.monster.timer).toFixed(1)}초`
      : tooHard ? `너무 강해요 · 추천 ${rec}`
      : s.stage % 10 === 0 && s.kills >= KILLS_PER_STAGE ? '보스 등장 대기' : `${s.kills}/${KILLS_PER_STAGE} 처치 · 최고 ${s.maxStage}`;
    text($('stageSub'), sub);
    cls($('stageSub'), 'boss', boss);
    cls($('stageSub'), 'warn', tooHard);
    dis($('stagePrev'), boss || s.cleared || s.stage <= 1);
    dis($('stageNext'), boss || s.cleared || s.stage >= (s.maxStage || 1));
    const rb = $('stageRec');
    dis(rb, boss || s.cleared || rec === s.stage);
    cls(rb, 'hint', tooHard);
    put(rb, ':title', rec, (v) => { rb.title = `추천 스테이지 ${v}로 이동 (몬스터를 5번 이하로 잡는 가장 높은 스테이지)`; });
    cls($('retreatBtn'), 'show', boss && !s.cleared);
    text($('clickDmg'), formatNum(clickDamage(s)));
    text($('autoDps'), s.autoLv ? formatNum(autoDps(s)) : '-');
    text($('autoLv'), 'Lv ' + s.autoLv);
    text($('autoRate'), s.autoLv ? `초당 ${autoRate(s.autoLv).toFixed(2)}회` : '꺼짐');
    const ac = autoCost(s.autoLv);
    text($('autoCost'), formatNum(ac) + 'G');
    text($('autoBtn').querySelector('.t'), s.autoLv ? '강화' : '구매');
    dis($('autoBtn'), s.gold < ac || s.cleared);

    // shop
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
    push(tick(state, dt, rng));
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
    update(t);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = null; raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { stop(); save(); }
    else start();
  });
  setInterval(save, 5000);
  addEventListener('beforeunload', save);
  addEventListener('pagehide', save);

  window.__game = {
    get state() { return state; },
    set state(v) { state = v; },
    save,
    reset,
    fx, // for the smoke test (banner checks)
  };

  update();
  if (state.cleared) showEnding();
  if (document.visibilityState !== 'hidden') start();
}

main_boot();
