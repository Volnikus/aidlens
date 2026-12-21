import { createBuilder, wall } from './builder.js';
import * as TX from './textures.js';

// Procedural school. Units are metres; +z is the front (entrance) side, y is up.
// Footprint x -29..29, z -15..15. Corridor z 3..7. South rooms z 7..15, north halls z -15..3.
export const H = 10; // roof height
export const C = 4.2; // ceiling of single-storey rooms
const TW = 0.3;

const FACADE = '#cfc6b6';
const DARK = '#34363b';
const FRAME = '#2a2d32';
const GLASS = '#a9c7d8';
const WALL = '#ebe6dc';
const CEIL = '#efece6';
const WARM = '#ffe9c4';

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const range = (a, b, step) => { const out = []; for (let v = a; v <= b + 1e-6; v += step) out.push(+v.toFixed(3)); return out; };

// Local frame at (x0, z0) turned by a around y. Local -z is "forward" (where a seated person faces).
function at(B, x0, z0, a = 0) {
  const c = Math.cos(a), s = Math.sin(a);
  const P = (lx, y, lz) => [x0 + lx * c + lz * s, y, z0 - lx * s + lz * c];
  return {
    box: (k, col, size, lx, y, lz, rot = [0, 0, 0]) => B.box(k, col, size, P(lx, y, lz), [rot[0], a + rot[1], rot[2]]),
    cyl: (k, col, rt, rb, h, lx, y, lz, seg = 12, rot) => B.cyl(k, col, rt, rb, h, P(lx, y, lz), seg, rot && [rot[0], a + rot[1], rot[2]]),
    ball: (k, col, r, lx, y, lz, d, sc) => B.ball(k, col, r, P(lx, y, lz), d, sc),
  };
}

// Glass + frame in a real wall opening.
function pane(B, alongX, fixed, a, b, y0, y1, mull = 1) {
  const w = b - a, h = y1 - y0, m = (a + b) / 2, yc = (y0 + y1) / 2;
  const p = (u, y) => (alongX ? [u, y, fixed] : [fixed, y, u]);
  const s = (sw, sh, d) => (alongX ? [sw, sh, d] : [d, sh, sw]);
  B.box('glass', GLASS, s(w, h, 0.03), p(m, yc));
  B.box('metal', FRAME, s(w + 0.1, 0.08, 0.4), p(m, y0 + 0.02));
  B.box('metal', FRAME, s(w + 0.1, 0.07, 0.36), p(m, y1 - 0.02));
  B.box('metal', FRAME, s(0.07, h, 0.36), p(a + 0.02, yc));
  B.box('metal', FRAME, s(0.07, h, 0.36), p(b - 0.02, yc));
  for (let i = 1; i <= mull; i++) B.box('metal', FRAME, s(0.05, h, 0.12), p(a + (w * i) / (mull + 1), yc));
}

// Upper-floor window that only exists on the outside: a lit or dark pane with a frame.
function fakeWin(B, side, u, y0, y1, w) {
  const lit = rnd() < 0.62;
  const col = lit ? pick(['#e8c68f', '#d8b37a', '#f0d6a6', '#caa06a']) : pick(['#1b2027', '#232a33']);
  const off = TW / 2 + 0.02;
  const P = { front: (y) => [u, y, 15 + off], rear: (y) => [u, y, -15 - off], west: (y) => [-29 - off, y, u], east: (y) => [29 + off, y, u] }[side];
  const alongX = side === 'front' || side === 'rear';
  const S = (a, b, c) => (alongX ? [a, b, c] : [c, b, a]);
  const yc = (y0 + y1) / 2;
  B.box(lit ? 'light' : 'glass', col, S(w, y1 - y0, 0.02), P(yc));
  B.box('metal', FRAME, S(w + 0.12, 0.09, 0.12), P(y0));
  B.box('metal', FRAME, S(w + 0.12, 0.09, 0.12), P(y1));
  B.box('metal', FRAME, S(0.06, y1 - y0, 0.1), P(yc));
}

function shelfBooks(B, alongX, a, b, y, fixed, depthSide, maxH) {
  const colors = ['#7a2e2a', '#2c4a6e', '#3d6b4f', '#c9a34a', '#5b3c6e', '#a8522f', '#e3ddd0', '#24282e', '#8c6d4b', '#4d7f94'];
  let u = a + 0.02;
  while (u < b - 0.05) {
    const w = 0.03 + rnd() * 0.045;
    if (rnd() < 0.04) { u += 0.12; continue; }
    const h = maxH * (0.68 + rnd() * 0.3);
    const p = alongX ? [u + w / 2, y + h / 2, fixed + depthSide] : [fixed + depthSide, y + h / 2, u + w / 2];
    B.box('fabric', pick(colors), alongX ? [w * 0.94, h, 0.2] : [0.2, h, w * 0.94], p);
    u += w;
  }
}

function chair(B, x, z, a, seat = '#3d6fae') {
  const f = at(B, x, z, a + (rnd() - 0.5) * 0.3);
  f.box('painted', seat, [0.42, 0.035, 0.4], 0, 0.45, 0);
  f.box('painted', seat, [0.42, 0.3, 0.03], 0, 0.72, 0.2, [-0.08, 0, 0]);
  for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) f.box('metal', '#8d9298', [0.02, 0.45, 0.02], lx, 0.225, lz);
  f.box('metal', '#8d9298', [0.02, 0.32, 0.02], -0.18, 0.6, 0.19);
  f.box('metal', '#8d9298', [0.02, 0.32, 0.02], 0.18, 0.6, 0.19);
}

function officeChair(B, x, z, a) {
  const f = at(B, x, z, a + (rnd() - 0.5) * 0.6);
  for (let i = 0; i < 5; i++) f.box('metal', '#2b2e33', [0.04, 0.03, 0.3], 0, 0.06, 0, [0, (i * Math.PI * 2) / 5, 0]);
  f.cyl('metal', '#7c8288', 0.025, 0.025, 0.38, 0, 0.26, 0);
  f.box('fabric', '#30353c', [0.46, 0.07, 0.44], 0, 0.48, 0);
  f.box('fabric', '#30353c', [0.44, 0.5, 0.06], 0, 0.82, 0.22, [-0.1, 0, 0]);
}

function plant(B, x, z, s = 1) {
  B.cyl('painted', '#d9d4ca', 0.22 * s, 0.17 * s, 0.42 * s, [x, 0.21 * s, z]);
  for (let i = 0; i < 4; i++) B.ball('plant', pick(['#3f6b3a', '#4f7d44', '#355e32']), (0.28 + rnd() * 0.12) * s, [x + (rnd() - 0.5) * 0.25 * s, (0.62 + i * 0.18) * s, z + (rnd() - 0.5) * 0.25 * s], 1);
}

function ceilingPanels(B, xs, zs, y = C) {
  for (const x of xs) for (const z of zs) {
    B.box('light', WARM, [1.15, 0.03, 0.55], [x, y - 0.03, z]);
    B.box('painted', '#d9d6cf', [1.25, 0.04, 0.65], [x, y - 0.01, z]);
  }
}

function lockers(B, a, b, zFace, dir, skip, color) {
  for (let x = a + 0.25; x < b - 0.2; x += 0.46) {
    if (skip.some(([s, e]) => x > s - 0.3 && x < e + 0.3)) continue;
    const zc = zFace + dir * 0.23;
    B.box('painted', color, [0.44, 1.9, 0.44], [x, 0.98, zc]);
    for (const y of [1.65, 1.58, 1.51]) B.box('metal', '#1f2a36', [0.26, 0.02, 0.01], [x, y, zc + dir * 0.225]);
    B.box('metal', '#c5c9cd', [0.03, 0.12, 0.03], [x + 0.14, 1.05, zc + dir * 0.235]);
  }
  B.box('painted', '#2a2e33', [b - a, 0.08, 0.44], [(a + b) / 2, 0.04, zFace + dir * 0.23]);
}

