// Throwaway art preview: ?view=sprites (sheet) or ?view=scene (renderer states).
import { SPRITES, MONSTERS } from '../src/sprites.js';
import { SWORDS } from '../src/balance.js';
import { createRenderer } from '../src/render.js';
import { newState, spawnMonster } from '../src/logic.js';

const root = document.getElementById('root');
const view = new URLSearchParams(location.search).get('view') || 'sprites';

function sheet(ids, labels, k) {
  const pad = 10, cell = Math.max(...ids.map((id) => Math.max(SPRITES[id].w, SPRITES[id].h))) * k + pad * 2;
  const c = document.createElement('canvas');
  c.width = cell * ids.length; c.height = cell + 18;
  const x = c.getContext('2d');
  x.fillStyle = '#1e1822'; x.fillRect(0, 0, c.width, c.height);
  ids.forEach((id, i) => {
    const s = SPRITES[id], ox = i * cell + (cell - s.w * k) / 2, oy = (cell - s.h * k) / 2;
    s.rows.forEach((r, y) => { for (let xx = 0; xx < s.w; xx++) if (r[xx] !== '.') { x.fillStyle = s.pal[r[xx]]; x.fillRect(ox + xx * k, oy + y * k, k, k); } });
    x.fillStyle = '#ccc'; x.font = '12px monospace'; x.textAlign = 'center';
    x.fillText(labels[i], i * cell + cell / 2, cell + 12);
  });
  root.appendChild(c);
}

if (view === 'sprites') {
  sheet(SWORDS.slice(0, 5).map((s) => s.spriteId), SWORDS.slice(0, 5).map((s) => s.name), 4);
  sheet(SWORDS.slice(5).map((s) => s.spriteId), SWORDS.slice(5).map((s) => s.name), 4);
  sheet(MONSTERS.map((m) => m.mob.id), MONSTERS.map((m) => m.mob.name), 4);
  sheet(MONSTERS.slice(0, 3).map((m) => m.boss.id), MONSTERS.slice(0, 3).map((m) => m.boss.name), 3);
  sheet(MONSTERS.slice(3).map((m) => m.boss.id), MONSTERS.slice(3).map((m) => m.boss.name), 3);
  sheet(['anvil', 'furnace', 'tile_wall', 'tile_floor'], ['anvil', 'furnace', 'wall', 'floor'], 3);
} else {
  const scenes = [
    { lv: 0, stage: 3, kills: 4, fx: (r) => { r.fx.damage(12345, false); } },
    { lv: 12, stage: 17, kills: 7, fx: (r) => { r.fx.damage(98765432, true); } },
    { lv: 16, stage: 30, kills: 10, boss: true, timer: 4.2, fx: (r) => r.fx.success(16) },
    { lv: 18, stage: 38, kills: 2, fx: (r) => r.fx.shatter('sword7'), after: 0.25 },
    { lv: 20, stage: 44, kills: 9, fx: (r) => { r.fx.hitMonster(); r.fx.damage(5.5e10, false); } },
    { lv: 23, stage: 50, kills: 10, boss: true, timer: 21.5, fx: (r) => r.fx.damage(3.2e13, true) },
  ];
  const row = document.createElement('div'); row.className = 'row'; root.appendChild(row);
  for (const sc of scenes) {
    const cv = document.createElement('canvas'); row.appendChild(cv);
    const r = createRenderer(cv); r.resize(960, 540);
    const st = newState(); st.lv = sc.lv; st.stage = sc.stage; st.kills = sc.kills; spawnMonster(st);
    if (sc.boss) st.monster.timer = sc.timer;
    st.monster.hp = st.monster.maxHp * 0.62;
    let t = 10;
    for (let i = 0; i < 90; i++) { r.draw(st, t); t += 1 / 60; }
    if (sc.fx) sc.fx(r);
    const after = sc.after || 0.06;
    for (let i = 0; i < after * 60; i++) { r.draw(st, t); t += 1 / 60; }
    st.monster.hp = st.monster.maxHp * 0.5;
    r.draw(st, t);
  }
}
window.__done = true;
