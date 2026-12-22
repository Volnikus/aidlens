// The film under the hero, played by scrolling: seven awards fall out of the letter and land on a desk, a lens and
// then the camera read them one by one, the desk gets flipped, and an evidence board with the 24 test letters leads
// to an empty 25th sheet: the visitor's own. Every pose is a function of the scroll position, so it also plays backwards.
import {
  sin, cos, abs, min, max, PI, hypot, exp, clamp, mix, smooth, rnd, reseed, cross, norm, sub, I, mul, T, RX, RZ, chain, turn, persp, ortho, look, curve,
  qx, qy, qz, qaxis, qmul, qturn, slerp, pose, STEEL, DARK, RUBBER, Mesh, COMMON,
} from '/gl.js';
import { AWARDS, LISTED, LAYER, DEBTS, TAPE, STAMP_ROW, STAMP_AT, TH, TW } from '/paper.js';
import { TESTS, letter, LW, LH, RATIO } from '/letters.js';

const FOV = 0.44, TAN = Math.tan(FOV / 2);
const WARM = [2.42, 2.14, 1.78], COOL = [1.12, 1.16, 1.22];

// ---------- shaders ----------
const LIGHT = `${COMMON}
uniform vec3 uKeyCol, uAmb; uniform vec4 uPool; uniform float uShade;
float pool(vec3 p) { vec3 q = p - uPool.xyz; q -= dot(q, uKeyDir) * uKeyDir; float r = length(q) / uPool.w; return mix(.02, 1., smoothstep(1.15, .25, r)); }
float shadow(vec4 s) { return mix(1., lit(s), uShade); }
`;
const LEAF_VS = (body) => `#version 300 es
uniform mat4 uVP, uL; ${body}`;
const SHEET_FS = `${LIGHT}
in vec3 vP, vN, vT; in vec4 vS; uniform sampler2DArray uInk; uniform float uAlpha, uGlow; out vec4 o;
void main() {
  vec4 t = texture(uInk, vT); float w = fwidth(t.a) + 1e-4, a = clamp((t.a - .5) / w + .5, 0., 1.); if (a < .02) discard;
  vec3 V = normalize(uEye - vP), N = normalize(vN); bool back = dot(N, V) < 0.; if (back) N = -N;
  vec3 ink = pow(t.rgb / max(t.a, .01), vec3(2.2)); if (back) ink = mix(vec3(.7, .72, .73), ink, .1);
  float d = max(dot(N, uKeyDir), 0.) + .3 * max(-dot(N, uKeyDir), 0.);
  vec3 c = ink * (uAmb * (.7 + .3 * N.y) + uKeyCol * d * shadow(vS) * pool(vP) + uGlow * vec3(1.02, 1., .96) * (.35 + .65 * max(dot(N, V), 0.)));
  c += ink * vec3(.05, .16, .22) * pow(1. - abs(dot(N, V)), 2.) * .8;
  a *= uAlpha; o = vec4(film(c) * a, a);
}`;
const LOOSE = LEAF_VS(`layout(location=0) in vec2 aUV; uniform mat4 uM; uniform vec4 uRect, uBox, uBend; uniform vec2 uSize; uniform float uLayer, uPhase, uUp; out vec3 vP, vN, vT; out vec4 vS;
float rise(vec2 q) { return uBend.x * q.y * q.y + uBend.y * (q.x - .5) * (q.x - .5) * 4. + uBend.z * sin(q.y * 5.5 - uPhase + q.x * 1.6) * (.35 + q.y) + uBend.w * (q.x - .5 + q.y) * (q.x + q.y - .5); }
void main() { vec2 q = mix(uBox.xy, uBox.zw, aUV); float e = .01, h = rise(q), hu = (rise(q + vec2(e, 0.)) - h) / e, hv = (rise(q + vec2(0., e)) - h) / e;
  vec3 n = normalize(vec3(-hu / uSize.x, hv / uSize.y, 1.)); vec4 p = uM * vec4((q.x - .5) * uSize.x, (.5 - q.y) * uSize.y, h, 1.);
  vN = normalize(mat3(uM) * n); vP = p.xyz + vN * uUp; vT = vec3(mix(uRect.xy, uRect.zw, aUV), uLayer); vS = uL * vec4(vP, 1.); gl_Position = uVP * vec4(vP, 1.); }`);
const SH = {
  // one loose sheet: bent in the vertex shader. uBox is the part of the sheet drawn, uRect the part of the layer printed on it
  leaf: [LOOSE, SHEET_FS],
  // the same sheet, seen from the lamp: only its shape matters
  cast: [LOOSE, `#version 300 es
precision mediump float; precision mediump sampler2DArray; in vec3 vT; uniform sampler2DArray uInk; void main() { if (texture(uInk, vT).a < .5) discard; }`],
  // sheets pinned for good, baked into one mesh
  sheets: [LEAF_VS(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aT; out vec3 vP, vN, vT; out vec4 vS;
void main() { vP = aP; vN = aN; vT = aT; vS = uL * vec4(aP, 1.); gl_Position = uVP * vec4(aP, 1.); }`), SHEET_FS],
  // the test letters on the board: paper or glossy print, creased and curled, some with a wire clip. aK = gloss, steel
  note: [LEAF_VS(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aT; layout(location=3) in vec2 aK; uniform mat4 uM; out vec3 vP, vN, vT; out vec2 vK; out vec4 vS;
void main() { vec4 p = uM * vec4(aP, 1.); vP = p.xyz; vN = mat3(uM) * aN; vT = aT; vK = aK; vS = uL * p; gl_Position = uVP * p; }`), `${LIGHT}
in vec3 vP, vN, vT; in vec2 vK; in vec4 vS; uniform sampler2DArray uInk; uniform float uGlow; out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN); bool back = dot(N, V) < 0.; if (back) N = -N;
  float l = mix(shadow(vS) * pool(vP), 1., uGlow), d = max(dot(N, uKeyDir), 0.), fr = pow(1. - max(dot(N, V), 0.), 5.), sp = max(dot(N, normalize(V + uKeyDir)), 0.);
  if (vK.y > .5) { vec3 F = vec3(.74, .77, .8); o = vec4(film(F * (room(reflect(-V, N), .22) * (.35 + .65 * l) + uKeyCol * (.1 + .55 * pow(sp, 40.)) * l)), 1.); return; }
  vec3 ink = pow(texture(uInk, vT).rgb, vec3(2.2)); if (back) ink = mix(vec3(.72, .71, .68), ink, .08); ink *= mix(.8, .9, vK.x);
  vec3 c = ink * (uAmb * (.8 + .2 * N.y) + uKeyCol * (d * l + .12 * uGlow));
  c += (room(reflect(-V, N), mix(.6, .12, vK.x)) * (.02 + .9 * fr) + uKeyCol * pow(sp, mix(20., 190., vK.x)) * .22) * vK.x * (.2 + .8 * l);
  o = vec4(film(c), 1.);
}`],
  // furniture: aK = material (0 plain, 1 wood, 2 cork, 3 floor or wall) and gloss
  solid: [LEAF_VS(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec4 aK; uniform mat4 uM; out vec3 vP, vN, vC; out vec4 vK, vS;
void main() { vec4 p = uM * vec4(aP, 1.); vP = p.xyz; vN = mat3(uM) * aN; vC = aC; vK = aK; vS = uL * p; gl_Position = uVP * p; }`), `${LIGHT}
in vec3 vP, vN, vC; in vec4 vK, vS; uniform sampler2DArray uStuff; uniform float uAlpha; out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN), G = N, col = vC; if (dot(N, V) < 0.) N = -N; float kind = floor(vK.x + .5), gloss = vK.y, a = uAlpha;
  if (kind == 1. || kind == 2.) {
    vec4 t = texture(uStuff, vec3(vK.zw, kind - 1.)); col *= pow(t.rgb, vec3(2.2)); gloss *= .55 + .9 * t.a;
    float h = t.a * (kind == 2. ? .011 : .003); vec3 dx = dFdx(vP), dy = dFdy(vP), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1);
    N = normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }
  float s = shadow(vS), p = pool(vP), nl = max(dot(N, uKeyDir), 0.), fr = pow(1. - max(dot(N, V), 0.), 5.);
  vec3 H = normalize(V + uKeyDir); float sp = pow(max(dot(N, H), 0.), mix(12., 220., gloss)) * gloss;
  vec3 c = col * (uAmb * (.75 + .25 * N.y) + uKeyCol * nl * s * p) + uKeyCol * sp * s * p * .5 + room(reflect(-V, N), .5) * gloss * (.03 + .25 * fr) * (.25 + .75 * p);
  if (kind == 3.) a *= smoothstep(1.9, .55, length((vP - uPool.xyz).xz) / (uPool.w * 1.5));
  o = vec4(film(c) * a, a);
}`],
  // soft shadow a pinned sheet leaves on the cork
  blot: [LEAF_VS(`layout(location=0) in vec3 aP; layout(location=1) in vec4 aQ; out vec4 vQ; void main() { vQ = aQ; gl_Position = uVP * vec4(aP, 1.); }`), `#version 300 es