export function buildSchool() {
  seed = 11;
  const B = createBuilder();
  const decals = [];
  const decal = (tex, w, h, pos, rotY = 0, opts = {}) => decals.push({ tex, w, h, pos, rotY, ...opts });

  site(B, decal);
  shell(B, decal);
  lobby(B, decal);
  corridor(B, decal);
  classroom(B, decal);
  computerLab(B, decal);
  scienceLab(B, decal);
  cafeteria(B, decal);
  library(B, decal);
  gym(B, decal);
  hall(B, decal);

  return { meshes: B.build(), decals };
}

function site(B, decal) {
  B.box('ground', '#222b1d', [520, 0.4, 520], [0, -0.22, 0]);
  B.span('paving', '#7a766f', [-12, -0.03, 15.1], [12, 0.02, 30]);
  B.span('paving', '#7a766f', [-2.5, -0.03, 30], [2.5, 0.02, 38.5]);
  B.span('paving', '#6f6b65', [-200, -0.03, 37.5], [200, 0.03, 39.5]);
  B.span('paving', '#28292c', [-200, -0.03, 39.5], [200, 0.01, 48]);
  for (let x = -196; x < 200; x += 8) B.box('light', '#c9c4b6', [3, 0.02, 0.18], [x, 0.02, 43.75]);
  // car park
  B.span('paving', '#2c2d30', [-30, -0.03, 18], [-13, 0.012, 36]);
  for (let x = -29; x <= -14; x += 2.7) { B.box('paving', '#bdb8ac', [0.1, 0.02, 5], [x, 0.02, 21.5]); B.box('paving', '#bdb8ac', [0.1, 0.02, 5], [x, 0.02, 32.5]); }
  const carCols = ['#9a2e2a', '#e5e2dc', '#2f3d52', '#6f747a', '#1d1f23', '#4f6b58', '#c6a24a'];
  for (const [x, z] of [[-27.65, 21.5], [-24.95, 21.5], [-19.55, 21.5], [-14.15, 21.5], [-26.3, 32.5], [-21.0, 32.5], [-18.2, 32.5]]) {
    const col = pick(carCols);
    B.box('painted', col, [1.8, 0.7, 4.3], [x, 0.62, z]);
    B.box('painted', col, [1.6, 0.55, 2.3], [x, 1.22, z + 0.2]);
    B.box('glass', '#2a3440', [1.62, 0.45, 2.1], [x, 1.22, z + 0.2]);
    for (const [dx, dz] of [[-0.85, -1.4], [0.85, -1.4], [-0.85, 1.4], [0.85, 1.4]]) B.cyl('fabric', '#151618', 0.34, 0.34, 0.24, [x + dx, 0.34, z + dz], 14, [0, 0, Math.PI / 2]);
  }
  // trees
  const tree = (x, z, s) => {
    B.cyl('wood', '#4a3626', 0.14 * s, 0.2 * s, 2.6 * s, [x, 1.3 * s, z], 8);
    for (let i = 0; i < 4; i++) B.ball('plant', pick(['#2f4a29', '#3a5a30', '#27402a', '#456632']), (1.3 + rnd() * 0.7) * s, [x + (rnd() - 0.5) * 1.6 * s, (3.1 + rnd() * 1.6) * s, z + (rnd() - 0.5) * 1.6 * s], 1);
  };
  const trees = [[16, 21], [22, 24], [27, 19.5], [14, 30], [25, 31], [33, 26], [-34, 20], [-35, 30], [-33, 4], [-35, -8], [-33, -20], [34, 8], [35, -4], [33, -18], [-8, 34], [9, 34], [-40, 42], [40, 34], [-14, -21], [14, -21], [0, -22.5], [-48, -40], [48, -42], [-44, -58], [42, -60], [0, -66]];
  for (const [x, z] of trees) tree(x, z, 0.85 + rnd() * 0.45);
  // hedges along the front
  for (let x = -28; x <= 28; x += 1.6) if (Math.abs(x) > 6.5) B.ball('plant', pick(['#355b2f', '#2f4f2a']), 0.6, [x, 0.42, 15.9], 1, [1, 0.7, 0.8]);
  // lamp posts
  for (const [x, z] of [[-3.2, 24], [3.2, 24], [-3.2, 32], [3.2, 32], [-11, 17], [11, 17]]) {
    B.cyl('metal', '#2a2d31', 0.06, 0.08, 4.2, [x, 2.1, z], 8);
    B.box('light', '#ffd9a0', [0.36, 0.18, 0.36], [x, 4.25, z]);
    B.box('metal', '#2a2d31', [0.46, 0.06, 0.46], [x, 4.37, z]);
  }
  // flagpole
  B.cyl('metal', '#c9ccd0', 0.05, 0.08, 10, [8, 5, 21], 10);
  B.box('fabric', '#2a4f86', [1.7, 1.05, 0.02], [8.9, 9.3, 21]);
  // benches on the plaza
  for (const x of [-8, 8]) {
    B.box('wood', '#8a6243', [2.2, 0.07, 0.5], [x, 0.46, 26.5]);
    B.box('metal', '#2a2d31', [0.06, 0.44, 0.45], [x - 0.9, 0.22, 26.5]);
    B.box('metal', '#2a2d31', [0.06, 0.44, 0.45], [x + 0.9, 0.22, 26.5]);
  }
}

