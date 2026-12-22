// Landing hero: a fan blows the "awards" off a sample aid letter. Four sheets tear away (three loans and a
// campus job) and the price climbs from the letter's $9,900 to the real $23,900, printed on the sheet left behind.
// Plain WebGL2 with a small cloth simulation: no libraries, nothing downloaded besides this file.

const hero = document.querySelector('.hero');
const canvas = hero?.querySelector('.scene');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- the letter's figures (public/samples/letter-1.json and plan-1.json) ----------
const LETTER_PRICE = 9900;
const TORN = [
  { name: ['Direct', 'Subsidized', 'Award'], amount: 3500, stamp: 'Loan', note: 'You pay it back' },
  { name: ['Direct', 'Unsubsidized', 'Award'], amount: 2000, stamp: 'Loan', note: 'You pay it back' },
  { name: ['Parent', 'PLUS', 'Award'], amount: 6000, stamp: 'Loan', note: 'Your parents pay it back' },
  { name: ['Federal', 'Work-Study'], amount: 2500, stamp: 'A job', note: 'You earn it on campus' },
];
const LISTS = [
  { title: 'Real price', rows: [['Total cost', '33,950'], ['Grants', '-8,300'], ['Scholarship', '-1,750']], total: '$23,900', foot: 'One year' },
  { title: 'Total cost', rows: [['Tuition, fees', '17,850'], ['Housing, food', '12,400'], ['Books, travel', '1,900'], ['Personal', '1,800']], total: '$33,950', foot: 'One year' },
  { title: 'Free money', rows: [['Pell Grant', '5,200'], ['State Grant', '3,100'], ['U Promise', '1,750']], total: '$10,050', foot: 'Never paid back' },
  { title: 'Four years', rows: [['Borrowed', '92,471'], ['Per month', '~1,360']], total: '$175,373', foot: 'Repaid in total, estimate' },
];
const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

