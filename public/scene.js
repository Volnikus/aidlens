// Landing hero: a fan blows the "awards" off a sample aid letter. Four sheets tear away (three loans and a
// campus job) and the price climbs from the letter's $9,900 to the real $23,900, printed on the sheet left behind.
// Plain WebGL2 with a small cloth simulation: no libraries, nothing downloaded besides this file.

import { sin, cos, sqrt, abs, min, max, PI, hypot, exp, clamp, mix, smooth, rnd, reseed, cross, norm, sub, I, mul, T, S, RX, RY, RZ, chain, at, turn, persp, ortho, look, curve, bends, STEEL, SATIN, WIRE, DARK, MOTOR, RUBBER, CABLE, SCRAP, Mesh, COMMON } from '/gl.js';
import { AWARDS, LETTER_PRICE, TORN, TW, TH, FACES, print, usd } from '/paper.js';
import { createStory } from '/story.js';
import { createSigns } from '/signs.js';
import { wire } from '/film.js';

const film = document.querySelector('.film');
const hero = document.querySelector('.hero');
const canvas = hero?.querySelector('.scene');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const low = matchMedia('(max-height: 520px)'); // a phone on its side, or a page zoomed far in: no room for the film

const HEAD = RX(-0.1); // the fan looks up a touch
const FLOOR = -1.5; // where its feet stand, in fan units

function buildFan() {
  const g = new Mesh();
  g.m = HEAD;
  const front = (r) => 0.06 + 0.27 * (1 - r ** 2.6), rear = (r) => -0.36 - 0.17 * (1 - r ** 2.4);
  for (let i = 0; i < 22; i++) { const r = mix(0.2, 0.965, i / 21); g.ring(r, front(r), 0.0068, WIRE, 88, 5); }
  for (let i = 0; i < 11; i++) { const r = mix(0.24, 0.93, i / 10); g.ring(r, rear(r), 0.0068, WIRE, 72, 4); }
  g.ring(1, 0.05, 0.026, STEEL, 120, 10);
  g.ring(1, -0.36, 0.026, STEEL, 120, 10);
  for (const z of [-0.055, -0.155, -0.255]) g.ring(1.012, z, 0.009, WIRE, 100, 5);
  const spoke = (z, lift, r0) => Array.from({ length: 13 }, (_, i) => { const r = mix(r0, 1, i / 12); return [r, 0, z(r) + lift]; });
  for (let i = 0; i < 14; i++) { g.m = mul(HEAD, RZ((i / 14) * 2 * PI + 0.11)); g.tube(spoke(front, 0.013, 0.13), 0.0095, STEEL, 6); }
  for (let i = 0; i < 10; i++) { g.m = mul(HEAD, RZ((i / 10) * 2 * PI)); g.tube(spoke(rear, -0.012, 0.1), 0.0095, WIRE, 5); }
  for (let i = 0; i < 28; i++) { g.m = mul(HEAD, RZ((i / 28) * 2 * PI + 0.05)); g.tube([[1.006, 0, 0.05], [1.006, 0, -0.36]], 0.0085, WIRE, 5); }
  g.m = HEAD;
  // badge plate, with turned grooves that catch the light
  const plate = [[0.0005, 0.376]];
  for (let i = 1; i <= 26; i++) { const r = (i / 26) * 0.158; plate.push([r, 0.376 - 0.018 * (r / 0.158) ** 2 + (i % 2 ? 0.0016 : 0)]); }
  g.lathe([...plate, [0.166, 0.35], [0.168, 0.332], [0.15, 0.326]], SATIN, 64);
  g.ring(0.166, 0.342, 0.009, STEEL, 64, 8);
  // motor
  g.lathe([[0.0005, -0.74], [0.13, -0.74], [0.18, -0.71], [0.2, -0.64], [0.205, -0.42], [0.18, -0.34], [0.07, -0.3], [0.06, -0.12]].reverse(), MOTOR, 40);
  for (let i = 0; i < 5; i++) g.ring(0.205, -0.46 - i * 0.035, 0.007, MOTOR, 40, 5);

  // stand: one bent tube, feet and tilt knobs
  g.m = I();
  const X = 1.13, Z = -0.15;
  const pipe = bends([[X, 0.02, Z], [X, -0.5, Z], [X - 0.05, FLOOR + 0.045, -0.62], [X - 0.02, FLOOR + 0.045, 0.62], [-X + 0.02, FLOOR + 0.045, 0.62], [-X + 0.05, FLOOR + 0.045, -0.62], [-X, -0.5, Z], [-X, 0.02, Z]], 0.2, 10);
  g.tube(pipe, 0.044, STEEL, 14);
  g.tube([[X - 0.05, FLOOR + 0.05, -0.36], [-X + 0.05, FLOOR + 0.05, -0.36]], 0.03, STEEL, 10);
  for (const s of [1, -1]) {
    for (const z of [0.48, -0.42]) g.tube([[s * (X - 0.03), FLOOR + 0.04, z - 0.075], [s * (X - 0.03), FLOOR + 0.04, z + 0.075]], 0.062, RUBBER, 12);
    g.m = chain(T(s * 1.0, 0, Z), RY((s * PI) / 2));
    g.lathe([[0.05, 0], [0.05, 0.07], [0.075, 0.072], [0.075, 0.1]].reverse().reverse(), STEEL, 24);
    const knob = [[0.09, 0.17], [0.112, 0.18], [0.12, 0.2], [0.12, 0.27], [0.108, 0.29], [0.07, 0.297], [0.0005, 0.297]];
    g.lathe(knob, RUBBER, 30);
    for (let i = 0; i < 15; i++) { const a = (i / 15) * 2 * PI; g.tube([[0.119 * cos(a), 0.119 * sin(a), 0.197], [0.119 * cos(a), 0.119 * sin(a), 0.273]], 0.009, RUBBER, 5); }
    g.m = I();
  }
  // power cord, trailing out of the picture
  const cord = curve([[0, -0.06, -0.72], [0.06, -0.5, -0.98], [0.35, -1.15, -1.0], [0.9, FLOOR + 0.02, -0.92], [1.7, FLOOR + 0.02, -0.62], [2.6, FLOOR + 0.02, -0.72], [4.2, FLOOR + 0.02, -0.5]]);
  g.tube(Array.from({ length: 49 }, (_, i) => cord(i / 48)), 0.018, RUBBER, 7);
  return g;
}

function buildRotor() {
  const g = new Mesh();
  g.lathe([[0.15, -0.1], [0.152, 0.05], [0.13, 0.1], [0.08, 0.128], [0.0005, 0.135]], SATIN, 36);
  for (let b = 0; b < 5; b++) {
    const a0 = (b / 5) * 2 * PI;
    g.sheet(16, 8, (u, v) => {
      const r = 0.11 + 0.8 * u, tip = u > 0.72 ? sqrt(max(0.0004, 1 - ((u - 0.72) / 0.28) ** 2)) : 1;
      const half = 0.5 * (0.2 + 0.4 * sin(PI * min(1, u * 0.72 + 0.12))) * tip, s = (v * 2 - 1) * half;
      const pitch = 0.72 - 0.36 * u, bow = 0.05 * (1 - (v * 2 - 1) ** 2) * tip;
      const a = a0 + 0.34 * u + (s * cos(pitch)) / r;
      return [r * cos(a), r * sin(a), s * sin(pitch) + bow - 0.02];
    }, SATIN);
  }
  return g;
}