function shell(B, decal) {
  B.span('floor', '#9b958b', [-29.15, -0.3, -15.15], [29.15, 0, 15.15]);
  // exterior walls with real ground-floor openings
  const fw = [-26.4, -23.2, -20.0, -15.0, -11.75, -8.5, 8.5, 11.75, 15.0, 20.0, 23.2, 26.4];
  const front = fw.map((x) => ({ a: x - 1.2, b: x + 1.2, y0: 1.0, y1: 3.1 }));
  front.push({ a: -5.6, b: 5.6, y0: 0, y1: 9.6 });
  wall(B, 'shell', FACADE, -29.15, 15, 29.15, 15, 0, H, TW, front);
  wall(B, 'wall', WALL, -29, 14.83, -6, 14.83, 0, C, 0.04, front);
  wall(B, 'wall', WALL, 6, 14.83, 29, 14.83, 0, C, 0.04, front);
  for (const x of fw) pane(B, true, 15, x - 1.2, x + 1.2, 1.0, 3.1, 1);

  const libW = [-26, -22.6, -19.2, -15.8];
  const gymW = [-9.5, -5.5, -1.5, 2.5, 6.5];
  const rear = [...libW.map((x) => ({ a: x - 1.2, b: x + 1.2, y0: 1, y1: 3.1 })), ...gymW.map((x) => ({ a: x - 1.5, b: x + 1.5, y0: 6.2, y1: 9.2 }))];
  wall(B, 'shell', FACADE, -29.15, -15, 29.15, -15, 0, H, TW, rear);
  wall(B, 'wall', WALL, -29, -14.83, -12, -14.83, 0, C, 0.04, rear);
  wall(B, 'wall', '#dcd6cb', -12, -14.83, 10, -14.83, 0, H, 0.04, rear);
  wall(B, 'wall', '#3a3134', 10, -14.83, 29, -14.83, 0, H, 0.04, rear);
  for (const x of libW) pane(B, true, -15, x - 1.2, x + 1.2, 1, 3.1, 1);
  for (const x of gymW) pane(B, true, -15, x - 1.5, x + 1.5, 6.2, 9.2, 2);

  const west = [{ a: 9.8, b: 12.2, y0: 1, y1: 3.1 }, { a: -7.5, b: -5.1, y0: 1, y1: 3.1 }, { a: -2.4, b: 0, y0: 1, y1: 3.1 }];
  wall(B, 'shell', FACADE, -29, -15, -29, 15, 0, H, TW, west);
  wall(B, 'wall', WALL, -28.83, -15, -28.83, 15, 0, C, 0.04, west);
  for (const o of west) pane(B, false, -29, o.a, o.b, o.y0, o.y1, 1);
  const east = [{ a: 9.8, b: 12.2, y0: 1, y1: 3.1 }];
  wall(B, 'shell', FACADE, 29, -15, 29, 15, 0, H, TW, east);
  wall(B, 'wall', WALL, 28.83, 7, 28.83, 15, 0, C, 0.04, east);
  wall(B, 'wall', '#3a3134', 28.83, -15, 28.83, 3, 0, H, 0.04);
  for (const o of east) pane(B, false, 29, o.a, o.b, o.y0, o.y1, 1);

  // upper storey (outside only)
  for (const x of fw) fakeWin(B, 'front', x, 5.6, 8.3, 2.4);
  for (const x of libW) fakeWin(B, 'rear', x, 5.6, 8.3, 2.4);
  for (const x of [13, 16, 19, 22, 25]) fakeWin(B, 'rear', x, 1.2, 4.2, 0.9);
  for (const z of [11, -6.3, -1.2]) fakeWin(B, 'west', z, 5.6, 8.3, 2.4);
  fakeWin(B, 'east', 11, 5.6, 8.3, 2.4);

  // facade bands, fins, plinth, sunshades
  const band = (y0, y1, out, col) => {
    B.span('shell', col, [-29.3, y0, 15.1], [-5.6, y1, 15.15 + out]);
    B.span('shell', col, [5.6, y0, 15.1], [29.3, y1, 15.15 + out]);
    B.span('shell', col, [-29.3, y0, -15.15 - out], [29.3, y1, -15.1]);
    B.span('shell', col, [-29.15 - out, y0, -15.15], [-29.1, y1, 15.15]);
    B.span('shell', col, [29.1, y0, -15.15], [29.15 + out, y1, 15.15]);
  };
  band(0, 0.5, 0.06, '#5b5a57');
  band(4.3, 4.7, 0.16, DARK);
  for (const x of [-29.05, -17.5, -6.05, 6.05, 17.5, 29.05]) B.span('shell', DARK, [x - 0.16, 0, 15.1], [x + 0.16, H + 0.9, 15.5]);
  for (const x of fw) B.span('metal', FRAME, [x - 1.35, 3.3, 15.15], [x + 1.35, 3.38, 15.85]);
  // roof, parapet, plant
  B.span('ceil', '#d4d1cb', [-29.15, H, -15.15], [29.15, H + 0.3, 15.15]);
  B.span('shell', '#3b3e43', [-29, H + 0.3, -15], [29, H + 0.33, 15]);
  for (const [a, b] of [[[-29.15, H, 14.85], [29.15, H + 0.95, 15.15]], [[-29.15, H, -15.15], [29.15, H + 0.95, -14.85]], [[-29.15, H, -15.15], [-28.85, H + 0.95, 15.15]], [[28.85, H, -15.15], [29.15, H + 0.95, 15.15]]]) B.span('shell', FACADE, a, b);
  for (const [a, b] of [[[-29.25, H + 0.95, 14.8], [29.25, H + 1.05, 15.25]], [[-29.25, H + 0.95, -15.25], [29.25, H + 1.05, -14.8]], [[-29.25, H + 0.95, -15.25], [-28.8, H + 1.05, 15.25]], [[28.8, H + 0.95, -15.25], [29.25, H + 1.05, 15.25]]]) B.span('shell', DARK, a, b);
  for (const [x, z] of [[-20, -6], [14, -8], [2, -10]]) {
    B.box('metal', '#8b8f95', [3.2, 1.6, 2.2], [x, H + 1.1, z]);
    B.cyl('metal', '#5d6167', 0.6, 0.6, 0.1, [x - 0.8, H + 1.95, z], 16);
    B.cyl('metal', '#5d6167', 0.6, 0.6, 0.1, [x + 0.8, H + 1.95, z], 16);
  }
  B.span('shell', FACADE, [-2.5, H, 2], [2.5, H + 3.2, 6]);
  // solar panels over the south wing
  for (const x0 of [-26, 8.2]) for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) B.box('metal', '#1c2840', [1.8, 0.05, 1.0], [x0 + i * 2.0, H + 0.9, 8.6 + r * 1.9], [-0.42, 0, 0]);

  // big name on the rear wall of the hall, seen first from the sports field
  decal(TX.signTex('AIDLENS ACADEMY', { bg: '#cfc6b6', fg: '#2c2e33', size: 74, spacing: 22 }), 15, 1.9, [19.5, 6.6, -15.18], Math.PI);
  // sports track behind the school
  decal(TX.trackTex(), 74, 37, [0, 0.03, -42], 0, { flat: true });
}

function lobby(B, decal) {
  B.span('floor', '#8a8377', [-5.9, 0, 7.1], [5.9, 0.012, 14.85]);
  // lobby side walls (full height) and the wall above the corridor ceiling
  wall(B, 'wall', WALL, -6, 7, -6, 15, 0, H, 0.2);
  wall(B, 'wall', WALL, 6, 7, 6, 15, 0, H, 0.2);
  B.span('wall', WALL, [-6, C + 0.2, 6.9], [6, H, 7.1]);
  // glass curtain wall
  const xs = [-5.6, -3.6, -1.6, 1.6, 3.6, 5.6], ys = [0, 3.2, 6.4, 9.6];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < 3; j++) {
    if (i === 2 && j === 0) continue; // door opening
    B.box('glass', GLASS, [xs[i + 1] - xs[i], 3.2, 0.03], [(xs[i] + xs[i + 1]) / 2, ys[j] + 1.6, 15]);
  }
  for (const x of xs) B.box('metal', FRAME, [0.1, 9.6, 0.3], [x, 4.8, 15]);
  B.box('metal', FRAME, [0.08, 6.4, 0.22], [0, 6.4, 15]);
  for (const y of ys) B.box('metal', FRAME, [11.3, 0.1, 0.3], [0, y, 15]);
  for (const x of [-2.35, 2.35]) { // open sliding doors, parked beside the opening
    B.box('glass', GLASS, [1.5, 3.1, 0.03], [x, 1.56, 14.78]);
    B.box('metal', FRAME, [1.5, 0.08, 0.06], [x, 3.08, 14.78]);
    B.box('metal', FRAME, [1.5, 0.08, 0.06], [x, 0.04, 14.78]);
  }
  // canopy and sign
  B.span('shell', DARK, [-4.6, 3.75, 15.15], [4.6, 4.05, 19.2]);
  B.span('shell', DARK, [-4.6, 3.5, 19.0], [4.6, 4.2, 19.2]);
  decal(TX.signTex('AIDLENS ACADEMY'), 8.2, 0.58, [0, 3.85, 19.21]);
  for (const x of [-4.2, 4.2]) B.cyl('metal', '#2a2d31', 0.12, 0.12, 3.75, [x, 1.875, 18.8], 14);
  for (const x of [-2.4, 0, 2.4]) B.cyl('light', WARM, 0.22, 0.22, 0.02, [x, 3.73, 17.2], 18);
  B.span('paving', '#5f5c57', [-3, 0, 15.15], [3, 0.03, 18.8]);
  // reception, benches, trophies
  B.span('wood', '#6e4e35', [3.7, 0, 9], [5.5, 1.05, 12.6]);
  B.span('painted', '#efece6', [3.6, 1.05, 8.9], [5.6, 1.1, 12.7]);
  B.box('metal', '#24272c', [0.05, 0.36, 0.55], [4.4, 1.33, 10.3], [0, 0, -0.2]);
  B.box('screen', '#3c5d87', [0.02, 0.3, 0.5], [4.37, 1.33, 10.3], [0, 0, -0.2]);
  officeChair(B, 5.0, 10.6, Math.PI / 2);
  for (const z of [10.2, 12.8]) {
    B.box('wood', '#8a6243', [0.55, 0.08, 2.0], [-4.6, 0.46, z]);
    B.box('metal', '#2a2d31', [0.5, 0.42, 0.06], [-4.6, 0.21, z - 0.85]);
    B.box('metal', '#2a2d31', [0.5, 0.42, 0.06], [-4.6, 0.21, z + 0.85]);
  }
  plant(B, -5.2, 14.2, 1.3); plant(B, 5.2, 14.2, 1.3); plant(B, -5.2, 7.9, 1.1); plant(B, 5.2, 7.9, 1.1);
  B.span('wood', '#5c412d', [-5.88, 0, 8.4], [-5.3, 0.9, 9.6]);
  B.span('glass', GLASS, [-5.88, 0.9, 8.4], [-5.3, 2.4, 9.6]);
  for (const y of [1.0, 1.55]) for (const z of [8.65, 9.0, 9.35]) {
    B.cyl('metal', '#d2a74a', 0.05, 0.08, 0.28, [-5.6, y + 0.14, z], 10);
    B.ball('metal', '#d2a74a', 0.08, [-5.6, y + 0.33, z], 1);
  }
  // pendant rings in the double-height space
  for (const [x, z] of [[-2.5, 10], [2.5, 12.5], [0, 9]]) {
    B.cyl('metal', '#2a2d31', 0.008, 0.008, H - 7.3, [x, 7.3 + (H - 7.3) / 2, z], 4);
    B.cyl('light', WARM, 0.55, 0.55, 0.05, [x, 7.3, z], 24);
    B.cyl('painted', '#2a2d31', 0.62, 0.62, 0.04, [x, 7.34, z], 24);
  }
  decal(TX.welcomeTex(), 7.6, 2.4, [0, 6.9, 7.12]);
}

