// The receipt the reader prints: a real sheet of paper that leaves the slot, bends, hangs and sways.
// The words stay in the page (.slip) for screen readers; without WebGL that plain slip is shown instead.
import { abs, clamp, cos, cross, exp, min, mix, norm, PI, reseed, rnd, sin, smooth } from '/gl.js';

// everything is measured in em of .reader, y down, z towards you; the origin is the canvas corner
const W = 34, H = 23; // the canvas: as wide as the printer's front, from its top edge down
const SLOT = [6.1, 27.9, 3.5, 4.6], FRONT = 7.4; // the opening, and where the front ends
const PW = 19.4, PL = 15.5, PX = 48; // the paper, and its texture's pixels per em
const EYE = [17, -17, 62];
const NU = 14, NV = 96; // the grid across and along the paper
const KEY = norm([-0.38, -0.8, 0.62]); // to the light: above, a little left, in front

const VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 q; // q: across, along the paper, distance from the slot
uniform vec4 uCast; uniform vec3 uKey; uniform float uDepth; out vec3 vP, vN, vQ;
void main() {
  vec3 a = p; if (uCast.w > .5) a += (uCast.xyz + uKey) * (uDepth - p.z) / (uCast.z + uKey.z); // slide down the light onto the plane behind
  float w = (${EYE[2]}. - a.z) / ${EYE[2]}.; vec2 s = vec2(${EYE[0]}., ${EYE[1]}.) + (a.xy - vec2(${EYE[0]}., ${EYE[1]}.)) / w;
  if (uCast.w > .5) s = a.xy;
  vP = vec3(s, p.z); vN = n; vQ = q; gl_Position = vec4((s.x / ${W}. * 2. - 1.) * w, (1. - s.y / ${H}. * 2.) * w, uCast.w > .5 ? (.9 - uCast.w * .01) * w : -a.z / 40. * w, w);
}`;
const FRAG = `#version 300 es
precision highp float; in vec3 vP, vN, vQ; out vec4 o;
uniform sampler2D uInk; uniform vec4 uCast; uniform vec3 uKey; uniform float uFade, uDepth, uLoose, uPart;
float box(vec2 p, vec2 a, vec2 b, float r) { vec2 q = abs(p - (a + b) * .5) - (b - a) * .5 + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  float front = box(vP.xy, vec2(0., -4.), vec2(${W}., ${FRONT}), 1.5);
  vec4 t = texture(uInk, vQ.xy);
  if (uCast.w > .5) { // one of many thin shadows; together they are soft
    float on = uDepth < -.5 ? smoothstep(-.02, .06, front) * smoothstep(17.8, 11., vP.y) : smoothstep(.02, -.06, front) * smoothstep(${SLOT[2]}, ${SLOT[3]}, vP.y);
    o = vec4(0., .008, .02, 1.) * on * uPart * step(.5, t.a) * uFade; return;
  }
  if (uLoose < .5 && vP.y < ${SLOT[2]}) discard; // still behind the upper lip
  vec3 n = normalize(vN), h = normalize(uKey + vec3(0., -.25, 1.));
  float d = max(dot(n, uKey), 0.), in_ = uLoose > .5 ? 1. : smoothstep(-.5, 3., vQ.z);
  vec3 c = t.rgb * (vec3(.66, .675, .7) + vec3(.47, .455, .43) * d) * mix(.14, 1., in_); // warm key, cold room, darkness in the slot
  c += vec3(.1, .11, .12) * pow(max(dot(n, h), 0.), 26.) * in_ * smoothstep(.35, .8, t.g); // the sheen of thermal paper, none on the ink
  float rim = min(vQ.x, 1. - vQ.x) * ${PW}; c *= mix(.86, 1., smoothstep(0., .22, rim)); // the edge turns away
  o = vec4(clamp(c, 0., 1.), 1.) * t.a * uFade;
}`;

export function receipt(slip) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'slip-3d' }), card = slip.closest('.upload');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const u = Object.fromEntries(['uCast', 'uKey', 'uFade', 'uDepth', 'uLoose', 'uPart', 'uInk'].map((k) => [k, gl.getUniformLocation(prog, k)]));

  const verts = new Float32Array((NU + 1) * (NV + 1) * 9), index = [];
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW);
  [0, 1, 2].forEach((k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST);

  // ---------- what is printed ----------
  const ink = document.createElement('canvas'); ink.width = PW * PX; ink.height = PL * PX;
  const c = ink.getContext('2d');
  function update() {
    const INK = '#23272c', M = 1.55, mono = (w, s) => `${w} ${s}px "JetBrains Mono", monospace`;
    c.setTransform(PX, 0, 0, PX, 0, 0); c.clearRect(0, 0, PW, PL); reseed(41);
    c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(PW, 0); // torn off against a toothed blade, so no two teeth are alike
    for (let i = 0; i <= 56; i++) c.lineTo(PW * (1 - i / 56), PL - (i % 2 ? 0.05 : 0.46) - rnd(0, 0.1));
    c.closePath(); c.clip(); c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, PW, PL);
    for (let i = 0; i < 1500; i++) { c.fillStyle = i % 3 ? 'rgba(96,84,62,.045)' : 'rgba(255,255,255,.6)'; c.save(); c.translate(rnd(0, PW), rnd(0, PL)); c.rotate(rnd(0, PI)); c.fillRect(0, 0, rnd(0.08, 0.5), rnd(0.02, 0.045)); c.restore(); } // fibres
    const text = (s, x, y, font, color = INK, al = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = al; c.fillText(s, x, y); };
    const fit = (s, x, y, size, w, font, color, al) => { let z = size; while (z > 0.5 && (c.font = font(z), c.measureText(s).width > w)) z -= 0.04; text(s, x, y, font(z), color, al); };
    const rule = (y, w, dash = []) => { c.strokeStyle = INK; c.lineWidth = w; c.setLineDash(dash); c.beginPath(); c.moveTo(M, y); c.lineTo(PW - M, y); c.stroke(); };
    fit(slip.querySelector('#slip-from').textContent.toUpperCase(), PW / 2, 3.0, 1.12, PW - 2 * M, (s) => mono(700, s), INK, 'center');
    rule(3.72, 0.1, [0.3, 0.22]);
    const rows = [...slip.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt').textContent, d.querySelector('dd').textContent]), end = rows.pop();
    rows.forEach(([a, b], i) => { const y = 5.28 + i * 1.68; fit(b, PW - M, y, 1.26, 7, (s) => mono(700, s), INK, 'right'); fit(a, M, y, 1.26, 9, (s) => mono(500, s), INK, 'left'); });
    rule(9.4, 0.11); rule(9.62, 0.05);
    if (end) { fit(end[1], PW - M, 11.65, 2.2, 8.6, (s) => `800 ${s}px "Sora", Arial, sans-serif`, '#bd241d', 'right'); const left = PW - 2 * M - c.measureText(end[1]).width - 0.6; fit(end[0], M, 11.55, 1.26, left, (s) => mono(700, s), INK, 'left'); }
    c.fillStyle = INK; for (let x = M; x < PW - M - 0.2;) { const w = 0.07 * (1 + Math.floor(rnd(0, 3.4))); c.fillRect(x, 12.7, min(w, PW - M - x), 1.15); x += w + 0.07 * (1 + Math.floor(rnd(0, 2.6))); }
    for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(251,250,246,${rnd(0.04, 0.2)})`; c.fillRect(0, rnd(2, PL), PW, rnd(0.02, 0.07)); } // a thermal head never prints quite evenly
    c.restore();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink); gl.generateMipmap(gl.TEXTURE_2D);
    draw(true);
  }

  // ---------- how it moves ----------
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let out = 0, state = 'print', clock = 0, last = 0, seen = false, ready = false, going = false; // out: how much paper has left the slot
  let swing = 0, speed = 0, twist = 0, spin = 0, wind = 0, fall = 0;
  let late = 0, slow = false; // a computer without a graphics card gets fewer shadows, and the paper rests once it hangs
  const lines = PL / 0.82; // it feeds line by line
  const fed = (t) => { const k = min(lines, t * 15), i = Math.floor(k), f = k - i; return min(PL, (i + smooth(0, 0.62, f)) * 0.82); };

  function shape() {
    const L = out, grid = [], ds = L / NV, a = mix(3.4, 1.55, clamp(L / 9)), loose = state === 'fall' ? fall : 0;
    let y = 4.12, z = -0.5; // just inside the opening
    for (let j = 0; j <= NV; j++) {
      const s = j * ds, tail = smooth(L - 5.2, L + 0.6, s) * clamp(L / 7);
      const bend = mix(1.12 * exp(-s / a), 0.22, clamp(loose * 4)) + tail * tail * 1.25 - 0.05 * clamp(s / 4) + swing * clamp(s / 9) ** 0.7; // 0 hangs straight down, more leans to you
      if (j) { y += cos(bend) * ds; z += sin(bend) * ds; }
      for (let i = 0; i <= NU; i++) {
        const v = (i / NU) * 2 - 1, x = (v * PW) / 2, corner = tail ** 3;
        grid.push([17 + x + 0.05 * sin(s * 0.9) * clamp(s / 6), y - corner * v * v * 0.12, z - 0.34 * v * v * clamp(s / 5) + twist * x * clamp(s / 8) * 0.12 + corner * (v > 0 ? 0.95 : 0.35) * v ** 4 + 0.05 * sin(s * 1.15 + x * 0.42) * clamp(s / 4)]);
      }
    }
    if (loose) { // torn off: one corner first, then it drops and turns
      const t = loose, ax = -0.5 * t - 1.6 * t * t, az = 0.16 * smooth(0, 0.12, t) + 0.7 * t * t, cy = 4.1 + L / 2, dy = 0.5 * smooth(0, 0.1, t) + 46 * t * t;
      for (const p of grid) { let [x, q, r] = [p[0] - 17, p[1] - cy, p[2]]; [q, r] = [q * cos(ax) - r * sin(ax), q * sin(ax) + r * cos(ax)]; [x, q] = [x * cos(az) - q * sin(az), x * sin(az) + q * cos(az)]; p[0] = x + 17 + 2 * t; p[1] = q + cy + dy; p[2] = r + 5 * t; }
    }
    const at = (i, j) => grid[clamp(j, 0, NV) * (NU + 1) + clamp(i, 0, NU)];
    for (let j = 0, k = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const p = at(i, j), r = at(i + 1, j), l = at(i - 1, j), d = at(i, j + 1), t = at(i, j - 1), s = j * ds;
      let n = norm(cross([r[0] - l[0], r[1] - l[1], r[2] - l[2]], [d[0] - t[0], d[1] - t[1], d[2] - t[2]])); if (n[2] < 0) n = n.map((x) => -x);
      verts.set([...p, ...n, i / NU, 1 - (L - s) / PL, s], k); k += 9;
    }
  }

  function draw(best) { // best: one careful picture, not one of sixty a second
    if (!ready) return;
    const box = canvas.getBoundingClientRect(), dpr = min(devicePixelRatio || 1, 2.5), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !box.width) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (out < 0.05 || state === 'gone') return;
    shape(); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
    const loose = state === 'fall' ? fall : 0;
    gl.uniform3f(u.uKey, ...KEY); gl.uniform1i(u.uInk, 0); gl.uniform1f(u.uLoose, loose ? 1 : 0); gl.uniform1f(u.uFade, 1 - smooth(0.3, 0.6, loose));
    const each = () => gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
    const count = best ? 26 : slow ? 6 : 18;
    for (const [depth, spread, dark] of [[-3.2, 0.3, 0.55], [0, 0.17, 0.61]]) { // on the wall, then on the printer
      gl.uniform1f(u.uDepth, depth); gl.uniform1f(u.uPart, 1 - (1 - dark) ** (1 / count));
      for (let i = 0; i < count; i++) { const r = Math.sqrt((i + 0.5) / count) * spread, a = i * 2.39996; gl.uniform4f(u.uCast, r * cos(a), r * sin(a), 0, 1 + i); each(); }
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    gl.uniform4f(u.uCast, 0, 0, 0, 0); each();
  }

  function tick(now) {
    if (!seen) { going = false; last = 0; return; }
    const gap = last ? (now - last) / 1000 : 0, dt = min(0.05, gap); last = now; clock += dt;
    late = clamp(late + (gap > 0.034 ? 1 : -1), 0, 24); if (late > 16) slow = true;
    if (slow && (state === 'gone' || (state === 'hang' && clock > 4))) { going = false; last = 0; draw(true); return; }
    requestAnimationFrame(tick);
    if (state === 'print') { const was = out; out = fed((clock - 0.25) < 0 ? 0 : clock - 0.25); speed += (out - was) * 0.34; spin += (out - was) * 0.05 * sin(clock * 9); if (out >= PL) state = 'hang'; }
    if (state === 'fall') { fall += dt; if (fall > 0.75) { state = 'gone'; out = 0; } }
    for (let n = 0; n < 4; n++) { // a damped pendulum, pushed by the feed, the pointer and a little draught
      const q = dt / 4, air = 0.016 * sin(clock * 1.35) + 0.01 * sin(clock * 2.3 + 1);
      speed += ((air + wind * 0.12 - swing) * 46 - speed * 5.2) * q; swing += speed * q;
      spin += ((0.05 * sin(clock * 0.95 + 2) + wind * 0.5 - twist) * 30 - spin * 3.4) * q; twist += spin * q;
    }
    swing = clamp(swing, -0.22, 0.3); twist = clamp(twist, -0.5, 0.5); wind *= exp(-dt * 5);
    draw();
  }
  const run = () => { if (seen && ready && !still.matches && !going) { going = true; requestAnimationFrame(tick); } };

  slip.after(canvas); slip.classList.add('drawn');
  canvas.addEventListener('webglcontextlost', () => { slip.classList.remove('drawn'); canvas.remove(); seen = false; });
  card.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); if (r.width && e.clientY > r.top && abs(e.clientX - r.left - r.width / 2) < r.width * 0.6) wind = clamp(wind + e.movementX * 0.012, -1, 1); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(canvas);
  new ResizeObserver(draw).observe(canvas);
  Promise.allSettled([document.fonts.load('800 20px Sora'), document.fonts.load('700 20px "JetBrains Mono"'), document.fonts.load('500 20px "JetBrains Mono"')]).then(() => { ready = true; if (still.matches) out = PL; update(); run(); });

  return {
    update,
    tear() { if (state === 'gone') return; if (still.matches || out < 1) { state = 'gone'; out = 0; draw(true); } else { state = 'fall'; fall = 0; run(); } },
    print() { clock = 0; swing = speed = twist = spin = 0; state = 'print'; out = still.matches ? PL : 0; draw(true); run(); },
  };
}
