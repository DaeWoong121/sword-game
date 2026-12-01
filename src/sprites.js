// Pixel-art sprites. Every sprite is {w, h, rows: string[], pal: {[ch]: css}}
// with '.' = transparent. They are painted once at load time by small pure
// helpers (no DOM), then frozen into row strings. All helper names are
// prefixed spr_ because the build concatenates every src module.

const SPR_OUTLINE = '#141018';

function spr_grid(w, h) {
  return { w, h, px: Array.from({ length: h }, () => Array(w).fill('.')) };
}
function spr_set(g, x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && y >= 0 && x < g.w && y < g.h && c) g.px[y][x] = c;
}
function spr_get(g, x, y) {
  return x >= 0 && y >= 0 && x < g.w && y < g.h ? g.px[y][x] : '.';
}
// Paint every pixel for which fn(x, y) returns a char (pixel centres at +0.5).
function spr_each(g, fn) {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = fn(x, y);
    if (c) g.px[y][x] = c;
  }
}
function spr_rect(g, x, y, w, h, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) spr_set(g, x + i, y + j, c);
}
function spr_line(g, x0, y0, x1, y1, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) spr_set(g, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c);
}
// 4-shade ball lit from the top-left. sh = [hi, lt, md, dk]; clip(x,y) optional.
function spr_ball(g, cx, cy, rx, ry, sh, clip) {
  spr_each(g, (x, y) => {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, r2 = nx * nx + ny * ny;
    if (r2 > 1 || (clip && !clip(x, y))) return null;
    const l = -0.5 * nx - 0.7 * ny + (1 - r2) * 0.35;
    if (l > 0.62 && r2 < 0.45) return sh[0];
    if (l > 0.05) return sh[1];
    if (l > -0.5) return sh[2];
    return sh[3];
  });
}
function spr_inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Filled polygon; c is a char or fn(x, y) => char.
function spr_poly(g, pts, c) {
  spr_each(g, (x, y) => (spr_inPoly(pts, x + 0.5, y + 0.5) ? (typeof c === 'function' ? c(x, y) : c) : null));
}
function spr_mirror(g) { // copy left half onto right half
  for (let y = 0; y < g.h; y++) for (let x = 0; x < Math.floor(g.w / 2); x++) g.px[y][g.w - 1 - x] = g.px[y][x];
}
// Dark outline on every empty pixel 4-adjacent to a filled one (8-adjacent if diag).
function spr_outline(g, diag) {
  const add = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (g.px[y][x] !== '.') continue;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].concat(diag ? [[1, 1], [-1, -1], [1, -1], [-1, 1]] : []);
    if (near.some(([dx, dy]) => { const c = spr_get(g, x + dx, y + dy); return c !== '.' && c !== 'o'; })) add.push([x, y]);
  }
  for (const [x, y] of add) g.px[y][x] = 'o';
}
function spr_done(g, pal) {
  return { w: g.w, h: g.h, rows: g.px.map((r) => r.join('')), pal: Object.assign({ o: SPR_OUTLINE }, pal) };
}
function spr_hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// ---------------------------------------------------------------- swords
// Swords lie on the diagonal, pommel bottom-left, tip top-right. We work in
// integer diagonal coords: a = dx - dy runs along the blade (2 per pixel
// step), b = dx + dy picks the pixel "lane" across it (b < 0 = lit side).
// cfg: S size, pr pommel radius, grip (len), gw grip half lanes, guard {at,
// t, half, curve, style}, bw blade half lanes, tip (steps), pal, extras.
function spr_sword(cfg) {
  const S = cfg.S, g = spr_grid(S, S);
  const m = 3, ox = m, oy = S - 1 - m;
  const L = Math.round((S - 1 - 2 * m) * (cfg.len || 1)); // blade tip in diagonal steps
  const gu = cfg.guard.at;
  spr_each(g, (x, y) => {
    const dx = x - ox, dy = y - oy, a = dx - dy, b = dx + dy, s = a / 2, ab = Math.abs(b);
    // pommel
    const pd = (a * a + b * b) / 2;
    if (pd <= cfg.pr * cfg.pr + 0.6) {
      if (cfg.gemPommel && pd <= 1.1) return pd < 0.5 ? 'G' : 'g';
      return b < -0.5 || (b <= 0.5 && a < 0) ? 'P' : pd > cfg.pr * cfg.pr - 1 ? 'q' : 'p';
    }
    // grip
    if (s > 0 && s < gu - cfg.guard.t && ab <= cfg.gw) {
      const band = Math.floor((a + b + 40) / 3) % 2;
      return b < 0 ? (band ? 'H' : 'h') : (band ? 'h' : 'k');
    }
    // guard
    const gsh = cfg.guard.style;
    const off = cfg.guard.curve * Math.pow(ab / cfg.guard.half, 2) * 2;
    if (ab <= cfg.guard.half && a >= 2 * (gu - cfg.guard.t) + off && a <= 2 * (gu + cfg.guard.t) + off) {
      if (cfg.gemGuard && ab <= 1 && Math.abs(a - 2 * gu) <= 1) return ab === 0 && a === 2 * gu ? 'J' : 'j';
      if (gsh === 'crystal' && ab >= cfg.guard.half - 1) return 'C';
      if (ab >= cfg.guard.half - 0.5 && cfg.guard.endBall) return 'E';
      return a < 2 * gu + off ? 'U' : (a > 2 * gu + off + 1 ? 'u' : 'V');
    }
    // extra guard decorations (wings / horns / crystals) by style
    if (cfg.guard.extra) { const c = cfg.guard.extra(a - 2 * gu - off, b, ab); if (c) return c; }
    // blade
    if (s > gu && s <= L) {
      const hw = Math.min(cfg.bw, (L - s) * (cfg.taper || 1));
      if (ab <= hw + 0.01) {
        if (cfg.blade) { const c = cfg.blade(s - gu, b, hw, L - gu); if (c) return c; }
        if (b <= -Math.floor(hw) && b < 0) return 'A';
        if (b < 0) return 'B';
        if (b === 0) return cfg.fuller && s > gu + 1.5 && s < L - cfg.tip - 0.5 ? 'F' : 'C';
        if (b >= Math.floor(hw)) return 'D';
        return 'D';
      }
      if (cfg.edge) { const c = cfg.edge(s - gu, b, hw, L - gu); if (c) return c; }
    }
    return null;
  });
  spr_outline(g, false);
  return spr_done(g, cfg.pal);
}