function corridor(B, decal) {
  B.span('floor', '#b7b1a6', [-28.85, 0, 3.1], [28.85, 0.012, 6.9]);
  for (const z of [4.1, 5.9]) B.span('floor', '#6d88a8', [-28.85, 0.012, z - 0.05], [28.85, 0.016, z + 0.05]);
  const south = [{ a: -20.5, b: -18.3, y0: 0, y1: 2.5 }, { a: -9.6, b: -7.4, y0: 0, y1: 2.5 }];
  const southE = [{ a: 7.4, b: 9.6, y0: 0, y1: 2.5 }, { a: 19, b: 22, y0: 0, y1: 2.5 }];
  wall(B, 'wall', WALL, -29, 7, -6, 7, 0, H, 0.2, south);
  wall(B, 'wall', WALL, 6, 7, 29, 7, 0, H, 0.2, southE);
  const north = [{ a: -21.5, b: -18.5, y0: 0, y1: 2.6 }, { a: -2.5, b: 1.5, y0: 0, y1: 2.6 }, { a: 17.5, b: 21.5, y0: 0, y1: 2.6 }];
  wall(B, 'wall', WALL, -29, 3, 29, 3, 0, H, 0.2, north);
  for (const o of [...south, ...southE]) { B.span('wood', '#6b4b33', [o.a - 0.06, 0, 6.88], [o.a, 2.56, 7.12]); B.span('wood', '#6b4b33', [o.b, 0, 6.88], [o.b + 0.06, 2.56, 7.12]); B.span('wood', '#6b4b33', [o.a - 0.06, 2.5, 6.88], [o.b + 0.06, 2.56, 7.12]); }
  for (const o of north) { B.span('metal', FRAME, [o.a - 0.06, 0, 2.88], [o.a, 2.66, 3.12]); B.span('metal', FRAME, [o.b, 0, 2.88], [o.b + 0.06, 2.66, 3.12]); B.span('metal', FRAME, [o.a - 0.06, 2.6, 2.88], [o.b + 0.06, 2.66, 3.12]); }
  // ceilings for the corridor and south rooms
  B.span('ceil', CEIL, [-29, C, 3], [29, C + 0.2, 7]);
  B.span('ceil', CEIL, [-29, C, 7], [-6, C + 0.2, 15]);
  B.span('ceil', CEIL, [6, C, 7], [29, C + 0.2, 15]);
  ceilingPanels(B, range(-27, 27, 3).filter((x) => Math.abs(x) > 5), [5]);
  for (const x of [-4.5, 0, 4.5]) B.box('light', WARM, [1.15, 0.03, 0.55], [x, C - 0.03, 5]);

  lockers(B, -28.6, -6.2, 6.9, -1, [[-20.5, -18.3], [-9.6, -7.4]], '#2f5d8c');
  lockers(B, 6.2, 28.6, 6.9, -1, [[7.4, 9.6], [19, 22]], '#2f5d8c');
  lockers(B, -28.6, 28.6, 3.1, 1, [[-21.5, -18.5], [-2.5, 1.5], [17.5, 21.5], [-12.6, -11.4], [9.4, 10.6]], '#8f3b34');
  // notice boards above the lockers
  for (const x of [-25, -15, -6.5, 6, 14.5, 25]) {
    B.box('wood', '#b48b5d', [2.2, 1.0, 0.03], [x, 2.75, 3.12]);
    for (let i = 0; i < 6; i++) B.box('painted', pick(['#f4efe3', '#f2d36b', '#9fc6e8', '#f3a99b', '#bfe0b0']), [0.32, 0.42, 0.01], [x - 0.8 + i * 0.32 + (rnd() - 0.5) * 0.06, 2.75 + (rnd() - 0.5) * 0.35, 3.14], [0, 0, (rnd() - 0.5) * 0.12]);
  }
  const sign = (label, x, z, rotY) => decal(TX.signTex(label, { bg: '#20324a', fg: '#f7f2ea', w: 512, h: 128, size: 50, spacing: 6 }), 1.7, 0.42, [x, 3.05, z], rotY);
  sign('Free money', -19.4, 6.88, Math.PI);
  sign('Reading', -8.5, 6.88, Math.PI);
  sign('Renewal', 8.5, 6.88, Math.PI);
  sign('Real price', 20.5, 6.88, Math.PI);
  sign('Loans', -20, 3.12, 0);
  sign('Work-study', -0.5, 3.12, 0);
  sign('4-year plan', 19.5, 3.12, 0);
  for (const x of [-28.7, 28.7]) B.box('light', '#39d17a', [0.04, 0.22, 0.5], [x, 3.4, 5]);
  B.cyl('painted', '#c0322b', 0.08, 0.08, 0.5, [-12, 1.1, 6.7], 10);
  B.box('metal', '#bfc3c7', [0.5, 0.35, 0.3], [12, 0.9, 6.72]);
}

