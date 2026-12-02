// Throwaway art preview (python3 dev/shot.py):
//   ?view=sprites  sprite sheet          ?view=scene   renderer states
//   ?view=weapons  all weapons + aura    ?view=gacha   gacha opening frames
import { SPRITES, MONSTERS } from '../src/sprites.js';
import { WEAPONS, RARITIES } from '../src/balance.js';
import { createRenderer } from '../src/render.js';
import { newState, spawnMonster } from '../src/logic.js';

const root = document.getElementById('root');
const view = new URLSearchParams(location.search).get('view') || 'sprites';

function sheet(ids, labels, k, sub) {
  const pad = 10, cell = Math.max(...ids.map((id) => Math.max(SPRITES[id].w, SPRITES[id].h))) * k + pad * 2;
  const c = document.createElement('canvas');
  c.width = cell * ids.length; c.height = cell + (sub ? 34 : 18);
  const x = c.getContext('2d');
  x.fillStyle = '#1e1822'; x.fillRect(0, 0, c.width, c.height);
  ids.forEach((id, i) => {
    const s = SPRITES[id], ox = i * cell + (cell - s.w * k) / 2, oy = (cell - s.h * k) / 2;
    s.rows.forEach((r, y) => { for (let xx = 0; xx < s.w; xx++) if (r[xx] !== '.') { x.fillStyle = s.pal[r[xx]]; x.fillRect(ox + xx * k, oy + y * k, k, k); } });
    x.fillStyle = '#ccc'; x.font = '12px monospace'; x.textAlign = 'center';
    x.fillText(labels[i], i * cell + cell / 2, cell + 12);
    if (sub) { x.fillStyle = sub[i][1]; x.fillText(sub[i][0], i * cell + cell / 2, cell + 28); }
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
    sheet(ws.map((w) => w.spriteId), ws.map((w) => w.name), 3, ws.map((w) => [w.effect ? `${w.effect.type} +${w.effect.value}` : w.spriteId, r.color]));
  }
  label('맨손 · 상자', '#ccc');
  sheet(['fist', 'chest', 'chest_open'], ['맨손', '상자', '상자 열림'], 3);
  // aura steps on the forge (cropped)
  const crop = { x: 40, y: 0, w: 196, h: 206 }, K = 2;
  for (const wid of ['wood_club', 'silver_sword', 'gold_hammer', 'dawn_holy', 'fortune_staff']) {
    const w = WEAPONS.find((q) => q.id === wid), R = RARITIES.find((q) => q.id === w.rarity);
    label(`강화 오라: ${w.name} (${R.name})`, R.color);
    const out = document.createElement('canvas'); out.width = crop.w * K * 5; out.height = crop.h * K;
    const ox = out.getContext('2d'); ox.imageSmoothingEnabled = false;
    [0, 5, 10, 15, 20].forEach((lv, i) => {
      const cv = document.createElement('canvas'), r = createRenderer(cv); r.resize(960, 540);
      const st = v2State(wid, lv, 12);
      run(r, st, 10, 1.6 + i * 0.13);
      ox.drawImage(cv, crop.x * K, crop.y * K, crop.w * K, crop.h * K, i * crop.w * K, 0, crop.w * K, crop.h * K);
    });
    root.appendChild(out);
  }
} else if (view === 'gacha') {
  const pick = (ids) => ids.map((id) => ({ id, rarity: WEAPONS.find((w) => w.id === id).rarity }));
  const eleven = pick(['wood_club', 'iron_sword', 'old_dagger', 'silver_sword', 'rusty_sword', 'hunter_axe',
    'frost_sword', 'steel_sword', 'dawn_holy', 'old_dagger', 'knight_spear']);
  const frames = [
    ['1회 · 전설: 상자 흔들림 0.6s', pick(['fortune_staff']), 0.6],
    ['1회 · 전설: 0.4s 정지 (0.95s)', pick(['fortune_staff']), 0.95],
    ['1회 · 전설: 금빛 폭발 (1.2s)', pick(['fortune_staff']), 1.22],
    ['1회 · 전설: 결과 (2.0s)', pick(['fortune_staff']), 2.0],
    ['1회 · 영웅: 빛기둥 (1.0s)', pick(['gold_hammer']), 1.0],
    ['1회 · 일반: 결과 (1.6s)', pick(['wood_club']), 1.6],
    ['11연차: 카드 펼침 (1.0s)', eleven, 1.0],
    ['11연차: 영웅 공개 (1.85s)', eleven, 1.85],
    ['11연차: 전설 정지 (2.2s)', eleven, 2.2],
    ['11연차: 전설 폭발 (2.7s)', eleven, 2.7],
    ['11연차: 결과 (3.9s)', eleven, 3.9],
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
    { w: 'gold_hammer', lv: 20, stage: 44, fx: (r) => { r.fx.hitMonster(); r.fx.damage(5.5e10, false); } },
    { w: 'dawn_holy', lv: 23, stage: 50, boss: true, timer: 21.5, fx: (r) => r.fx.damage(3.2e13, true) },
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
