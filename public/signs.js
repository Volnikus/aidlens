// The two plates over the fan: enamelled steel, each on a hook and two chains, with the price on turning drums like
// an old petrol sign. The page's own <dl> says the same words; its boxes tell the plates where to hang.
import { sin, cos, abs, min, max, PI, exp, clamp, mix, smooth, norm, T, RX, RY, RZ, S, chain, curve, STEEL, SATIN, DARK, CABLE, Mesh, COMMON } from '/gl.js';
import { LAYER, TH } from '/paper.js';

const W = 1.42, H = 0.7, D = 0.05, R = 0.08; // the plate
const CELL = 0.185, COMMA = 0.075, SIGN = 0.17, SLOT = 0.29, SLOTY = -0.085; // the window with the drums
const HANG = 0.62; // from the plate's middle up to the hook's bowl
const LOOKS = [{ face: [0.8, 0.79, 0.75], ink: [0.05, 0.075, 0.1], label: 0, digits: 4 }, { face: [0.4, 0.012, 0.01], ink: [0.97, 0.95, 0.9], label: 1, digits: 5 }];
const IVORY = [0.8, 0.78, 0.7];

const SH = [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aT; // aT: place on its cell, cell, drum
uniform mat4 uVP, uM, uL; out vec3 vP, vN; out vec4 vC, vT, vS;
void main() { vec4 p = uM * vec4(aP, 1.); vP = p.xyz; vN = mat3(uM) * aN; vC = aC; vT = aT; vS = uL * p; gl_Position = uVP * p; }`, `${COMMON}
in vec3 vP, vN; in vec4 vC, vT, vS; uniform sampler2DArray uInk; uniform float uRoll[5]; uniform vec3 uPaint; out vec4 o;
const float ROW = 182. / ${TH}.;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN), base = vC.rgb; float nv = max(dot(N, V), .02), rough = vC.a, cell = vT.z, ink = 0., dim = 1.; vec2 q = vT.xy;
  if (cell > -.5) { // a drum: what is under the window, and a little of its neighbours above and below
    if (vT.w > -.5) { float s = uRoll[int(vT.w + .5)] - q.y, d = floor(s + .5); q.y = s - d + .5; cell = mod(d, 10.); if (vT.w > 3.5 && d < .5) cell = -1.; } else { q.y = .5 - q.y; if (q.y < 0. || q.y > 1.) cell = -1.; }
    vec2 g = vec2(vT.x / 3., vT.y * ROW); vec2 at = vec2((mod(cell, 3.) + q.x) / 3., (floor(cell / 3.) + q.y) * ROW);
    if (cell > -.5) ink = textureGrad(uInk, vec3(at, ${LAYER.sign}.), dFdx(g), dFdy(g)).a;
    dim = smoothstep(.62, .3, abs(vT.y)) * .8 + .2; dim *= .55 + .45 * smoothstep(0., .07, min(vT.x, 1. - vT.x));
    base = mix(base, vec3(.035, .04, .048), ink);
  } else if (cell > -2.5 && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { // the words on the enamel
    ink = smoothstep(.08, .72, texture(uInk, vec3(q.x, (4. + (-cell - 1. + q.y) * .5) * ROW, ${LAYER.sign}.)).a); base = mix(base, uPaint, ink);
  }
  float s = lit(vS), nl = max(dot(N, uKeyDir), 0.), fr = pow(1. - nv, 5.); vec3 r = reflect(-V, N);
  vec3 c = base * (vec3(.09, .13, .17) * (.6 + .4 * N.y) + vec3(1.5, 1.56, 1.62) * nl * mix(.2, 1., s)) * dim;
  c += room(r, rough) * (.03 + .8 * fr) * mix(.45, 1., s) * dim;
  o = vec4(film(c), 1.);
}`];

function outline(w, h, r, n = 6) { // a rounded rectangle, anticlockwise from the right
  const out = []; for (const [x, y, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const b = ((a + i / n) * PI) / 2; out.push([x * (w / 2 - r) + r * cos(b), y * (h / 2 - r) + r * sin(b)]); }
  return out;
}

function buildMetal(slotW) { // everything that is not printed: body, rim, eyelets, rivets, chains, hook and cable
  const g = new Mesh(), edge = outline(W, H, R), n = edge.length;
  for (let i = 0; i < n; i++) { const a = edge[i], b = edge[(i + 1) % n], q = norm([b[1] - a[1], a[0] - b[0], 0]); g.grid(1, 1, (k, j) => { const p = k ? b : a; return [[p[0], p[1], j ? 0 : -D], q]; }, DARK); for (const p of [[0, 0], b, a]) g.put([p[0], p[1], -D], [0, 0, -1], SATIN); }
  const round = (w, h, r, y0, z, t) => { const o = outline(w, h, r); g.tube([...o, o[0], o[1]].map(([x, y]) => [x, y + y0, z]), t, STEEL, 8); };
  round(W, H, R, 0, 0.002, 0.02); round(slotW + 0.024, SLOT + 0.024, 0.03, SLOTY, 0.004, 0.013);
  // the inside of the window
  for (const y of [-1, 1]) g.grid(1, 1, (k, j) => [[(k ? 1 : -1) * slotW / 2, SLOTY + (y * SLOT) / 2, j ? 0 : -0.12], [0, -y, 0]], DARK);
  for (const x of [-1, 1]) g.grid(1, 1, (k, j) => [[(x * slotW) / 2, SLOTY + ((k ? 1 : -1) * SLOT) / 2, j ? 0 : -0.12], [-x, 0, 0]], DARK);
  const dome = (x, y, r) => { g.m = T(x, y, 0); g.lathe([[0.0005, r * 0.62], [r * 0.45, r * 0.54], [r * 0.8, r * 0.3], [r, 0]].reverse().reverse(), STEEL, 18); g.m = T(0, 0, 0); };
  for (const x of [-1, 1]) { dome(x * (W / 2 - 0.08), -H / 2 + 0.08, 0.024); g.m = T(x * (W / 2 - 0.1), H / 2 - 0.09, 0.004); g.ring(0.036, 0, 0.012, STEEL, 28, 8); g.lathe([[0.0005, 0.001], [0.034, 0.001]].reverse(), DARK, 20); g.m = T(0, 0, 0); }
  // chains: from each eyelet up to the ring on the hook
  const link = (p, d, k) => { const a = Math.atan2(d[1], d[0]); g.m = chain(T(...p), RZ(a), RX(k % 2 ? PI / 2 : 0.12)); const pts = Array.from({ length: 17 }, (_, i) => { const b = (i / 16) * 2 * PI; return [0.022 * Math.sign(cos(b)) * min(1, abs(cos(b)) * 3) + 0.021 * cos(b), 0.023 * sin(b), 0]; }); g.tube(pts, 0.0085, STEEL, 6); g.m = T(0, 0, 0); };
  for (const x of [-1, 1]) { const a = [x * (W / 2 - 0.1), H / 2 - 0.075, 0.012], b = [x * 0.02, HANG - 0.05, 0], len = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.round(len / 0.062), d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; for (let k = 0; k <= count; k++) { const t = k / count; link([mix(a[0], b[0], t), mix(a[1], b[1], t) - 0.02 * sin(PI * t), mix(a[2], b[2], t)], d, k); } }
  g.m = T(0, HANG, 0); g.ring(0.05, 0, 0.013, STEEL, 32, 8); // the ring sits in the hook's bowl
  g.m = chain(T(0, HANG - 0.42, 0), RY(0.5)); const hook = curve([[0, 1.0, 0], [0, 0.88, 0], [0.08, 0.78, 0], [0.13, 0.63, 0], [0.085, 0.5, 0], [-0.02, 0.46, 0], [-0.11, 0.52, 0], [-0.135, 0.62, 0], [-0.12, 0.68, 0]]);
  g.tube(Array.from({ length: 41 }, (_, i) => hook(i / 40)), 0.025, STEEL, 10);
  g.m = chain(T(0, HANG - 0.42, 0), RX(-PI / 2)); g.lathe([[0.028, 0.96], [0.043, 0.975], [0.043, 1.05], [0.035, 1.058], [0.035, 1.08], [0.043, 1.088], [0.043, 1.17], [0.028, 1.185], [0.0005, 1.186]], STEEL, 24);
  g.m = T(0, 0, 0); g.tube([[0, HANG + 0.74, 0], [0, 4, 0], [0, 9, 0]], 0.0125, CABLE, 7);
  return g;
}

function buildFace({ face, label, digits }, slotW) {
  const v = [], vert = (x, y, z, n, c, r, t) => v.push(x, y, z, ...n, ...c, r, ...t), LW = 1.06, LH = (LW * 91) / 512, LY = 0.185; // the words' box
  const front = (pts) => { for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) vert(p[0], p[1], 0, norm([p[0] * 0.16, p[1] * 0.3, 1]), face, 0.16, [(p[0] + LW / 2) / LW, (LY + LH / 2 - p[1]) / LH, -1 - label, -1]); }; // slightly domed, as enamel is
  const o = outline(W, H, R), top = SLOTY + SLOT / 2, low = SLOTY - SLOT / 2, sx = slotW / 2, cut = (y, keep) => { const up = o.filter((p) => (keep > 0 ? p[1] > y : p[1] < y)); return keep > 0 ? [[W / 2, y], ...up, [-W / 2, y]] : [[-W / 2, y], ...up.sort((a, b) => a[0] - b[0]), [W / 2, y]]; };
  // the enamel, in small tiles so its gentle dome catches the light smoothly
  const tile = (x0, x1, y0, y1, nx, ny) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = mix(x0, x1, i / nx), b = mix(x0, x1, (i + 1) / nx), c = mix(y0, y1, j / ny), d = mix(y0, y1, (j + 1) / ny); front([[a, c], [b, c], [b, d], [a, d]]); } };
  front(cut(H / 2 - R, 1)); front(cut(-H / 2 + R, -1)); tile(-W / 2, W / 2, top, H / 2 - R, 12, 3); if (low > -H / 2 + R) tile(-W / 2, W / 2, -H / 2 + R, low, 12, 1); tile(-W / 2, -sx, low, top, 3, 3); tile(sx, W / 2, low, top, 3, 3);
  // drums: a dollar sign, the digits and a comma
  const drum = (x, w, cell, k) => { const n = 12, rad = 0.2, a0 = 0.86, z = (a) => rad * cos(a) - rad - 0.018;
    for (let i = 0; i < n; i++) { const a = mix(-a0, a0, i / n), b = mix(-a0, a0, (i + 1) / n), P = (u, e) => vert(x + u * w, SLOTY + rad * 0.98 * sin(e), z(e), [0, sin(e), cos(e)], IVORY, 0.42, [u, (sin(e) * rad * 0.98) / 0.262, cell, k]); for (const [u, e] of [[0.008, a], [0.992, a], [0.992, b], [0.008, a], [0.992, b], [0.008, b]]) P(u, e); } };
  let x = -slotW / 2; drum(x, SIGN, 10, -1); x += SIGN; for (let k = digits - 1; k >= 0; k--) { drum(x, CELL, 0, k); x += CELL; if (k === 3) { drum(x, COMMA, 11, -1); x += COMMA; } }
  return v;
}

export function createSigns({ gl, compile, buffer, faces, meshProg }) {
  const prog = compile(SH), G = 9.8;
  const signs = LOOKS.map((look, i) => { const slotW = SIGN + COMMA + look.digits * CELL; return { look, i, metal: buffer(new Float32Array(buildMetal(slotW).v), [3, 3, 4, 1]), face: buffer(new Float32Array(buildFace(look, slotW)), [3, 3, 4, 4]), roll: new Float32Array(5) }; });
  let hang = null, loose = 1; // loose: how far they may swing
  const rest = () => { for (const s of signs) Object.assign(s, { a: 0, av: 0, b: 0, bv: 0, c: 0, cv: 0, d: 3.2 + s.i * 0.9, dv: 0, load: 0 }); };
  rest();
  const show = (s, value) => { // each drum is carried on by the one before it, only as that one passes nine
    let carry = value / 100; for (let k = 2; k < 5; k++) { s.roll[k] = k === 2 ? carry % 10 : Math.floor(carry) % 10 + max(0, prevFrac(value, k)); carry /= 10; }
    s.roll[0] = s.roll[1] = 0;
  };
  const prevFrac = (value, k) => { const step = 10 ** k; return clamp(((value % step) - step + 100) / 100); };
  return {
    // boxes: where each plate hangs, as [middle in the world, width in the world]
    place(boxes, free) { hang = boxes; loose = free; signs.forEach((s, i) => { s.at = boxes[i]?.[0]; s.k = (boxes[i]?.[1] || 1) / W; }); },
    rest, settle() { for (const s of signs) Object.assign(s, { av: 0, b: 0, bv: 0, c: 0, cv: 0, d: 0, dv: 0, a: 0 }); },
    knock(i, v) { signs[i].av += v * loose * 0.6; signs[i].bv += v * 0.8; signs[i].cv += v * 1.4; }, // somebody brushed past
    heavier(i) { signs[i].dv -= 1.5; signs[i].bv += 0.7; signs[i].cv -= 0.9; },
    step(dt, time, wind, gust) {
      for (const s of signs) {
        const w = wind * (1 + 0.5 * gust), p = s.i * 2.1;
        s.dv += (-s.d * 52 - s.dv * 7.6) * dt; s.d += s.dv * dt; // down on its cable, with a bounce
        s.av += (-(s.a + loose * w * (0.008 + 0.02 * sin(time * 1.1 + p))) * 7 - s.av * 0.9) * dt; s.a += s.av * dt; // the whole length swings
        s.bv += (-(s.b - 0.042 * w * sin(time * 1.9 + p)) * 24 - s.bv * 1.5) * dt; s.b += s.bv * dt; // the plate rocks on its ring
        s.cv += (-(s.c - 0.16 * w * sin(time * 0.8 + p * 1.7)) * 5 - s.cv * 0.8) * dt; s.c += s.cv * dt; // and turns
      }
      const [l, r] = signs; if (!l.at || !r.at || abs(l.d - r.d) > 0.5) return; // they hang side by side: swung together, they clank and bounce off
      const near = (W * 0.5 + 0.03) * (l.k + r.k) - (r.at[0] + 4.2 * sin(r.a) - l.at[0] - 4.2 * sin(l.a)); if (near <= 0) return;
      l.a -= near / 8.4; r.a += near / 8.4; const hit = l.av - r.av; if (hit > 0) { l.av -= hit * 0.8; r.av += hit * 0.8; l.bv -= hit * 3; r.bv += hit * 3; l.cv += hit * 5; r.cv -= hit * 5; }
    },
    price(i, value) { show(signs[i], value); }, plates: () => signs.filter((s) => s.m).map((s) => ({ m: s.m, e: [0.85 * s.k, 0.5 * s.k, 0.16] })),
    pose() { for (const s of signs) if (s.at) { const L = 4.2, k = s.k; s.m = chain(T(s.at[0], s.at[1] + HANG * k + L + s.d, s.at[2]), RZ(s.a), T(0, -L, 0), RY(s.i ? -0.2 + s.c : 0.16 + s.c), RZ(s.b), RX(0.03 - s.b * 0.35), S(k), T(0, -HANG, 0)); } },
    shadow(u, draw) { if (hang) for (const s of signs) if (s.at) { draw(s.metal, u, s.m); draw(s.face, u, s.m); } },
    draw(use, draw, vp) {
      if (!hang) return; let u = use(meshProg, vp); for (const s of signs) if (s.at) draw(s.metal, u, s.m);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); u = use(prog, vp); for (const s of signs) if (s.at) { gl.uniform1fv(u['uRoll[0]'], s.roll); gl.uniform3fv(u.uPaint, s.look.ink); draw(s.face, u, s.m); }
    },
    hit(x, y) { return signs.findIndex((s) => s.box && x > s.box[0] && x < s.box[2] && y > s.box[1] && y < s.box[3]); }, boxes(list) { signs.forEach((s, i) => { s.box = list[i]; }); },
  };
}