function classroom(B, decal) {
  const x0 = -29, x1 = -17.5;
  B.span('floor', '#b49e80', [x0 + 0.15, 0, 7.1], [x1, 0.012, 14.85]);
  wall(B, 'wall', '#e9e2d4', x1, 7, x1, 15, 0, C, 0.2, [{ a: 10, b: 12.2, y0: 0, y1: 2.5 }]);
  ceilingPanels(B, [-26, -22.5, -19.5], [9.5, 12.5]);
  for (const x of [-25.6, -23.8, -22.0, -20.2]) for (const z of [8.9, 10.5, 12.1, 13.7]) {
    const f = at(B, x, z, Math.PI / 2);
    f.box('wood', '#c49a6c', [0.7, 0.035, 0.5], 0, 0.74, 0);
    for (const [lx, lz] of [[-0.32, -0.22], [0.32, -0.22], [-0.32, 0.22], [0.32, 0.22]]) f.box('metal', '#8d9298', [0.025, 0.72, 0.025], lx, 0.36, lz);
    if (rnd() < 0.7) f.box('fabric', pick(['#e9e3d3', '#3e6aa0', '#b9483b', '#f0c757']), [0.21, 0.015, 0.28], (rnd() - 0.5) * 0.3, 0.765, (rnd() - 0.5) * 0.1, [0, rnd() - 0.5, 0]);
    chair(B, x + 0.46, z, Math.PI / 2, pick(['#3d6fae', '#3d6fae', '#2f8a77']));
    if (rnd() < 0.35) B.box('fabric', pick(['#2b3a55', '#7a2f2f', '#3f5a3a', '#222']), [0.18, 0.38, 0.3], [x + 0.55, 0.19, z + 0.42]);
  }
  // teacher desk, globe, board
  const t = at(B, -27.3, 13.0, -Math.PI / 2);
  t.box('wood', '#7c5638', [1.5, 0.05, 0.75], 0, 0.76, 0);
  t.box('wood', '#6a4a30', [1.45, 0.6, 0.03], 0, 0.45, -0.35);
  t.box('wood', '#6a4a30', [0.04, 0.74, 0.72], -0.72, 0.37, 0);
  t.box('wood', '#6a4a30', [0.4, 0.74, 0.72], 0.53, 0.37, 0);
  t.box('metal', '#2a2d31', [0.34, 0.015, 0.24], -0.2, 0.79, 0.05);
  t.box('metal', '#2a2d31', [0.34, 0.22, 0.01], -0.2, 0.9, 0.17, [0.25, 0, 0]);
  B.ball('painted', '#3d78b8', 0.16, [-27.4, 1.1, 12.5], 2);
  B.cyl('metal', '#b9a06a', 0.05, 0.08, 0.2, [-27.4, 0.88, 12.5], 10);
  officeChair(B, -28.0, 13.0, -Math.PI / 2);
  B.box('metal', '#9aa0a6', [0.05, 1.5, 5.0], [-28.79, 1.9, 11]);
  B.box('metal', '#9aa0a6', [0.12, 0.04, 4.6], [-28.73, 1.14, 11]);
  decal(TX.noteTex(1024, 288, { bg: '#f7f7f4', fg: '#2a2a2a', accent: '#1f4fa3', title: 'Today: free money vs. loans', rows: [['Grants + scholarships', 'free'], ['Loans', 'paid back'], ['Work-study', 'earned']] }), 4.8, 1.35, [-28.76, 1.9, 11], Math.PI / 2);
  B.cyl('painted', '#f4f2ee', 0.2, 0.2, 0.04, [-28.78, 3.35, 13.7], 20, [0, 0, Math.PI / 2]);
  B.cyl('metal', '#2a2d31', 0.22, 0.22, 0.03, [-28.8, 3.35, 13.7], 20, [0, 0, Math.PI / 2]);
  // posters and a cork board on the corridor wall
  for (const [x, col] of [[-27.2, '#e7b04a'], [-25.9, '#5b8fc7'], [-24.6, '#d4614f']]) B.box('painted', col, [0.9, 1.2, 0.01], [x, 2.3, 7.11]);
  B.box('wood', '#b48b5d', [3, 1.2, 0.03], [-22.4, 2.2, 7.12]);
  // bookshelf on the back wall
  B.span('wood', '#6f5139', [-17.64, 0, 12.6], [-17.6, 1.8, 14.8]);
  for (const z of [12.6, 14.77]) B.span('wood', '#8b6a4b', [-17.95, 0, z], [-17.6, 1.8, z + 0.03]);
  B.span('wood', '#8b6a4b', [-17.95, 1.77, 12.6], [-17.6, 1.8, 14.8]);
  for (const y of [0.05, 0.62, 1.2]) { B.span('wood', '#8b6a4b', [-17.95, y, 12.6], [-17.62, y + 0.03, 14.8]); shelfBooks(B, false, 12.65, 14.75, y + 0.03, -17.78, 0, 0.45); }
  plant(B, -28.3, 14.4, 0.9);
}

function computerLab(B, decal) {
  B.span('fabric', '#5a6068', [-17.4, 0, 7.1], [-6.1, 0.012, 14.85]);
  ceilingPanels(B, [-15.5, -12, -8.5], [9.5, 12.5]);
  for (const z of [9.4, 11.4, 13.4]) {
    B.span('painted', '#e7e4dd', [-15.95, 0.72, z - 0.38], [-9.65, 0.76, z + 0.38]);
    for (const x of [-15.9, -12.8, -9.7]) for (const dz of [-0.33, 0.33]) B.box('metal', '#8d9298', [0.04, 0.72, 0.04], [x, 0.36, z + dz]);
    B.span('painted', '#c9c5bd', [-15.95, 0.3, z - 0.37], [-9.65, 0.72, z - 0.34]);
    for (const x of [-15.2, -13.6, -12.0, -10.4]) {
      const f = at(B, x, z, 0);
      f.box('metal', '#1e2125', [0.6, 0.38, 0.03], 0, 1.13, -0.18);
      f.box('screen', pick(['#3f6fb8', '#2c7f8c', '#41548f', '#26496f']), [0.56, 0.33, 0.01], 0, 1.13, -0.163);
      f.box('metal', '#2a2d31', [0.05, 0.18, 0.05], 0, 0.85, -0.2);
      f.box('metal', '#2a2d31', [0.22, 0.015, 0.16], 0, 0.77, -0.2);
      f.box('painted', '#2b2e33', [0.44, 0.02, 0.15], 0, 0.77, 0.05);
      f.box('painted', '#2b2e33', [0.06, 0.02, 0.1], 0.3, 0.77, 0.07);
      f.box('painted', '#24272b', [0.2, 0.44, 0.45], 0.2, 0.22, -0.1);
      f.box('light', '#5fb1ff', [0.01, 0.01, 0.01], 0.2, 0.4, 0.125);
      officeChair(B, x, z + 0.62, 0);
    }
  }
  decal(TX.noteTex(1024, 576, { bg: '#0f1a2e', fg: '#d6deeb', accent: '#7fb4ff', title: 'Reading your letter', rows: [['Federal Pell Grant', 'free money'], ['Direct Subsidized Loan', 'loan'], ['Federal Work-Study', 'job'], ['Parent PLUS Loan', 'loan']] }), 3.6, 2.0, [-13, 2.45, 7.12], 0, { glow: true });
  B.box('painted', '#e9e6df', [0.4, 0.15, 0.35], [-13, C - 0.25, 10.5]);
  B.box('metal', '#2a2d31', [0.05, 0.2, 0.05], [-13, C - 0.1, 10.5]);
  const t = at(B, -15.8, 8.0, 0);
  t.box('wood', '#7c5638', [1.4, 0.04, 0.7], 0, 0.75, 0);
  t.box('wood', '#6a4a30', [1.36, 0.72, 0.03], 0, 0.37, -0.33);
  // server rack
  B.span('metal', '#1b1d21', [-6.95, 0, 13.2], [-6.15, 2.0, 14.6]);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) B.box('light', pick(['#3ddc84', '#3ddc84', '#4fa3ff', '#ffb02e']), [0.01, 0.015, 0.03], [-6.955, 0.3 + i * 0.18, 13.5 + j * 0.06]);
}