function buildClip() {
  const g = new Mesh();
  // binder clip body: sprung black steel, wide at the spine, closed at the jaws
  const side = (s) => [[0.018 * s, -0.27], [0.03 * s, -0.2], [0.086 * s, -0.035], [0.1 * s, -0.008]];
  g.prism([...side(1), [0.092, 0.012], [-0.092, 0.012], ...side(-1).reverse()], -0.33, 0.33, DARK);
  for (const s of [1, -1]) {
    g.tube([[-0.335, -0.268, s * 0.034], [0.335, -0.268, s * 0.034]], 0.02, DARK, 10);
    const loop = curve([[-0.215, -0.27], [-0.205, -0.05], [-0.15, 0.13], [-0.075, 0.245], [-0.105, 0.37], [-0.06, 0.47], [0, 0.495], [0.06, 0.47], [0.105, 0.37], [0.075, 0.245], [0.15, 0.13], [0.205, -0.05], [0.215, -0.27]].map(([x, y]) => [x, y, s * (0.036 + 0.095 * smooth(-0.27, -0.02, y) - 0.105 * smooth(0.05, 0.42, y))]));
    g.tube(Array.from({ length: 61 }, (_, i) => loop(i / 60)), 0.0165, STEEL, 8);
  }
  g.m = RY(0.95);
  const hook = curve([[0, 1.0, 0], [0, 0.88, 0], [0.09, 0.77, 0], [0.145, 0.62, 0], [0.09, 0.475, 0], [-0.03, 0.435, 0], [-0.13, 0.51, 0], [-0.155, 0.62, 0], [-0.135, 0.68, 0]]);
  g.tube(Array.from({ length: 49 }, (_, i) => hook(i / 48)), 0.027, STEEL, 10);
  g.m = RX(-PI / 2); // turn z-lathes upright
  g.lathe([[0.03, 0.96], [0.046, 0.975], [0.046, 1.06], [0.038, 1.068], [0.038, 1.09], [0.046, 1.098], [0.046, 1.2], [0.03, 1.215], [0.0005, 1.216]], STEEL, 24);
  g.m = I();
  g.tube([[0, 1.2, 0], [0, 3, 0], [0, 7, 0]], 0.0135, CABLE, 7);
  return g;
}

// ---------- shaders ----------
const SH = {
  mesh: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in float aR;
uniform mat4 uVP, uM, uL; uniform float uMirror, uFloor; out vec3 vP, vN; out vec4 vC, vS; out float vR;
void main() { vec4 p = uM * vec4(aP, 1.); vN = mat3(uM) * aN; vP = p.xyz; vS = uL * p; vC = aC; vR = aR;
  if (uMirror > .5) p.y = 2. * uFloor - p.y; gl_Position = uVP * p; }`, `${COMMON}
in vec3 vP, vN; in vec4 vC, vS; in float vR; uniform float uAlpha, uMirror, uFloor; out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  float nv = max(dot(N, V), .02), s = lit(vS), nl = max(dot(N, uKeyDir), 0.);
  vec3 F0 = mix(vec3(.045), vC.rgb, vC.a), F = F0 + (max(vec3(1. - vR), F0) - F0) * pow(1. - nv, 5.);
  vec3 R = reflect(-V, N), c = room(R, vR) * F * mix(.5, 1., s);
  c += vC.rgb * (1. - vC.a) * (vec3(.07, .12, .17) * (.55 + .45 * N.y) + vec3(1.9, 2., 2.1) * nl * s);
  c = mix(c, vec3(.004, .012, .022), .5 * smoothstep(-.15, -1.5, vP.z)); // things further back sink into the dark
  float a = uAlpha; if (uMirror > .5) a *= .2 * exp(-(vP.y - uFloor) * 1.5);
  o = vec4(film(c) * a, a);
}`],
  paper: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aT;
uniform mat4 uVP, uL; out vec3 vP, vN, vT; out vec4 vS;
void main() { vP = aP; vN = aN; vT = aT; vS = uL * vec4(aP, 1.); gl_Position = uVP * vec4(aP, 1.);
  gl_Position.z += fract(aT.z + .001) * .026 * gl_Position.w; } // sheets in the clip keep their order even where they touch`, `${COMMON}
in vec3 vP, vN, vT; in vec4 vS; uniform sampler2DArray uInk; out vec4 o;
void main() {
  vec4 t = texture(uInk, vT); float w = fwidth(t.a) + 1e-4, a = clamp((t.a - .5) / w + .5, 0., 1.); if (a < .02) discard;
  vec3 V = normalize(uEye - vP), N = normalize(vN); bool back = dot(N, V) < 0.; if (back) N = -N;
  vec3 ink = pow(t.rgb / max(t.a, .01), vec3(2.2)); if (back) ink = mix(vec3(.7, .72, .73), ink, .1);
  float s = lit(vS), d = dot(N, uKeyDir), front = max(d, 0.), through = max(-d, 0.) * .3;
  vec3 c = ink * (vec3(.1, .16, .21) * (.6 + .4 * N.y) + vec3(1.08, 1.1, 1.12) * (front * mix(.16, 1., s) + through));
  c += ink * vec3(.05, .16, .22) * pow(1. - abs(dot(N, V)), 2.) * 1.4; // cold edge from the fan side
  c += room(reflect(-V, N), .55) * .03;
  o = vec4(film(c) * a, a);
}`],
  depth: [`#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uVP, uM; void main() { gl_Position = uVP * uM * vec4(aP, 1.); }`, `#version 300 es
precision mediump float; void main() {}`],
  floor: [`#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uVP, uL; out vec3 vP; out vec4 vS; void main() { vP = aP; vS = uL * vec4(aP, 1.); gl_Position = uVP * vec4(aP, 1.); }`, `${COMMON}
in vec3 vP; in vec4 vS; uniform vec4 uFan; uniform float uAlpha; out vec4 o;
void main() { vec2 q = (vP.xz - uFan.xy) / uFan.z; float r = length(q * vec2(.8, 1.));
  float shade = (1. - lit(vS)) * .5 * smoothstep(3.4, .8, r) + .5 * exp(-r * r * 1.1);
  vec3 pool = vec3(.02, .075, .105) * exp(-r * r * .35) * uLight; shade = clamp(shade, 0., .8);
  o = vec4(pool * (1. - shade), shade) * uAlpha; }`],
  wind: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aD; layout(location=2) in vec4 aU; // along, side, seed, width