const SPR_GRIP_BROWN = { H: '#8a5a32', h: '#5e3a1e', k: '#3e2412' };
const SPR_IRON_POMMEL = { P: '#9a96a2', p: '#6a6672', q: '#46424e' };
const SPR_GOLD = { U: '#ffe08a', V: '#e0a83a', u: '#9a6420', E: '#fff1b8' };

function spr_swords() {
  const out = {};
  // 0 녹슨 검: short, pitted with rust, plain iron bar guard
  out.sword0 = spr_sword({
    S: 32, pr: 1.5, gw: 1, bw: 1, tip: 2, len: 0.86, guard: { at: 7, t: 0.5, half: 3, curve: 0 },
    blade: (s, b) => {
      if (b === -1 && (Math.floor(s) === 6 || Math.floor(s) === 12)) return null; // chips
      const r = spr_hash(s * 7 + b * 13);
      if (r > 0.78) return 'R';
      if (r > 0.62 && b >= 0) return 'r';
      return null;
    },
    pal: { A: '#b9b2a6', B: '#8f877c', C: '#756b61', D: '#52483f', R: '#b0592a', r: '#7a3a1a',
      U: '#77727e', V: '#5a5662', u: '#3e3a46', ...SPR_GRIP_BROWN, ...SPR_IRON_POMMEL },
  });
  // 1 철검: clean iron, longer guard
  out.sword1 = spr_sword({
    S: 32, pr: 1.5, gw: 1, bw: 1.5, tip: 2, guard: { at: 7, t: 0.5, half: 5, curve: 0 },
    pal: { A: '#eef2f6', B: '#b6bec8', C: '#8e97a4', D: '#5f6674',
      U: '#8a8794', V: '#66636f', u: '#45424e', ...SPR_GRIP_BROWN, ...SPR_IRON_POMMEL },
  });
  // 2 강철 검: steel with fuller, brass guard with ball ends
  out.sword2 = spr_sword({
    S: 35, pr: 2, gw: 1, bw: 2, tip: 3, fuller: true,
    guard: { at: 7.5, t: 0.5, half: 6, curve: 0.5, endBall: true },
    pal: { A: '#ffffff', B: '#cfdfee', C: '#97b0c8', F: '#5c7896', D: '#5e7590',
      ...SPR_GOLD, H: '#3f5a86', h: '#2b3f62', k: '#1d2b44', P: '#ffe08a', p: '#c9902e', q: '#8a5a1a' },
  });
  // 3 은빛 검: bright silver, curved guard, sapphire pommel + guard gem
  out.sword3 = spr_sword({
    S: 37, pr: 2, gw: 1, bw: 2, tip: 3, fuller: true, gemPommel: true, gemGuard: true,
    guard: { at: 8, t: 1, half: 7, curve: 1.5, endBall: true },
    pal: { A: '#ffffff', B: '#e8f0fa', C: '#bccadc', F: '#8ea2c0', D: '#7d8ca8',
      U: '#ffffff', V: '#c6d2e2', u: '#7d8aa2', E: '#ffffff', J: '#9ee6ff', j: '#2f6fe0', G: '#9ee6ff', g: '#2f6fe0',
      H: '#e8eef6', h: '#9aa8c0', k: '#5a6884', P: '#e8eef6', p: '#a8b4c8', q: '#6a7690' },
  });
  // 4 불꽃의 검: molten blade with flame tongues licking the edges, gold + ruby
  out.sword4 = spr_sword({
    S: 39, pr: 2, gw: 1, bw: 2, tip: 3, gemPommel: true, gemGuard: true,
    guard: { at: 8, t: 1, half: 7, curve: 2, endBall: true },
    blade: (s, b, hw) => {
      if (b === 0) return spr_hash(Math.floor(s)) > 0.5 ? 'A' : 'Y';
      return null;
    },
    edge: (s, b, hw, len) => {
      if (s > len - 2) return null;
      const side = b < 0 ? -1 : 1, k = Math.abs(b) - Math.floor(hw);
      const tongue = Math.floor(s * 1.0 + (side > 0 ? 1.5 : 0)) % 3 === 0;
      if (k === 1 && tongue) return side < 0 ? 'f' : 'Z';
      if (k === 2 && tongue && spr_hash(Math.floor(s) + side) > 0.45) return 'Z';
      return null;
    },
    pal: { A: '#fff6c0', Y: '#ffd84a', B: '#ffab2e', C: '#ff7a1f', D: '#c8321c', f: '#ffd84a', Z: '#ff6a1f',
      ...SPR_GOLD, J: '#ff8a8a', j: '#c81e3a', G: '#ff8a8a', g: '#c81e3a',
      H: '#6a1e1e', h: '#4a1212', k: '#2e0a0a', P: '#ffe08a', p: '#c9902e', q: '#8a5a1a' },
  });
  // 5 서리의 검: ice crystal blade with crystal spikes on the guard
  out.sword5 = spr_sword({
    S: 41, pr: 2.5, gw: 1, bw: 2.5, tip: 4, fuller: true, gemPommel: true, gemGuard: true,
    guard: { at: 8.5, t: 1, half: 8, curve: -1, style: 'crystal',
      extra: (da, b, ab) => (ab >= 6 && ab <= 8 && da > 2 && da <= 2 + (8 - ab) * 2 + 1 ? 'C' : null) },
    blade: (s, b) => (b > 0 && spr_hash(Math.floor(s * 0.5) * 3 + b) > 0.8 ? 'B' : null),
    edge: (s, b, hw, len) => {
      const k = Math.abs(b) - Math.floor(hw);
      return k === 1 && Math.floor(s) % 4 === 1 && s < len - 3 ? 'A' : null;
    },
    pal: { A: '#ffffff', B: '#c8f6ff', C: '#78d6f2', F: '#e8fdff', D: '#3a86c0',
      U: '#e8fdff', V: '#9ee4f8', u: '#3a86c0', E: '#ffffff', J: '#ffffff', j: '#5ab8ff', G: '#ffffff', g: '#5ab8ff',
      H: '#d8f4ff', h: '#7ab8dc', k: '#3a6e9a', P: '#e8fdff', p: '#8ad4f0', q: '#3a86c0' },
  });
  // 6 번개의 검: golden blade split by a violet lightning fuller
  out.sword6 = spr_sword({
    S: 43, pr: 2.5, gw: 1.5, bw: 2.5, tip: 4, gemPommel: true, gemGuard: true,
    guard: { at: 9, t: 1, half: 8, curve: 2.5, endBall: true,
      extra: (da, b, ab) => (ab >= 7 && ab <= 9 && da < -1 && da >= -1 - (9 - ab) * 2 - 2 ? 'u' : null) },
    blade: (s, b, hw, len) => {
      const zig = [0, -1, -1, 0, 1, 1][Math.floor(s) % 6];
      if (s > 1 && s < len - 3 && b === zig) return 'L';
      if (s > 1 && s < len - 3 && Math.abs(b - zig) === 1) return b < zig ? 'A' : 'B';
      return null;
    },
    edge: (s, b, hw, len) => (Math.abs(b) - Math.floor(hw) === 1 && Math.floor(s) % 5 === 2 && s < len - 3 ? 'Y' : null),
    pal: { A: '#ffffff', B: '#fff59a', C: '#ffd23a', D: '#c08a00', L: '#a77bff', Y: '#fff59a',
      U: '#b48cff', V: '#7b4dff', u: '#3f1f9a', E: '#fff59a', J: '#ffffff', j: '#ffd23a', G: '#ffffff', g: '#ffd23a',
      H: '#4a3a7a', h: '#2e2252', k: '#1c1436', P: '#b48cff', p: '#7b4dff', q: '#3f1f9a' },
  });
  // 7 용살검: broad obsidian blade with a molten red edge and serrated spine, bone dragon-wing guard
  out.sword7 = spr_sword({
    S: 45, pr: 3, gw: 1.5, bw: 3, tip: 4, taper: 0.9, gemPommel: true, gemGuard: true,
    guard: { at: 9.5, t: 1, half: 9, curve: 3, endBall: true,
      extra: (da, b, ab) => (ab >= 6 && ab <= 10 && da < -1 && da >= -2 - (ab - 5) * 1.2 ? (ab >= 9 ? 'E' : 'V') : null) },
    blade: (s, b, hw) => {
      if (b <= -Math.floor(hw)) return 'A';
      if (b === -Math.floor(hw) + 1) return 'B';
      return null;
    },
    edge: (s, b, hw, len) => (b > 0 && Math.abs(b) - Math.floor(hw) === 1 && Math.floor(s) % 3 === 0 && s < len - 4 ? 'D' : null),
    pal: { A: '#ff7a4a', B: '#d8342a', C: '#5a1f2e', F: '#3a1020', D: '#3a1020',
      U: '#fff4dc', V: '#e0cfa8', u: '#9a8664', E: '#fff4dc', J: '#ffd84a', j: '#e0461f', G: '#ffd84a', g: '#e0461f',
      H: '#5a2a2a', h: '#3a1616', k: '#200a0a', P: '#e0cfa8', p: '#9a8664', q: '#5e5040' },
  });
  // 8 천공의 검: white-gold holy blade, sky fuller, feathered wing guard
  out.sword8 = spr_sword({
    S: 47, pr: 3, gw: 1.5, bw: 3, tip: 5, fuller: true, gemPommel: true, gemGuard: true,
    guard: { at: 10, t: 1, half: 7, curve: 1, endBall: false,
      extra: (da, b, ab) => {
        // feathered wings sweeping back toward the pommel
        if (ab < 5 || ab > 13) return null;
        const reach = -(ab - 4) * 1.4 - 1;
        if (da < 1 && da >= reach && (da - reach) < 6) return (Math.floor((ab + da / 2)) % 2 ? 'W' : 'w');
        return null;
      } },
    blade: (s, b) => (b === 0 && s > 1 ? 'F' : null),
    pal: { A: '#ffffff', B: '#fffbe0', C: '#ffe9a8', F: '#7fd4ff', D: '#d9a84a',
      ...SPR_GOLD, W: '#ffffff', w: '#c8dcf0', J: '#ffffff', j: '#4ab0ff', G: '#ffffff', g: '#4ab0ff',
      H: '#ffffff', h: '#c8dcf0', k: '#7f9ab8', P: '#ffe08a', p: '#e0a83a', q: '#9a6420' },
  });
  // 9 전설의 검: huge prismatic blade with a rainbow core, grand gold guard, great gem
  const rainbow = ['R', 'O', 'Y', 'N', 'K', 'M'];
  out.sword9 = spr_sword({
    S: 49, pr: 3.5, gw: 1.5, bw: 3.5, tip: 5, gemPommel: true, gemGuard: true,
    guard: { at: 10.5, t: 1.5, half: 10, curve: 3, endBall: true,
      extra: (da, b, ab) => {
        if (ab >= 7 && ab <= 11 && da < -2 && da >= -3 - (ab - 6) * 1.5) return ab % 2 ? 'U' : 'V';
        if (ab <= 2 && da > 3 && da <= 7 - ab * 2) return 'U'; // crest running up the blade
        return null;
      } },
    blade: (s, b, hw, len) => {
      if (Math.abs(b) <= 1 && s > 3 && s < len - 4) return rainbow[(Math.floor(s / 2) + (b + 1)) % 6];
      return null;
    },
    pal: { A: '#ffffff', B: '#e0fbff', C: '#9ad8ff', D: '#5b6dff',
      R: '#ff5a6a', O: '#ffa03a', Y: '#ffe84a', N: '#5aff8a', K: '#4ab8ff', M: '#b46aff',
      ...SPR_GOLD, J: '#ffffff', j: '#ff3a8a', G: '#ffffff', g: '#ff3a8a',
      H: '#6a2a8a', h: '#4a1a66', k: '#2a0e3e', P: '#ffe08a', p: '#e0a83a', q: '#9a6420' },
  });
  return out;
}