function scienceLab(B, decal) {
  B.span('floor', '#cbc7bf', [6.1, 0, 7.1], [17.4, 0.012, 14.85]);
  wall(B, 'wall', '#e4e8e6', 17.5, 7, 17.5, 15, 0, C, 0.2, [{ a: 10, b: 12.2, y0: 0, y1: 2.5 }]);
  ceilingPanels(B, [8.5, 12, 15.5], [9.5, 12.5]);
  const liquid = ['#3fb6e0', '#7bd35d', '#f2a33a', '#e3557d', '#a77bd8'];
  for (const [x, z] of [[10.8, 9.7], [14.0, 9.7], [10.8, 12.7], [14.0, 12.7]]) {
    B.span('painted', '#e9e7e2', [x - 1.1, 0.08, z - 0.55], [x + 1.1, 0.88, z + 0.55]);
    B.span('painted', '#2a2d31', [x - 1.05, 0, z - 0.5], [x + 1.05, 0.08, z + 0.5]);
    B.span('painted', '#1d2125', [x - 1.12, 0.88, z - 0.57], [x + 1.12, 0.92, z + 0.57]);
    for (const dz of [-0.555, 0.555]) for (const dx of [-0.55, 0.55]) B.box('metal', '#9aa0a6', [0.08, 0.02, 0.01], [x + dx, 0.7, z + dz]);
    B.box('metal', '#aab0b6', [0.5, 0.02, 0.36], [x, 0.925, z]);
    B.cyl('metal', '#c9ccd0', 0.015, 0.015, 0.4, [x, 1.12, z], 8);
    B.box('metal', '#c9ccd0', [0.2, 0.025, 0.025], [x + 0.09, 1.31, z]);
    for (const dx of [-0.8, 0.8]) B.cyl('painted', '#d5a321', 0.02, 0.02, 0.12, [x + dx, 0.98, z], 8);
    // microscope
    const m = at(B, x - 0.6, z - 0.2, rnd() * 3);
    m.box('painted', '#1f2226', [0.16, 0.03, 0.2], 0, 0.935, 0);
    m.box('painted', '#e8e6e1', [0.05, 0.28, 0.05], 0, 1.07, 0.06);
    m.cyl('painted', '#2a2d31', 0.025, 0.025, 0.18, 0, 1.18, -0.02, 10, [0.5, 0, 0]);
    // beakers and a flask
    for (let i = 0; i < 3; i++) {
      const bx = x + 0.4 + i * 0.13, bz = z + 0.22 * (i % 2 ? 1 : -1);
      const liq = pick(liquid);
      B.cyl('glass', '#e6f1f6', 0.045, 0.045, 0.14, [bx, 0.99, bz], 12);
      B.cyl('light', liq, 0.04, 0.04, 0.07, [bx, 0.955, bz], 12);
    }
    B.ball('glass', '#e6f1f6', 0.07, [x - 0.2, 0.99, z + 0.25], 1);
    B.ball('light', pick(liquid), 0.05, [x - 0.2, 0.97, z + 0.25], 1);
    B.cyl('glass', '#e6f1f6', 0.02, 0.02, 0.12, [x - 0.2, 1.11, z + 0.25], 8);
    for (const [dx, dz] of [[-0.6, -0.85], [0.6, -0.85], [-0.6, 0.85], [0.6, 0.85]]) {
      B.cyl('painted', '#2b2e33', 0.17, 0.17, 0.04, [x + dx, 0.64, z + dz], 14);
      B.cyl('metal', '#8d9298', 0.025, 0.06, 0.62, [x + dx, 0.31, z + dz], 8);
    }
  }
  // fume hood on the corridor wall
  B.span('painted', '#e3e5e4', [12, 0, 7.1], [15, 0.9, 7.95]);
  B.span('painted', '#e3e5e4', [11.9, 0.9, 7.1], [12.05, 2.45, 7.95]);
  B.span('painted', '#e3e5e4', [14.95, 0.9, 7.1], [15.1, 2.45, 7.95]);
  B.span('painted', '#e3e5e4', [11.9, 2.0, 7.1], [15.1, 2.45, 7.95]);
  B.span('glass', GLASS, [12.05, 1.25, 7.9], [14.95, 2.0, 7.93]);
  B.box('light', WARM, [2.8, 0.02, 0.6], [13.5, 1.98, 7.5]);
  decal(TX.noteTex(1024, 600, { bg: '#f3f1ec', fg: '#23262b', accent: '#2f8a46', title: 'Will the grant renew?', rows: [['Grants, year 1', '$12,800'], ['Year 2', 'not stated'], ['If they stop', '$38,400 more']] }), 2.9, 1.4, [13.5, 3.25, 7.12]);
  // cabinets and bottles under the windows
  B.span('painted', '#e9e7e2', [7, 0, 14.2], [17, 0.88, 14.82]);
  B.span('painted', '#1d2125', [7, 0.88, 14.18], [17, 0.92, 14.82]);
  for (let x = 7.3; x < 16.8; x += 0.35 + rnd() * 0.4) B.cyl(rnd() < 0.5 ? 'glass' : 'painted', pick(['#e6f1f6', '#6b4a2b', '#2f6f8f', '#e6f1f6']), 0.04, 0.05, 0.22, [x, 1.03, 14.5], 10);
  // high shelves on the side wall
  for (const [z0, z1] of [[7.4, 9.6], [12.6, 14.1]]) for (const y of [1.6, 2.1, 2.6]) {
    B.span('wood', '#8b6a4b', [17.1, y, z0], [17.4, y + 0.03, z1]);
    for (let z = z0 + 0.1; z < z1 - 0.1; z += 0.18) B.cyl(rnd() < 0.6 ? 'glass' : 'light', pick(['#e6f1f6', ...liquid]), 0.05, 0.05, 0.16, [17.25, y + 0.11, z], 10);
  }
}

function cafeteria(B, decal) {
  for (let x = 17.6; x < 28.8; x += 0.6) for (let z = 7.1; z < 14.8; z += 0.6) {
    const odd = (Math.round((x - 17.6) / 0.6) + Math.round((z - 7.1) / 0.6)) % 2;
    B.span('floor', odd ? '#b8ae9c' : '#dcd5c7', [x, 0, z], [Math.min(x + 0.6, 28.83), 0.012, Math.min(z + 0.6, 14.83)]);
  }
  const trayCols = ['#c8553d', '#2f8a77', '#e2b33c', '#3d6fae'];
  for (const z of [9.5, 11.6, 13.7]) for (const xc of [20.9, 24.6]) {
    B.span('painted', '#ebe6db', [xc - 1.5, 0.74, z - 0.45], [xc + 1.5, 0.78, z + 0.45]);
    for (const dx of [-1.3, 1.3]) B.box('metal', '#8d9298', [0.06, 0.74, 0.7], [xc + dx, 0.37, z]);
    for (const dz of [-0.75, 0.75]) {
      B.span('painted', z === 11.6 ? '#2f8a77' : '#c8553d', [xc - 1.5, 0.43, z + dz - 0.17], [xc + 1.5, 0.47, z + dz + 0.17]);
      for (const dx of [-1.3, 1.3]) B.box('metal', '#8d9298', [0.05, 0.43, 0.25], [xc + dx, 0.215, z + dz]);
    }
    for (let i = 0; i < 4; i++) if (rnd() < 0.65) {
      const tx = xc - 1.1 + i * 0.73, tz = z + (rnd() < 0.5 ? -0.22 : 0.22);
      B.box('painted', pick(trayCols), [0.45, 0.02, 0.32], [tx, 0.79, tz]);
      B.cyl('painted', '#f7f5f0', 0.11, 0.09, 0.02, [tx - 0.08, 0.81, tz], 16);
      B.ball('painted', pick(['#e0a23a', '#7fa94c', '#c44b3a']), 0.06, [tx - 0.08, 0.85, tz], 1, [1, 0.6, 1]);
      B.cyl('painted', pick(['#ffffff', '#f0c757']), 0.035, 0.03, 0.1, [tx + 0.14, 0.85, tz + 0.06], 10);
      if (rnd() < 0.5) B.ball('painted', pick(['#c5302a', '#8dbb3a']), 0.04, [tx + 0.12, 0.83, tz - 0.08], 1);
    }
    for (const dx of [-0.9, 0.9]) {
      B.cyl('metal', '#2a2d31', 0.006, 0.006, 1.2, [xc + dx, C - 0.6, z], 4);
      B.cyl('painted', '#2a2d31', 0.08, 0.3, 0.26, [xc + dx, C - 1.32, z], 18);
      B.cyl('light', WARM, 0.27, 0.27, 0.01, [xc + dx, C - 1.46, z], 18);
    }
  }
  // serving counter
  B.span('metal', '#b9bdc1', [27.3, 0, 8.2], [28.7, 0.9, 14.2]);
  B.span('metal', '#d5d8db', [27.25, 0.9, 8.15], [28.75, 0.94, 14.25]);
  B.span('metal', '#9a9fa4', [26.95, 0.82, 8.2], [27.3, 0.85, 14.2]);
  const food = ['#d9a441', '#9b3d2a', '#e8dcc0', '#5f8a3a', '#c97f3a'];
  for (let i = 0; i < 6; i++) B.box('painted', food[i % 5], [0.5, 0.05, 0.8], [28.0, 0.95, 8.8 + i * 0.95]);
  B.span('glass', GLASS, [27.32, 1.25, 8.2], [27.36, 1.55, 14.2]);
  for (const z of [8.3, 11.2, 14.1]) B.box('metal', '#c9ccd0', [0.03, 0.62, 0.03], [27.34, 1.25, z]);
  for (let i = 0; i < 8; i++) B.box('painted', pick(trayCols), [0.45, 0.015, 0.33], [27.6, 0.95 + i * 0.018, 7.7]);
  B.span('metal', '#b9bdc1', [27.3, 0, 7.4], [28.0, 0.94, 8.0]);
  decal(TX.noteTex(768, 384, { bg: '#1d2a24', fg: '#f4efe2', accent: '#f2c46d', title: 'The real price', rows: [['Letter says', '$9,900'], ['+ loans', '$11,500'], ['+ work-study', '$2,500'], ['= one year', '$23,900']] }), 3.2, 1.6, [28.79, 2.6, 11.2], -Math.PI / 2);
  // vending machine and bins
  B.span('painted', '#1c1f24', [17.6, 0, 7.3], [18.4, 1.9, 8.2]);
  B.span('light', '#9fd0ff', [18.41, 0.7, 7.4], [18.42, 1.8, 8.0]);
  for (const [z, col] of [[13.4, '#2f6fa8'], [13.9, '#3d8a46'], [14.4, '#5a5f66']]) B.cyl('painted', col, 0.2, 0.2, 0.8, [17.85, 0.4, z], 14);
  plant(B, 28.3, 14.4, 0.9);
}