uniform mat4 uVP; uniform vec3 uEye; out vec4 vU; void main() { vec3 s = normalize(cross(aD, uEye - aP)); vU = aU; gl_Position = uVP * vec4(aP + s * aU.y * aU.w, 1.); }`, `#version 300 es
precision highp float; in vec4 vU; uniform float uTime, uWind; out vec4 o;
void main() { float e = 1. - abs(vU.y); float w = fract(vU.x * 1.15 - uTime * (.34 + .16 * fract(vU.z * 7.)) + vU.z);
  float a = e * e * smoothstep(0., .5, w) * smoothstep(1., .72, w) * smoothstep(0., .07, vU.x) * smoothstep(1., .5, vU.x) * uWind;
  a *= .16 + .16 * fract(vU.z * 13.); o = vec4(vec3(.55, .84, .95) * a, 0.); }`],
};

// ---------- cloth: every receipt is a sheet of points held together by paper-stiff links ----------
const NX = 9, NY = 17, NV = NX * NY, PW = 0.84, PH = (PW * TH) / TW;
// the clip's jaws hold the middle of the top edge; the corners are free to curl
const JAWS = Uint8Array.from({ length: NV }, (_, k) => (k < NX * 2 && abs((k % NX) / (NX - 1) - 0.5) < 0.3 ? 1 : 0));
const LINK = []; // [a, b, rest, stiffness]
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
  const dx = PW / (NX - 1), dy = PH / (NY - 1), id = (a, b) => b * NX + a;
  const add = (a, b, k, curl = 1) => { if (a >= 0 && a < NX && b < NY) LINK.push([id(i, j), id(a, b), hypot((a - i) * dx, (b - j) * dy) * curl, k]); };
  add(i + 1, j, 1); add(i, j + 1, 1); add(i + 1, j + 1, 0.8); add(i - 1, j + 1, 0.8);
  add(i + 2, j, 0.6, 0.997); add(i, j + 2, 0.45, 1 - 0.012 * (j / NY) ** 2); if (i % 2 === 0) add(i, j + 4, 0.2, 1 - 0.05 * (j / NY) ** 2); if (!i) add(i + 8, j, 0.4, 0.985);
}
const LA = Int16Array.from(LINK, (l) => l[0] * 3), LB = Int16Array.from(LINK, (l) => l[1] * 3);
const LR = Float32Array.from(LINK, (l) => l[2]), LK = Float32Array.from(LINK, (l) => l[3]), LN = LINK.length;
const LP = Uint8Array.from(LINK, (l) => JAWS[l[0]] + 2 * JAWS[l[1]]); // which end the clip holds: 1 first, 2 second, 3 both

class Sheet {
  constructor(face) {
    this.face = face; this.p = new Float32Array(NV * 3); this.q = new Float32Array(NV * 3); this.n = new Float32Array(NV * 3);
    this.pin = null; this.fly = null; this.c = [0, 0, 0]; this.lo = [0, 0, 0]; this.hi = [0, 0, 0]; this.lean = 0; this.layer = 0; this.a0 = rnd(0, 6);
  }
  lay(m, curl = 0) { // put the flat sheet into the world with matrix m
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x = (i / (NX - 1) - 0.5) * PW, v = j / (NY - 1), w = at(m, [x, -v * PH, curl * v * v + curl * 0.5 * (x / PW) ** 2]), k = (j * NX + i) * 3;
      for (let a = 0; a < 3; a++) this.p[k + a] = this.q[k + a] = w[a];
    }
    this.normals();
  }
  normals() {
    const { p, n } = this; let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = (j * NX + i) * 3, l = (j * NX + max(0, i - 1)) * 3, r = (j * NX + min(NX - 1, i + 1)) * 3, u = (max(0, j - 1) * NX + i) * 3, d = (min(NY - 1, j + 1) * NX + i) * 3;
      const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[u] - p[d], by = p[u + 1] - p[d + 1], bz = p[u + 2] - p[d + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, s = 1 / (sqrt(x * x + y * y + z * z) || 1);
      n[k] = x * s; n[k + 1] = y * s; n[k + 2] = z * s; cx += p[k]; cy += p[k + 1]; cz += p[k + 2];
    }
    this.c[0] = cx / NV; this.c[1] = cy / NV; this.c[2] = cz / NV;
  }
  bounds() {
    const { p, lo, hi } = this; for (let a = 0; a < 3; a++) { let l = 1e9, h = -1e9; for (let i = a; i < NV * 3; i += 3) { const v = p[i]; if (v < l) l = v; if (v > h) h = v; } lo[a] = l; hi[a] = h; }
  }
  solve() {
    const p = this.p, held = this.pin ? 1 : 0;
    for (let i = 0; i < LN; i++) {
      const a = LA[i], b = LB[i], dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], h = held ? LP[i] : 0;
      if (h === 3) continue;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, f = ((l - LR[i]) / l) * LK[i] * (h ? 1 : 0.5);
      if (h !== 1) { p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; }
      if (h !== 2) { p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f; }
    }
  }
}

// ---------- contact: paper bends, slides and bounces off paper, but never goes through it ----------
const NEAR = 0.105, someA = new Int16Array(NV), someB = new Int16Array(NV); // how close loose sheets may come: more than half a cell, so no point slips between the others
const within = (s, o, r, list) => { // which points of s are inside the box round o
  const { p } = s, { lo, hi } = o, x0 = lo[0] - r, y0 = lo[1] - r, z0 = lo[2] - r, x1 = hi[0] + r, y1 = hi[1] + r, z1 = hi[2] + r; let n = 0;
  for (let i = 0; i < NV * 3; i += 3) if (p[i] > x0 && p[i] < x1 && p[i + 1] > y0 && p[i + 1] < y1 && p[i + 2] > z0 && p[i + 2] < z1) list[n++] = i;
  return n;
};
const shove = [0, 0, 0]; // what the last touch did to its first sheet
function touch(a, b, r) { // keep two sheets r apart; says how many points met
  shove[0] = shove[1] = shove[2] = 0;
  for (let k = 0; k < 3; k++) if (a.lo[k] > b.hi[k] + r || b.lo[k] > a.hi[k] + r) return 0;
  const na = within(a, b, r, someA), nb = na && within(b, a, r, someB), p = a.p, q = b.p, m = b.n, r2 = r * r; let met = 0;
  for (let u = 0; u < na; u++) {
    const i = someA[u];
    for (let v = 0; v < nb; v++) {
      const j = someB[v], x = p[i] - q[j], y = p[i + 1] - q[j + 1], z = p[i + 2] - q[j + 2], d2 = x * x + y * y + z * z; if (d2 > r2) continue;
      // mostly along the paper's own normal, so that sheets slide over each other instead of catching
      const s = (x * m[j] + y * m[j + 1] + z * m[j + 2]) * 0.65, ex = x * 0.35 + m[j] * s, ey = y * 0.35 + m[j + 1] * s, ez = z * 0.35 + m[j + 2] * s;
      const stuck = b.pin && JAWS[j / 3], f = ((r - Math.sqrt(d2)) * (stuck ? 0.8 : 0.4)) / (Math.sqrt(ex * ex + ey * ey + ez * ez) + 1e-6);
      p[i] += ex * f; p[i + 1] += ey * f; p[i + 2] += ez * f; shove[0] += ex * f; shove[1] += ey * f; shove[2] += ez * f; met++;
      if (!stuck) { q[j] -= ex * f; q[j + 1] -= ey * f; q[j + 2] -= ez * f; }
    }
  }
  return met;
}
// two sheets in the clip: where every point of one lies on the other, so that they rest on each other like a real bundle
const lies = new Map(), layOn = (f, b) => {
  const key = f.layer * 16 + b.layer; let m = lies.get(key); if (m) return m;
  const c = cos(f.lean - b.lean), d = sin(f.lean - b.lean); m = []; lies.set(key, m);
  for (let k = 0; k < NV; k++) {
    const x = ((k % NX) / (NX - 1) - 0.5) * PW, y = 0.09 - (((k / NX) | 0) / (NY - 1)) * PH, i = ((x * c - y * d) / PW + 0.5) * (NX - 1), j = ((0.09 - x * d - y * c) / PH) * (NY - 1);
    if (JAWS[k] || i < -0.4 || j < -0.4 || i > NX - 0.6 || j > NY - 0.6) continue;
    const i0 = clamp(Math.floor(i), 0, NX - 2), j0 = clamp(Math.floor(j), 0, NY - 2); m.push([k * 3, (j0 * NX + i0) * 3, i - i0, j - j0, 0.014 + 0.026 * (k / NV)]);
  }
  return m;
};
function rest(f, b, way, order, side) { // side 1: f lies in front of b, -1: behind it; order: how many sheets apart
  const p = f.p, q = b.p, X = way[0] * side, Y = way[1] * side, Z = way[2] * side;
  for (const [k, c, u, v, gap] of layOn(f, b)) {
    const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v, c1 = c + 3, c2 = c + NX * 3, c3 = c2 + 3;
    const far = (p[k] - q[c] * w0 - q[c1] * w1 - q[c2] * w2 - q[c3] * w3) * X + (p[k + 1] - q[c + 1] * w0 - q[c1 + 1] * w1 - q[c2 + 1] * w2 - q[c3 + 1] * w3) * Y + (p[k + 2] - q[c + 2] * w0 - q[c1 + 2] * w1 - q[c2 + 2] * w2 - q[c3 + 2] * w3) * Z, g = (gap * order - far) * 0.5;
    if (g <= 0) continue;
    p[k] += X * g; p[k + 1] += Y * g; p[k + 2] += Z * g;
    for (const [n, w] of [[c, w0], [c1, w1], [c2, w2], [c3, w3]]) if (!JAWS[n / 3]) { q[n] -= X * g * w; q[n + 1] -= Y * g * w; q[n + 2] -= Z * g * w; }
  }
}

// ---------- the scene ----------
function start() {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, stencil: true, powerPreference: 'high-performance' });
  if (!gl) return false;

  const compile = ([vs, fs]) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n'));
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const prog = Object.fromEntries(Object.entries(SH).map(([k, v]) => [k, compile(v)]));

  const buffer = (data, layout, usage = gl.STATIC_DRAW) => { // layout: float count per attribute
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), stride = layout.reduce((a, b) => a + b) * 4;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    let o = 0; layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o); o += n * 4; });
    return { vao, vbo, n: (data.length * 4) / stride };
  };
  const solid = (g) => buffer(new Float32Array(g.v), [3, 3, 4, 1]);
  const fan = solid(buildFan()), rotor = solid(buildRotor()), clip = solid(buildClip());

  // receipts: positions rewritten every frame, corners and faces fixed
  const MOST = 13, ink = new Float32Array(MOST * NV * 9), index = [];
  for (let s = 0; s < MOST; s++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = s * NV + j * NX + i; index.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1); }
  const papers = buffer(ink, [3, 3, 3], gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  const BITS = 30, bitData = new Float32Array(BITS * 12 * 11), bitBuf = buffer(bitData, [3, 3, 4, 1], gl.DYNAMIC_DRAW);
  let ground = null, ribbons = null;

  // printed faces
  const faces = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, TW, TH, FACES);
  const pad = Object.assign(document.createElement('canvas'), { width: TW, height: TH }), pen = pad.getContext('2d', { willReadFrequently: true });
  const stick = (k) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); pen.save(); print(pen, k); pen.restore(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, TW, TH, 1, gl.RGBA, gl.UNSIGNED_BYTE, pad); };
  const finish = () => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); };
  const printAll = () => { for (let k = 0; k < FACES; k++) stick(k); finish(); };
  {
    const ext = gl.getExtension('EXT_texture_filter_anisotropic'), kind = gl.TEXTURE_2D_ARRAY;
    if (ext) gl.texParameteri(kind, ext.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(kind, w, gl.CLAMP_TO_EDGE);
  }

  const signs = createSigns({ gl, compile, buffer, faces, meshProg: prog.mesh }), plates = [...hero.querySelectorAll('.chip')];

  // shadow map
  const MAP = 1536, map = gl.createTexture(), depthTarget = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, MAP, MAP);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, depthTarget); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);

  // ---------- layout: positions are fractions of the hero, so the scene follows the page ----------
  const FOV = 0.44, KEY = norm([-0.42, 0.72, 0.55]);
  let W = 1, H = 1, view = 5, phone = false, scale = min(devicePixelRatio || 1, min(innerWidth, innerHeight) < 600 ? 1.75 : 2), fanM = I(), fanS = 1, floorY = 0, blow = [-1, 0, 0], pivot = [0, 0, 0], drop = 3.4, path = null, enter = null, eyeZ = 10, lightVP = I(), tall = 1, story = null;
  const CLIPLEN = 4.2; // from the pivot, above the page, down to the clip
  const spot = (x, y, z = 0) => { const k = (eyeZ - z) / eyeZ; return [(x - 0.5) * view * (W / H) * k, (0.5 - y * tall) * view * k, z]; }; // y counts from the top of the hero
  const size = () => {
    const r = canvas.getBoundingClientRect(); W = max(1, r.width); H = max(1, r.height);
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    phone = W / H < 0.95;
    const hh = max(H, hero.offsetHeight); tall = hh / H;
    view = (phone ? max(6.6, 3.55 / (W / hh)) : max(5, 7.6 / (W / hh))) / tall; // world height of the picture
    eyeZ = view / 2 / Math.tan(FOV / 2);
    // the plates hang where the page puts its two price boxes, and on phones the machine stands under them
    const top = hero.getBoundingClientRect().top, boxes = plates.map((p) => { const b = p.getBoundingClientRect(); return [b.left - r.left, b.top - top, b.right - r.left, b.bottom - top]; }), under = max(...boxes.map((b) => b[3])) / hh;
    signs.boxes(boxes); signs.place(boxes.map((b, i) => { const z = phone ? 0.45 : 0.3 + 0.25 * i, k = (eyeZ - z) / eyeZ; return [spot((b[0] + b[2]) / 2 / W, (b[1] + b[3]) / 2 / hh, z), ((b[2] - b[0]) / W) * view * (W / H) * k]; }), phone ? 0.35 : 1);
    const clipX = 0.6, at0 = phone ? spot(0.8, max(0.785, under + (1.13 * H) / view / hh)) : spot(0.8, 0.6);
    canvas.style.setProperty('--cut', `${((boxes[0][1] - 58) / H) * 100}%`);
    fanS = phone ? 1.0 : min(1.06, (0.29 * view * W) / H / 2.3); fanM = chain(T(...at0), RY(phone ? -0.72 : -0.6), S(fanS));
    floorY = at0[1] + FLOOR * fanS;
    blow = norm(turn(fanM, [0, 0.06, 1]));
    pivot = phone ? spot(0.36, max(0.64, under + (0.68 * H) / view / hh)) : spot(clipX, 0.385); pivot[1] += CLIPLEN;
    const P = phone
      ? [[0.34, 0.8, 0.15], [0.24, 0.87, 0.5], [0.12, 0.9, 0.6], [0, 0.86, 0.4], [-0.16, 0.8, 0.1], [-0.4, 0.76, 0]]
      : [[clipX - 0.03, 0.6, 0.5], [clipX - 0.1, 0.665, 0.6], [0.37, 0.675, 0.6], [0.275, 0.645, 0.45], [0.18, 0.6, 0.3], [0.09, 0.565, 0.1], [-0.02, 0.54, 0], [-0.2, 0.52, 0]]; // between the headline and the words below it
    path = curve(P.map((p) => spot(...p)));
    const Q = phone ? [[0.62, 0.36, -0.9], [0.55, 0.56, -1], [0.44, 0.72, -0.95], [0.28, 0.84, -0.7], [0.08, 0.88, -0.35], [-0.14, 0.84, 0], [-0.4, 0.76, 0]] : [[clipX + 0.075, -0.24, -1.05], [clipX + 0.065, 0.14, -1.05], [clipX + 0.02, 0.45, -0.9], [clipX - 0.1, 0.61, -0.65], [clipX - 0.24, 0.65, -0.25], [0.255, 0.635, 0.05], ...P.slice(4)]; // down behind the bundle, then out with the wind
    enter = curve(Q.map((p) => spot(...p)));
    const mid = [mix(pivot[0], at0[0], 0.55), floorY + view * tall * 0.36, 0], far = 9;
    lightVP = mul(ortho(phone ? 2.9 : 3.9, 3.1, 1, 18), look(mid.map((v, i) => v + KEY[i] * far), mid, [0, 1, 0]));

    const g = [], y = floorY, a = 9; for (const [x, z] of [[-a, -4], [a, -4], [a, 3.4], [-a, -4], [a, 3.4], [-a, 3.4]]) g.push(x, y, z);
    if (ground) gl.deleteVertexArray(ground.vao); ground = buffer(new Float32Array(g), [3]);
    // wisps of air: from the grille, round the clip, along the receipts' way out
    const w = []; reseed(41);
    for (let i = 0; i < (phone ? 12 : 22); i++) {
      const a0 = rnd(0, 2 * PI), r0 = sqrt(rnd(0.05, 0.8)), s = rnd(), from = at(fanM, [r0 * cos(a0), r0 * sin(a0), 0.42]), o = [rnd(-0.3, 0.3), rnd(-0.55, 0.6), rnd(-0.6, 0.3)];
      const pts = [from, from.map((v, k) => v + blow[k] * 0.55 + (k ? 0 : -0.25)), ...[0.02, 0.2, 0.38, 0.56, 0.75].map((u) => path(u).map((v, k) => v + o[k] * (1.25 - u * 0.5) + (k === 1 ? 0.55 * (1 - u) : 0)))];
      const line = curve(pts), wide = rnd(0.012, 0.075);
      for (let j = 0; j < 46; j++) {
        const u0 = j / 46, u1 = (j + 1) / 46, A = line(u0), B = line(u1), dA = norm(sub(line(min(1, u0 + 0.01)), line(max(0, u0 - 0.01)))), dB = norm(sub(line(min(1, u1 + 0.01)), line(max(0, u1 - 0.01))));
        for (const [p, d, u, k] of [[A, dA, u0, -1], [B, dB, u1, -1], [B, dB, u1, 1], [A, dA, u0, -1], [B, dB, u1, 1], [A, dA, u0, 1]]) w.push(...p, ...d, u, k, s, wide * (0.5 + 1.3 * u));
      }
    }
    if (ribbons) gl.deleteVertexArray(ribbons.vao); ribbons = buffer(new Float32Array(w), [3, 3, 4]);
    story?.size({ W, H, view, eyeZ, phone });
  };

  // ---------- state ----------
  let time = 0, power = 1, speed = 0, angle = 0, wind = 0, gust = 0, swing = 0, swingV = 0, sway = 0, swayV = 0, dropV = 0, clipM = I(), told = 0, next = 0, spawnAt = 0, light = 0, mx = 0, my = 0, ex = 0, ey = 0;
  let stack = [], air = [], facing = [0, 0, 1]; // facing: the way the clip looks
  const FAN = 13; // blade speed at full power, rad/s

  const holdClip = () => {
    const yaw = 0.5 + 0.1 * sin(time * 0.9) * wind + sway * 0.6;
    clipM = chain(T(pivot[0], pivot[1] + drop, pivot[2]), RZ(swing), RX(sway), T(0, -CLIPLEN, 0), RY(yaw - 0.24 * wind));
    facing = norm(turn(clipM, [0, 0, 1]));
  };
  const jaw = (s, i, j) => { // where the clip holds point (i, j) of sheet s
    const x = (i / (NX - 1) - 0.5) * PW, y = 0.09 - (j / (NY - 1)) * PH, c = cos(s.lean), d = sin(s.lean);
    return at(clipM, [x * c - y * d, -0.27 + x * d + y * c, (3 - s.layer) * 0.011]);
  };
  const reset = () => {
    reseed(7); stack = []; air = []; holdClip(); signs.rest();
    const leans = [-0.06, 0.09, -0.12, 0.05, -0.02, 0.13, -0.15];
    [0, 1, 2, 3, 4, 5, 6].forEach((face, k) => {
      const s = new Sheet(face); s.layer = k; s.lean = leans[k]; s.pin = JAWS;
      s.lay(chain(clipM, T(0, -0.27, (3 - k) * 0.011), RZ(s.lean), T(0, 0.09, 0)), -0.02 - 0.012 * k); stack.push(s);
    });
  };

  const release = (s, way, u, speedUp = 1) => {
    s.pin = null;
    s.fly = { way, u, v: rnd(0.95, 1.2) * speedUp, a: rnd(0, 7), off: [0, rnd(-0.16, 0.16), rnd(-0.2, 0.25)], age: 0, hit: 0, by: [0, 0, 0] };
    air.push(s);
  };
  const tear = () => { // the front sheet lets go
    const s = stack.shift(); if (!s) return;
    release(s, path, 0); swingV += 0.35;
    const t = AWARDS[TORN[told]]; told++; if (t) climb(t.amount);
  };


  // a sheet in the clip: gravity, plus a gust that runs down it like a flag
  const flutter = (s, dt) => {
    const { p, q } = s, h = dt * dt, k = wind * (1 + 0.2 * gust), f = facing;
    for (let i = 0; i < NV; i++) {
      if (JAWS[i]) continue;
      const o = i * 3, u = (i % NX) / (NX - 1), v = ((i / NX) | 0) / (NY - 1);
      const wave = sin(6.2 * v - time * 8.6 + u * 1.3 + s.face * 0.35) * 1.8 + sin(3.1 * v - time * 4.7 - u * 2.1 + s.face) * 1.1;
      const push = k * v * (3.1 + wave * (0.5 + v)) + (1 - k) * 0.25 * sin(time * 1.3 + s.face), left = -1.5 * k * v;
      const x = p[o], y = p[o + 1], z = p[o + 2];
      p[o] += (x - q[o]) * 0.985 + (f[0] * push + left) * h; p[o + 1] += (y - q[o + 1]) * 0.985 + (f[1] * push - 7.5) * h; p[o + 2] += (z - q[o + 2]) * 0.985 + f[2] * push * h;
      q[o] = x; q[o + 1] = y; q[o + 2] = z;
    }
  };
  // a sheet in the air: carried along the path, printed side to the viewer, bending as it goes
  const glide = (s, dt) => {
    const { p, q, n, fly, c } = s; fly.age += dt; fly.hit *= exp(-dt * 2.6);
    const d = 0.012, a = fly.way(fly.u), b = fly.way(min(1, fly.u + d)), dir = sub(b, a), len = hypot(...dir) || 1e-3, v = 1.62 * fly.v * mix(0.45, 1, smooth(0, 0.8, fly.age)), lag = hypot(a[0] + fly.off[0] - c[0], a[1] + fly.off[1] - c[1], a[2] + fly.off[2] - c[2]);
    fly.u += (v * dt * d * clamp(1.5 - lag * 0.7, 0.25, 1)) / len; // held up by something: the way waits
    const w = [0, 1, 2].map((i) => (dir[i] / len) * v + (a[i] + fly.off[i] - c[i]) * 2.6), grip = 6 * (1 - 0.7 * min(1, fly.hit));
    for (const o of air) if (o !== s) { const x = c[0] - o.c[0], y = c[1] - o.c[1], z = c[2] - o.c[2], r = hypot(x, y, z) + 1e-3, k = (1.3 * max(0, 1.35 - r)) / r; w[0] += x * k; w[1] += y * k; w[2] += z * k; } // the air between two sheets
    if (fly.way === path) { const k = 1.6 * (1 - smooth(0.2, 0.9, fly.age)); for (let i = 0; i < 3; i++) w[i] += facing[i] * k; } // off the bundle first, then away
    const t = fly.age + fly.a, m = [0, 0, 0], top = NX >> 1, end = NV - 1 - (NX >> 1);
    for (let i = 0; i < NV; i++) for (let k = 0; k < 3; k++) m[k] += n[i * 3 + k];
    const up = norm([0, 1, 2].map((k) => p[top * 3 + k] - p[end * 3 + k]));
    const face = norm(m), aim = norm([0.7 * sin(t * 1.25), 0.5 * cos(t * 0.95 + 1), 1]), off = face[0] * aim[0] + face[1] * aim[1] + face[2] * aim[2];
    let look1 = cross(face, aim); if (off < 0) look1 = norm(look1); // turned away: come back round
    const look2 = cross(up, norm([0.55 * sin(t * 0.8 + 0.6) - 0.25, 1, 0.35 * sin(t * 1.1)]));
    const ready = smooth(0, 0.6, fly.age), spin = [0, 1, 2].map((i) => (look1[i] * 5.5 + look2[i] * 1.8) * ready);
    const bow = 9 * sin(t * 1.15 + 0.5), roll = 6 * sin(t * 0.7 + 2), h = dt * dt;
    for (let i = 0; i < NV; i++) {
      const k = i * 3, u = (i % NX) / (NX - 1) - 0.5, y0 = ((i / NX) | 0) / (NY - 1) - 0.5, rx = p[k] - c[0], ry = p[k + 1] - c[1], rz = p[k + 2] - c[2];
      const ax = w[0] + spin[1] * rz - spin[2] * ry - (p[k] - q[k]) / dt, ay = w[1] + spin[2] * rx - spin[0] * rz - (p[k + 1] - q[k + 1]) / dt, az = w[2] + spin[0] * ry - spin[1] * rx - (p[k + 2] - q[k + 2]) / dt;
      const bend = (bow * (y0 * y0 * 4 - 0.35) + roll * (u + y0) * abs(u + y0) + 3.2 * sin(y0 * 7 - time * 6.5 + s.a0)) * min(1, fly.age * 1.4);
      const x = p[k], y = p[k + 1], z = p[k + 2];
      p[k] += (x - q[k]) * 0.997 + (ax * grip + n[k] * bend) * h; p[k + 1] += (y - q[k + 1]) * 0.997 + (ay * grip + n[k + 1] * bend) * h; p[k + 2] += (z - q[k + 2]) * 0.997 + (az * grip + n[k + 2] * bend) * h;
      q[k] = x; q[k + 1] = y; q[k + 2] = z;
    }
  };

  // everything that can touch, does: sheets in the clip rest on each other, loose ones bounce off the bundle, the clip, the fan and one another
  const meet = () => {
    for (let a = 0; a < stack.length; a++) for (let b = a + 1; b < min(stack.length, a + 4); b++) { rest(stack[a], stack[b], facing, b - a, 1); rest(stack[b], stack[a], facing, b - a, -1); }
    for (let i = 0; i < air.length; i++) {
      const s = air[i], { fly, lo, hi } = s, fresh = fly.way === path ? smooth(0.05, 0.6, fly.age) : 1, near = mix(0.045, NEAR, fresh);
      if (fresh < 1) for (let k = 0; k < min(2, stack.length); k++) { rest(s, stack[k], facing, k + 1, 1); rest(stack[k], s, facing, k + 1, -1); }
      for (const o of stack) { const met = touch(s, o, near); if (met && fresh === 1) { bump(s, 0.012); swingV -= shove[0] * 0.05; swayV += shove[2] * 0.03; } }
      for (let j = i + 1; j < air.length; j++) if (touch(s, air[j], NEAR)) { bump(s, 0.02); shove[0] *= -1; shove[1] *= -1; shove[2] *= -1; bump(air[j], 0.02); }
      solids(s, lo, hi);
    }
  };
  const bump = (s, k) => { // it stops steering for a moment and keeps some of the push
    const { fly } = s; fly.hit = min(1.2, fly.hit + 0.12);
    for (let a = 0; a < 3; a++) fly.off[a] = clamp(fly.off[a] + clamp(shove[a], -0.5, 0.5) * k, -0.45, 0.45);
  };
  const solids = (s, lo, hi) => { // the clip with its hook, the fan's cage and the floor
    const { p } = s;
    if (lo[1] < floorY + 0.05) for (let i = 1; i < NV * 3; i += 3) if (p[i] < floorY + 0.02) p[i] = floorY + 0.02;
    const cx = clipM[12], cy = clipM[13], cz = clipM[14], up = [clipM[4], clipM[5], clipM[6]], top = 1.3;
    if (lo[0] < cx + 0.6 && hi[0] > cx - 0.6 && hi[1] > cy - 0.5 && lo[1] < cy + top && lo[2] < cz + 0.5 && hi[2] > cz - 0.5) for (let i = 0; i < NV * 3; i += 3) {
      const x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2] - cz, t = clamp(x * up[0] + y * up[1] + z * up[2], -0.3, top), R = t < 0.1 ? 0.3 : 0.2, a = x - up[0] * t, b = y - up[1] * t, c = z - up[2] * t, d = Math.sqrt(a * a + b * b + c * c);
      if (d < R && d > 1e-5) { const f = R / d - 1; p[i] += a * f; p[i + 1] += b * f; p[i + 2] += c * f; }
    }
    const R = 1.1 * fanS, fx = fanM[12], fy = fanM[13], fz = fanM[14];
    if (lo[0] < fx + R && hi[0] > fx - R && lo[1] < fy + R && hi[1] > fy - R && lo[2] < fz + R && hi[2] > fz - R) for (let i = 0; i < NV * 3; i += 3) {
      const x = p[i] - fx, y = p[i + 1] - fy, z = p[i + 2] - fz, u = x * blow[0] + y * blow[1] + z * blow[2], a = x - blow[0] * u, b = y - blow[1] * u, c = z - blow[2] * u, r = Math.sqrt(a * a + b * b + c * c), out = R - r, front = 0.42 * fanS - u;
      if (out <= 0 || front <= 0 || u < -0.6 * fanS) continue;
      if (front < out) { p[i] += blow[0] * front; p[i + 1] += blow[1] * front; p[i + 2] += blow[2] * front; } else { const f = out / (r + 1e-6); p[i] += a * f; p[i + 1] += b * f; p[i + 2] += c * f; }
    }
  };

  const step = (dt) => {
    time += dt;
    speed += (power - speed) * (1 - exp(-dt * (power ? 1.25 : 0.7))) ; angle += speed * FAN * dt;
    wind += (speed * speed - wind) * (1 - exp(-dt * 2.2)); gust *= exp(-dt * 1.8);
    // the clip drops in on its cable, then swings in the wind
    dropV += (-drop * 46 - dropV * 7.2) * dt; drop += dropV * dt;
    const breath = 0.72 + 0.2 * sin(time * 1.35) + 0.12 * sin(time * 2.9 + 1);
    swingV += (-(swing + 0.14 * wind * breath * (1 + 0.3 * gust)) * 11 - swingV * 1.15) * dt; swing += swingV * dt;
    swayV += (-(sway - 0.05 * wind * sin(time * 1.7)) * 13 - swayV * 1.4) * dt; sway += swayV * dt;
    holdClip();
    for (const s of stack) {
      flutter(s, dt);
      for (let k = 0; k < NX * 2; k++) if (JAWS[k]) { const w = jaw(s, k % NX, (k / NX) | 0), o = k * 3; for (let a = 0; a < 3; a++) { s.q[o + a] = s.p[o + a]; s.p[o + a] = w[a]; } }
    }
    for (const s of stack) s.normals(); for (const s of air) s.normals();
    for (const s of air) glide(s, dt);
    for (const s of stack) s.bounds(); for (const s of air) s.bounds();
    for (let it = 0; it < 5; it++) {
      for (const s of stack) s.solve(); if (it < 4) for (const s of air) s.solve();
      if (it) meet();
    }
    signs.step(dt, time, wind, gust);
    for (let i = air.length - 1; i >= 0; i--) if (air[i].fly.u >= 0.995) air.splice(i, 1);

    if (wind > 0.72 && told < TORN.length && time > next) { tear(); next = time + (told === 1 ? 1.25 : 1.05); if (told === TORN.length) spawnAt = time + 1.5; }
    if (told >= TORN.length && wind > 0.6 && time > spawnAt && air.length < (phone ? 3 : 5) && !air.some((s) => hypot(...sub(s.c, enter(0))) < 1.9)) {
      const s = new Sheet([5, 0, 6, 2, 7, 1, 5, 3][Math.floor(rnd(0, 8))]);
      s.lay(chain(T(...enter(0)), RZ(rnd(-0.8, 0.8)), RX(rnd(-0.6, 0.6)), T(0, PH / 2, 0)), rnd(-0.2, 0.2)); release(s, enter, 0, 1.12); spawnAt = time + rnd(1.1, 1.9);
    }
  };

  // paper scraps ride the same air
  const bits = Array.from({ length: BITS }, () => ({ u: rnd(-0.1, 1), v: rnd(0.12, 0.26), o: [rnd(-0.4, 0.4), rnd(-0.7, 0.85), rnd(-0.9, 1)], s: rnd(0.022, 0.07), a: rnd(0, 7), r: rnd(2, 6), b: rnd(1.5, 5), src: [rnd(-0.6, 0.6), rnd(-0.6, 0.6)], p: [0, 0, 0], w: null, lag: 0 }));
  const moveBits = (dt, sheets) => {
    let o = 0; for (const s of sheets) s.bounds();
    for (const b of bits) {
      b.u += b.v * dt * wind * clamp(1.4 - b.lag, 0.15, 1); if (b.u > 1) { b.u = 0; b.w = null; }
      b.a += dt * wind;
      const live = smooth(0, 0.06, b.u) * smooth(0, 0.3, wind), t = b.u, g = at(fanM, [b.src[0], b.src[1], 0.5]), k = smooth(0, 0.28, t), e = path(max(0, (t - 0.2) / 0.8));
      const c = [0, 1, 2].map((i) => mix(g[i] + blow[i] * t * 1.5, e[i] + b.o[i] * (0.6 + t) + (i === 1 ? 0.1 * sin(b.a * 3) + 0.25 : 0), k));
      if (!b.w || !dt) { b.w = [0, 0, 0]; b.p = c.slice(); } // a scrap is carried towards its place in the stream, and goes round any paper in the way
      b.lag = hypot(...sub(c, b.p)); for (let i = 0; i < 3; i++) { b.w[i] = clamp(b.w[i] + ((c[i] - b.p[i]) * 90 - b.w[i] * 13) * dt, -4, 4); b.p[i] += b.w[i] * dt; }
      for (const { p, lo, hi } of sheets) {
        const q = b.p, R = 0.075 + b.s * 0.5; if (q[0] < lo[0] - R || q[0] > hi[0] + R || q[1] < lo[1] - R || q[1] > hi[1] + R || q[2] < lo[2] - R || q[2] > hi[2] + R) continue;
        for (let i = 0; i < NV * 3; i += 3) { const x = q[0] - p[i], y = q[1] - p[i + 1], z = q[2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z); if (d < R && d > 1e-5) { const f = (R - d) / d; q[0] += x * f; q[1] += y * f; q[2] += z * f; b.w[0] += x * f * 6; b.w[1] += y * f * 6; b.w[2] += z * f * 6; } }
      }
      for (let i = 0; i < 3; i++) c[i] = b.p[i];
      const m = chain(T(...c), RZ(b.a * b.r * 0.4), RX(b.a * b.b), RY(b.a * 1.3)), s = b.s * live, bend = [[-1, 0.5], [0, 0], [1, 0.5]];
      for (let i = 0; i < 2; i++) for (const [a, h] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]]) {
        const p = at(m, [bend[a][0] * s, h * s * 0.75, bend[a][1] * s]), n = turn(m, norm([-bend[a][0] * 0.5, 0, 1]));
        bitData.set([...p, ...n, ...SCRAP], o); o += 11;
      }
    }
  };

  // ---------- drawing ----------
  const use = (p, vp) => {
    gl.useProgram(p.p); const { u } = p;
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp); if (u.uL) gl.uniformMatrix4fv(u.uL, false, lightVP);
    if (u.uEye) gl.uniform3fv(u.uEye, eye); if (u.uKeyDir) gl.uniform3fv(u.uKeyDir, KEY); if (u.uLight) gl.uniform1f(u.uLight, light);
    if (u.uShadow) gl.uniform1i(u.uShadow, 1); if (u.uInk) gl.uniform1i(u.uInk, 0); if (u.uFloor) gl.uniform1f(u.uFloor, floorY); if (u.uMirror) gl.uniform1f(u.uMirror, 0); if (u.uAlpha) gl.uniform1f(u.uAlpha, 1);
    return u;
  };
  const draw = (b, u, m) => { if (u.uM) gl.uniformMatrix4fv(u.uM, false, m); gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES, 0, b.n); };
  const spin = (a) => chain(fanM, HEAD, RZ(a));
  const drawPapers = (n) => { gl.bindVertexArray(papers.vao); gl.drawElements(gl.TRIANGLES, n * (NX - 1) * (NY - 1) * 6, gl.UNSIGNED_SHORT, 0); };

  let eye = [0, 0, 10];
  const fanShot = (dt) => { // the fan and everything it blows; only while the hero is in the window
    const all = [...stack, ...air].slice(0, MOST); let o = 0;
    for (const s of all) { s.normals(); for (let k = 0; k < NV; k++) { const i = k * 3; ink[o++] = s.p[i]; ink[o++] = s.p[i + 1]; ink[o++] = s.p[i + 2]; ink[o++] = s.n[i]; ink[o++] = s.n[i + 1]; ink[o++] = s.n[i + 2]; ink[o++] = (k % NX) / (NX - 1); ink[o++] = ((k / NX) | 0) / (NY - 1); ink[o++] = s.face + (s.pin ? stack.indexOf(s) * 0.016 : 0); } }
    gl.bindBuffer(gl.ARRAY_BUFFER, papers.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ink, 0, o);
    moveBits(dt, all); gl.bindBuffer(gl.ARRAY_BUFFER, bitBuf.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bitData);
    signs.pose();
    shadows(() => { const u = use(prog.depth, lightVP); signs.shadow(u, draw); draw(fan, u, fanM); draw(rotor, u, spin(angle)); draw(clip, u, clipM); gl.uniformMatrix4fv(u.uM, false, I()); drawPapers(all.length); });

    ex += (mx * 0.42 - ex) * min(1, dt * 3.5); ey += (-my * 0.22 - ey) * min(1, dt * 3.5);
    const vp = story ? story.vp : mul(persp(FOV, W / H, 1, 60), look([ex, ey, eyeZ], [0, 0, 0], [0, 1, 0])); eye = story ? story.eye : [ex, ey, eyeZ];
    const above = smooth(0.15, 1.1, eye[1] - floorY); let u; // the camera sinks past the floor: its shine goes first
    if (above > 0) {
      gl.depthMask(false); u = use(prog.floor, vp); gl.uniform4f(u.uFan, fanM[12], fanM[14], fanS, 0); gl.uniform1f(u.uAlpha, above); draw(ground, u); gl.depthMask(true);
      u = use(prog.mesh, vp); gl.uniform1f(u.uMirror, 1); gl.uniform1f(u.uAlpha, above); draw(fan, u, fanM); // reflection in the polished floor
    }
    u = use(prog.mesh, vp); draw(fan, u, fanM); draw(clip, u, clipM); draw(bitBuf, u, I()); signs.draw(use, draw, vp);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); use(prog.paper, vp); drawPapers(all.length); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // blades: a slow fan is drawn once, a fast one is drawn along the arc it sweeps, like a camera would see it
    u = use(prog.mesh, vp); const arc = speed * FAN * 0.021, copies = arc < 0.02 ? 1 : 12;
    if (copies > 1) { gl.depthMask(false); gl.uniform1f(u.uAlpha, 1.7 / copies); }
    for (let i = 0; i < copies; i++) draw(rotor, u, spin(angle - (arc * i) / copies));
    u = use(prog.wind, vp); gl.depthMask(false); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uWind, wind * light); draw(ribbons, u); gl.depthMask(true);
  };
  const around = () => { // what the film's falling sheets can bump into while the hero is still in the window
    const list = [...new Set([stack[0], stack[stack.length - 1], ...air])].filter(Boolean); for (const s of list) s.bounds();
    return { sheets: list, solids: [{ m: chain(fanM, HEAD), e: [1.16 * fanS, 1.16 * fanS, 0.68 * fanS] }, { m: chain(fanM, T(0, FLOOR + 0.2, 0)), e: [1.4 * fanS, 0.42 * fanS, 0.95 * fanS] }, { m: clipM, e: [0.5, 1.3, 0.3] }, ...signs.plates()] };
  };
  const shadows = (paint) => {
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, depthTarget); gl.viewport(0, 0, MAP, MAP); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
    paint();
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  const render = (dt) => {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!story || onFan()) fanShot(dt);
    if (story?.active()) { story.prepare(onFan() ? around() : undefined); if (story.deskShown()) shadows(() => story.shadow(prog.depth)); else if (story.boardShown()) shadows(() => story.boardShadow(prog.depth)); story.draw(); }
  };

  // ---------- the price beside the fan climbs as each sheet tears off ----------
  const price = hero.querySelector('[data-price]'), tag = hero.querySelector('[data-price-tag]');
  let shown = LETTER_PRICE, goal = LETTER_PRICE;
  let quiet = false; // the still picture sets the price itself
  signs.price(0, LETTER_PRICE); signs.price(1, LETTER_PRICE);
  const climb = (n) => {
    if (quiet) return;
    goal += n; const from = shown, to = goal, t0 = performance.now();
    signs.heavier(1);
    const tick = (now) => { const t = clamp((now - t0) / 820); shown = mix(from, to, 1 - (1 - t) ** 3); if (price) price.textContent = usd(shown); signs.price(1, shown); if (t < 1 && goal === to) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    if (told >= TORN.length) tag?.classList.add('done');
  };

  // ---------- run ----------
  const onFan = () => story.s < H * (tall + 0.12);
  let raf = 0, last = 0, seen = true, carry = 0, frozen = false;
  const STEP = 1 / 90;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = min(0.05, last ? (now - last) / 1000 : 0.016), real = last ? now - last : 16; last = now;
    light += (1 - light) * min(1, dt * 2.2);
    if (story) { story.track(-film.getBoundingClientRect().top, dt, mx, my); veil(); }
    if (!story || onFan()) { carry = min(carry + dt, STEP * 5); while (carry >= STEP) { step(STEP); carry -= STEP; } }
    render(dt);
    pace(real);
  };
  // a slow device gets fewer pixels, and only then no motion; a screen that simply runs at 30 frames keeps its pixels
  const FULL = scale; let frames = 0, spent = 0, before = 0, capped = false, stuck = 0;
  const pace = (real) => {
    frames++; spent += min(real, 1200); if (frames < 50 && spent < 2500) return;
    const each = spent / frames; frames = spent = 0;
    if (each < 24) { stuck = before = 0; return; }
    if (each < 37 && (capped || (before && abs(each - before) < 2))) { if (!capped) { capped = true; scale = FULL; size(); } return; }
    if (scale > 0.76) { before = each; scale = each > 90 ? 0.75 : max(0.75, scale * 0.78); size(); } else if (each > 45 && ++stuck > 2) freeze();
  };
  const run = () => { const on = seen && !document.hidden && !calm.matches && !frozen; if (on && !raf) { last = 0; raf = requestAnimationFrame(loop); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } };

  const freeze = () => { frozen = true; run(); unroll(false); still(); hero.classList.add('frozen'); }; // no graphics card to speak of: keep the picture and the words, drop the motion
  const still = () => { // reduced motion: the end of the story as one quiet picture
    reseed(7); drop = dropV = swing = swingV = sway = swayV = time = angle = told = next = spawnAt = 0; power = speed = wind = light = 1; reset(); quiet = true;
    for (let i = 0; i < 960; i++) step(STEP);
    quiet = false;
    goal = shown = LETTER_PRICE + TORN.reduce((a, t) => a + AWARDS[t].amount, 0); if (price) price.textContent = usd(shown); signs.price(1, shown); signs.settle(); tag?.classList.add('done');
    speed = 0; render(0.016);
  };

  // The film: one canvas stays in the window while the page scrolls the camera through it. Without WebGL, with
  // reduced motion or on a very slow device the canvas goes back into the hero and every beat is an ordinary section.
  let wired = null;
  const unroll = (on) => {
    if (on === film.classList.contains('live')) return;
    const keep = on ? null : wired?.here(); film.classList.toggle('live', on);
    if (on) film.querySelector('.stage').append(canvas); else { hero.prepend(canvas); story?.silence(); story = null; canvas.style.removeProperty('--veil'); canvas.classList.remove('clear'); keep?.scrollIntoView({ behavior: 'instant' }); }
    size();
    if (on) { story = createStory({ gl, compile, buffer, faces, film, meshProg: prog.mesh }); story.size({ W, H, view, eyeZ, phone }); story.jump(-film.getBoundingClientRect().top); if (!wired) wired = wire(film, () => story); wired.arrive(); }
  };
  const veil = () => { const m = phone ? max(0, scrollY / H) : 1; canvas.classList.toggle('clear', m > 0.56); if (m <= 0.56) canvas.style.setProperty('--veil', `${m * 100}%`); }; // on phones the words stand above the machine
  const roll = () => { try { unroll(!calm.matches && !frozen && !low.matches); } catch (err) { console.warn('The film is off:', err.message); story = null; unroll(false); } };

  size(); printAll(); reset(); next = 2.3; roll();
  const fonts = Promise.all(['800 60px "Sora"', '700 28px "JetBrains Mono"', '400 28px "JetBrains Mono"'].map((f) => document.fonts.load(f))).then(printAll, () => {});
  if (calm.matches) fonts.then(still); else { if (price) price.textContent = usd(shown); run(); }
  hero.classList.add('live');

  let was = `${canvas.clientWidth} ${canvas.clientHeight}`;
  new ResizeObserver(() => { const now = `${canvas.clientWidth} ${canvas.clientHeight}`; if (now === was) return; was = now; size(); if (calm.matches || frozen) still(); }).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', () => { roll(); run(); if (calm.matches) still(); });
  low.addEventListener('change', () => { roll(); if (calm.matches || frozen) still(); });
  if (matchMedia('(hover: hover)').matches) film.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; if (scrollY < H * 0.6) { const b = hero.getBoundingClientRect(), i = signs.hit(e.clientX - b.left, e.clientY - b.top); if (i >= 0) signs.knock(i, clamp(e.movementX * 0.012, -0.25, 0.25)); } });
  let lastY = scrollY; addEventListener('scroll', () => { gust = min(1.6, gust + abs(scrollY - lastY) / 420); lastY = scrollY; }, { passive: true });
  canvas.addEventListener('webglcontextlost', () => { frozen = true; run(); unroll(false); hero.classList.remove('live'); hero.classList.add('flat'); });

  // the switch is a real pause: with the fan off, the paper settles and nothing new flies
  const toggle = hero.querySelector('[data-fan]');
  toggle?.addEventListener('click', () => {
    power = power ? 0 : 1; toggle.setAttribute('aria-pressed', String(Boolean(power)));
    toggle.querySelector('[data-fan-label]').textContent = power ? 'Fan on' : 'Fan off';
  });
  return true;
}

if (canvas) {
  let ok = false;
  try { ok = start(); } catch (err) { console.warn('Hero scene is off:', err.message); }
  if (!ok) hero.classList.add('flat');
}