// ---------------------------------------------------------------- monsters
const SPR_SLIME = ['A', 'B', 'C', 'D'];

function spr_slime(w, h, pal, crown) {
  const g = spr_grid(w, h);
  const cx = w / 2, top = crown ? 9 : 2, base = h - 1;
  const rx = w / 2 - 1, ry = (base - top);
  spr_ball(g, cx, base, rx, ry, SPR_SLIME, (x, y) => y < base);
  // drips along the bottom edge
  for (let x = 3; x < w - 3; x += 5) spr_set(g, x, base, 'D');
  // eyes and highlight
  const ey = Math.round(base - ry * 0.45), es = Math.max(1, Math.round(w / 14));
  for (const sx of [-1, 1]) {
    const ex = Math.round(cx + sx * w * 0.17);
    spr_rect(g, ex - es, ey - es, es * 2, es * 2 + 1, 'e');
    spr_set(g, ex - es, ey - es, 'w');
    if (crown) spr_line(g, ex - es - 1, ey - es - 2 - (sx < 0 ? 0 : 0), ex + es, ey - es - 1 + (sx < 0 ? 1 : -1) * 0, 'e');
  }
  spr_rect(g, Math.round(cx) - 1, ey + es + 2, 3, 1, 'e');
  spr_rect(g, Math.round(cx - rx * 0.55), Math.round(base - ry * 0.75), 2, 1, 'A');
  spr_set(g, Math.round(cx - rx * 0.62), Math.round(base - ry * 0.6), 'A');
  if (crown) {
    const cw = Math.round(w * 0.42), x0 = Math.round(cx - cw / 2), y0 = top - 7;
    spr_rect(g, x0, y0 + 4, cw, 4, 'V');
    spr_rect(g, x0, y0 + 4, cw, 1, 'U');
    for (let i = 0; i < 5; i++) {
      const px = x0 + Math.round(i * (cw - 1) / 4);
      spr_line(g, px, y0, px, y0 + 4, 'U');
      if (i % 2 === 0) spr_set(g, px, y0 - 1, 'U');
    }
    spr_set(g, Math.round(cx), y0 + 5, 'J'); spr_set(g, x0 + 2, y0 + 5, 'j'); spr_set(g, x0 + cw - 3, y0 + 5, 'j');
    spr_rect(g, x0, y0 + 7, cw, 1, 'u');
  }
  spr_outline(g, false);
  return spr_done(g, pal);
}

