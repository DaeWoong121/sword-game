// Throwaway art preview (python3 dev/shot.py):
//   ?view=sprites  sprite sheet          ?view=scene   renderer states
//   ?view=weapons  all weapons + aura    ?view=gacha   gacha opening frames
//   ?view=codex    all 42 weapons, two columns (landing page image assets/weapons.png)
//   ?view=new      the 14 content2 weapons at 4x
import { SPRITES, MONSTERS } from '../src/sprites.js';
import { WEAPONS, RARITIES, TRAIT_LABELS } from '../src/balance.js';
import { createRenderer } from '../src/render.js';
import { newState, spawnMonster } from '../src/logic.js';

const root = document.getElementById('root');
const view = new URLSearchParams(location.search).get('view') || 'sprites';

// sub[i] = [text or [lines], colour] under each label
function sheet(ids, labels, k, sub, minCell) {
  const pad = 10, cell = Math.max(minCell || 0, Math.max(...ids.map((id) => Math.max(SPRITES[id].w, SPRITES[id].h))) * k + pad * 2);
  const lines = sub ? Math.max(...sub.map((q) => [].concat(q[0]).length)) : 0;
  const c = document.createElement('canvas');
  c.width = cell * ids.length; c.height = cell + 18 + lines * 16;
  const x = c.getContext('2d');
  x.fillStyle = '#1e1822'; x.fillRect(0, 0, c.width, c.height);
  ids.forEach((id, i) => {
    const s = SPRITES[id], ox = i * cell + (cell - s.w * k) / 2, oy = (cell - s.h * k) / 2;
    s.rows.forEach((r, y) => { for (let xx = 0; xx < s.w; xx++) if (r[xx] !== '.') { x.fillStyle = s.pal[r[xx]]; x.fillRect(ox + xx * k, oy + y * k, k, k); } });
    x.fillStyle = '#ccc'; x.font = '12px monospace'; x.textAlign = 'center';
    x.fillText(labels[i], i * cell + cell / 2, cell + 12);
    if (sub) { x.fillStyle = sub[i][1]; [].concat(sub[i][0]).forEach((ln, j) => x.fillText(ln, i * cell + cell / 2, cell + 28 + j * 16)); }
  });
  root.appendChild(c);
}

function v2State(weaponId, lv, stage) {
  const st = newState();
  if (weaponId) { st.inv = [{ uid: 1, id: weaponId, lv }]; st.equip = 1; }
  st.stage = stage; st.maxStage = stage; spawnMonster(st);
  st.monster.hp = st.monster.maxHp * 0.6;
  return st;
}
// Run a renderer for `sec` seconds of 60 fps frames.
function run(r, st, t, sec) { for (let i = 0; i < sec * 60; i++) { r.draw(st, t); t += 1 / 60; } return t; }
function label(text, color) {
  const d = document.createElement('div'); d.textContent = text; d.style.color = color || '#ccc'; d.style.margin = '6px 0 0'; root.appendChild(d);
}