// ---------- small maths ----------
const { sin, cos, sqrt, abs, min, max, PI, hypot, exp } = Math;
const clamp = (x, a = 0, b = 1) => min(max(x, a), b);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let seed = 7; // seeded, so every visit gets the same well-behaved flight
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
const T = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const S = (s) => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
const RX = (a) => [1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1];
const RY = (a) => [cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1];
const RZ = (a) => [cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const chain = (...m) => m.reduce(mul);
const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const turn = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; };
const ortho = (w, h, n, f) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1];
const look = (e, c, u) => {
  const z = norm(sub(e, c)), x = norm(cross(u, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
};
// Catmull-Rom through points; u in 0..1
const curve = (pts) => (u) => {
  const n = pts.length - 1, f = clamp(u) * n, i = min(n - 1, Math.floor(f)), t = f - i;
  const a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(n, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
};
// straight tubes joined by bends of radius r, the way a pipe is bent
const bends = (pts, r, n = 9) => {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = norm(sub(pts[i - 1], p)), b = norm(sub(pts[i + 1], p));
    for (let k = 0; k <= n; k++) {
      const t = k / n, q = (1 - t) ** 2, w = 2 * t * (1 - t), e = t * t;
      out.push(p.map((_, j) => q * (p[j] + a[j] * r) + w * p[j] + e * (p[j] + b[j] * r)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};

// ---------- geometry ----------
// material: r g b metal rough
const STEEL = [0.78, 0.82, 0.86, 1, 0.16];
const SATIN = [0.7, 0.74, 0.79, 1, 0.36];
const WIRE = [0.72, 0.77, 0.82, 1, 0.24];
const DARK = [0.022, 0.027, 0.034, 0, 0.24];
const MOTOR = [0.05, 0.058, 0.07, 0, 0.42];
const RUBBER = [0.02, 0.021, 0.024, 0, 0.75];
const CABLE = [0.36, 0.39, 0.43, 1, 0.42];
const SCRAP = [0.8, 0.82, 0.84, 0, 0.9];

class Mesh {
  constructor() { this.v = []; this.m = I(); }
  put(p, n, c) { const a = at(this.m, p), b = norm(turn(this.m, n)); this.v.push(a[0], a[1], a[2], b[0], b[1], b[2], ...c); }
  grid(nu, nv, fn, c) { // fn(i, j) -> [position, normal]
    const g = [];
    for (let i = 0; i <= nu; i++) { g.push([]); for (let j = 0; j <= nv; j++) g[i].push(fn(i, j)); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) this.put(g[a][b][0], g[a][b][1], c);
    }
  }
  ring(R, z, r, c, seg = 88, side = 6) {
    this.grid(seg, side, (i, j) => {
      const a = (i / seg) * 2 * PI, b = (j / side) * 2 * PI, k = R + r * cos(b);
      return [[k * cos(a), k * sin(a), z + r * sin(b)], [cos(a) * cos(b), sin(a) * cos(b), sin(b)]];
    }, c);
  }
  tube(pts, r, c, side = 8) {
    const n = pts.length - 1, frames = [];
    let u = null;
    for (let i = 0; i <= n; i++) {
      const t = norm(sub(pts[min(n, i + 1)], pts[max(0, i - 1)]));
      if (!u) u = norm(cross(t, abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
      u = norm([u[0] - d * t[0], u[1] - d * t[1], u[2] - d * t[2]]);
      frames.push([u, cross(t, u)]);
    }
    this.grid(n, side, (i, j) => {
      const b = (j / side) * 2 * PI, [x, y] = frames[i], q = x.map((v, k) => v * cos(b) + y[k] * sin(b));
      return [pts[i].map((v, k) => v + q[k] * r), q];
    }, c);
  }
  lathe(prof, c, seg = 48) { // [radius, z] pairs turned round z
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, z0] = prof[i], [r1, z1] = prof[i + 1], n = norm([z0 - z1, r1 - r0, 0]);
      this.grid(1, seg, (k, j) => {
        const a = (j / seg) * 2 * PI, r = k ? r1 : r0, z = k ? z1 : z0;
        return [[r * cos(a), r * sin(a), z], [-n[0] * cos(a), -n[0] * sin(a), n[1]]];
      }, c);
    }
  }
  sheet(nu, nv, fn, c) { // a bent surface; normals come from its neighbours
    const e = 1e-3;
    this.grid(nu, nv, (i, j) => {
      const u = i / nu, v = j / nv;
      return [fn(u, v), norm(cross(sub(fn(u + e, v), fn(u - e, v)), sub(fn(u, v + e), fn(u, v - e))))];
    }, c);
  }
  prism(prof, x0, x1, c) { // a closed [z, y] outline pushed along x
    const n = prof.length;
    for (let i = 0; i < n; i++) {
      const a = prof[i], b = prof[(i + 1) % n], q = norm([0, b[0] - a[0], -(b[1] - a[1])]).map((v) => -v);
      this.grid(1, 1, (k, j) => { const p = j ? b : a; return [[k ? x1 : x0, p[1], p[0]], q]; }, c);
      for (const [x, s] of [[x0, -1], [x1, 1]]) for (const p of [prof[0], a, b]) this.put([x, p[1], p[0]], [s, 0, 0], c);
    }
  }
}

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
const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform vec3 uEye, uKeyDir; uniform float uLight; uniform sampler2DShadow uShadow;
float panel(vec3 d, vec3 c, vec3 u, vec2 s, float r) { // a softbox seen in a reflection
  float k = dot(d, c); if (k <= 0.02) return 0.;
  vec3 p = d / k; vec2 q = vec2(dot(p, cross(u, c)), dot(p, u)); float e = mix(.05, 1.1, r);
  vec2 a = smoothstep(s + e, s - e * .7, abs(q)); return a.x * a.y / (1. + .7 * r);
}
vec3 room(vec3 d, float r) { // a dark navy studio: big light above left, cold strips either side
  vec3 c = mix(vec3(.014, .026, .042), vec3(.075, .125, .18), smoothstep(-.7, 1., d.y));
  c += vec3(.03, .1, .15) * exp(-pow((d.y + .08) * mix(5., 1.6, r), 2.));
  c += vec3(3.3, 3.6, 3.9) * panel(d, normalize(vec3(-.42, .72, .55)), vec3(0., .607, -.794), vec2(.55, .4), r);
  c += vec3(.9, 1.7, 2.1) * panel(d, normalize(vec3(-.95, .05, .1)), vec3(0., 1., 0.), vec2(.18, 1.3), r);
  c += vec3(.8, 1.35, 1.9) * panel(d, normalize(vec3(.86, .16, -.42)), vec3(0., 1., 0.), vec2(.3, 1.2), r);
  c += vec3(1.05, 1.12, 1.18) * panel(d, normalize(vec3(-.2, .16, .96)), vec3(0., 1., 0.), vec2(.95, .3), r);
  return c;
}
float lit(vec4 s) {
  vec3 p = s.xyz / s.w * .5 + .5; if (any(lessThan(p, vec3(0.))) || any(greaterThan(p, vec3(1.)))) return 1.;
  float t = 1. / 1536., a = 0.; p.z -= .0016;
  a += texture(uShadow, p); a += texture(uShadow, p + vec3(t, t * .4, 0.) * 1.6); a += texture(uShadow, p + vec3(-t * .4, t, 0.) * 1.6);
  a += texture(uShadow, p + vec3(-t, -t * .4, 0.) * 1.6); a += texture(uShadow, p + vec3(t * .4, -t, 0.) * 1.6); return a * .2;
}
vec3 film(vec3 x) { x *= uLight; x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); return pow(clamp(x, 0., 1.), vec3(1. / 2.2)); }
`;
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
in vec3 vP; in vec4 vS; uniform vec4 uFan; out vec4 o;
void main() { vec2 q = (vP.xz - uFan.xy) / uFan.z; float r = length(q * vec2(.8, 1.));
  float shade = (1. - lit(vS)) * .5 * smoothstep(3.4, .8, r) + .5 * exp(-r * r * 1.1);
  vec3 pool = vec3(.02, .075, .105) * exp(-r * r * .35) * uLight; shade = clamp(shade, 0., .8);
  o = vec4(pool * (1. - shade), shade); }`],
  wind: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aD; layout(location=2) in vec4 aU; // along, side, seed, width
uniform mat4 uVP; uniform vec3 uEye; out vec4 vU; void main() { vec3 s = normalize(cross(aD, uEye - aP)); vU = aU; gl_Position = uVP * vec4(aP + s * aU.y * aU.w, 1.); }`, `#version 300 es
precision highp float; in vec4 vU; uniform float uTime, uWind; out vec4 o;
void main() { float e = 1. - abs(vU.y); float w = fract(vU.x * 1.15 - uTime * (.34 + .16 * fract(vU.z * 7.)) + vU.z);
  float a = e * e * smoothstep(0., .5, w) * smoothstep(1., .72, w) * smoothstep(0., .07, vU.x) * smoothstep(1., .5, vU.x) * uWind;
  a *= .16 + .16 * fract(vU.z * 13.); o = vec4(vec3(.55, .84, .95) * a, 0.); }`],
};

// ---------- receipts, printed on a 2D canvas ----------
const TW = 512, TH = 912;
function print(ctx, k) {
  const c = ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, TW, TH);
  const tear = (y, d) => { for (let i = 0; i <= 32; i++) c.lineTo(d > 0 ? (i / 32) * TW : TW - (i / 32) * TW, y + (i % 2 ? 0 : 13) * (d > 0 ? 1 : -1)); };
  c.beginPath(); c.moveTo(0, 13); tear(2, 1); c.lineTo(TW, TH - 13); tear(TH - 2, -1); c.closePath(); c.clip();
  const g = c.createLinearGradient(0, 0, TW, TH); g.addColorStop(0, '#fbfaf7'); g.addColorStop(1, '#eeeeec'); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
  const INK = '#1d2126', RED = '#c9261f', M = 40, mono = (w, s) => `${w} ${s}px "Space Mono", monospace`, big = (s) => `800 ${s}px "Archivo", Arial, sans-serif`;
  const text = (s, x, y, font, color = INK, al = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = al; c.fillText(s, x, y); };
  const fit = (s, x, y, size, w, color, al) => { let z = size; do { c.font = big(z); z -= 3; } while (c.measureText(s).width > w && z > 20); text(s, x, y, big(z + 3), color, al); };
  const rule = (y, dash) => { c.strokeStyle = INK; c.lineWidth = 3; c.setLineDash(dash ? [11, 9] : []); c.beginPath(); c.moveTo(M, y); c.lineTo(TW - M, y); c.stroke(); c.setLineDash([]); };
  const bars = (y, h, s) => { let x = M; seed = s; c.fillStyle = INK; while (x < TW - M - 8) { const w = 2 + Math.floor(rnd(0, 4)) * 2; c.fillRect(x, y, w, h); x += w + 3 + Math.floor(rnd(0, 3)) * 2; } };
  c.textBaseline = 'alphabetic';
  text('AID OFFER 2027-2028', TW / 2, 176, mono(700, 27), INK, 'center');
  text('SAMPLE LETTER', TW / 2, 212, mono(400, 24), INK, 'center');
  rule(240, true);
  if (k < TORN.length) {
    const r = TORN[k];
    r.name.forEach((w, i) => fit(w, M, 312 + i * 62, 60, TW - 2 * M));
    const y = 312 + r.name.length * 62;
    rule(y - 14, true);
    fit(usd(r.amount), M, y + 98, 112, TW - 2 * M);
    c.save(); c.translate(TW / 2, y + 198); c.rotate(-0.09); c.globalAlpha = 0.92; c.strokeStyle = RED; c.lineWidth = 7;
    c.strokeRect(-190, -54, 380, 108); fit(r.stamp.toUpperCase(), 0, 28, 80, 330, RED, 'center'); c.restore();
    text(r.note.toUpperCase(), TW / 2, y + 308, mono(700, 25), INK, 'center');
  } else {
    const r = LISTS[k - TORN.length];
    fit(r.title, M, 316, 70, TW - 2 * M);
    r.rows.forEach(([a, b], i) => { const y = 376 + i * 46; text(a.toUpperCase(), M, y, mono(400, 28)); text(b, TW - M, y, mono(700, 28), INK, 'right'); });
    const y = 376 + r.rows.length * 46;
    rule(y - 12); rule(y - 3);
    fit(r.total, M, y + 108, 116, TW - 2 * M, k === TORN.length ? RED : INK);
    text(r.foot.toUpperCase(), M, y + 158, mono(700, 25));
  }
  bars(TH - 132, 78, 31 + k * 97);
  // thermal print is never perfect: a few pale feed lines
  seed = 5 + k * 13; c.globalAlpha = 0.05; c.fillStyle = '#fff';
  for (let i = 0; i < 26; i++) c.fillRect(0, rnd(0, TH), TW, rnd(1, 5));
  c.globalAlpha = 1;
}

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
    this.pin = null; this.fly = null; this.c = [0, 0, 0]; this.lean = 0; this.layer = 0; this.a0 = rnd(0, 6);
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

// ---------- the scene ----------
function start() {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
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
  const FACES = TORN.length + LISTS.length, faces = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, TW, TH, FACES);
  const pad = Object.assign(document.createElement('canvas'), { width: TW, height: TH }), pen = pad.getContext('2d', { willReadFrequently: true });
  const printAll = () => {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (let k = 0; k < FACES; k++) { pen.save(); print(pen, k); pen.restore(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, TW, TH, 1, gl.RGBA, gl.UNSIGNED_BYTE, pad); }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameteri(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, w, gl.CLAMP_TO_EDGE);
  };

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
  let W = 1, H = 1, view = 5, phone = false, scale = min(devicePixelRatio || 1, 2), fanM = I(), fanS = 1, floorY = 0, blow = [-1, 0, 0], pivot = [0, 0, 0], drop = 3.4, path = null, enter = null, eyeZ = 10, lightVP = I();
  const CLIPLEN = 4.2; // from the pivot, above the page, down to the clip
  const spot = (x, y, z = 0) => { const k = (eyeZ - z) / eyeZ; return [(x - 0.5) * view * (W / H) * k, (0.5 - y) * view * k, z]; };
  const size = () => {
    const r = canvas.getBoundingClientRect(); W = max(1, r.width); H = max(1, r.height);
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    phone = W / H < 0.95;
    view = phone ? max(6.6, 3.55 / (W / H)) : max(5, 7.6 / (W / H)); // world height of the picture
    eyeZ = view / 2 / Math.tan(FOV / 2);
    // on narrower desktops the clip steps right, out of the way of the words
    const room = hero.querySelector('.lede')?.getBoundingClientRect(), clipX = clamp(((room ? room.right - r.left : 0) + 56 + (0.95 * H) / view) / W, 0.553, 0.645);
    const at0 = phone ? spot(0.8, 0.765) : spot(0.797 + (clipX - 0.553) * 0.6, 0.575);
    fanS = phone ? 1.0 : min(1.06, (0.29 * view * W) / H / 2.3); fanM = chain(T(...at0), RY(phone ? -0.72 : -0.6), S(fanS));
    floorY = at0[1] + FLOOR * fanS;
    blow = norm(turn(fanM, [0, 0.06, 1]));
    pivot = phone ? spot(0.37, 0.6) : spot(clipX, 0.365); pivot[1] += CLIPLEN;
    const P = phone
      ? [[0.34, 0.8, 0.15], [0.24, 0.87, 0.5], [0.12, 0.9, 0.6], [0, 0.86, 0.4], [-0.16, 0.8, 0.1], [-0.4, 0.76, 0]]
      : [[clipX - 0.03, 0.6, 0.5], [clipX - 0.1, 0.72, 0.6], [0.37, 0.805, 0.6], [0.275, 0.845, 0.45], [0.18, 0.825, 0.3], [0.09, 0.785, 0.1], [-0.02, 0.76, 0], [-0.2, 0.75, 0]];
    path = curve(P.map((p) => spot(...p)));
    const Q = phone ? [[0.62, 0.36, -0.7], [0.58, 0.58, -0.75], [0.46, 0.76, -0.6], ...P.slice(1)] : [[clipX + 0.12, -0.2, -0.6], [clipX + 0.11, 0.2, -0.7], [clipX + 0.07, 0.5, -0.75], [clipX, 0.69, -0.45], ...P.slice(1)];
    enter = curve(Q.map((p) => spot(...p)));
    const mid = [mix(pivot[0], at0[0], 0.55), floorY + view * 0.36, 0], far = 9;
    lightVP = mul(ortho(phone ? 2.9 : 3.9, 3.1, 1, 18), look(mid.map((v, i) => v + KEY[i] * far), mid, [0, 1, 0]));

    const g = [], y = floorY, a = 9; for (const [x, z] of [[-a, -4], [a, -4], [a, 3.4], [-a, -4], [a, 3.4], [-a, 3.4]]) g.push(x, y, z);
    if (ground) gl.deleteVertexArray(ground.vao); ground = buffer(new Float32Array(g), [3]);
    // wisps of air: from the grille, round the clip, along the receipts' way out
    const w = []; seed = 41;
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
    seed = 7; stack = []; air = []; holdClip();
    const leans = [-0.06, 0.09, -0.12, 0.05, -0.02, 0.13, -0.15];
    [0, 1, 2, 3, 4, 5, 6].forEach((face, k) => {
      const s = new Sheet(face); s.layer = k; s.lean = leans[k]; s.pin = JAWS;
      s.lay(chain(clipM, T(0, -0.27, (3 - k) * 0.011), RZ(s.lean), T(0, 0.09, 0)), -0.02 - 0.012 * k); stack.push(s);
    });
  };

  const release = (s, way, u, speedUp = 1) => {
    s.pin = null;
    s.fly = { way, u, v: rnd(0.95, 1.2) * speedUp, a: rnd(0, 7), off: [0, rnd(-0.16, 0.16), rnd(-0.2, 0.25)], age: 0 };
    air.push(s);
  };
  const tear = () => { // the front sheet lets go
    const s = stack.shift(); if (!s) return;
    release(s, path, 0); swingV += 0.35;
    const t = TORN[told]; told++; if (t) climb(t.amount);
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
    const { p, q, n, fly, c } = s; s.normals(); fly.age += dt;
    const d = 0.012, a = fly.way(fly.u), b = fly.way(min(1, fly.u + d)), dir = sub(b, a), len = hypot(...dir) || 1e-3, v = 1.62 * fly.v * mix(0.45, 1, smooth(0, 0.8, fly.age));
    fly.u += (v * dt * d) / len;
    const w = [0, 1, 2].map((i) => (dir[i] / len) * v + (a[i] + fly.off[i] - c[i]) * 2.6);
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
      p[k] += (x - q[k]) * 0.997 + (ax * 6 + n[k] * bend) * h; p[k + 1] += (y - q[k + 1]) * 0.997 + (ay * 6 + n[k + 1] * bend) * h; p[k + 2] += (z - q[k + 2]) * 0.997 + (az * 6 + n[k + 2] * bend) * h;
      q[k] = x; q[k + 1] = y; q[k + 2] = z;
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
    for (const s of air) glide(s, dt);
    for (let it = 0; it < 5; it++) {
      for (const s of stack) s.solve(); if (it < 4) for (const s of air) s.solve();
      if (it & 1) for (let a = 0; a < stack.length - 1; a++) { // sheets in the clip rest on each other and never pass through
        const f = stack[a].p, b = stack[a + 1].p;
        for (let k = NX * 2; k < NV; k++) {
          const o = k * 3, gap = 0.012 + 0.03 * (k / NV) - ((f[o] - b[o]) * facing[0] + (f[o + 1] - b[o + 1]) * facing[1] + (f[o + 2] - b[o + 2]) * facing[2]);
          if (gap > 0) for (let i = 0; i < 3; i++) { f[o + i] += facing[i] * gap * 0.5; b[o + i] -= facing[i] * gap * 0.5; }
        }
      }
    }
    for (let i = air.length - 1; i >= 0; i--) if (air[i].fly.u >= 0.995) air.splice(i, 1);

    if (wind > 0.72 && told < TORN.length && time > next) { tear(); next = time + (told === 1 ? 1.25 : 1.05); if (told === TORN.length) spawnAt = time + 1.5; }
    if (told >= TORN.length && wind > 0.6 && time > spawnAt && air.length < (phone ? 3 : 5)) {
      const s = new Sheet([5, 0, 6, 2, 7, 1, 5, 3][Math.floor(rnd(0, 8))]);
      s.lay(chain(T(...enter(0)), RZ(rnd(-0.8, 0.8)), RX(rnd(-0.6, 0.6)), T(0, PH / 2, 0)), rnd(-0.2, 0.2)); release(s, enter, 0, 1.12); spawnAt = time + rnd(1.5, 2.6);
    }
  };

  // paper scraps ride the same air
  const bits = Array.from({ length: BITS }, () => ({ u: rnd(-0.1, 1), v: rnd(0.12, 0.26), o: [rnd(-0.4, 0.4), rnd(-0.7, 0.85), rnd(-0.9, 1)], s: rnd(0.022, 0.07), a: rnd(0, 7), r: rnd(2, 6), b: rnd(1.5, 5), src: [rnd(-0.6, 0.6), rnd(-0.6, 0.6)] }));
  const moveBits = (dt) => {
    let o = 0;
    for (const b of bits) {
      b.u += b.v * dt * wind; if (b.u > 1) b.u = 0;
      b.a += dt * wind;
      const live = smooth(0, 0.06, b.u) * smooth(0, 0.3, wind), t = b.u, g = at(fanM, [b.src[0], b.src[1], 0.5]), k = smooth(0, 0.28, t), e = path(max(0, (t - 0.2) / 0.8));
      const c = [0, 1, 2].map((i) => mix(g[i] + blow[i] * t * 1.5, e[i] + b.o[i] * (0.6 + t) + (i === 1 ? 0.1 * sin(b.a * 3) + 0.25 : 0), k));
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
    if (u.uEye) gl.uniform3f(u.uEye, ex, ey, eyeZ); if (u.uKeyDir) gl.uniform3fv(u.uKeyDir, KEY); if (u.uLight) gl.uniform1f(u.uLight, light);
    if (u.uShadow) gl.uniform1i(u.uShadow, 1); if (u.uInk) gl.uniform1i(u.uInk, 0); if (u.uFloor) gl.uniform1f(u.uFloor, floorY); if (u.uMirror) gl.uniform1f(u.uMirror, 0); if (u.uAlpha) gl.uniform1f(u.uAlpha, 1);
    return u;
  };
  const draw = (b, u, m) => { if (u.uM) gl.uniformMatrix4fv(u.uM, false, m); gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES, 0, b.n); };
  const spin = (a) => chain(fanM, HEAD, RZ(a));
  const drawPapers = (n) => { gl.bindVertexArray(papers.vao); gl.drawElements(gl.TRIANGLES, n * (NX - 1) * (NY - 1) * 6, gl.UNSIGNED_SHORT, 0); };

  const render = (dt) => {
    const all = [...stack, ...air].slice(0, MOST); let o = 0;
    for (const s of all) { s.normals(); for (let k = 0; k < NV; k++) { const i = k * 3; ink[o++] = s.p[i]; ink[o++] = s.p[i + 1]; ink[o++] = s.p[i + 2]; ink[o++] = s.n[i]; ink[o++] = s.n[i + 1]; ink[o++] = s.n[i + 2]; ink[o++] = (k % NX) / (NX - 1); ink[o++] = ((k / NX) | 0) / (NY - 1); ink[o++] = s.face + (s.pin ? stack.indexOf(s) * 0.05 : 0); } }
    gl.bindBuffer(gl.ARRAY_BUFFER, papers.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ink, 0, o);
    moveBits(dt); gl.bindBuffer(gl.ARRAY_BUFFER, bitBuf.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bitData);

    // shadows
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, depthTarget); gl.viewport(0, 0, MAP, MAP); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
    let u = use(prog.depth, lightVP); draw(fan, u, fanM); draw(rotor, u, spin(angle)); draw(clip, u, clipM); gl.uniformMatrix4fv(u.uM, false, I()); drawPapers(all.length);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // picture
    ex += (mx * 0.42 - ex) * min(1, dt * 3.5); ey += (-my * 0.22 - ey) * min(1, dt * 3.5);
    const vp = mul(persp(FOV, W / H, 1, 60), look([ex, ey, eyeZ], [0, 0, 0], [0, 1, 0]));
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = use(prog.floor, vp); gl.uniform4f(u.uFan, fanM[12], fanM[14], fanS, 0); gl.depthMask(false); draw(ground, u); gl.depthMask(true);
    u = use(prog.mesh, vp); gl.uniform1f(u.uMirror, 1); draw(fan, u, fanM); gl.uniform1f(u.uMirror, 0); // reflection in the polished floor
    draw(fan, u, fanM); draw(clip, u, clipM); draw(bitBuf, u, I());
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); use(prog.paper, vp); drawPapers(all.length); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // blades: a slow fan is drawn once, a fast one is drawn along the arc it sweeps, like a camera would see it
    u = use(prog.mesh, vp); const arc = speed * FAN * 0.021, copies = arc < 0.02 ? 1 : 12;
    if (copies > 1) { gl.depthMask(false); gl.uniform1f(u.uAlpha, 1.7 / copies); }
    for (let i = 0; i < copies; i++) draw(rotor, u, spin(angle - (arc * i) / copies));
    u = use(prog.wind, vp); gl.depthMask(false); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uWind, wind * light); draw(ribbons, u); gl.depthMask(true);
  };

  // ---------- the price beside the fan climbs as each sheet tears off ----------
  const price = hero.querySelector('[data-price]'), tag = hero.querySelector('[data-price-tag]');
  let shown = LETTER_PRICE, goal = LETTER_PRICE;
  let quiet = false; // the still picture sets the price itself
  const climb = (n) => {
    if (quiet) return;
    goal += n; const from = shown, to = goal, t0 = performance.now();
    if (tag) { tag.classList.remove('bump'); void tag.offsetWidth; tag.classList.add('bump'); }
    const tick = (now) => { const t = clamp((now - t0) / 620); shown = mix(from, to, 1 - (1 - t) ** 3); if (price) price.textContent = usd(shown); if (t < 1 && goal === to) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    if (told >= TORN.length) tag?.classList.add('done');
  };

  // ---------- run ----------
  let raf = 0, last = 0, seen = true, slow = 0, frames = 0, carry = 0, stuck = 0, frozen = false;
  const STEP = 1 / 90;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = min(0.05, last ? (now - last) / 1000 : 0.016), real = last ? now - last : 16; last = now;
    light += (1 - light) * min(1, dt * 2.2); carry = min(carry + dt, STEP * 5);
    while (carry >= STEP) { step(STEP); carry -= STEP; }
    render(dt);
    // a slow device gets fewer pixels before it gets fewer frames
    frames++; slow += real > 24 ? 1 : 0;
    if (frames === 50) {
      const lag = slow > 28; frames = slow = 0;
      if (lag && scale > 0.76) { scale = max(0.75, scale * 0.78); size(); } else if (lag && ++stuck > 2) freeze(); else if (!lag) stuck = 0;
    }
  };
  const run = () => { const on = seen && !document.hidden && !calm.matches && !frozen; if (on && !raf) { last = 0; raf = requestAnimationFrame(loop); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } };

  const freeze = () => { frozen = true; run(); still(); hero.classList.add('frozen'); }; // no graphics card to speak of: keep the picture, drop the motion
  const still = () => { // reduced motion: the end of the story as one quiet picture
    seed = 7; drop = dropV = swing = swingV = sway = swayV = time = angle = told = next = spawnAt = 0; power = speed = wind = light = 1; reset(); quiet = true;
    for (let i = 0; i < 960; i++) step(STEP);
    quiet = false;
    goal = shown = LETTER_PRICE + TORN.reduce((a, t) => a + t.amount, 0); if (price) price.textContent = usd(shown); tag?.classList.add('done');
    speed = 0; render(0.016);
  };

  size(); printAll(); reset(); next = 2.3;
  const fonts = Promise.all(['800 60px "Archivo"', '700 28px "Space Mono"', '400 28px "Space Mono"'].map((f) => document.fonts.load(f))).then(printAll, () => {});
  if (calm.matches) fonts.then(still); else { if (price) price.textContent = usd(shown); run(); }
  hero.classList.add('live');

  let was = `${canvas.clientWidth} ${canvas.clientHeight}`;
  new ResizeObserver(() => { const now = `${canvas.clientWidth} ${canvas.clientHeight}`; if (now === was) return; was = now; size(); if (calm.matches || frozen) still(); }).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', () => { run(); if (calm.matches) still(); });
  if (matchMedia('(hover: hover)').matches) hero.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });
  let lastY = scrollY; addEventListener('scroll', () => { gust = min(1.6, gust + abs(scrollY - lastY) / 420); lastY = scrollY; }, { passive: true });
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); hero.classList.remove('live'); });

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