function spr_bat(w, h, pal, lord) {
  const g = spr_grid(w, h);
  const cx = w / 2, cy = h * 0.45;
  const s = w / 34;
  // left wing as a scalloped polygon, mirrored later
  const wing = [[cx - 3 * s, cy - 3 * s], [cx - 9 * s, cy - 9 * s], [cx - 14 * s, cy - 8 * s], [2, cy - 4 * s],
    [0.5, cy + 3 * s], [3.5 * s, cy + 1 * s], [5 * s, cy + 6 * s], [8.5 * s, cy + 2.5 * s], [10.5 * s, cy + 7 * s],
    [cx - 3.5 * s, cy + 3 * s]];
  spr_poly(g, wing, (x, y) => (y < cy - 4 * s ? 'C' : 'D'));
  // wing bones
  spr_line(g, cx - 3 * s, cy - 2 * s, cx - 9 * s, cy - 8 * s, 'B');
  spr_line(g, cx - 9 * s, cy - 8 * s, 1.5, cy + 2 * s, 'B');
  spr_line(g, cx - 9 * s, cy - 8 * s, 5 * s, cy + 5 * s, 'B');
  spr_line(g, cx - 9 * s, cy - 8 * s, 10 * s, cy + 6 * s, 'B');
  // ear
  spr_poly(g, [[cx - 4 * s, cy - 4 * s], [cx - 4 * s, cy - 10 * s], [cx - 1 * s, cy - 5 * s]], 'B');
  spr_mirror(g);
  spr_ball(g, cx, cy + 1 * s, 5 * s, 6.5 * s, ['A', 'B', 'C', 'D']);
  // eyes + fangs
  const ey = Math.round(cy - 1 * s);
  for (const sx of [-1, 1]) {
    const ex = Math.round(cx - 0.5 + sx * 2 * s);
    spr_rect(g, ex - (lord ? 1 : 0), ey, lord ? 2 : 1, lord ? 2 : 1, 'e');
    spr_set(g, ex, ey + 4 * s, 'w');
    spr_set(g, ex, ey + 4 * s + 1, 'w');
  }
  if (lord) {
    // bone collar and a small dark crown
    for (let x = Math.round(cx - 4 * s); x <= Math.round(cx + 4 * s); x += 2) spr_set(g, x, Math.round(cy + 6 * s), 'w');
    spr_rect(g, Math.round(cx - 3 * s), Math.round(cy - 7 * s), Math.round(6 * s) + 1, 2, 'U');
    for (const dx of [-3, 0, 3]) spr_set(g, Math.round(cx + dx * s), Math.round(cy - 7 * s) - 1, 'U');
    spr_set(g, Math.round(cx), Math.round(cy - 6 * s), 'J');
  }
  spr_outline(g, false);
  return spr_done(g, pal);
}