function library(B, decal) {
  B.span('fabric', '#4f5f6f', [-28.83, 0, -14.83], [-12.1, 0.012, 2.9]);
  decal(TX.signTex('LOANS ARE PAID BACK', { bg: '#20324a', fg: '#f7f2ea', size: 58, spacing: 8 }), 2.6, 0.33, [-28.78, 2.55, -8.9], Math.PI / 2);
  wall(B, 'wall', '#e6dfd2', -12, -15, -12, 3, 0, H, 0.2);
  B.span('ceil', CEIL, [-29, C, -15], [-12, C + 0.2, 3]);
  ceilingPanels(B, [-26, -22, -18, -14.5], [-12, -8, -4, 0]);
  const shelf = (xa, xb, z) => {
    B.span('wood', '#7b5a3e', [xa, 0, z - 0.25], [xa + 0.05, 2.2, z + 0.25]);
    B.span('wood', '#7b5a3e', [xb - 0.05, 0, z - 0.25], [xb, 2.2, z + 0.25]);
    B.span('wood', '#6a4c34', [xa, 0, z - 0.02], [xb, 2.2, z + 0.02]);
    for (const y of [0.06, 0.5, 0.94, 1.38, 1.82, 2.17]) B.span('wood', '#7b5a3e', [xa, y, z - 0.25], [xb, y + 0.03, z + 0.25]);
    for (const y of [0.09, 0.53, 0.97, 1.41, 1.85]) for (const side of [-0.13, 0.13]) shelfBooks(B, true, xa + 0.05, xb - 0.05, y, z, side, 0.4);
  };
  for (const z of [-12.8, -10.2, -7.6, -5.0, -2.4]) shelf(-28.3, -22.8, z);
  B.span('wood', '#7b5a3e', [-27.6, 0, -14.8], [-22.2, 0.9, -14.4]);
  for (const y of [0.05, 0.47]) shelfBooks(B, true, -27.5, -22.3, y, -14.6, 0, 0.36);
  for (const z of [-10.6, -6.6]) {
    B.span('wood', '#8a6242', [-17.8, 0.74, z - 0.6], [-15.2, 0.79, z + 0.6]);
    for (const [dx, dz] of [[-1.2, -0.5], [1.2, -0.5], [-1.2, 0.5], [1.2, 0.5]]) B.box('wood', '#6a4a30', [0.06, 0.74, 0.06], [-16.5 + dx, 0.37, z + dz]);
    for (const dx of [-0.8, 0, 0.8]) for (const s of [-1, 1]) {
      const f = at(B, -16.5 + dx, z + s * 0.85, s > 0 ? 0 : Math.PI);
      f.box('wood', '#7a5639', [0.44, 0.05, 0.42], 0, 0.46, 0);
      f.box('wood', '#7a5639', [0.44, 0.45, 0.04], 0, 0.72, 0.2);
      for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) f.box('wood', '#5c412d', [0.04, 0.46, 0.04], lx, 0.23, lz);
    }
    for (const dx of [-0.8, 0.8]) {
      B.cyl('metal', '#b9953f', 0.07, 0.07, 0.02, [-16.5 + dx, 0.8, z], 10);
      B.cyl('metal', '#b9953f', 0.012, 0.012, 0.32, [-16.5 + dx, 0.96, z], 6);
      B.box('painted', '#2f6b48', [0.34, 0.08, 0.14], [-16.5 + dx, 1.13, z]);
      B.box('light', WARM, [0.3, 0.01, 0.1], [-16.5 + dx, 1.085, z]);
    }
    for (let i = 0; i < 3; i++) B.box('fabric', pick(['#7a2e2a', '#2c4a6e', '#e3ddd0']), [0.2, 0.03, 0.28], [-17.2 + rnd() * 1.4, 0.805, z + (rnd() - 0.5) * 0.6], [0, rnd(), 0]);
  }
  // circulation desk
  B.span('wood', '#5e4230', [-17.6, 0, 0.6], [-15.0, 1.05, 1.35]);
  B.span('painted', '#efece6', [-17.65, 1.05, 0.55], [-14.95, 1.1, 1.4]);
  B.box('metal', '#24272c', [0.5, 0.34, 0.04], [-16.0, 1.3, 1.05]);
  B.box('screen', '#3c5d87', [0.46, 0.3, 0.01], [-16.0, 1.3, 1.025]);
  // reading corner
  for (const x of [-19.6, -17.4]) {
    B.span('fabric', '#a65d3c', [x - 0.45, 0.05, -14.3], [x + 0.45, 0.45, -13.4]);
    B.span('fabric', '#a65d3c', [x - 0.45, 0.45, -14.35], [x + 0.45, 1.05, -14.1]);
    B.span('fabric', '#94522f', [x - 0.5, 0.05, -14.35], [x - 0.38, 0.7, -13.4]);
    B.span('fabric', '#94522f', [x + 0.38, 0.05, -14.35], [x + 0.5, 0.7, -13.4]);
  }
  B.cyl('wood', '#6a4a30', 0.3, 0.3, 0.04, [-18.5, 0.5, -13.6], 16);
  B.cyl('wood', '#6a4a30', 0.04, 0.04, 0.5, [-18.5, 0.25, -13.6], 8);
  B.span('fabric', '#7d4b39', [-21.5, 0.012, -14.6], [-15.5, 0.02, -12.2]);
  plant(B, -12.6, -14.3, 1.2); plant(B, -12.6, 2.3, 0.9); plant(B, -28.3, 2.3, 0.9);
  B.ball('painted', '#3d78b8', 0.25, [-14.2, 1.35, -14.0], 2);
  B.cyl('wood', '#5c412d', 0.12, 0.2, 1.1, [-14.2, 0.55, -14.0], 10);
}