precision highp float; in vec4 vQ; uniform float uDark; out vec4 o; void main() { vec2 d = abs(vQ.xy) - vQ.zw; float r = length(max(d, 0.)); o = vec4(0., 0., 0., uDark * smoothstep(.17, 0., r)); }`],
  // red yarn; aK = group, place in its group, length so far
  yarn: [LEAF_VS(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aK; out vec3 vP, vN, vK; void main() { vP = aP; vN = aN; vK = aK; gl_Position = uVP * vec4(aP, 1.); }`), `${LIGHT}
in vec3 vP, vN, vK; uniform vec4 uDrawn; out vec4 o;
void main() { if (vK.y > uDrawn[int(vK.x + .5)]) discard; vec3 N = normalize(vN); float tw = .72 + .28 * sin(vK.z * 95. + N.y * 4.), d = max(dot(N, uKeyDir), 0.) * .8 + .2;
  o = vec4(film(vec3(.62, .018, .022) * tw * (uAmb * 1.6 + uKeyCol * d * mix(.18, 1., pool(vP)))), 1.); }`],
  thread: [LEAF_VS(`layout(location=0) in vec3 aP; layout(location=2) in vec3 aK; out vec3 vK; void main() { vK = aK; gl_Position = uVP * vec4(aP, 1.); }`), `#version 300 es
precision mediump float; in vec3 vK; uniform vec4 uDrawn; void main() { if (vK.y > uDrawn[int(vK.x + .5)]) discard; }`],
  glass: [LEAF_VS(`layout(location=0) in vec2 aUV; uniform mat4 uM; out vec2 vQ; void main() { vQ = aUV * 2. - 1.; gl_Position = uVP * uM * vec4(vQ, 0., 1.); }`), `#version 300 es
precision highp float; in vec2 vQ; uniform float uAlpha; uniform float uMask; out vec4 o;
void main() { float r = length(vQ); if (r > 1.) discard; if (uMask > .5) { o = vec4(0.); return; }
  float edge = smoothstep(.62, 1., r), a = atan(vQ.y, vQ.x), arc = smoothstep(.05, .0, abs(r - .84)) * smoothstep(.75, .2, abs(a - 2.25)), low = smoothstep(.04, 0., abs(r - .9)) * smoothstep(.5, .1, abs(a + .85));
  vec3 c = vec3(.5, .85, .98) * edge * .16 + vec3(1.) * (arc * .5 + low * .22) + vec3(.4, .8, 1.) * .035; o = vec4(c * uAlpha, (edge * edge * .5 + .03) * uAlpha); }`],
  // wood and cork, painted once by the graphics card into tiles
  bake: [`#version 300 es
out vec2 q; void main() { q = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(q * 2. - 1., 0., 1.); }`, `#version 300 es
precision highp float; in vec2 q; uniform float uKind; out vec4 o;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec4 wood(vec2 p) {
  float row = floor(p.y * 4.), off = h1(vec2(row, 3.7)), y = fract(p.y * 4.); vec2 w = vec2(p.x * 1.1 + off * 9., p.y * 4. + off * 31.);
  float warp = fbm(vec2(w.x * .9, w.y * 1.2)), bow = w.y + .32 * (warp - .5) + .05 * sin(w.x * 5. + off * 40.), ring = fbm(vec2(w.x * .7, bow * 9.)), line = .5 + .5 * sin((bow * 5. + warp * 1.8) * 6.283);
  float fine = fbm(vec2(w.x * 3.2 + warp, bow * 30.)), pore = smoothstep(.6, .82, n2(vec2(w.x * 9., bow * 62.))) * smoothstep(.35, .7, fbm(w * vec2(2., 5.)));
  vec3 c = mix(vec3(.155, .092, .062), vec3(.4, .262, .178), clamp(ring * .62 + line * .2 + fine * .34 - .08, 0., 1.)); c *= .8 + .36 * off; c *= 1. - .42 * pore; c *= .88 + .24 * fbm(p * 2.);
  float seam = smoothstep(0., .012, y) * smoothstep(1., .988, y); c *= mix(.24, 1., seam); return vec4(c, clamp((.5 + .3 * fine - .4 * pore) * seam, 0., 1.)); }
vec4 cork(vec2 p) {
  vec3 c = vec3(0.); float h = 0., tot = 0.;
  for (int k = 0; k < 3; k++) { float s = k == 0 ? 34. : k == 1 ? 78. : 150.; vec2 g = p * s + 1.4 * vec2(n2(p * s * .9), n2(p * s * .9 + 31.)), i = floor(g), f = fract(g); float d1 = 9., d2 = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 b = vec2(float(x), float(y)), r = b + .1 + .8 * vec2(h1(i + b), h1(i + b + 19.7)) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h1(i + b + 7.3); } else if (d < d2) d2 = d; }
    float gap = smoothstep(0., .22, sqrt(d2) - sqrt(d1)); vec3 t = mix(vec3(.56, .42, .29), vec3(.73, .585, .43), id); if (id > .93) t = vec3(.33, .22, .14); float wt = k == 0 ? .3 : .35; c += t * mix(.8, 1., gap) * wt; h += gap * (.5 + .5 * id) * wt; tot += wt; }
  c *= .84 + .32 * fbm(p * 4.); return vec4(c / tot, h / tot); }
void main() { o = uKind < .5 ? wood(q * vec2(1., 1.)) : cork(q); }`],
};

// ---------- furniture ----------
class Solid extends Mesh { // colour, then material, gloss and a place on the wood or cork tile
  put(p, n, c) { const a = at3(this.m, p), b = norm(turn(this.m, n)), k = c[3], s = c[5] || 1, side = abs(n[1]) > 0.7 ? [p[0], p[2]] : abs(n[2]) > 0.7 ? [p[0], p[1]] : [p[2], p[1]]; const uv = c[6] ? [side[1], side[0]] : side; this.v.push(...a, ...b, c[0], c[1], c[2], k, c[4], uv[0] * s, uv[1] * s); }
  box(x, y, z, w, h, d, c) {
    const f = (o, u, v, n) => { const a = o, b = o.map((q, i) => q + u[i]), e = o.map((q, i) => q + u[i] + v[i]), g = o.map((q, i) => q + v[i]); for (const p of [a, b, e, a, e, g]) this.put(p, n, c); };
    const X = x - w / 2, Y = y - h / 2, Z = z - d / 2;
    f([X, Y + h, Z + d], [w, 0, 0], [0, 0, -d], [0, 1, 0]); f([X, Y, Z], [w, 0, 0], [0, 0, d], [0, -1, 0]); f([X, Y, Z + d], [w, 0, 0], [0, h, 0], [0, 0, 1]);
    f([X + w, Y, Z], [-w, 0, 0], [0, h, 0], [0, 0, -1]); f([X, Y, Z], [0, 0, d], [0, h, 0], [-1, 0, 0]); f([X + w, Y, Z + d], [0, 0, -d], [0, h, 0], [1, 0, 0]);
  }
}
const at3 = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const paint = (r, g, b, gloss = 0.3) => [r, g, b, 0, gloss];
const WOOD = [1, 1, 1, 1, 0.42, 0.24], CORK = [1, 1, 1, 2, 0.05, 0.28];

function buildDesk(w, d) {
  const g = new Solid(), t = 0.2;
  g.box(0, -t / 2, 0, w, t, d, WOOD);
  g.box(0, -t - 0.16, 0, w - 0.7, 0.3, d - 0.6, [0.62, 0.62, 0.62, 1, 0.3, 0.24]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x * (w / 2 - 0.42), -t - 1.6, z * (d / 2 - 0.42), 0.26, 2.9, 0.26, [0.7, 0.7, 0.7, 1, 0.3, 0.24, 1]);
  return g;
}
function buildMug() {
  const g = new Solid(), c = paint(0.05, 0.2, 0.27, 0.75), n = paint(0.016, 0.008, 0.005, 0.8);
  g.m = RX(-PI / 2);
  g.lathe([[0.0005, 0.52], [0.31, 0.52]].reverse(), n, 40);
  g.lathe([[0.31, 0.5], [0.315, 0.63], [0.33, 0.645], [0.35, 0.63], [0.355, 0.1], [0.33, 0.03], [0.29, 0], [0.0005, 0]].reverse(), c, 48);
  g.m = I();
  const h = curve([[0.33, 0.52, 0], [0.52, 0.53, 0], [0.62, 0.36, 0], [0.52, 0.16, 0], [0.33, 0.17, 0]]);
  g.tube(Array.from({ length: 25 }, (_, i) => h(i / 24)), 0.05, c, 10);
  return g;
}
function buildPencil() {
  const g = new Solid(), y = 0.05; g.m = chain(T(0, y, 0), RX(0), [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]);
  g.lathe([[0.0005, -0.78], [0.052, -0.78], [0.052, -0.68]].reverse(), paint(0.75, 0.3, 0.28, 0.1), 14);
  g.lathe([[0.056, -0.68], [0.056, -0.56]].reverse(), paint(0.6, 0.62, 0.6, 0.9), 14);
  g.lathe([[0.054, -0.56], [0.054, 0.62]].reverse(), paint(0.95, 0.5, 0.05, 0.6), 6);
  g.lathe([[0.054, 0.62], [0.018, 0.8]].reverse(), paint(0.78, 0.56, 0.36, 0.1), 14);
  g.lathe([[0.018, 0.8], [0.0005, 0.86]].reverse(), paint(0.03, 0.03, 0.035, 0.4), 10);
  return g;
}
function buildLens() { // radius 1 in the xy plane, handle down to the right
  const g = new Mesh();
  g.ring(1.035, 0, 0.062, STEEL, 96, 12); g.ring(0.985, 0.03, 0.02, DARK, 96, 6); g.ring(0.985, -0.03, 0.02, DARK, 96, 6);
  g.m = chain(RZ(-0.82), RX(PI / 2)); // z runs along the handle
  g.lathe([[0.05, 1.06], [0.052, 1.2], [0.082, 1.22], [0.09, 1.3], [0.082, 1.36], [0.075, 1.4]].reverse(), STEEL, 24);
  g.lathe([[0.075, 1.4], [0.1, 1.5], [0.092, 1.75], [0.108, 2.2], [0.115, 2.42], [0.1, 2.52], [0.0005, 2.56]].reverse(), RUBBER, 28);
  return g;
}

// One letter, one unit wide, pinned at the top: a crease or a curl, a second page behind it, a wire clip, and an edge you can see.
function buildNote(i) {
  const v = [], form = TESTS[i][1], print = form.includes('x'), nx = 10, ny = 18, h = RATIO, fold = !print && i % 3 !== 1; reseed(401 + i * 53);
  const curl = rnd(0.05, 0.13), side = i % 2 ? 1 : -1, corner = rnd(0.06, 0.16), bow = rnd(0.03, 0.06), up = rnd(0.3, 0.42), dip = rnd(0.2, 0.3), out = rnd(0.4, 0.58), ramp = (x) => (Math.sqrt(x * x + 0.0009) + x) / 2;
  const rise = print ? (u, t) => bow * (2 * u - 1) ** 2 * (0.35 + 0.65 * t) + 0.05 * t * t
    : (u, t) => { const s = side > 0 ? u : 1 - u, c = max(0, s + t - 1.28), flap = corner * 7 * c * c, ends = 0.02 * (2 * u - 1) ** 2 * t;
      return ends + flap + (fold ? up * t - (up + dip) * ramp(t - 1 / 3) + (dip + out) * ramp(t - 2 / 3) : curl * max(0, t) ** 2.2); };
  const page = (dx, dy, r, z0, k, flatInk, thick, gloss) => {
    const c = cos(r), s = sin(r), P = (u, t, d = 0) => { const X = u - 0.5, Y = (0.5 - t) * h; return [dx + X * c - Y * s, dy + X * s + Y * c, z0 + k * rise(u, t) - d]; }, e = 0.004;
    const put = (u, t, d, n) => { const m = n || norm(cross(sub(P(u + e, t), P(u - e, t)), sub(P(u, t - e), P(u, t + e)))); v.push(...P(u, t, d), ...m, flatInk || n ? 0.5 : u, flatInk || n ? 0.975 : t, i, gloss, 0); };
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (const [p, q] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) put((x + p) / nx, (y + q) / ny, 0);
    const rim = (f, n, count) => { const m = [n[0] * c - n[1] * s, n[0] * s + n[1] * c, 0.35]; for (let j = 0; j < count; j++) for (const [p, d] of [[0, 0], [1, 0], [1, thick], [0, 0], [1, thick], [0, thick]]) put(...f((j + p) / count), d, norm(m)); };
    rim((w) => [w, 1], [0, -1], nx); rim((w) => [w, 0], [0, 1], nx); rim((w) => [0, w], [-1, 0], ny); rim((w) => [1, w], [1, 0], ny);
  };
  if (form.includes('2') || (!print && i % 4 === 0)) page(0.035 * side, -0.03, 0.055 * side, -0.006, 0.55, true, 0.01, 0.05);
  page(0, 0, 0, print ? 0.022 : 0.014, 1, false, print ? 0.022 : 0.01, print ? 1 : 0.05);
  if (form.includes('2') || (!print && i % 4 === 0)) { // a wire clip over the top edge holds the two pages
    const g = new Mesh(), x = -0.33 * side, y = h / 2, w = curve([[0.055, -0.17], [0.055, 0.02], [0.028, 0.06], [-0.028, 0.06], [-0.055, 0.02], [-0.055, -0.21], [-0.03, -0.25], [0.012, -0.25], [0.032, -0.21], [0.032, -0.03], [0.014, 0.012], [-0.012, 0.012], [-0.028, -0.03], [-0.028, -0.14]].map(([p, q]) => [x + p, y + q, 0.026 + 0.012 * smooth(-0.1, 0.05, q)]));
    g.tube(Array.from({ length: 71 }, (_, k) => w(k / 70)), 0.0085, STEEL, 6); for (let k = 0; k < g.v.length; k += 11) v.push(...g.v.slice(k, k + 6), 0, 0, i, 1, 1);
  }
  return { v, top: 0.05 + max(...[[0.66, 0.74], [1, 0.74], [0.66, 1], [1, 1], [0.83, 0.87]].map(([u, t]) => rise(u, t))) }; // top: how high a sticker on its lower right corner must sit
}