function spr_skeleton(w, h, pal, king) {
  const g = spr_grid(w, h);
  const cx = w / 2, sk = king ? 8 : 6;
  const headY = king ? 15 : 8;
  if (king) {
    // tattered robe
    spr_poly(g, [[cx - 7, headY + 7], [cx + 7, headY + 7], [cx + 16, h - 1], [cx + 9, h - 3], [cx + 4, h - 1],
      [cx - 2, h - 3], [cx - 8, h - 1], [cx - 14, h - 2], [cx - 16, h - 1]],
    (x, y) => (x < cx - 3 ? 'R' : x > cx + 5 ? 'r' : 'Q'));
    spr_rect(g, Math.round(cx) - 1, headY + 8, 3, h - headY - 12, 'r');
    // staff with glowing orb
    spr_line(g, 5, 10, 5, h - 2, 'k');
    spr_line(g, 4, 10, 4, h - 2, 'K');
    spr_ball(g, 4.5, 6.5, 4, 4, ['W', 'G', 'g', 'g']);
    // skeletal hand on staff
    spr_poly(g, [[cx - 7, headY + 7], [cx - 3, headY + 9], [8, headY + 16], [6, headY + 13]], 'R');
    spr_rect(g, 4, headY + 13, 4, 3, 'B');
  } else {
    // spine, ribs, pelvis, legs, arms
    spr_line(g, cx - 0.5, headY + 6, cx - 0.5, headY + 18, 'C');
    for (let i = 0; i < 4; i++) {
      const y = headY + 8 + i * 2, rw = 5 - (i === 3 ? 1 : 0);
      spr_line(g, cx - rw, y, cx + rw - 1, y, i % 2 ? 'B' : 'A');
    }
    spr_rect(g, Math.round(cx - 4), headY + 18, 8, 2, 'B');
    spr_line(g, cx - 3, headY + 20, cx - 4, h - 2, 'B');
    spr_line(g, cx + 2, headY + 20, cx + 3, h - 2, 'C');
    spr_rect(g, Math.round(cx - 6), h - 2, 3, 1, 'B');
    spr_rect(g, Math.round(cx + 2), h - 2, 3, 1, 'C');
    spr_line(g, cx - 6, headY + 8, cx - 8, headY + 17, 'B');
    spr_line(g, cx + 5, headY + 8, cx + 7, headY + 15, 'C');
    // rusty sword in the right hand, pointing up
    spr_line(g, cx + 8, headY + 15, cx + 8, headY - 3, 'S');
    spr_line(g, cx + 6, headY + 12, cx + 10, headY + 12, 'K');
  }
  // skull
  spr_ball(g, cx - 0.5, headY, sk, sk * 0.95, ['A', 'A', 'B', 'C']);
  spr_rect(g, Math.round(cx - sk * 0.55), headY + Math.round(sk * 0.6), Math.round(sk * 1.1), Math.round(sk * 0.45), 'B');
  for (const sx of [-1, 1]) {
    const ex = Math.round(cx - 0.5 + sx * sk * 0.42 - (sx < 0 ? 1 : 0));
    spr_rect(g, ex - (king ? 1 : 0), headY - 1, king ? 3 : 2, 2 + (king ? 1 : 0), 'e');
    spr_set(g, ex, headY, 'E');
  }
  spr_set(g, Math.round(cx - 0.5), headY + Math.round(sk * 0.45), 'e');
  for (let x = Math.round(cx - sk * 0.45); x < Math.round(cx + sk * 0.5); x += 2) spr_set(g, x, headY + Math.round(sk * 0.8), 'e');
  if (king) {
    const y0 = headY - sk - 4;
    spr_rect(g, Math.round(cx - 6), y0 + 3, 12, 3, 'V');
    spr_rect(g, Math.round(cx - 6), y0 + 3, 12, 1, 'U');
    for (const dx of [-6, -3, 0, 3, 5]) spr_line(g, Math.round(cx + dx), y0, Math.round(cx + dx), y0 + 3, 'U');
    spr_set(g, Math.round(cx), y0 + 4, 'J');
  }
  spr_outline(g, false);
  return spr_done(g, pal);
}

