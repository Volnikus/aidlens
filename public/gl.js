// Shared by the landing's 3D scenes: small maths, a mesh builder and the studio light. No libraries.

// ---------- small maths ----------
const { sin, cos, sqrt, abs, min, max, PI, hypot, exp } = Math;
const clamp = (x, a = 0, b = 1) => min(max(x, a), b);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let seed = 7; // seeded, so every visit gets the same well-behaved flight
const reseed = (n) => { seed = n; };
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

// turning: quaternions [x, y, z, w]
const qx = (a) => [sin(a / 2), 0, 0, cos(a / 2)], qy = (a) => [0, sin(a / 2), 0, cos(a / 2)], qz = (a) => [0, 0, sin(a / 2), cos(a / 2)];
const qaxis = (v, a) => [v[0] * sin(a / 2), v[1] * sin(a / 2), v[2] * sin(a / 2), cos(a / 2)];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qturn = (q, v) => { const t = cross(q, v).map((x) => 2 * x), u = cross(q, t); return [0, 1, 2].map((i) => v[i] + q[3] * t[i] + u[i]); };
const slerp = (a, b, t) => { // normalised lerp: close enough, and never spins the long way round
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => mix(v, b[i] * s, t)), l = hypot(...q) || 1;
  return q.map((v) => v / l);
};
const pose = (p, q, s = 1) => { // place, turn and size as one matrix
  const [x, y, z, w] = q;
  return [s * (1 - 2 * (y * y + z * z)), 2 * s * (x * y + z * w), 2 * s * (x * z - y * w), 0, 2 * s * (x * y - z * w), s * (1 - 2 * (x * x + z * z)), 2 * s * (y * z + x * w), 0, 2 * s * (x * z + y * w), 2 * s * (y * z - x * w), s * (1 - 2 * (x * x + y * y)), 0, p[0], p[1], p[2], 1];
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

// ---------- light ----------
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

export {
  sin, cos, sqrt, abs, min, max, PI, hypot, exp, clamp, mix, smooth, rnd, reseed, cross, norm, sub, I, mul, T, S, RX, RY, RZ, chain, at, turn, persp, ortho, look, curve, bends, qx, qy, qz, qaxis, qmul, qturn, slerp, pose, STEEL, SATIN, WIRE, DARK, MOTOR, RUBBER, CABLE, SCRAP, Mesh, COMMON,
};