export function createStory({ gl, compile, buffer, faces, film, meshProg }) {
  const prog = Object.fromEntries(Object.entries(SH).map(([k, v]) => [k, compile(v)]));
  const dress = (g) => buffer(new Float32Array(g.v), [3, 3, 3, 4]);

  // ---------- the page's beats: their height in the page is their length in the film ----------
  const beats = {};
  for (const el of film.querySelectorAll('[data-beat]')) beats[el.dataset.beat] = { el, say: el.querySelector('.say'), top: 0, h: 1 };
  const tour = [...film.querySelectorAll('[data-award]')].map((el) => ({ el, say: el.querySelector('.say'), top: 0, h: 1 }));
  const every = [...Object.values(beats), ...tour];

  // ---------- tiles ----------
  const TILE = 1024, stuff = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, stuff); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 11, gl.RGBA8, TILE, TILE, 2);
  {
    const fb = gl.createFramebuffer(), vao = gl.createVertexArray(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, TILE, TILE); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(prog.bake.p); gl.bindVertexArray(vao);
    for (let k = 0; k < 2; k++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, stuff, 0, k); gl.uniform1f(prog.bake.u.uKind, k); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(prog.bake.p);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, w, gl.MIRRORED_REPEAT);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameteri(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.activeTexture(gl.TEXTURE0);
  }

  // ---------- the 24 test letters: their own texture, drawn a letter at a time so the page never stutters ----------
  const NK = min(innerWidth, innerHeight) < 600 ? 0.7 : 1, NW = Math.round(LW * NK), NH = Math.round(LH * NK), deck = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, deck); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, NW, NH, 24);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, w, gl.CLAMP_TO_EDGE);
  { const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameteri(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); gl.activeTexture(gl.TEXTURE0); }
  const pad = Object.assign(document.createElement('canvas'), { width: NW, height: NH }), pen = pad.getContext('2d', { willReadFrequently: true }); let drawn = 0;
  const type = () => { // called every frame until the deck is full
    if (drawn >= 24) return; letter(pen, drawn, NK);
    gl.activeTexture(gl.TEXTURE3); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, drawn++, NW, NH, 1, gl.RGBA, gl.UNSIGNED_BYTE, pad); if (drawn === 24) gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.activeTexture(gl.TEXTURE0);
  };

  const cell = []; // a 12 x 18 grid every loose sheet shares
  for (let j = 0; j < 18; j++) for (let i = 0; i < 12; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) cell.push((i + a) / 12, (j + b) / 18);
  const leafGrid = buffer(new Float32Array(cell), [2]);
  const mug = dress(buildMug()), pencil = dress(buildPencil()), lens = buffer(new Float32Array(buildLens().v), [3, 3, 4, 1]);
  let desk = null, floor = null, frame = null, sheets = null, notes = null, noteAt = [], blots = null, yarn = null, kindOf = null; // rebuilt when the window turns from wide to tall

  // ---------- layout ----------
  const PW = 0.84, PH = (PW * TH) / TW;
  let W = 1, H = 1, view = 5, eyeZ = 11, aspect = 1.6, phone = false, DY = -10, BC = [0, 0, 0], slots = [], L = null, deskLight = I(), cards = [];
  const KEYD = norm([-0.38, 0.86, 0.34]), KEYB = norm([-0.12, 0.62, 0.78]);

  // the board, in its own coordinates: everything a beat needs to point the camera at
  const plan = (tall) => {
    reseed(tall ? 13 : 29); const l = { letters: [], polaroids: [], cards: [], notes: [] }, j = (a) => rnd(-a, a);
    if (tall) {
      Object.assign(l, { w: 9, h: 25, blank: [0, -9.1, 3.5, 4.6], zone: { letters: [0, 6.9, 8.2, 9.8], polaroids: [0, -1.15, 8.2, 5.6], cards: [0, -5.35, 8, 2.2] } });
      for (let i = 0; i < 24; i++) l.letters.push([-3.1 + (i % 4) * 2.06 + j(0.12), 10.85 - Math.floor(i / 4) * 1.62 + j(0.05), j(0.06), 1.1]);
      DEBTS.forEach((_, i) => l.polaroids.push([-2.7 + i * 2.7, 0.95 + j(0.05), j(0.06), 1.5])); l.tape = 3.9;
      for (let i = 0; i < 4; i++) l.cards.push([-3 + i * 2, -5.3 + j(0.1), j(0.1), 1.35]);
    } else {
      Object.assign(l, { w: 17, h: 9.4, blank: [1.75, 0.75, 2.7, 1.8], zone: { letters: [-4.05, 0, 7.7, 8.5], polaroids: [5.75, 0.75, 4.9, 7.3], cards: [3.35, -3.1, 5.9, 2.2] } });
      for (let i = 0; i < 24; i++) l.letters.push([-7.3 + (i % 6) * 1.3 + j(0.06), 3.2 - Math.floor(i / 6) * 2.1 + j(0.13), j(0.07), 1.12]);
      DEBTS.forEach((_, i) => l.polaroids.push([4.2 + i * 1.6, 3.35 + j(0.07), j(0.06), 1.32])); l.tape = 5.1;
      for (let i = 0; i < 4; i++) l.cards.push([1.1 + i * 1.5, -3.15 + j(0.14), j(0.1), 1.12]);
    }
    return l;
  };

  const rebuild = () => {
    for (const b of [desk, floor, frame, sheets, notes, blots, yarn]) if (b) { gl.deleteVertexArray(b.vao); gl.deleteBuffer(b.vbo); }
    kindOf = phone; L = plan(phone);
    const dw = phone ? 4.7 : 8.8, dd = phone ? 7.4 : 4.8; L.desk = [dw, dd]; desk = dress(buildDesk(dw, dd));
    const f = new Solid(); f.box(0, -3.3, 0, 46, 0.02, 46, [0.05, 0.075, 0.1, 3, 0.25]); floor = dress(f);
    // slots on the desk, in the letter's order
    reseed(3);
    slots = AWARDS.map((_, i) => {
      const [x, z] = phone ? [(i % 2 ? 1.02 : -1.02) * (i === 6 ? 0 : 1), -2.62 + Math.floor(i / 2) * 1.74] : i < 4 ? [-2.95 + i * 1.72, -1.03] : [-2.1 + (i - 4) * 1.78, 0.98];
      return { x: x + rnd(-0.06, 0.06), z: z + rnd(-0.05, 0.05), r: rnd(-0.13, 0.13), s: 1.02, a: rnd(0, 7), sx: rnd(-1, 1) };
    });
    // the board itself
    const b = new Solid(), { w, h } = L, e = 0.42, FR = [0.72, 0.68, 0.64, 1, 0.45, 0.24], FV = [0.72, 0.68, 0.64, 1, 0.45, 0.24, 1];
    b.box(0, 0, -0.06, w, h, 0.1, CORK); b.box(0, h / 2 + e / 2, 0.06, w + 2 * e, e, 0.34, FR); b.box(0, -h / 2 - e / 2, 0.06, w + 2 * e, e, 0.34, FR); b.box(-w / 2 - e / 2, 0, 0.06, e, h, 0.34, FV); b.box(w / 2 + e / 2, 0, 0.06, e, h, 0.34, FV);
    b.box(0, 0, -0.32, 80, 60, 0.1, paint(0.05, 0.07, 0.092, 0.06));
    const pin = (x, y, c = [0.75, 0.03, 0.03]) => { b.m = T(x, y, 0.02); b.lathe([[0.0005, 0.2], [0.045, 0.195], [0.066, 0.165], [0.055, 0.125], [0.034, 0.11], [0.036, 0.075], [0.06, 0.06], [0.06, 0.045]].reverse(), paint(...c, 0.85), 14); b.m = I(); };
    // sheets that stay put, their shadows and pins
    const v = [], q = [];
    const blot = (x, y, r, sw, sh, z = 0.004) => { const c = cos(r), s = sin(r), g = 0.2, X = sw / 2 + g, Y = sh / 2 + g; for (const [a, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) q.push(x + 0.05 + a * X * c - t * Y * s, y - 0.09 + a * X * s + t * Y * c, z, a * X, t * Y, sw / 2 - 0.03, sh / 2 - 0.03); };
    const sheet = (x, y, r, sw, sh, z, layer, rect, curl = 1) => {
      const c = cos(r), s = sin(r), n = 6, P = (u, t) => { const X = (u - 0.5) * sw, Y = (0.5 - t) * sh, lift = curl * (0.085 * t * t + 0.03 * (u - 0.5) ** 2 * 4 * t); return [x + X * c - Y * s, y + X * s + Y * c, z + lift]; };
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) for (const [a, d] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) { const u = (i + a) / n, t = (k + d) / n, m = norm(cross(sub(P(u + 0.01, t), P(u, t)), sub(P(u, t), P(u, t + 0.01)))); v.push(...P(u, t), ...m, mix(rect[0], rect[2], u), mix(rect[1], rect[3], t), layer); }
      blot(x, y, r, sw, sh);
    };
    const KIT = [0.3, 0.215, 0.125], folder = (x, y, r, fw, fh) => { b.m = chain(T(x, y, 0.012), RZ(r)); b.box(0, 0, 0, fw, fh, 0.012, paint(...KIT, 0.05)); b.box(-fw * 0.28, fh / 2 + 0.08, 0, fw * 0.36, 0.18, 0.012, paint(...KIT, 0.05)); b.m = I(); blot(x, y, r, fw, fh, 0.002); };
    if (phone) { folder(-2.2, 9.2, 0.05, 4, 5.4); folder(2.1, 5.2, -0.06, 3.9, 5.2); folder(-2.4, -5.4, 0.06, 3.6, 2.6); folder(2.3, -8.2, -0.05, 3.6, 5); folder(-2.6, -9.6, 0.05, 3.2, 4.8); } else { folder(-6.2, 2.2, 0.04, 3.6, 4.4); folder(-2.7, -2.3, -0.05, 4.2, 3.9); folder(0.7, 2.8, 0.05, 3.1, 3.2); folder(6.7, -2.6, -0.06, 2.7, 3.4); folder(2, -2.9, 0.03, 3.4, 2.7); folder(5.7, 2.7, 0.03, 4.8, 3); }
    const deckV = []; noteAt = L.letters.map(([x, y, r, s], i) => { const g = buildNote(i), from = deckV.length / 11; for (const f of g.v) deckV.push(f); blot(x, y, r, s, s * RATIO); pin(x - sin(r) * (s * RATIO / 2 - 0.09), y + s * RATIO / 2 - 0.09, i % 5 === 2 ? [0.03, 0.28, 0.4] : undefined); return [from, g.v.length / 11, g.top]; });
    notes = buffer(new Float32Array(deckV), [3, 3, 3, 2]);
    L.polaroids.forEach(([x, y, r, s]) => { const ph = (s * 456) / 512; blot(x, y, r, s, ph); pin(x, y + ph / 2 - 0.08); });
    L.cards.forEach(([x, y, , s]) => { const ch = (s * 456) / 512 * 1.2; blot(x, y, 0, s, ch); pin(x, y + ch / 2 - 0.1); });
    { const [x, y, bw, bh] = L.blank; sheet(x, y, 0, bw - 0.04, bh - 0.04, 0.035, LAYER.blank, [0.1, 0.1, 0.9, 0.9], 0); for (const a of [-1, 1]) for (const c of [-1, 1]) pin(x + a * (bw / 2 - 0.1), y + c * (bh / 2 - 0.1)); }
    frame = dress(b); sheets = buffer(new Float32Array(v), [3, 3, 3]); blots = buffer(new Float32Array(q), [3, 4]);

    // yarn from pin to pin. Groups: 0 letters, 1 offers, 2 questions, 3 all ends meet at the empty sheet
    const g = [], top = (p, k = RATIO) => [p[0], p[1] + (p[3] * k) / 2 - 0.09, 0.15], A = L.letters.map((p) => top(p)), B = L.polaroids.map((p) => top(p, 456 / 512)), C = L.cards.map((p) => top(p, (456 / 512) * 1.2)), corner = (p) => { const [x, y, bw, bh] = L.blank; return [x + Math.sign(p[0] - x || 1) * (bw / 2 - 0.1), y + Math.sign(p[1] - y) * (bh / 2 - 0.1), 0.17]; };
    const order = phone ? [0, 5, 2, 7, 10, 4, 9, 13, 6, 11, 15, 8, 12, 17, 14, 19, 22, 16, 21, 18, 23, 20] : [0, 7, 2, 9, 4, 11, 5, 10, 15, 8, 13, 6, 12, 19, 14, 21, 16, 23, 17, 22, 18, 20];
    const runs = [order.slice(1).map((n, i) => [A[order[i]], A[n]]).concat([[A[1], A[8]], [A[3], A[10]]]), [[A[phone ? 21 : 11], B[0]], [B[0], B[1]], [B[1], B[2]], [B[0], B[2]]], [[B[0], C[1]], [C[0], C[1]], [C[1], C[2]], [C[2], C[3]], [B[2], C[3]]], [A[phone ? 20 : 5], A[phone ? 23 : 17], A[phone ? 22 : 23], A[phone ? 21 : 10], B[0], B[1], B[2], C[0], C[1], C[2], C[3]].map((p) => [p, corner(p)])];
    runs.forEach((run, group) => { let done = 0; const len = run.map(([a, z]) => hypot(...sub(a, z))), all = len.reduce((x, y) => x + y, 0);
      run.forEach(([a, z], i) => { const N = 9, pt = (t) => [mix(a[0], z[0], t), mix(a[1], z[1], t) - 0.035 * len[i] * 4 * t * (1 - t) * (group === 3 ? 0.2 : 1), mix(a[2], z[2], t) + (i % 3) * 0.012]; const dir = norm(sub(z, a)), u = norm(cross(dir, [0, 0, 1])), w = cross(dir, u), R = 0.017;
        for (let k = 0; k < N; k++) for (let m = 0; m < 5; m++) for (const [c, d] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const t = (k + c) / N, b0 = ((m + d) / 5) * 2 * PI, nn = u.map((e0, x) => e0 * cos(b0) + w[x] * sin(b0)), P = pt(t); g.push(P[0] + nn[0] * R, P[1] + nn[1] * R, P[2] + nn[2] * R, ...nn, group, (done + t * len[i]) / all, done + t * len[i]); }
        done += len[i]; }); });
    yarn = buffer(new Float32Array(g), [3, 3, 3]);
  };

  // ---------- timeline ----------
  let deskCam = null;
  const fit = (w, h, fw, fh) => max(h / (fh * 2 * TAN), w / (fw * 2 * TAN * aspect)); // how far back to stand
  const shot = ([cx, cy, w, h], fx, fy, fw, fh) => { const R = fit(w, h, fw, fh); return { t: [BC[0] + cx - (fx - 0.5) * 2 * TAN * aspect * R, BC[1] + cy + (fy - 0.5) * 2 * TAN * R, BC[2]], pitch: 0, yaw: 0, R }; };
  let shots = null;
  const measure = () => {
    const base = film.getBoundingClientRect().top;
    for (const b of every) { const r = b.el.getBoundingClientRect(); b.top = r.top - base; b.h = max(1, r.height); }
    beats.last.h = max(1, beats.last.h - H); // its last screen is where the scroll stops
    const fall = (beats.look.top - H) / H, lift = view * fall * 0.72;
    DY = -view - lift - 0.4;
    const [dw, dd] = L.desk, pitch = phone ? 1.2 : 1.02, R = phone ? fit(dw + 0.1, dd * sin(pitch) * 1.05, 1, 0.66) : fit(dw + 0.4, dd * sin(pitch) * 1.08, 1, 0.74);
    const up = (phone ? 0.13 : 0.085) * 2 * TAN * R; // the desk sits low in the frame, words go above it
    deskCam = { t: [0, DY, -up / sin(pitch)], pitch, yaw: 0, R };
    BC = phone ? [0, DY + 14.6, -9] : [0, DY + 7, -7.5];
    const z = L.zone, b = L.blank;
    shots = phone
      ? { full: shot([0, 3, 9, 14], 0.5, 0.5, 1.05, 1), wide: shot([0, -6, 9, 13], 0.5, 0.52, 1.02, 0.95), letters: shot(z.letters, 0.5, 0.35, 1.02, 0.5), polaroids: shot(z.polaroids, 0.5, 0.33, 1.02, 0.46), cards: shot(z.cards, 0.5, 0.25, 0.96, 0.3), blank: shot([b[0], b[1], b[2], b[3]], 0.5, 0.52, 0.93, 0.76) }
      : { full: shot([0, 0, L.w + 1.4, L.h + 1], 0.5, 0.53, 0.98, 0.92), wide: shot([0, 0, L.w + 1.4, L.h + 1], 0.5, 0.53, 0.98, 0.92), letters: shot(z.letters, 0.7, 0.53, 0.56, 0.86), polaroids: shot(z.polaroids, 0.29, 0.53, 0.42, 0.84), cards: shot(z.cards, 0.72, 0.52, 0.5, 0.6), blank: shot(b, 0.5, 0.54, 0.8, 0.8) };
    const c = [0, DY, 0], far = 11, e = phone ? [3.9, 5.2] : [5.6, 4.4];
    deskLight = mul(ortho(e[0], e[1], 1, 22), look(c.map((v, i) => v + KEYD[i] * far), c, [0, 0, -1]));
    sleep = 0;
  };
  const size = (s) => { ({ W, H, view, eyeZ, phone } = s); aspect = W / H; if (kindOf !== phone) rebuild(); measure(); };

  const blend = (a, b, t) => ({ t: a.t.map((v, i) => mix(v, b.t[i], t)), pitch: mix(a.pitch, b.pitch, t), yaw: mix(a.yaw, b.yaw, t), R: mix(a.R, b.R, t) });
  const part = (b, s) => (s - b.top) / b.h;

  // ---------- state ----------
  let s = 0, flat = 0, time = 0, flip = 0, cam = null, eye = [0, 0, 11], qcam = [0, 0, 0, 1], vp = I(), sleep = 0, shake = 0, lensOn = 0, lensAt = [0, 0], lensTo = [0, 0], lensV = [0, 0], touched = -9, pointer = null, tally = -1;
  const FLIP = 2.3, stamps = AWARDS.map(() => 0), kick = AWARDS.map(() => 0), checks = Array(24).fill(0), lifts = [0, 0, 0, 0], held = Array(24).fill(0);
  let peek = -1, waits = 0, cast = 0, boardLight = I(), handy = false; // the letter picked off the board, and the board's own shadows
  let openCard = 0;

  const G = 26, thrown = (home, q, v, axis, w, t0 = 0.17) => { // where something on the desk is, flip seconds after the shove
    const t = max(0, flip - t0); return { p: [home[0] + v[0] * t, home[1] + v[1] * t - (G / 2) * t * t, home[2] + v[2] * t], q: qmul(qaxis(axis, w * t), q) };
  };
  const kickup = (z) => 9.6 + 4.9 * z;
  reseed(77);
  const toss = AWARDS.map(() => ({ v: [rnd(-5, 5), rnd(1.2, 4.5), rnd(0.5, 5.5)], a: norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), w: rnd(4, 10) }));
  const extras = Array.from({ length: 13 }, (_, i) => ({ x: ((i * 5) % 13) / 12 - 0.5, y: (i + rnd(-0.2, 0.2)) / 13, z: rnd(-3.2, 2.2), v: rnd(0.88, 1.14), a: rnd(0, 7), w: rnd(0.5, 1.2), face: [8, 9, 10, 11, 12, 13, 14, 5, 6, 7][i % 10], ax: norm([rnd(-1, 1), rnd(-1, 1), rnd(-0.6, 0.6)]) }));
  const confetti = Array.from({ length: 34 }, () => ({ p: [rnd(-3.6, 3.6), 0.1, rnd(-1.9, 1.9)], v: [rnd(-6, 6), rnd(6, 15), rnd(-1, 7)], a: norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), w: rnd(6, 16), s: rnd(0.05, 0.15) }));
  const home = (i) => { const o = slots[i]; return { p: [o.x, DY + 0.02 + i * 0.002, o.z], q: qmul(qy(o.r), qx(-PI / 2)), s: o.s }; };
  const tumble = (o, t) => qmul(qaxis(o.ax || [0.7, 0.5, 0.2], sin(t * 0.9 + o.a) * 0.9), qmul(qy(sin(t * 1.3 + o.a) * 0.75), qz(sin(t * 0.8 + o.a * 2) * 0.6)));

  const HIGH = [0.2, -0.13, 0.08, -0.2, -0.05, 0.26, -0.24]; // some fall ahead of the others
  // one award: falling, lying on the desk, held up to the camera, or thrown
  const award = (i) => {
    const o = slots[i], h = home(i);
    if (flip > 0) { const [a, b, c] = toss[i].v, f = thrown(h.p, h.q, [a, b + kickup(o.z), c], toss[i].a, toss[i].w, 0.15); return { ...f, s: h.s, bend: [0.05 + 0.25 * smooth(0.1, 0.6, flip), 0.05, 0.12 * smooth(0.1, 0.5, flip), 0], glow: 0.25 * smooth(0.1, 0.5, flip), lift: 0 }; }
    const from = H * (0.12 + 0.075 * i), to = beats.look.top - H * (0.42 - 0.06 * i), k = clamp((s - from) / (to - from));
    if (k < 1) {
      const e = k * k * (3 - 2 * k), t = time * 0.9 + k * 7, near = smooth(0.62, 1, k), over = smooth(0.42, 0.84, k), free = 1 - over; // each has a lane that ends over its own place
      const x = h.p[0] + free * ((phone ? 0 : 0.95) + (phone ? 0.28 : 0.55) * sin(t * 0.8 + o.a)), z = h.p[2] + free * 0.5 * cos(t * 0.6 + o.a * 2), y = view * (0.92 - 1.02 * e + HIGH[i] * sin(PI * k)) + 0.12 * sin(t * 1.7 + o.a);
      const p = [mix(cam.t[0], 0, over) + x, mix(cam.t[1] + y, h.p[1] + 0.9 * (1 - near), near), z], land = smooth(0.74, 1, k);
      return { p, q: slerp(tumble(o, t), h.q, land), s: h.s, bend: [mix(0.34 * sin(t * 1.1 + o.a), 0.05, land), mix(0.12, 0.04, land), 0.09 * (1 - land), 0.1 * (1 - land) * sin(t)], glow: 0.5 * (1 - land), lift: 0, k };
    }
    const r = part(tour[i], s), up = smooth(-0.3, 0.1, r) * (1 - smooth(0.76, 1.14, r));
    if (up <= 0) return { ...h, bend: [0.05, 0.05, 0, 0.02], glow: 0, lift: 0, k: 1 };
    const d = phone ? (h.s * PH) / (2 * TAN * 0.4) : (h.s * PH) / (2 * TAN * 0.7), dir = i % 2 ? -1 : 1, X = phone ? 0 : dir * 0.2 * 2 * TAN * aspect * d, Y = phone ? 0.135 * 2 * TAN * d : -0.02 * d, sway = sin(time * 0.8 + i);
    const local = [X, Y + 0.02 * sway, -d - 0.35 * kick[i]], p = eye.map((v, a) => v + qturn(qcam, local)[a]), q = qmul(qcam, qmul(qy(-dir * (phone ? 0.05 : 0.24) + 0.04 * sway + (pointer ? pointer[0] * 0.12 : 0)), qmul(qx(0.05 + 0.02 * sin(time * 1.1 + i) - (pointer ? pointer[1] * 0.1 : 0)), qz(-dir * 0.035 + 0.05 * kick[i]))));
    const hop = 0.5 * sin(PI * up);
    return { p: h.p.map((v, a) => mix(v, p[a], up) + (a === 1 ? hop : 0)), q: slerp(h.q, q, up), s: h.s, bend: [mix(0.05, 0.03 + 0.02 * sway, up), mix(0.05, 0.09, up), 0.012 * up, 0.02], glow: 1.02 * up, lift: up, k: 1 };
  };

  const drift = (o) => { // they float; before the desk comes up they stay behind, over the picture
    const fall = clamp((s - H) / (beats.look.top - H)), left = smooth(0.12, 0.46, fall), k = 1 - o.z / eyeZ, reach = view * aspect;
    const c = (o.y + (time * 0.085 + (s / H) * 0.42) * o.v) % 1, t = time * o.w + (s / H) * 3, start = smooth(0.2, 0.75, s / H);
    return { p: [cam.t[0] + o.x * reach * k * 1.05 + 0.3 * sin(t + o.a), max(DY + 1.6, cam.t[1] + view * (0.95 - 1.9 * c + 1.75 * left) * k + (1 - start) * view), o.z], q: tumble(o, t * 1.1), s: 1, face: o.face, bend: [0.32 * sin(t * 1.2 + o.a), 0.12, 0.08, 0.1 * sin(t)], phase: t * 2, glow: 0.34 * smooth(-4, 2, o.z) };
  };

  // ---------- contact: falling sheets bump into each other and into what hangs in the hero, and land on the desk, not in it ----------
  const GX = 7, GY = 12, GN = GX * GY, GAP = 0.135, SPIN = 5, someA = new Int16Array(GN), someB = new Int16Array(512); // every sheet is a net of points, a gap wider than half its mesh
  const rest = (b) => { b.off = [0, 0, 0]; b.vel = [0, 0, 0]; b.rot = [0, 0, 0]; b.spin = [0, 0, 0]; b.was = null; return b; };
  const bodies = Array.from({ length: AWARDS.length + extras.length }, () => rest({ p: new Float32Array(GN * 3), lo: [0, 0, 0], hi: [0, 0, 0], c: [0, 0, 0], q: [0, 0, 0, 1], w: 1, hold: 0, t: null }));
  const spread = (b, o, c, q) => { // where the sheet's points are, bent just as the shader bends it
    const { p, lo, hi } = b, S = o.s, [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => qturn(q, v)), [b0, b1, b2, b3] = o.bend; b.c = c; b.q = q;
    for (let a = 0; a < 3; a++) { lo[a] = 1e9; hi[a] = -1e9; }
    for (let j = 0, n = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const x = i / (GX - 1), y = j / (GY - 1), h = (b0 * y * y + b1 * (x - 0.5) * (x - 0.5) * 4 + b2 * sin(y * 5.5 - o.phase + x * 1.6) * (0.35 + y) + b3 * (x - 0.5 + y) * (x + y - 0.5)) * S, u = (x - 0.5) * PW * S, v = (0.5 - y) * PH * S;
      for (let a = 0; a < 3; a++, n++) { const w = c[a] + X[a] * u + Y[a] * v + Z[a] * h; p[n] = w; if (w < lo[a]) lo[a] = w; if (w > hi[a]) hi[a] = w; }
    }
  };
  const move = (b, base, q) => { const r = hypot(...b.rot); spread(b, b.t, base.map((v, a) => v + b.off[a]), r > 1e-4 ? qmul(qaxis(b.rot.map((v) => v / r), min(r, 1.3)), q) : q); };
  const within = (s, o, list) => { const { p } = s, { lo, hi } = o; let n = 0; for (let i = 0; i < p.length; i += 3) if (p[i] > lo[0] - GAP && p[i] < hi[0] + GAP && p[i + 1] > lo[1] - GAP && p[i + 1] < hi[1] + GAP && p[i + 2] > lo[2] - GAP && p[i + 2] < hi[2] + GAP) list[n++] = i; return n; };
  const push = (a, b, n, at, deep) => { // both give way, and turn if they were hit off the middle; b may be something that does not move
    const ca = cross(sub(at, a.c), n), cb = b && cross(sub(at, b.c), n), wb = b ? b.w : 0, k = a.w * (1 + SPIN * (ca[0] ** 2 + ca[1] ** 2 + ca[2] ** 2)) + (wb ? wb * (1 + SPIN * (cb[0] ** 2 + cb[1] ** 2 + cb[2] ** 2)) : 0); if (!k) return;
    for (const [o, c, l] of [[a, ca, (deep / k) * a.w], [b, cb, (-deep / k) * wb]]) if (l) for (let i = 0; i < 3; i++) { o.off[i] += n[i] * l; o.rot[i] += c[i] * SPIN * l; o.vel[i] = clamp(o.vel[i] + n[i] * l * 16, -2.4, 2.4); o.spin[i] = clamp(o.spin[i] + c[i] * SPIN * l * 12, -3, 3); }
  };
  const meet = (a, b) => {
    for (let k = 0; k < 3; k++) if (a.lo[k] > b.hi[k] + GAP || b.lo[k] > a.hi[k] + GAP) return false;
    const na = within(a, b, someA), nb = na && within(b, a, someB), p = a.p, q = b.p; let X = 0, Y = 0, Z = 0, sum = 0, deep = 0; const at = [0, 0, 0];
    for (let u = 0; u < na; u++) for (let v = 0; v < nb; v++) {
      const i = someA[u], j = someB[v], x = p[i] - q[j], y = p[i + 1] - q[j + 1], z = p[i + 2] - q[j + 2], d2 = x * x + y * y + z * z; if (d2 >= GAP * GAP) continue;
      const d = Math.sqrt(d2) + 1e-6, g = GAP - d; X += (x / d) * g; Y += (y / d) * g; Z += (z / d) * g; sum += g; if (g > deep) deep = g; at[0] += q[j] * g; at[1] += q[j + 1] * g; at[2] += q[j + 2] * g;
    }
    if (!sum) return false; const clear = hypot(X, Y, Z) / sum > 0.5; // points on both sides: they were thrown into each other, part them the short way
    push(a, b, norm(clear ? [X, Y, Z] : sub(a.c, b.c)), at.map((v) => v / sum), clear ? deep : GAP); return true;
  };
  const avoid = (a, { m, e }) => { // something solid, as an ellipsoid with half axes e
    const r = max(...e) + GAP; for (let k = 0; k < 3; k++) if (a.lo[k] > m[12 + k] + r || a.hi[k] < m[12 + k] - r) return false;
    const ax = [0, 4, 8].map((c) => norm([m[c], m[c + 1], m[c + 2]])); let best = 1, n = null, at = null;
    for (let i = 0; i < GN * 3; i += 3) { const d = [a.p[i] - m[12], a.p[i + 1] - m[13], a.p[i + 2] - m[14]], l = ax.map((x, k) => (x[0] * d[0] + x[1] * d[1] + x[2] * d[2]) / e[k]), f = hypot(...l); if (f < best) { best = f; at = [a.p[i], a.p[i + 1], a.p[i + 2]]; n = norm([0, 1, 2].map((k) => ax[0][k] * l[0] / e[0] + ax[1][k] * l[1] / e[1] + ax[2][k] * l[2] / e[2])); } }
    if (!n) return false; push(a, null, n, at, (1 - best) * min(...e) * 0.6); return true;
  };
  const onDesk = () => { const l = lensPose(), m = props()[0][1]; return [{ m: pose(l.p, l.q), e: [0.86, 0.86, 0.14] }, { m: chain(T(0, 0.5, 0), m), e: [0.62, 0.62, 0.62] }]; };
  let settled = 0, drifters = [];
  const settle = (dt, hung) => {
    const live = [], near = { sheets: hung?.sheets ?? [], solids: [...(hung?.solids ?? []), ...(s > H && flip === 0 ? onDesk() : [])] }; let far = 0;
    bodies.forEach((b, i) => {
      const o = b.t = i < list.length ? list[i] : drifters[i - list.length]; if (!o || (i < list.length && (flip > 0 ? flip < 0.2 || flip > 1.7 : o.lift || !o.k))) { if (b.was) rest(b); return; }
      b.w = o.k === 1 ? 0 : 1; b.hold = o.k ? smooth(0.7, 0.97, o.k) : 0; b.to = sub(o.p, cam.t); const d = b.was ? hypot(...sub(b.to, b.was)) : 0;
      if (!b.was || d > 1.6) { rest(b); b.was = b.to; b.from = o.p; b.turn = o.q; } else far = max(far, d, hung ? hypot(...sub(o.p, b.from)) : 0);
      live.push(b);
    });
    if (live.some((b) => b.w || hypot(...b.off) + hypot(...b.rot) > 1e-3)) {
      const N = clamp(Math.ceil(max(dt * 70, far / 0.11)), 1, 7), h = dt / N; // fast scrolling is played in small steps, so nobody jumps over anybody
      for (let n = 1; n <= N; n++) {
        for (const b of live) {
          for (let a = 0; a < 3; a++) { b.vel[a] += (-b.off[a] * 5 - b.vel[a] * 2.4) * h; b.off[a] = (b.off[a] + b.vel[a] * h) * (1 - 0.22 * b.hold); b.spin[a] += (-b.rot[a] * 6 - b.spin[a] * 2.6) * h; b.rot[a] = (b.rot[a] + b.spin[a] * h) * (1 - 0.22 * b.hold); }
          b.base = b.from.map((v, a) => mix(v, b.t.p[a], n / N)); b.way = slerp(b.turn, b.t.q, n / N); move(b, b.base, b.way);
        }
        for (let it = 0; it < 3; it++) for (let i = 0; i < live.length; i++) {
          const a = live[i]; if (a.w) { for (const o of near.sheets) if (meet(a, { p: o.p, lo: o.lo, hi: o.hi, c: o.c, w: 0 })) move(a, a.base, a.way); for (const o of near.solids) if (avoid(a, o)) move(a, a.base, a.way); }
          for (let j = i + 1; j < live.length; j++) { const b = live[j]; if ((a.w || b.w) && meet(a, b)) { move(a, a.base, a.way); move(b, b.base, b.way); } }
        }
      }
    }
    for (const b of live) { b.was = b.to; b.from = b.t.p; b.turn = b.t.q; b.t.p = b.c.slice(); b.t.q = b.q; }
    if (flip === 0) list.forEach((o, i) => { // the desk is solid: a corner that touches first carries the sheet until it lies flat
      if (!o.k || o.p[1] > DY + 1.4) return; const b = bodies[i]; spread(b, o, o.p, o.q); const low = DY + 0.012 + i * 0.002 - b.lo[1]; if (low > 0) o.p = [o.p[0], o.p[1] + low, o.p[2]];
    });
  };

  // ---------- every frame: where are we, and what should the page say ----------
  const say = (b, on) => { if (b.say && b.on !== on) { b.on = on; b.say.classList.toggle('on', on); if (on) b.say.dispatchEvent(new Event('beat')); } };
  const track = (scroll, dt, mx, my) => {
    const raw = scroll, far = abs(raw - s) > 3 * H; s += (raw - s) * (1 - exp(-dt * (far ? 14 : 7.5))); if (abs(raw - s) < 0.3) s = raw;
    s = mix(raw, s, smooth(0.55 * H, 1.05 * H, raw)); time += dt; pointer = pointer && [mx * 2, my * 2]; // the hero is locked to the page, the film below has some weight
    const u = s / H, look0 = beats.look.top, tour0 = tour[0].top, tour1 = beats.total.top;

    // desk side of the film
    let c;
    if (s <= H) c = { t: [0, -u * view, 0], pitch: 0, yaw: 0, R: eyeZ };
    else {
      const t = clamp((s - H) / (look0 - H)), len = (look0 - H) / H, h = -view * (2 * t ** 3 - 3 * t * t + 1) - view * len * (t ** 3 - 2 * t * t + t) + deskCam.t[1] * (3 * t * t - 2 * t ** 3), e = smooth(0.3, 1, t);
      c = { t: [0, h, deskCam.t[2] * e], pitch: deskCam.pitch * smooth(0.34, 1, t), yaw: 0, R: mix(eyeZ, deskCam.R, e) };
      const near = smooth(tour0 - 0.35 * H, tour0 + 0.1 * H, s) * (1 - smooth(tour1 - 0.25 * H, tour1 + 0.3 * H, s));
      if (near > 0) { const f = clamp((s - tour0) / (tour1 - tour0)) * 7 - 0.5, a = clamp(Math.floor(f), 0, 6), o = slots[a], n = slots[min(6, a + 1)], g = smooth(0.2, 0.8, clamp(f - a)); c = blend(c, { t: [mix(o.x, n.x, g) * 0.4, DY, mix(o.z, n.z, g) * 0.4], pitch: deskCam.pitch - 0.06, yaw: (mix(o.x, n.x, g) / 4) * 0.12, R: deskCam.R * 0.8 }, near); }
    }
    // the shove is played by the clock, not by the wheel, so it is always furious
    const shove = beats.total.top + beats.total.h * 0.8, go = s > shove; const before = flip; flip = clamp(flip + dt * (go ? 1 : -2.4), 0, FLIP); if (before < 0.17 && flip >= 0.17) shake = 1;
    if (flip > 0) {
      const P = part(beats.proof, s), O = part(beats.offers, s), Q = part(beats.asks, s), E = part(beats.last, s);
      let d = blend(shots.full, shots.letters, smooth(0.1, 0.36, P)); d = blend(d, shots.polaroids, smooth(-0.16, 0.2, O)); d = blend(d, shots.cards, smooth(-0.16, 0.2, Q));
      const wide = smooth(-0.14, 0.12, E) * (1 - smooth(0.2, 0.56, E)); d = blend(d, shots.blank, smooth(0.16, 0.6, E)); d = blend(d, shots.wide, wide);
      c = blend(c, d, smooth(0.14, 1.2, flip)); c.R += 2.2 * sin(PI * smooth(0.1, 1.3, flip));
      flat = E;
    } else flat = 0;
    cam = c;
    const still = s < H ? 0 : 1; c.yaw += still * mx * 0.05 * (1 - smooth(0.5, 0.9, flat)); const pitch = c.pitch + still * my * -0.03 * (1 - smooth(0.5, 0.9, flat));
    shake *= exp(-dt * 4.2); const sh = shake * 0.17;
    qcam = qmul(qy(c.yaw), qx(-pitch)); const back = qturn(qcam, [0, 0, c.R]);
    eye = c.t.map((v, i) => v + back[i] + sh * sin(time * (71 + i * 17) + i * 2));
    const hero = [mx * 0.42, -my * 0.22]; ease[0] += (hero[0] - ease[0]) * min(1, dt * 3.5); ease[1] += (hero[1] - ease[1]) * min(1, dt * 3.5); if (s < H * 1.4) { const k = 1 - smooth(0.9, 1.4, u); eye[0] += ease[0] * k; eye[1] += ease[1] * k; }
    vp = mul(persp(FOV, aspect, 1, 90), look(eye, c.t.map((v, i) => v + sh * 0.6 * cos(time * (63 + i * 11)) * (i < 2 ? 1 : 0)), [0, 1, 0]));

    // stamps slam down as each award comes up
    let done = 0;
    AWARDS.forEach((_, i) => { const r = part(tour[i], s), on = r > 0.12, was = stamps[i]; stamps[i] = clamp(was + (on ? dt / 0.24 : -dt / 0.2)); if (was < 1 && stamps[i] === 1) kick[i] = 1; kick[i] *= exp(-dt * 9); if (stamps[i] >= 0.9) done = i + 1; });
    if (done !== tally) { tally = done; film.dispatchEvent(new CustomEvent('tally', { detail: done })); }
    // ticks on the test letters
    const P = part(beats.proof, s), n = flip > 1 ? clamp((P - 0.3) / (phone ? 0.18 : 0.42)) * 24 : 0; checks.forEach((v, i) => { checks[i] = clamp(v + (i < n ? dt / 0.22 : -dt / 0.2)); });
    const ok = Math.floor(n); if (ok !== track.ok) { track.ok = ok; film.dispatchEvent(new CustomEvent('checked', { detail: ok })); }
    lifts.forEach((v, i) => { lifts[i] += ((i === openCard && part(beats.asks, s) > 0 && part(beats.asks, s) < 1 ? 1 : 0) - v) * min(1, dt * 7); });

    // a letter under the mouse comes off the board so it can be read
    const free = flip > 1.2 && P > 0.16 && P < 0.95, aim = free && pointer && !handy ? note(...pointer) : free ? peek : -1; if (aim === peek) waits = 0; else if ((waits += dt) > (peek < 0 ? 0.14 : 0.09)) { peek = aim; waits = 0; }
    held.forEach((v, i) => { held[i] = i === peek ? v + (1 - v) * (1 - exp(-dt * 7)) : v * exp(-dt * 8); if (held[i] < 0.002) held[i] = 0; });
    cast = clamp(cast + (flip > 2.2 ? dt * 1.6 : -9 * dt));

    // words
    const inside = (b, a, z) => { const p = part(b, s); return p > a && p < z; }, onDesk = flip < 0.2, onBoard = flip > 0.95;
    say(beats.fall, inside(beats.fall, 0.04, 0.62)); say(beats.look, onDesk && inside(beats.look, -0.02, 0.8)); tour.forEach((b) => say(b, onDesk && inside(b, 0.02, 0.8))); say(beats.total, onDesk && inside(beats.total, 0.06, 1));
    say(beats.proof, onBoard && inside(beats.proof, 0.25, 0.93)); say(beats.offers, onBoard && inside(beats.offers, 0.04, 0.92)); say(beats.asks, onBoard && inside(beats.asks, 0.04, 0.93)); say(beats.last, onBoard && part(beats.last, s) > 0.5);
    const touring = onDesk && s > tour0 && s < tour1; if (touring !== track.touring) { track.touring = touring; film.classList.toggle('touring', touring); }

    // the lens follows the pointer over the desk; left alone, it wanders from award to award by itself
    const wants = onDesk && s > look0 - 0.12 * H && s < tour0 - 0.2 * H; lensOn += ((wants ? 1 : 0) - lensOn) * (1 - exp(-dt * 6)); if (lensOn < 0.004) lensOn = 0;
    if (wants !== track.wants) { track.wants = wants; film.classList.toggle('looking', wants); }
    if (time - touched > 3.5 || !pointer) { const k = Math.floor(time / 1.9) % 7, o = slots[[0, 4, 6, 3, 5, 1, 2][k]]; lensTo = [o.x + 0.1 * sin(time * 2), o.z + 0.28 + 0.12 * cos(time * 1.7)]; } else if (pointer) { const g = ground(pointer[0], pointer[1], 0.5), o = slots[pick(...pointer)], k = o ? 0.6 : 0; if (g) lensTo = [mix(clamp(g[0], -L.desk[0] / 2, L.desk[0] / 2), o?.x ?? 0, k), mix(clamp(g[2], -L.desk[1] / 2 - 0.4, L.desk[1] / 2 + 0.3), (o?.z ?? 0) + 0.1, k)]; } // it leans towards the receipt you point at
    const quick = time - touched > 3.5 ? 3.2 : 16; for (const k of [0, 1]) { const v = (lensTo[k] - lensAt[k]) * min(1, dt * quick); lensAt[k] += v; lensV[k] += (v / max(dt, 0.004) - lensV[k]) * min(1, dt * 8); }
  };
  const ease = [0, 0];
  const ground = (x, y, h = 0) => { const d = qturn(qcam, norm([x * TAN * aspect, -y * TAN, -1])), t = (DY + h - eye[1]) / d[1]; return t > 0 ? eye.map((v, i) => v + d[i] * t) : null; };
  const pick = (x, y) => { // which award is under this point of the screen
    if (flip > 0.1 || s < beats.look.top - 0.3 * H || s > beats.total.top + beats.total.h * 0.7) return -1;
    const g = ground(x, y); if (!g) return -1;
    return slots.findIndex((o) => { const a = g[0] - o.x, b = g[2] - o.z, c = cos(o.r), d = sin(o.r); return abs(a * c - b * d) < (PW * o.s) / 2 && abs(a * d + b * c) < (PH * o.s) / 2; });
  };

  const note = (x, y) => { // which letter on the board is under this point
    const d = qturn(qcam, norm([x * TAN * aspect, -y * TAN, -1])), t = (BC[2] + 0.05 - eye[2]) / d[2]; if (t < 0) return -1; const a = eye[0] + d[0] * t - BC[0], b = eye[1] + d[1] * t - BC[1];
    return L.letters.findIndex(([lx, ly, , s]) => abs(a - lx) < s * 0.54 && abs(b - ly) < s * RATIO * 0.54);
  };
  const noteAtRest = (i) => { // where a letter hangs, or how far it has come off the board
    const [x, y, r, s] = L.letters[i], h = held[i], z = L.zone.letters, S = mix(s, phone ? 4.2 : 3.05, h * h * (3 - 2 * h)), rx = max(0, z[2] / 2 - S * 0.5), ry = max(0, z[3] / 2 - 0.5 - S * RATIO * 0.5), air = 0.012 * sin(time * 1.1 + i * 1.7) * (1 - h);
    return chain(T(mix(x, clamp(x, z[0] - rx, z[0] + rx), h), mix(y, clamp(y, z[1] - ry, z[1] + ry), h), 0.012 + 1.5 * h), RZ(r * (1 - h) + 0.02 * sin(time * 0.9) * h), RX(-0.05 * h + air), [S, 0, 0, 0, 0, S, 0, 0, 0, 0, S * mix(1, 0.45, h), 0, 0, 0, 0, 1]);
  };

  // ---------- drawing ----------
  const KEYL = { fall: { dir: norm([-0.3, 0.45, 0.84]), col: COOL, amb: [0.1, 0.15, 0.2], pool: 9, shade: 0 }, desk: { dir: KEYD, col: WARM, amb: [0.045, 0.062, 0.085], shade: 1 }, board: { dir: KEYB, col: [1.95, 1.68, 1.34], amb: [0.056, 0.072, 0.094], shade: 0, board: true } };
  const use = (p, light, at, r, M = vp) => {
    gl.useProgram(p.p); const { u } = p; gl.uniformMatrix4fv(u.uVP, false, M); if (u.uL) gl.uniformMatrix4fv(u.uL, false, light === KEYL.board || light.board ? boardLight : deskLight); if (u.uEye) gl.uniform3fv(u.uEye, eye);
    if (u.uKeyDir) gl.uniform3fv(u.uKeyDir, light.dir); if (u.uKeyCol) gl.uniform3fv(u.uKeyCol, light.col); if (u.uAmb) gl.uniform3fv(u.uAmb, light.amb); if (u.uPool) gl.uniform4f(u.uPool, at[0], at[1], at[2], r); if (u.uShade) gl.uniform1f(u.uShade, light.shade);
    if (u.uLight) gl.uniform1f(u.uLight, 1); if (u.uShadow) gl.uniform1i(u.uShadow, 1); if (u.uInk) gl.uniform1i(u.uInk, 0); if (u.uStuff) gl.uniform1i(u.uStuff, 2); if (u.uAlpha) gl.uniform1f(u.uAlpha, 1); if (u.uGlow) gl.uniform1f(u.uGlow, 0);
    return u;
  };
  const put = (b, u, m) => { gl.uniformMatrix4fv(u.uM, false, m); gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES, 0, b.n); };
  const FULL = [0, 0, 1, 1];
  const leaf = (u, m, w, h, layer, { rect = FULL, box = FULL, bend = [0, 0, 0, 0], phase = 0, up = 0, glow = 0, alpha = 1 } = {}) => {
    gl.uniformMatrix4fv(u.uM, false, m); gl.uniform2f(u.uSize, w, h); gl.uniform4fv(u.uRect, rect); gl.uniform4fv(u.uBox, box); gl.uniform4fv(u.uBend, bend);
    gl.uniform1f(u.uPhase, phase); gl.uniform1f(u.uUp, up); if (u.uLayer) gl.uniform1f(u.uLayer, layer); if (u.uGlow) gl.uniform1f(u.uGlow, glow); if (u.uAlpha) gl.uniform1f(u.uAlpha, alpha);
    gl.bindVertexArray(leafGrid.vao); gl.drawArrays(gl.TRIANGLES, 0, leafGrid.n);
  };
  const STAMPH = (STAMP_ROW * 1.0), stampRect = (kind) => [0, kind * STAMP_ROW, 1, (kind + 1) * STAMP_ROW];
  const deskPose = () => { const t = max(0, flip - 0.17), j = flip < 0.17 && flip > 0 ? sin((flip / 0.17) * PI) : 0, a = 4.9 * t + 0.02 * j; return chain(T(1.4 * t * t, DY + 9.2 * t - (G / 2) * t * t - 0.06 * j, -1.2 * t), RZ(-0.55 * t), RX(-a)); };
  const props = () => { const [w, d] = L.desk, m = [w / 2 - (phone ? 0.62 : 0.85), DY, phone ? d / 2 - 0.75 : 1.25], p = [phone ? -w / 2 + 0.6 : -w / 2 + 0.75, DY, phone ? d / 2 - 1.1 : 1.1]; const a = thrown(m, qy(-0.7), [3.4, 2 + kickup(m[2]), 4.5], norm([0.4, 0.2, 1]), 8), b = thrown(p, qy(1.15), [-4.5, 2.5 + kickup(p[2]), 5], norm([0.2, 1, 0.4]), 12); return [[mug, pose(a.p, a.q, phone ? 0.95 : 1.15)], [pencil, pose(b.p, b.q, phone ? 0.9 : 1.15)]]; };
  let list = [];
  const lensPose = () => {
    const R = phone ? 1.02 : 0.92, rest = { p: phone ? [L.desk[0] / 2 + 2.4, DY + 0.8, 0.6] : [L.desk[0] / 2 - 0.88, DY + 0.09, -0.62], q: qmul(qy(0.5), qx(-PI / 2)) }; // a narrow desk has no room for it: there it is brought in by hand
    const held = { p: [lensAt[0], DY + 0.62, lensAt[1]], q: qmul(qcam, qmul(qx(-0.16 + clamp(lensV[1] * 0.02, -0.25, 0.25)), qy(clamp(lensV[0] * 0.025, -0.3, 0.3)))) };
    if (flip > 0) { const f = thrown(rest.p, rest.q, [2.2, 3 + kickup(rest.p[2]), 6.5], norm([1, 0.5, 0.2]), 7); return { ...f, R: R * 0.8 }; }
    const e = lensOn * lensOn * (3 - 2 * lensOn); return { p: rest.p.map((v, i) => mix(v, held.p[i], e) + (i === 1 ? 0.5 * sin(PI * e) : 0)), q: slerp(rest.q, held.q, e), R: mix(R * 0.8, R, e) };
  };

  const deskThings = (M, truth) => { // the desk and what lies on it; seen through the lens every stamp shows
    const D = KEYL.desk, touring = smooth(tour[0].top - 0.2 * H, tour[0].top + 0.3 * H, s) * (1 - smooth(beats.total.top - 0.2 * H, beats.total.top + 0.2 * H, s)), at = [cam.t[0] * touring, DY, (cam.t[2]) * touring], r = (phone ? 5.4 : 6.2) * mix(1, 0.72, touring);
    const dim = mix(1, 0.15, touring), light = { ...D, col: D.col.map((v) => v * dim * smooth(H * 1.05, beats.look.top - 0.1 * H, s)) };
    let u = use(prog.solid, light, at, r, M);
    if (flip < 1.8) { put(floor, u, T(0, DY, 0)); put(desk, u, deskPose()); for (const [b, m] of props()) put(b, u, m); }
    u = use(prog.leaf, light, at, r, M); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    list.forEach((o, i) => leaf(u, o.m, PW, PH, LISTED[i], { bend: o.bend, phase: time * 2.2 + i, glow: o.glow }));
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.depthMask(false);
    list.forEach((o, i) => {
      const t = truth ? 1 : stamps[i]; if (t <= 0 || o.k < 1) return; const z = truth ? 1.06 : mix(2.1, 1, t * t), hw = 0.5 * z, hh = (STAMPH / 2) * z;
      leaf(u, o.m, PW, PH, LAYER.stamps, { rect: stampRect(AWARDS[i].kind), box: [0.5 - hw, STAMP_AT - hh, 0.5 + hw, STAMP_AT + hh], bend: o.bend, phase: time * 2.2 + i, glow: o.glow, up: 0.012 + 0.5 * (1 - t), alpha: t * t });
    });
    gl.depthMask(true);
  };

  const yarnRun = (u) => gl.uniform4f(u.uDrawn, smooth(0.18, 0.72, part(beats.proof, s)), smooth(-0.05, 0.3, part(beats.offers, s)), smooth(-0.05, 0.35, part(beats.asks, s)), smooth(-0.1, 0.26, flat));
  const pinned = (u) => { // polaroids with their tapes, and the question cards
    const run = smooth(0.12, 0.62, part(beats.offers, s)) * TAPE;
    L.polaroids.forEach(([x, y, ro, sz], i) => {
      const ph = (sz * 456) / 512, long = min(DEBTS[i][1], run), len = (long / TAPE) * L.tape, tw = sz * 0.62;
      if (len > 0.02) leaf(u, T(x, y - ph / 2 + 0.12 - len / 2, 0.05), tw, len, LAYER.tape, { rect: [0, 0, 1, long / TAPE], bend: [0.07 * min(1, len), 0.04, 0.012, 0], phase: time * 1.4 + i });
      leaf(u, mul(T(x, y, 0.075), RZ(ro)), sz, ph, LAYER.polaroids + (i >> 1), { rect: [0, (i % 2) / 2, 1, (i % 2) / 2 + 0.5], bend: [0.05, 0.03, 0, 0] });
    });
    L.cards.forEach(([x, y, ro, sz], i) => { const ch = ((sz * 456) / 512) * 1.2, up = lifts[i]; leaf(u, chain(T(x, y - 0.02 * up, 0.04 + 0.45 * up), RZ(ro * (1 - up)), RX(-0.1 * up)), sz * (1 + 0.1 * up), ch * (1 + 0.1 * up), LAYER.card, { rect: [0, 0.5, 1, 1], bend: [0.06 + 0.03 * sin(time * 1.5 + i), 0.03, 0, 0], glow: 0.16 * up }); });
  };
  const boardThings = () => {
    const B = KEYL.board, E = flat, wide = smooth(0.1, 0.3, part(beats.proof, s)), P = part(beats.proof, s), O = part(beats.offers, s), Q = part(beats.asks, s);
    const mixz = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), z = L.zone; let f = mixz([0, phone ? 4 : 0, L.w, phone ? 14 : L.h], z.letters, wide); f = mixz(f, z.polaroids, smooth(-0.16, 0.2, O)); f = mixz(f, z.cards, smooth(-0.16, 0.2, Q)); f = mixz(f, [0, phone ? -6 : 0, L.w, phone ? 13 : L.h], smooth(-0.14, 0.1, E)); f = mixz(f, L.blank, smooth(0.2, 0.55, E));
    const at = [BC[0] + f[0], BC[1] + f[1], BC[2]], r = 0.78 * max(f[2] * 0.8, f[3]), on = smooth(0.25, 1.1, flip), light = { ...B, col: B.col.map((v) => v * on) }, M = mul(vp, T(...BC));
    const local = { ...light, shade: cast * 0.92 }, eye0 = eye; eye = sub(eye, BC); const at0 = [f[0], f[1], 0];
    let u = use(prog.solid, local, at0, r, M); put(frame, u, I());
    gl.useProgram(prog.blot.p); gl.uniformMatrix4fv(prog.blot.u.uVP, false, M); gl.uniform1f(prog.blot.u.uDark, mix(0.62, 0.3, cast)); gl.depthMask(false); gl.bindVertexArray(blots.vao); gl.drawArrays(gl.TRIANGLES, 0, blots.n); gl.depthMask(true);
    use(prog.sheets, local, at0, r, M); gl.bindVertexArray(sheets.vao); gl.drawArrays(gl.TRIANGLES, 0, sheets.n);
    u = use(prog.note, local, at0, r, M); gl.uniform1i(u.uInk, 3); gl.bindVertexArray(notes.vao);
    noteAt.forEach(([from, n], i) => { gl.uniformMatrix4fv(u.uM, false, noteAtRest(i)); gl.uniform1f(u.uGlow, 0.85 * held[i]); gl.drawArrays(gl.TRIANGLES, from, n); });
    u = use(prog.leaf, local, at0, r, M);
    pinned(u);
    { const [x, y, bw, bh] = L.blank, air = 1 - smooth(0.3, 0.6, E); leaf(u, T(x, y, 0.06), bw, bh, LAYER.blank, { bend: [0.01 * air, 0.02 * air, 0.008 * air, 0], phase: time * 2, glow: 0.62 * smooth(0.25, 0.6, E) }); }
    gl.depthMask(false);
    L.letters.forEach(([x, y, ro, sz], i) => { const t = checks[i]; if (t <= 0) return; const z0 = mix(2.4, 1, t * t) * 0.4 * (1 - 0.45 * held[i]); leaf(u, mul(noteAtRest(i), T(0.35 + 0.07 * held[i], -0.54 - 0.09 * held[i], noteAt[i][2] + 0.4 * (1 - t))), z0, z0, LAYER.stamps, { rect: [0.322, 4 * STAMP_ROW, 0.678, 5 * STAMP_ROW], alpha: t * t, glow: 0.22 }); });
    gl.depthMask(true);
    u = use(prog.yarn, local, at0, r, M); yarnRun(u); gl.bindVertexArray(yarn.vao); gl.drawArrays(gl.TRIANGLES, 0, yarn.n);
    eye = eye0;
  };

  const boardShadow = (depth) => { // the lamp's view of the board: what the letters, prints, pins and yarn throw on the cork
    const z = L.zone, P = part(beats.proof, s), O = part(beats.offers, s), Q = part(beats.asks, s), E = flat, mixz = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), all = [0, phone ? 3 : 0, L.w, phone ? 14 : L.h];
    let f = mixz(all, z.letters, smooth(0.1, 0.3, P)); f = mixz(f, z.polaroids, smooth(-0.16, 0.2, O)); f = mixz(f, z.cards, smooth(-0.16, 0.2, Q)); f = mixz(f, [0, phone ? -6 : 0, L.w, phone ? 13 : L.h], smooth(-0.14, 0.1, E)); f = mixz(f, L.blank, smooth(0.2, 0.55, E));
    const c = [f[0], f[1], 0]; boardLight = mul(ortho(f[2] * 0.56 + 0.6, f[3] * 0.5 + 0.6, 1, 11), look(c.map((v, i) => v + KEYB[i] * 6), c, [0, 1, 0]));
    gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u.uVP, false, boardLight); put(frame, depth.u, I()); gl.bindVertexArray(notes.vao); noteAt.forEach(([from, n], i) => { gl.uniformMatrix4fv(depth.u.uM, false, noteAtRest(i)); gl.drawArrays(gl.TRIANGLES, from, n); });
    gl.useProgram(prog.thread.p); gl.uniformMatrix4fv(prog.thread.u.uVP, false, boardLight); yarnRun(prog.thread.u); gl.bindVertexArray(yarn.vao); gl.drawArrays(gl.TRIANGLES, 0, yarn.n);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); pinned(use(prog.cast, KEYL.board, c, 9, boardLight));
  };

  const falling = () => { // other receipts drifting past the camera on the way down
    if (!drifters.length) return; const u = use(prog.leaf, KEYL.fall, [cam.t[0], cam.t[1], 0], 9); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const o of drifters) leaf(u, o.m, PW, PH, o.face, o);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  };

  const flat3 = () => { if (flip <= 0.17 || flip > 2) return; const u = use(prog.leaf, KEYL.desk, [0, DY, 0], 14); for (const o of confetti) { const f = thrown([o.p[0], DY + o.p[1], o.p[2]], [0, 0, 0, 1], o.v, o.a, o.w); leaf(u, pose(f.p, f.q), o.s, o.s * 0.8, LAYER.blank, { rect: [0.4, 0.4, 0.6, 0.6], glow: 0.4 }); } };

  const active = () => s > 0.1 * H;
  const deskShown = () => s > H * 1.05 && flip < 2.2;
  const prepare = (near) => {
    const dt = clamp(time - settled, 0, 0.05); settled = time;
    list = AWARDS.map((_, i) => { const a = award(i); a.phase = time * 2.2 + i; return a; }); drifters = s > 0.2 * H && s < H + 0.47 * (beats.look.top - H) ? extras.map(drift) : [];
    settle(dt, near); for (const o of list) o.m = pose(o.p, o.q, o.s); for (const o of drifters) o.m = pose(o.p, o.q, o.s);
  };
  const shadow = (depth) => { // into the shared shadow map
    gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u.uVP, false, deskLight); put(desk, depth.u, deskPose()); for (const [b, m] of props()) put(b, depth.u, m);
    const l = lensPose(); put(lens, depth.u, pose(l.p, l.q, l.R));
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); const u = use(prog.cast, KEYL.desk, [0, DY, 0], 9, deskLight); list.forEach((o, i) => leaf(u, o.m, PW, PH, LISTED[i], { bend: o.bend, phase: time * 2.2 + i }));
  };
  const draw = () => {
    type();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, faces); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (flip > 0.08) boardThings();
    if (deskShown()) {
      deskThings(vp, false); const l = lensPose(), m = pose(l.p, l.q, l.R);
      if (lensOn > 0.02 && flip === 0) { // look through the glass: mark its disc, clear what is behind it, draw the desk again, larger
        const g = prog.glass; gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uVP, false, vp); gl.uniform1f(g.u.uAlpha, 0); gl.uniform1f(g.u.uMask, 1); gl.colorMask(false, false, false, false); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1); put(leafGrid, g.u, m); gl.depthRange(0, 1); gl.depthFunc(gl.LESS); gl.colorMask(true, true, true, true);
        gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        const o = [0, 1, 2, 3].map((r) => vp[r] * l.p[0] + vp[4 + r] * l.p[1] + vp[8 + r] * l.p[2] + vp[12 + r]), cx = o[0] / o[3], cy = o[1] / o[3], k = mix(1, 1.5, lensOn), zoom = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1, 0, (1 - k) * cx, (1 - k) * cy, 0, 1];
        const zz = I(); zz[0] = zoom[0]; zz[5] = zoom[5]; // x' = k x + (1 - k) cx w
        zz[12] = (1 - k) * cx; zz[13] = (1 - k) * cy; deskThings(mul(zz, vp), lensOn > 0.35); gl.disable(gl.STENCIL_TEST);
      }
      const u = meshProg.u; gl.useProgram(meshProg.p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uL, false, deskLight); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uKeyDir, KEYD); gl.uniform1f(u.uLight, 1); gl.uniform1i(u.uShadow, 1); gl.uniform1f(u.uAlpha, 1); gl.uniform1f(u.uMirror, 0); gl.uniform1f(u.uSink, 0);
      put(lens, u, m); const g = prog.glass; gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uVP, false, vp); gl.uniform1f(g.u.uAlpha, 1); gl.uniform1f(g.u.uMask, 0); gl.depthMask(false); put(leafGrid, g.u, m); gl.depthMask(true);
      flat3();
    } else if (s > 0.1 * H && s <= 1.05 * H) { const u = use(prog.leaf, KEYL.fall, [cam.t[0], cam.t[1], 0], 9); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); list.forEach((o, i) => { if (o.k > 0) leaf(u, o.m, PW, PH, LISTED[i], { bend: o.bend, phase: time * 2.2 + i, glow: o.glow * 0.6 }); }); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); }
    falling();
  };

  const boardShown = () => flip > 2.2;
  return {
    size, measure, track, prepare, shadow, boardShadow, draw, active, deskShown, boardShown, pick, note: (x, y) => (flip > 1.2 && part(beats.proof, s) > 0.16 && part(beats.proof, s) < 0.95 ? note(x, y) : -1),
    tap(x, y, kind) { if (kind === 'mouse') return; const i = this.note(x, y); handy = true; peek = i === peek ? -1 : i; }, get vp() { return vp; }, get eye() { return eye; }, get s() { return s; }, get flipped() { return flip > 0; },
    point(x, y, mouse = true) { pointer = [x, y]; touched = time; if (mouse) handy = false; else if (!handy) { handy = true; peek = -1; } }, open(i) { openCard = i; }, awardTop: (i) => tour[i].top + tour[i].h * 0.35, silence() { every.forEach((b) => say(b, false)); film.classList.remove('touring', 'looking'); },
    jump(v) { s = v; if (v > beats.total.top + beats.total.h) flip = FLIP; },
  };
}