function spr_golem(w, h, pal, giant) {
  const g = spr_grid(w, h);
  const cx = w / 2, sh = ['A', 'B', 'C', 'D'];
  const u = w / 32;
  // legs
  spr_rect(g, Math.round(cx - 9 * u), Math.round(h - 8 * u), Math.round(6 * u), Math.round(8 * u), 'C');
  spr_rect(g, Math.round(cx + 3 * u), Math.round(h - 8 * u), Math.round(6 * u), Math.round(8 * u), 'D');
  // torso boulder
  spr_ball(g, cx, h * 0.52, 11 * u, 10 * u, sh);
  // shoulders + arms (big fists)
  for (const sx of [-1, 1]) {
    spr_ball(g, cx + sx * 11 * u, h * 0.36, 5 * u, 4.5 * u, sh);
    spr_ball(g, cx + sx * 13 * u, h * 0.6, 4 * u, 6 * u, sx < 0 ? sh : ['B', 'C', 'C', 'D']);
    spr_ball(g, cx + sx * 13 * u, h * 0.8, 4.5 * u, 3.8 * u, sh);
  }
  // head
  spr_ball(g, cx, h * 0.2, 6 * u, 5 * u, sh);
  // glowing eyes
  for (const sx of [-1, 1]) spr_rect(g, Math.round(cx + sx * 2.5 * u - (sx < 0 ? 1 : 0) - u * 0.5), Math.round(h * 0.2), Math.round(2 * u), Math.max(1, Math.round(u)), 'Y');
  // lava cracks
  const cracks = giant ? 14 : 5;
  for (let i = 0; i < cracks; i++) {
    let x = cx + (spr_hash(i * 3 + 1) - 0.5) * 18 * u, y = h * (0.35 + spr_hash(i * 5 + 2) * 0.35);
    for (let k = 0; k < 4 + (giant ? 3 : 0); k++) {
      if (spr_get(g, Math.round(x), Math.round(y)) !== '.') spr_set(g, x, y, k === 0 ? 'Y' : 'L');
      x += spr_hash(i * 11 + k) > 0.5 ? 1 : -1; y += 1;
    }
  }
  if (giant) {
    // molten core and crown of fire on the head
    spr_ball(g, cx, h * 0.5, 3.5 * u, 3.5 * u, ['W', 'Y', 'Y', 'L']);
    for (let i = -2; i <= 2; i++) spr_line(g, cx + i * 2 * u, h * 0.2 - 4 * u, cx + i * 2 * u, h * 0.2 - (6 + (i % 2 ? 1 : 3)) * u, i % 2 ? 'L' : 'Y');
  }
  spr_outline(g, false);
  return spr_done(g, pal);
}