function gym(B, decal) {
  B.span('floor', '#c99a62', [-11.9, 0, -14.83], [9.9, 0.012, 2.9]);
  decal(TX.courtTex(), 19.6, 12.2, [-1, 0.016, -7.5], 0, { flat: true, transparent: true });
  wall(B, 'wall', '#dcd6cb', 10, -15, 10, 3, 0, H, 0.2);
  // hoops
  for (const [bx, wallX, dir] of [[-10.35, -11.9, 1], [8.35, 9.9, -1]]) {
    B.box('glass', '#ffffff', [0.04, 1.05, 1.8], [bx, 3.45, -7.5]);
    B.box('painted', '#f4f2ee', [0.045, 0.05, 1.8], [bx, 3.95, -7.5]);
    B.box('painted', '#f4f2ee', [0.045, 0.05, 1.8], [bx, 2.95, -7.5]);
    B.box('painted', '#d2502a', [0.05, 0.45, 0.6], [bx + dir * 0.005, 3.22, -7.5]);
    B.cyl('painted', '#d2502a', 0.23, 0.23, 0.02, [bx + dir * 0.28, 3.05, -7.5], 20);
    B.cyl('glass', '#ffffff', 0.22, 0.14, 0.4, [bx + dir * 0.28, 2.84, -7.5], 12);
    for (const y of [3.6, 2.8]) B.span('metal', '#2a2d31', [Math.min(bx, wallX), y - 0.05, -7.6], [Math.max(bx, wallX), y + 0.05, -7.4]);
  }
  // bleachers either side of the door
  for (const [xa, xb] of [[-11.4, -3.2], [2.2, 9.4]]) for (let i = 0; i < 5; i++) {
    const z = -0.3 + 0.7 * i, top = 0.42 + 0.42 * i;
    B.span('painted', '#3a3e45', [xa, 0, z - 0.35], [xb, top, z + 0.35]);
    B.span('wood', '#b98a55', [xa, top, z - 0.35], [xb, top + 0.05, z]);
    if (i === 4) B.span('metal', '#8d9298', [xa, top + 0.9, 2.75], [xb, top + 0.95, 2.8]);
  }
  // wall pads, banners, scoreboard, lights, beams
  for (const z of [-13.4, -11.2, -9, -6, -3.8, -1.6]) {
    B.box('painted', '#2f5d8c', [0.08, 1.9, 2.1], [-11.85, 1.25, z]);
    B.box('painted', '#2f5d8c', [0.08, 1.9, 2.1], [9.85, 1.25, z]);
  }
  for (const [x, col] of [[-10, '#2f5d8c'], [-7, '#c8553d'], [-4, '#e2b33c'], [-1, '#2f5d8c'], [2, '#c8553d'], [5, '#e2b33c'], [8, '#2f5d8c']]) {
    B.box('fabric', col, [1.3, 2.1, 0.02], [x, 4.6, -14.8]);
    B.box('fabric', '#f4f2ee', [1.0, 0.08, 0.025], [x, 5.0, -14.79]);
    B.box('fabric', '#f4f2ee', [1.0, 0.08, 0.025], [x, 4.6, -14.79]);
  }
  B.box('metal', '#1c1e22', [0.2, 2.0, 4.3], [9.8, 6.8, -6]);
  decal(TX.noteTex(512, 224, { bg: '#0b0c0e', fg: '#f0f0f0', accent: '#ff4a2e', title: 'WORK-STUDY $2,500', rows: [['Paid', 'over the year'], ['Pays 1st bill', 'no']] }), 4, 1.75, [9.69, 6.8, -6], -Math.PI / 2, { glow: true });
  for (const x of [-8.5, -3.5, 1.5, 6.5]) for (const z of [-12, -7.5, -3]) {
    B.cyl('metal', '#2a2d31', 0.01, 0.01, 1.2, [x, 9.3, z], 4);
    B.cyl('painted', '#5f646b', 0.2, 0.45, 0.32, [x, 8.55, z], 18);
    B.cyl('light', '#fff6e8', 0.42, 0.42, 0.02, [x, 8.38, z], 18);
  }
  for (const x of [-9.5, -5, -0.5, 4, 8.5]) B.box('metal', '#5c6168', [0.25, 0.55, 18], [x, 9.7, -6]);
  // ball cart
  B.span('metal', '#8d9298', [8.2, 0.15, -2.1], [9.4, 0.18, -1.4]);
  for (let i = 0; i < 6; i++) B.ball('painted', '#c9622c', 0.12, [8.4 + (i % 3) * 0.4, 0.31, -1.95 + Math.floor(i / 3) * 0.4], 1);
  for (const [x, z] of [[-3, -9], [4.5, -4.2]]) B.ball('painted', '#c9622c', 0.12, [x, 0.13, z], 1);
}

function hall(B, decal) {
  B.span('fabric', '#4a2a30', [10.1, 0, -14.83], [24.4, 0.012, 2.9]);
  B.span('wall', '#2f2729', [10.1, 0, -14.83], [10.14, H, 2.9]);
  // stage
  B.span('wood', '#5b4130', [24.4, 0, -14.83], [28.83, 1.0, 2.9]);
  B.span('painted', '#1c1a1b', [24.38, 0, -13.2], [24.42, 0.98, 1.2]);
  for (let i = 0; i < 3; i++) B.span('wood', '#5b4130', [23.5 + i * 0.3, 0, 1.4], [24.4, 0.33 * (i + 1), 2.6]);
  // proscenium
  B.span('painted', '#2a2324', [24.2, 0, -14.83], [24.6, H, -13.2]);
  B.span('painted', '#2a2324', [24.2, 0, 1.2], [24.6, H, 2.9]);
  B.span('painted', '#2a2324', [24.2, 7.6, -13.2], [24.6, H, 1.2]);
  // curtains
  for (let z = -13; z <= 1.0; z += 0.22) B.cyl('fabric', '#8a1c25', 0.14, 0.14, 6.6, [Math.round((z + 13) / 0.22) % 2 ? 28.45 : 28.6, 4.3, z], 8);
  for (const zc of [-12.6, 0.6]) for (let z = zc - 0.6; z <= zc + 0.6; z += 0.2) B.cyl('fabric', '#7a1820', 0.12, 0.12, 6.6, [25.2 + (Math.round(z * 5) % 2) * 0.15, 4.3, z], 8);
  B.span('fabric', '#7a1820', [24.65, 6.9, -13.2], [24.85, 7.6, 1.2]);
  decal(TX.signTex('YOUR 4-YEAR PLAN  ·  $92,471', { bg: '#2a2324', fg: '#f2c46d', size: 50, spacing: 6 }), 6, 0.75, [28.2, 4.6, -9.6], -Math.PI / 2);
  // lectern and microphone
  const l = at(B, 25.6, -10.4, -Math.PI / 2);
  l.box('wood', '#6e4e35', [0.7, 1.1, 0.5], 0, 1.55, 0);
  l.box('wood', '#7c5638', [0.8, 0.04, 0.6], 0, 2.12, 0.02, [0.25, 0, 0]);
  B.cyl('metal', '#2a2d31', 0.008, 0.008, 0.3, [25.25, 2.25, -10.4], 4, [0, 0, -0.4]);
  B.ball('metal', '#2a2d31', 0.03, [25.18, 2.4, -10.4], 1);
  // lighting truss
  B.span('metal', '#3a3d42', [22.3, 8.75, -13.2], [22.6, 8.95, 1.2]);
  for (let z = -12; z <= 0.5; z += 1.6) {
    B.cyl('painted', '#1c1e22', 0.12, 0.15, 0.4, [22.45, 8.45, z], 12, [0, 0, -0.7]);
    B.cyl('light', '#ffdca8', 0.11, 0.11, 0.01, [22.6, 8.3, z], 12, [0, 0, -0.7]);
  }
  // seats
  for (let x = 12.5; x <= 22.5; x += 1.0) {
    for (const [za, zb] of [[-12.8, -6.6], [-5.0, 0.6]]) for (let z = za; z <= zb + 1e-6; z += 0.56) {
      const f = at(B, x, z, -Math.PI / 2);
      f.box('fabric', '#7d1f2a', [0.5, 0.1, 0.45], 0, 0.45, 0);
      f.box('fabric', '#7d1f2a', [0.5, 0.58, 0.08], 0, 0.78, 0.25, [-0.12, 0, 0]);
      f.box('painted', '#2a2324', [0.52, 0.6, 0.02], 0, 0.78, 0.3, [-0.12, 0, 0]);
      f.box('metal', '#3a3d42', [0.05, 0.62, 0.42], 0.27, 0.31, 0.04);
    }
  }
  // acoustic wood slats on the long walls
  for (let x = 10.6; x < 24; x += 0.28) {
    B.box('wood', '#8a6545', [0.08, 5.2, 0.05], [x, 3.6, -14.78]);
    if (x < 17.2 || x > 21.8) B.box('wood', '#8a6545', [0.08, 5.2, 0.05], [x, 3.6, 2.87]);
  }
  for (let x = 12; x <= 23; x += 3.6) for (let z = -12; z <= 0; z += 4) B.cyl('light', WARM, 0.16, 0.16, 0.02, [x, H - 0.02, z], 14);
  for (const x of [12.5, 17, 21.5]) for (const z of [-14.7, 2.75]) B.box('light', WARM, [0.3, 0.5, 0.06], [x, 6.2, z]);
}