if (view === 'sprites') {
  const sw = WEAPONS.filter((w) => w.spriteId.startsWith('sword'));
  sheet(sw.slice(0, 5).map((s) => s.spriteId), sw.slice(0, 5).map((s) => s.name), 4);
  sheet(sw.slice(5).map((s) => s.spriteId), sw.slice(5).map((s) => s.name), 4);
  sheet(MONSTERS.map((m) => m.mob.id), MONSTERS.map((m) => m.mob.name), 4);
  sheet(MONSTERS.slice(0, 3).map((m) => m.boss.id), MONSTERS.slice(0, 3).map((m) => m.boss.name), 3);
  sheet(MONSTERS.slice(3).map((m) => m.boss.id), MONSTERS.slice(3).map((m) => m.boss.name), 3);
  sheet(['anvil', 'furnace', 'tile_wall', 'tile_floor'], ['anvil', 'furnace', 'wall', 'floor'], 3);
} else if (view === 'weapons') {
  // every weapon, one row per rarity
  for (const r of RARITIES) {
    const ws = WEAPONS.filter((w) => w.rarity === r.id);
    label(`${r.name} (${r.id})`, r.color);
    sheet(ws.map((w) => w.spriteId), ws.map((w) => w.name), 3, ws.map((w) => [w.traits.map((q) => TRAIT_LABELS[q.type](q.value)), r.color]), 57 * 3 + 40);
  }
  label('맨손 · 상자', '#ccc');
  sheet(['fist', 'chest', 'chest_open'], ['맨손', '상자', '상자 열림'], 3);
  // aura steps on the forge (cropped)
  const crop = { x: 40, y: 0, w: 196, h: 206 }, K = 2;
  for (const wid of ['crusher_greatsword', 'midas_blade', 'titan_maul', 'genesis_blade', 'chrono_needle']) {
    const w = WEAPONS.find((q) => q.id === wid), R = RARITIES.find((q) => q.id === w.rarity);
    label(`강화 오라: ${w.name} (${R.name})`, R.color);
    const out = document.createElement('canvas'); out.width = crop.w * K * 7; out.height = crop.h * K;
    const ox = out.getContext('2d'); ox.imageSmoothingEnabled = false;
    [0, 5, 10, 15, 20, 25, 30].forEach((lv, i) => {
      const cv = document.createElement('canvas'), r = createRenderer(cv); r.resize(960, 540);
      const st = v2State(wid, lv, 12);
      run(r, st, 10, 1.6 + i * 0.13);
      ox.drawImage(cv, crop.x * K, crop.y * K, crop.w * K, crop.h * K, i * crop.w * K, 0, crop.w * K, crop.h * K);
    });
    root.appendChild(out);
  }
} else if (view === 'new') {
  const ws = WEAPONS.slice(28);
  for (const part of [ws.slice(0, 7), ws.slice(7)]) {
    sheet(part.map((w) => w.spriteId), part.map((w) => w.name), 4, part.map((w) => [RARITIES.find((r) => r.id === w.rarity).name, RARITIES.find((r) => r.id === w.rarity).color]), 57 * 4 + 20);
  }
} else if (view === 'codex') {
  // landing page image: rarities in two columns (커먼..에픽 | 유니크..미스틱), 6 weapons each, 2x
  const k = 2, cw = 57 * k + 34, ch = 57 * k + 52, head = 22, gap = 18, colW = cw * 6 + 16;
  const c = document.createElement('canvas'); c.width = colW * 2 + 24; c.height = 4 * (ch + head + gap);
  const x = c.getContext('2d');
  x.fillStyle = '#0c0a10'; x.fillRect(0, 0, c.width, c.height);
  RARITIES.forEach((r, ri) => {
    const col = ri < 4 ? 0 : 1, row = ri < 4 ? ri : ri - 4, X0 = col * (colW + 24), Y0 = row * (ch + head + gap);
    x.fillStyle = r.color; x.font = 'bold 13px monospace'; x.textAlign = 'left';
    x.fillText(`${r.name} (${r.id}) · 6종`, X0 + 4, Y0 + 15);
    x.fillStyle = '#1e1822'; x.fillRect(X0, Y0 + head, colW, ch);
    WEAPONS.filter((w) => w.rarity === r.id).forEach((w, i) => {
      const s = SPRITES[w.spriteId], ox = X0 + 8 + i * cw + (cw - s.w * k) / 2, oy = Y0 + head + 6 + (57 * k - s.h * k) / 2;
      s.rows.forEach((row2, yy) => { for (let xx = 0; xx < s.w; xx++) if (row2[xx] !== '.') { x.fillStyle = s.pal[row2[xx]]; x.fillRect(ox + xx * k, oy + yy * k, k, k); } });
      x.textAlign = 'center'; x.font = '12px monospace'; x.fillStyle = '#ddd';
      x.fillText(w.name, X0 + 8 + i * cw + cw / 2, Y0 + head + 57 * k + 20);
      x.fillStyle = r.color; x.font = '10px monospace';
      w.traits.forEach((t, j) => x.fillText(TRAIT_LABELS[t.type](t.value), X0 + 8 + i * cw + cw / 2, Y0 + head + 57 * k + 34 + j * 12));
    });
  });
  root.appendChild(c);
} else if (view === 'gacha') {
  const pick = (ids) => ids.map((id) => ({ id, rarity: WEAPONS.find((w) => w.id === id).rarity }));
  const eleven = pick(['wood_club', 'iron_sword', 'old_dagger', 'shadow_fang', 'rusty_sword', 'hunter_axe',
    'frost_sword', 'steel_sword', 'void_reaper', 'old_dagger', 'crystal_scythe']);
  const frames = [
    ['1회 · 미스틱: 상자 흔들림 (0.55s)', pick(['starfall_blade']), 0.55],
    ['1회 · 미스틱: 0.7s 무지개 정지 (1.0s)', pick(['starfall_blade']), 1.0],
    ['1회 · 미스틱: 무지개 폭발 (1.45s)', pick(['starfall_blade']), 1.45],
    ['1회 · 미스틱: 결과 (2.6s)', pick(['starfall_blade']), 2.6],
    ['1회 · 레전드: 0.4s 정지 (0.95s)', pick(['midas_blade']), 0.95],
    ['1회 · 레전드: 금빛 폭발 (1.25s)', pick(['midas_blade']), 1.25],
    ['1회 · 레전드: 결과 (2.0s)', pick(['midas_blade']), 2.0],
    ['1회 · 유니크: 빛기둥 (1.0s)', pick(['crystal_scythe']), 1.0],
    ['11연차: 카드 펼침 (1.0s)', eleven, 1.0],
    ['11연차: 레전드 정지 (1.6s)', eleven, 1.6],
    ['11연차: 미스틱 정지 (2.8s)', eleven, 2.8],
    ['11연차: 미스틱 폭발 (3.3s)', eleven, 3.3],
    ['11연차: 결과 (4.3s)', eleven, 4.3],
    ['11연차: skip → 즉시 결과', eleven, -1],
  ];
  const row = document.createElement('div'); row.className = 'row'; root.appendChild(row);
  for (const [name, res, sec] of frames) {
    const box = document.createElement('div'); row.appendChild(box);
    const lab = document.createElement('div'); lab.textContent = name; box.appendChild(lab);
    const cv = document.createElement('canvas'); box.appendChild(cv);
    const r = createRenderer(cv); r.resize(960, 540);
    const st = v2State('steel_sword', 7, 8);
    let t = run(r, st, 10, 0.5);
    r.fx.gacha(res, { skip: sec < 0 });
    t = run(r, st, t, sec < 0 ? 0.3 : sec);
  }
} else {
  const scenes = [
    { w: null, lv: 0, stage: 3, fx: (r) => { r.fx.damage(12345, false); } },
    { w: 'hunter_axe', lv: 12, stage: 17, fx: (r) => { r.fx.damage(98765432, true); } },
    { w: 'frost_sword', lv: 16, stage: 30, boss: true, timer: 4.2, fx: (r) => r.fx.success(16) },
    { w: 'dragon_slayer', lv: 18, stage: 38, fx: (r) => r.fx.shatter('sword7'), after: 0.25 },
    { w: 'golddragon_fang', lv: 0, stage: 44, fx: (r) => { r.fx.hitMonster(); r.fx.damage(5.5e10, false); } },
    { w: 'void_reaper', lv: 20, stage: 50, boss: true, timer: 21.5, fx: (r) => r.fx.success(20), after: 0.3 },
  ];
  const row = document.createElement('div'); row.className = 'row'; root.appendChild(row);
  for (const sc of scenes) {
    const cv = document.createElement('canvas'); row.appendChild(cv);
    const r = createRenderer(cv); r.resize(960, 540);
    const st = newState();
    if (sc.w) { st.inv = [{ uid: 1, id: sc.w, lv: sc.lv }]; st.equip = 1; }
    st.stage = sc.stage; st.kills = 4; spawnMonster(st, !!sc.boss);
    if (sc.boss) st.monster.timer = sc.timer;
    st.monster.hp = st.monster.maxHp * 0.62;
    let t = run(r, st, 10, 1.5);
    if (sc.fx) sc.fx(r);
    t = run(r, st, t, sc.after || 0.06);
  }
}
window.__done = true;