function spr_demon(w, h, pal, lord) {
  const g = spr_grid(w, h);
  const cx = w / 2, u = w / 30;
  const sh = ['A', 'B', 'C', 'D'];
  // bat wings behind
  const ww = lord ? 1.25 : 1;
  const wing = [[cx - 3 * u, h * 0.4], [cx - 10 * u * ww, h * 0.08], [cx - 15 * u * ww, h * 0.18], [0.5, h * 0.5],
    [cx - 12 * u * ww, h * 0.42], [cx - 10 * u * ww, h * 0.62], [cx - 7 * u, h * 0.5], [cx - 4 * u, h * 0.62]];
  spr_poly(g, wing, (x, y) => (y < h * 0.25 ? 'm' : 'n'));
  spr_line(g, cx - 3 * u, h * 0.4, cx - 10 * u * ww, h * 0.08, 'm');
  spr_line(g, cx - 10 * u * ww, h * 0.08, cx - 12 * u * ww, h * 0.42, 'm');
  spr_line(g, cx - 10 * u * ww, h * 0.08, cx - 10 * u * ww, h * 0.62, 'm');
  spr_mirror(g);
  if (lord) {
    // cape
    spr_poly(g, [[cx - 7 * u, h * 0.35], [cx + 7 * u, h * 0.35], [cx + 12 * u, h - 1], [cx - 12 * u, h - 1]],
      (x, y) => (x < cx ? 'n' : 'p'));
  }
  // tail
  if (!lord) {
    spr_line(g, cx + 4 * u, h * 0.8, cx + 11 * u, h * 0.86, 'C');
    spr_line(g, cx + 11 * u, h * 0.86, cx + 12 * u, h * 0.72, 'C');
    spr_poly(g, [[cx + 10.5 * u, h * 0.72], [cx + 14 * u, h * 0.7], [cx + 12 * u, h * 0.64]], 'B');
  }
  // legs
  spr_rect(g, Math.round(cx - 4 * u), Math.round(h * 0.78), Math.round(3 * u), Math.round(h * 0.22), 'C');
  spr_rect(g, Math.round(cx + 1 * u), Math.round(h * 0.78), Math.round(3 * u), Math.round(h * 0.22), 'D');
  // body
  spr_ball(g, cx, h * 0.62, 6.5 * u, 7 * u, sh);
  if (lord) {
    // dark armour plates + belt
    spr_ball(g, cx, h * 0.58, 6 * u, 5.5 * u, ['a', 'a', 'b', 'c']);
    spr_rect(g, Math.round(cx - 6 * u), Math.round(h * 0.7), Math.round(12 * u), 2, 'U');
    spr_set(g, Math.round(cx), Math.round(h * 0.7), 'J');
    for (const sx of [-1, 1]) {
      spr_poly(g, [[cx + sx * 5 * u, h * 0.46], [cx + sx * 9.5 * u, h * 0.44], [cx + sx * 11 * u, h * 0.33]], 'h');
      spr_ball(g, cx + sx * 7.5 * u, h * 0.48, 3.2 * u, 2.4 * u, ['a', 'a', 'b', 'c']);
      spr_line(g, cx + sx * 5 * u, h * 0.5, cx + sx * 10 * u, h * 0.5, 'R');
    }
  }
  // arms with claws
  for (const sx of [-1, 1]) {
    spr_line(g, cx + sx * 6 * u, h * 0.52, cx + sx * 9 * u, h * 0.72, sx < 0 ? 'B' : 'C');
    spr_line(g, cx + sx * 6.5 * u, h * 0.52, cx + sx * 9.5 * u, h * 0.72, sx < 0 ? 'B' : 'C');
    spr_set(g, cx + sx * 9 * u, h * 0.72 + 2, 'w'); spr_set(g, cx + sx * 10 * u, h * 0.72 + 1, 'w');
  }
  // head + horns
  const hy = h * (lord ? 0.3 : 0.32);
  for (const sx of [-1, 1]) {
    const hx = cx + sx * 3.5 * u;
    const tip = [cx + sx * (lord ? 11 : 7) * u, hy - (lord ? 12 : 9) * u];
    spr_poly(g, [[hx - 1.5 * u, hy - 1.5 * u], [hx + 1.5 * u, hy - 2.5 * u], [tip[0], tip[1]]], sx < 0 ? 'h' : 'k');
    if (lord) spr_poly(g, [[hx - 1 * u, hy - 3 * u], [hx + 2 * u, hy - 3.5 * u], [cx + sx * 13 * u, hy - 3 * u]], sx < 0 ? 'h' : 'k');
  }
  spr_ball(g, cx, hy, 5 * u, 4.6 * u, sh);
  for (const sx of [-1, 1]) {
    const ex = Math.round(cx + sx * 2 * u - (sx < 0 ? 1 : 0));
    spr_rect(g, ex - (lord ? 1 : 0), Math.round(hy), lord ? 3 : 2, lord ? 2 : 1, 'Y');
    if (lord) spr_set(g, ex + (sx < 0 ? 0 : 1), Math.round(hy) - 1, 'e');
  }
  for (let x = Math.round(cx - 2 * u); x <= Math.round(cx + 2 * u); x++) spr_set(g, x, Math.round(hy + 2.5 * u), (x % 2) ? 'w' : 'e');
  if (lord) {
    const y0 = Math.round(hy - 7 * u);
    spr_rect(g, Math.round(cx - 3.5 * u), y0 + 2, Math.round(7 * u), 2, 'U');
    for (const dx of [-3, -1, 1, 3]) spr_line(g, Math.round(cx + dx * u), y0 - (dx === -1 || dx === 1 ? 2 : 0), Math.round(cx + dx * u), y0 + 2, 'U');
    spr_set(g, Math.round(cx), y0 + 2, 'J');
  }
  spr_outline(g, false);
  return spr_done(g, pal);
}

function spr_monsters() {
  const out = {};
  const slimeG = { A: '#e0ffb8', B: '#8ee05a', C: '#4fae3a', D: '#2d6e2a', e: '#141018', w: '#ffffff' };
  out.mob1 = spr_slime(28, 20, slimeG, false);
  out.boss1 = spr_slime(54, 48, { A: '#ffd8f0', B: '#ff7ac8', C: '#c83a9a', D: '#7a1f62', e: '#141018', w: '#ffffff',
    ...SPR_GOLD, J: '#ff3a5a', j: '#4ab8ff' }, true);

  const batP = { A: '#c8a0ff', B: '#8a5ad0', C: '#5e3a9a', D: '#3a2266', e: '#ff3a3a', w: '#ffffff' };
  out.mob2 = spr_bat(34, 22, batP, false);
  out.boss2 = spr_bat(64, 40, { A: '#ff8a9a', B: '#c8324a', C: '#7a1a30', D: '#3e0c1c', e: '#ffe84a', w: '#fff4dc',
    ...SPR_GOLD, J: '#4affc8' }, true);

  const bone = { A: '#fffbe8', B: '#e0d6b8', C: '#a89a78', e: '#141018', E: '#ff4a3a', S: '#8a7a6a', K: '#5a4a3a' };
  out.mob3 = spr_skeleton(22, 34, bone, false);
  out.boss3 = spr_skeleton(46, 60, { ...bone, E: '#6affc8', Q: '#6a3aa0', R: '#4a2478', r: '#2e1650',
    K: '#7a5a3a', k: '#4a3420', W: '#ffffff', G: '#8affd8', g: '#2ac89a', ...SPR_GOLD, J: '#6affc8' }, true);

  const stone = { A: '#b8b0a8', B: '#8f877f', C: '#6a625c', D: '#45403c', Y: '#ffd23a', L: '#ff7a1f', W: '#fff6c0' };
  out.mob4 = spr_golem(32, 32, stone, false);
  out.boss4 = spr_golem(58, 56, { A: '#7a6a66', B: '#5a4a48', C: '#3e3232', D: '#261e20', Y: '#ffd23a', L: '#ff5a1a', W: '#fff6c0' }, true);

  const imp = { A: '#ff9a8a', B: '#e0483c', C: '#a82630', D: '#661624', m: '#6a1e3a', n: '#3e0e22',
    h: '#e8dcc0', k: '#9a8a70', Y: '#ffe84a', e: '#141018', w: '#fff4dc' };
  out.mob5 = spr_demon(30, 32, imp, false);
  out.boss5 = spr_demon(64, 64, { ...imp, A: '#b07ae8', B: '#7a34b8', C: '#4e1a84', D: '#2e0e52', m: '#b02a4e', n: '#5a0c28',
    p: '#3a0818', a: '#4a4258', b: '#2e2838', c: '#1c1824', R: '#d8283a', Y: '#ff4a3a', e: '#ffe84a', h: '#e8dcf0', k: '#9a88aa',
    ...SPR_GOLD, J: '#ff3a3a' }, true);
  return out;
}

// ---------------------------------------------------------------- forge
function spr_anvil() {
  const g = spr_grid(44, 26);
  // face + horn
  spr_poly(g, [[0, 3], [10, 2], [12, 0], [40, 0], [40, 6], [30, 8], [14, 8], [6, 6]], (x, y) => (y === 0 ? 'A' : y < 3 ? 'B' : 'C'));
  spr_rect(g, 38, 0, 5, 6, 'C'); spr_rect(g, 38, 0, 5, 1, 'B');
  // waist
  spr_poly(g, [[16, 8], [30, 8], [27, 17], [19, 17]], (x) => (x < 21 ? 'C' : 'D'));
  // base
  spr_poly(g, [[12, 17], [34, 17], [38, 25], [8, 25]], (x, y) => (y === 17 ? 'B' : x < 18 ? 'C' : 'D'));
  spr_line(g, 13, 0, 36, 0, 'W');
  spr_outline(g, false);
  return spr_done(g, { W: '#cfd3dc', A: '#9aa0ae', B: '#6e7482', C: '#4a4f5c', D: '#2e313c' });
}

function spr_furnace() {
  const g = spr_grid(48, 46);
  spr_each(g, (x, y) => {
    const row = Math.floor(y / 4), off = row % 2 ? 3 : 0;
    const arch = x >= 2 && x <= 45 && (y >= 8 || Math.hypot(x - 23.5, y - 14) < 21.5);
    if (!arch) return null;
    if (y % 4 === 3 || (x + off) % 6 === 5) return 'D';
    return (row + Math.floor((x + off) / 6)) % 3 === 0 ? 'B' : 'C';
  });
  // mouth
  spr_each(g, (x, y) => ((y >= 22 && y <= 41 && x >= 12 && x <= 35) || Math.hypot(x - 23.5, y - 22) < 12 ? (y > 38 ? 'E' : 'm') : null));
  spr_rect(g, 0, 41, 48, 5, 'A'); spr_rect(g, 0, 41, 48, 1, 'W');
  spr_outline(g, false);
  const s = spr_done(g, { W: '#8a7e76', A: '#5e544e', B: '#4a3c3a', C: '#3a2e2e', D: '#241c1e', m: '#120a0c', E: '#2a120c' });
  s.hole = { x: 12, y: 12, w: 24, h: 29 };
  return s;
}

function spr_tileWall() {
  const g = spr_grid(16, 16);
  spr_each(g, (x, y) => {
    const row = Math.floor(y / 8), off = row % 2 ? 8 : 0;
    if (y % 8 === 7 || (x + off) % 16 === 15) return 'D';
    if (y % 8 === 0 || (x + off) % 16 === 0) return 'B';
    return spr_hash(x * 17 + y * 31) > 0.86 ? 'D' : 'C';
  });
  return spr_done(g, { B: '#3e3440', C: '#2e2632', D: '#1e1822' });
}
function spr_tileFloor() {
  const g = spr_grid(16, 16);
  spr_each(g, (x, y) => {
    if (y === 0) return 'B';
    if (y % 8 === 7 || ((x + (y < 8 ? 0 : 6)) % 12 === 11)) return 'D';
    return spr_hash(x * 7 + y * 13) > 0.9 ? 'B' : 'C';
  });
  return spr_done(g, { B: '#4a3a34', C: '#34282a', D: '#1e1618' });
}

export const SPRITES = Object.assign({}, spr_swords(), spr_monsters(), {
  anvil: spr_anvil(), furnace: spr_furnace(), tile_wall: spr_tileWall(), tile_floor: spr_tileFloor(),
});

// One normal monster and one boss per 10-stage zone.
export const MONSTERS = [
  { mob: { id: 'mob1', name: '초록 슬라임' }, boss: { id: 'boss1', name: '슬라임 여왕' } },
  { mob: { id: 'mob2', name: '동굴 박쥐' }, boss: { id: 'boss2', name: '흡혈 박쥐 군주' } },
  { mob: { id: 'mob3', name: '해골 병사' }, boss: { id: 'boss3', name: '해골 왕' } },
  { mob: { id: 'mob4', name: '바위 골렘' }, boss: { id: 'boss4', name: '용암 거인' } },
  { mob: { id: 'mob5', name: '꼬마 악마' }, boss: { id: 'boss5', name: '마왕' } },
];

export function monsterZone(stage) { return Math.max(1, Math.min(MONSTERS.length, Math.ceil(stage / 10))); }
export function monsterSpriteId(stage, isBoss) {
  const z = MONSTERS[monsterZone(stage) - 1];
  return isBoss ? z.boss.id : z.mob.id;
}
