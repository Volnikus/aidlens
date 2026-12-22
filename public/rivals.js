// A price bar whose parts can't stand each other. Every part is a soft block on a rail: it winds up, rams its
// neighbour, gets squashed and shoves back. They never stop pushing, but keep springing back to their true sizes, so
// the bar still reads as a chart. The plain coloured spans stay underneath for anyone without this script.
const { min, max, abs, sign, sin, random, hypot, PI } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b) => a + random() * (b - a);

const LOOKS = { // front, its lit top, its dark foot, the crumbs it sheds
  letter: { face: '#efeee9', top: '#ffffff', foot: '#b4bcc0', side: '#8b969d' },
  loans: { face: '#ff7468', top: '#ffa59c', foot: '#c23c35', side: '#8f2823' },
  work: { face: '#ffc95e', top: '#ffe3a4', foot: '#c98a1c', side: '#8f5f0c' },
};

// materials: coral carries stripes, amber carries dots, paper carries faint feed lines
function swatch(kind) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), s = 32; c.width = c.height = s;
  if (kind === 'loans') {
    x.strokeStyle = 'rgba(96, 6, 4, .32)'; x.lineWidth = 9;
    for (const k of [-s, 0, s]) { x.beginPath(); x.moveTo(k - 8, s + 8); x.lineTo(k + s + 8, -8); x.stroke(); }
  } else if (kind === 'work') {
    x.fillStyle = 'rgba(92, 54, 0, .42)';
    for (const [a, b] of [[8, 8], [24, 8], [8, 24], [24, 24]]) { x.beginPath(); x.arc(a, b, 3.1, 0, 7); x.fill(); }
  } else {
    x.fillStyle = 'rgba(40, 60, 74, .05)'; x.fillRect(0, 9, s, 2); x.fillRect(0, 25, s, 2);
  }
  return c;
}

export function rivals(bar, parts) { // parts: [[kind, share], ...], shares add up to 1
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx) return { set() {} };
  canvas.className = 'ring'; bar.append(canvas); bar.classList.add('fighting');
  const say = bar.closest('.say');
  const patterns = {};
  let blocks = [], bits = [], plan = [], W = 0, H = 0, dpr = 1, quake = 0, clock = 0, next = 0.9, lastMove = '';
  let raf = 0, last = 0, seen = false;

  // ---------- the blocks ----------
  const PAD = 26, STOP = 5; // room around the bar for hops and crumbs; the steel stops at both ends
  const room = () => W - 2 * STOP, scale = () => room() / 520; // forces and speeds grow with the bar, so a phone gets the same fight
  function lay(list) {
    const kept = Object.fromEntries(blocks.map((b) => [b.kind, b])), total = list.reduce((t, [, n]) => t + n, 0) || 1;
    let x = 0;
    blocks = list.filter(([, n]) => n > 0).map(([kind, n]) => {
      const w = (n / total) * room(), old = kept[kind];
      const b = Object.assign(old || { kind, vl: 0, vr: 0, lean: 0, vlean: 0, hop: 0, vhop: 0, flash: 0, slide: 0, size: 1, vsize: 0 }, { x, w, m: 0.55 + Math.sqrt(w / room()) });
      if (!old || calm()) Object.assign(b, { l: x, r: x + w, vl: 0, vr: 0, lean: 0, hop: 0, size: 1, slide: 0 });
      b.push = b.pull = 0; x += w; return b;
    });
    plan = [];
  }

  // ---------- physics: two faces per block, a spring between them, hard contact with whoever is next ----------
  const squash = (b) => (b.r - b.l) / b.w;
  // even between blows nobody lets go: every border is pushed to and fro
  const tug = (i) => 4600 * scale() * (sin(clock * 2.3 + i * 2.2) + 0.7 * sin(clock * 3.9 + i * 1.3));
  function step(dt) {
    blocks.forEach((b, i) => { b.tugL = i ? tug(i) : 0; b.tugR = i < blocks.length - 1 ? tug(i + 1) : 0; });
    for (const b of blocks) {
      const wide = b.r - b.l, lean = 1 - wide / b.w;
      const k = 330 * (1 + 5 * max(0, lean) ** 2 + (wide < b.w * 0.5 ? 14 : 0)); // the more it is squeezed, the harder it pushes back
      const f = k * (b.w - wide), d = 7.5 * (b.vr - b.vl), home = 20;
      b.vl += ((-f + d + home * (b.x - b.l) + b.pull + b.tugL) / b.m - 5.2 * b.vl) * dt;
      b.vr += ((f - d + home * (b.x + b.w - b.r) + b.push + b.tugR) / b.m - 5.2 * b.vr) * dt;
      b.l += b.vl * dt; b.r += b.vr * dt; b.press = 0;
      // the body leans into its own speed, bulges when squeezed and hops when hit hard
      const v = (b.vl + b.vr) / 2, want = clamp((v * 0.02) / scale() + (b.tilt || 0) + sin(clock * 2.3 + b.x) * 0.8, -9, 9); // never quite still: they size each other up
      b.vlean += ((want - b.lean) * 320 - b.vlean * 22) * dt; b.lean += b.vlean * dt;
      const tall = clamp((b.w / max(8, wide)) ** 0.62, 0.8, 1.42) + (b.crouch || 0) + sin(clock * 3.1 + b.x * 0.7) * 0.014;
      b.vsize += ((tall - b.size) * 520 - b.vsize * 26) * dt; b.size += b.vsize * dt;
      b.vhop -= 900 * dt; b.hop += b.vhop * dt; if (b.hop < 0) { b.hop = 0; b.vhop = b.vhop < -70 ? -b.vhop * 0.32 : 0; }
      b.slide += v * dt * 0.55; b.slide *= 1 - 1.1 * dt; b.flash *= 1 - 7 * dt;
    }
    for (let n = 0; n < 3; n++) {
      const a = blocks[0], z = blocks.at(-1), R = room();
      if (a.l < 0) { if (a.vl < -150 * scale()) thud(a, 0, -a.vl, 1); a.l = 0; a.vl = abs(a.vl) * 0.25; }
      if (z.r > R) { if (z.vr > 150 * scale()) thud(z, R, z.vr, -1); z.r = R; z.vr = -abs(z.vr) * 0.25; }
      for (let i = 0; i < blocks.length - 1; i++) {
        const p = blocks[i], q = blocks[i + 1], over = p.r - q.l; if (over < 0) continue;
        const rel = p.vr - q.vl, share = q.m / (p.m + q.m);
        p.r -= over * share; q.l += over * (1 - share);
        if (rel > 0) { const j = (1.32 * rel) / (1 / p.m + 1 / q.m); p.vr -= j / p.m; q.vl += j / q.m; if (n === 0 && rel > 110 * scale()) crash(p, q, rel); }
        const force = clamp((2 - squash(p) - squash(q)) * 2.2, 0, 1); p.press = max(p.press, force); q.press = max(q.press, force);
      }
    }
  }

  const tone = (b) => LOOKS[b.kind];
  function crumbs(x, y, n, speed, colours) {
    for (let i = 0; i < n && bits.length < 90; i++) {
      const a = between(-PI * 0.95, -PI * 0.05), v = between(0.25, 1) * speed;
      bits.push({ x, y: y - between(0, H * 0.6), vx: Math.cos(a) * v, vy: sin(a) * v, s: between(1.4, 3.6), a: random() * 6, va: between(-14, 14), life: between(0.45, 0.9), t: 0, c: colours[i % colours.length] });
    }
  }
  function crash(p, q, rel) {
    const hit = clamp(rel / scale() / 620, 0.12, 1), light = p.m < q.m ? p : q;
    p.flash = q.flash = max(p.flash, hit); quake = max(quake, hit * 3.4);
    light.vhop = max(light.vhop, hit * 150 * (1.25 - light.m * 0.4));
    crumbs(p.r, 0, Math.round(3 + hit * 13), 90 + hit * 190, [tone(p).face, tone(q).face, tone(q).foot]);
  }
  function thud(b, x, v, way) { // crushed against the steel stop
    const hit = clamp(v / scale() / 620, 0.1, 1); quake = max(quake, hit * 2.6); b.vhop = max(b.vhop, hit * 120);
    crumbs(x + way * 2, 0, Math.round(hit * 7), 70 + hit * 120, [tone(b).face, tone(b).foot]);
  }

  // ---------- the fight: moves are strung together at random, never the same one twice running ----------
  // a move is a list of [seconds, what the block's faces do]; way is 1 for a shove to the right
  const at = (t, run) => plan.push({ t: clock + t, run });
  function ram(b, way, power, t = 0) {
    const lead = way > 0 ? 'push' : 'pull', reach = clamp(b.w / room(), 0.16, 0.5), force = (6800 + 14500 * reach) * power * scale();
    at(t, () => { b[lead] = -way * force * 0.42; b.tilt = -way * 5 * power; b.crouch = -0.07; }); // wind up: pull in, lean away
    at(t + 0.34, () => { b[lead] = way * force * 1.9; b.tilt = way * 7; b.crouch = 0.05; });
    at(t + 0.56, () => { b[lead] = way * force * 0.62; }); // keep leaning on them
    at(t + 0.56 + 0.3 * power, () => { b[lead] = 0; b.tilt = 0; b.crouch = 0; });
    return t + 0.9 + 0.3 * power;
  }
  function jab(b, way, power, t) {
    const lead = way > 0 ? 'push' : 'pull', force = 6400 * power * scale();
    at(t, () => { b[lead] = -way * force * 0.4; b.tilt = -way * 3; });
    at(t + 0.11, () => { b[lead] = way * force * 1.8; b.tilt = way * 5; });
    at(t + 0.22, () => { b[lead] = 0; b.tilt = 0; });
    return t + 0.34;
  }
  const moves = {
    ram(b, way, foe) { const t = ram(b, way, between(0.75, 1)); return random() < 0.6 ? ram(foe, -way, between(0.8, 1.1), t - 0.3) : t; }, // and the loser answers
    flurry(b, way) { let t = 0; for (let n = 2 + (random() < 0.5); n--;) t = jab(b, way, between(0.7, 1), t); return ram(b, way, 1.1, t); },
    standoff(b, way, foe) { // both lean in, nobody gives, then one gives way
      const f = 6200 * scale(), mine = way > 0 ? 'push' : 'pull', theirs = way > 0 ? 'pull' : 'push';
      at(0, () => { b[mine] = way * f; foe[theirs] = -way * f; b.tilt = way * 6; foe.tilt = -way * 6; });
      for (let k = 0; k < 7; k++) at(0.16 + k * 0.1, () => { b[mine] = way * f * between(0.7, 1.3); foe[theirs] = -way * f * between(0.7, 1.3); });
      at(0.95, () => { foe[theirs] = 0; foe.tilt = way * 5; b[mine] = way * f * 2.4; });
      at(1.25, () => { b[mine] = 0; b.tilt = 0; foe.tilt = 0; });
      return ram(foe, -way, between(0.7, 1), 1.35);
    },
    burst(b) { // the middle one has had enough and shoves both ways
      const f = 7600 * scale();
      at(0, () => { b.push = -f * 0.5; b.pull = f * 0.5; b.crouch = 0.1; });
      at(0.4, () => { b.push = f * 1.7; b.pull = -f * 1.7; b.crouch = -0.08; });
      at(0.72, () => { b.push = b.pull = 0; b.crouch = 0; });
      return 1.1;
    },
    gang(b) { // the outer two crush the middle one, and it pops back
      const [a, , z] = blocks, f = 8800 * scale();
      at(0, () => { a.push = -f * 0.35; z.pull = f * 0.3; a.tilt = -4; z.tilt = 4; });
      at(0.32, () => { a.push = f * 1.5; z.pull = -f * 1.7; a.tilt = 7; z.tilt = -7; });
      at(0.8, () => { a.push = z.pull = 0; a.tilt = z.tilt = 0; });
      return moves.burst(b, 0) + 0.2;
    },
  };
  function fight(b, way, name) {
    const i = blocks.indexOf(b), foe = blocks[i + way]; if (!foe) return;
    plan = []; for (const x of blocks) x.push = x.pull = x.tilt = x.crouch = 0;
    const pick = name || 'ram';
    const t = pick === 'gang' ? gangUp(b) : moves[pick](b, way, foe);
    lastMove = `${pick}${i}${way}`; next = clock + t + between(0.1, 0.5); // hardly time to breathe
  }
  function gangUp(b) { // the burst has to wait until the squeeze is over
    const from = clock; moves.gang(b); const squeeze = plan.splice(0, 3); const pop = plan.splice(0).map((p) => ({ ...p, t: p.t + 0.84 })); plan = [...squeeze, ...pop]; return clock - from + 2;
  }
  function choose() {
    const n = blocks.length; if (n < 2) { next = clock + 3; return; }
    for (let tries = 0; tries < 9; tries++) {
      const middle = n === 3, i = Math.floor(random() * n), b = blocks[i], way = i === 0 ? 1 : i === n - 1 ? -1 : random() < 0.55 ? 1 : -1;
      const names = middle && i === 1 ? ['ram', 'flurry', 'burst', 'gang', 'standoff'] : ['ram', 'flurry', 'standoff', 'ram'];
      const name = names[Math.floor(random() * names.length)];
      if (`${name}${i}${way}` === lastMove || lastMove.startsWith(name + i)) continue;
      fight(b, way, name); return;
    }
    fight(blocks[0], 1, 'ram');
  }

  // ---------- drawing: boxes on a rail, seen from a little above ----------
  const persp = (x) => W / 2 + (x - W / 2) * 0.972;
  function round(points, r) { // a polygon with soft corners
    ctx.beginPath(); const n = points.length;
    points.forEach((b, i) => {
      const a = points[(i + n - 1) % n], c = points[(i + 1) % n], da = hypot(b[0] - a[0], b[1] - a[1]) || 1, dc = hypot(b[0] - c[0], b[1] - c[1]) || 1, near = min(r, da / 2, dc / 2);
      ctx.lineTo(b[0] + ((a[0] - b[0]) / da) * near, b[1] + ((a[1] - b[1]) / da) * near); ctx.quadraticCurveTo(b[0], b[1], b[0] + ((c[0] - b[0]) / dc) * near, b[1] + ((c[1] - b[1]) / dc) * near);
    });
    ctx.closePath();
  }
  function rail(base) {
    const wall = base - H * 0.78, back = ctx.createLinearGradient(0, wall, 0, base); back.addColorStop(0, '#050b14'); back.addColorStop(1, '#101f2e'); // the channel they fight in
    round([[1, wall], [W - 1, wall], [W - 1, base], [1, base]], 6); ctx.fillStyle = back; ctx.fill(); ctx.strokeStyle = 'rgba(148, 200, 232, .13)'; ctx.lineWidth = 1; ctx.stroke();
    const g = ctx.createLinearGradient(0, base - 14, 0, base + 9); g.addColorStop(0, '#03070d'); g.addColorStop(0.55, '#0b1622'); g.addColorStop(0.62, '#2a3f51'); g.addColorStop(0.72, '#16283a'); g.addColorStop(1, '#0a1521');
    round([[0, base - 13], [W, base - 13], [W, base + 8], [0, base + 8]], 6); ctx.fillStyle = g; ctx.fill();
  }
  function stops(base) {
    for (const [x, way] of [[0, 1], [W, -1]]) {
      const top = base - H * 0.86, g = ctx.createLinearGradient(x, 0, x + way * STOP, 0); g.addColorStop(0, '#24384a'); g.addColorStop(0.55, '#8fb0c4'); g.addColorStop(1, '#3a5164');
      round([[x, top], [x + way * STOP, top], [x + way * STOP, base + 4], [x, base + 4]], 2); ctx.fillStyle = g; ctx.fill();
    }
  }
  function box(b, i, base) {
    const look = tone(b), tall = H * 0.74 * b.size, y = base - b.hop, up = y - tall, deep = H * 0.2;
    const prev = blocks[i - 1], after = blocks[i + 1];
    let l = STOP + b.l, r = STOP + b.r, tl = l + b.lean, tr = r + b.lean;
    // neighbours in contact share a slant, so faces never cut through each other
    if (prev && b.l - prev.r < 12) tl = max(tl, (STOP + prev.r + prev.lean + tl) / 2);
    if (after && after.l - b.r < 12) tr = min(tr, (STOP + after.l + after.lean + tr) / 2);
    tl = max(tl, STOP - 1); tr = min(tr, W - STOP + 1); if (tr - tl < 6) tr = tl + 6;
    const back = up - deep, bl = persp(tl), br = persp(tr);
    // shadow on the rail, softer the higher it hops
    ctx.fillStyle = `rgba(0, 0, 0, ${0.5 - min(0.3, b.hop * 0.03)})`; round([[l - 1, base - 3], [r + 1, base - 3], [r + 3, base + 3], [l - 1, base + 3]], 3); ctx.fill();
    // the side that shows through a gap
    ctx.fillStyle = look.side;
    if (br < tr - 0.5) { round([[tr - 3, up], [br + 1, back + 1], [persp(r) + 1, y - deep], [r - 3, y]], 2); ctx.fill(); }
    if (bl > tl + 0.5) { round([[tl + 3, up], [bl - 1, back + 1], [persp(l) - 1, y - deep], [l + 3, y]], 2); ctx.fill(); }
    // lit top
    const g1 = ctx.createLinearGradient(0, back, 0, up + 4); g1.addColorStop(0, look.face); g1.addColorStop(1, look.top);
    round([[bl, back], [br, back], [tr, up + 7], [tl, up + 7]], 4); ctx.fillStyle = g1; ctx.fill();
    ctx.save(); ctx.clip(); ctx.globalAlpha = 0.45; paint(b, l, back, tl); ctx.fillRect(tl - 20, back - 2, tr - tl + 40, deep + 10); ctx.restore();
    // front
    const front = [[tl, up], [tr, up], [r, y], [l, y]], g2 = ctx.createLinearGradient(0, up, 0, y);
    g2.addColorStop(0, look.face); g2.addColorStop(0.62, look.face); g2.addColorStop(1, look.foot);
    round(front, 6); ctx.fillStyle = g2; ctx.fill();
    ctx.save(); ctx.clip();
    paint(b, l, y, tl); ctx.fillRect(min(l, tl) - 4, up - 2, max(r, tr) - min(l, tl) + 8, tall + 4);
    if (b.kind === 'letter') ticks(b, l, r, up, tall);
    edge(tl, l, up, y, 1, b.press); edge(tr, r, up, y, -1, b.press);
    if (b.flash > 0.03) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255, 255, 255, ${b.flash * 0.13})`; ctx.fillRect(min(l, tl) - 4, up - 2, max(r, tr) - min(l, tl) + 8, tall + 4); }
    ctx.restore();
    // the bevel catches the lamp
    ctx.strokeStyle = 'rgba(255, 255, 255, .72)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(tl + 6, up + 0.9); ctx.lineTo(tr - 6, up + 0.9); ctx.stroke();
  }
  function paint(b, x, y, tl) { // the pattern is printed on the block, so it is squeezed and dragged with it
    const p = (patterns[b.kind] ??= ctx.createPattern(swatch(b.kind), 'repeat')), k = clamp(squash(b), 0.35, 1.6);
    p.setTransform(new DOMMatrix([0.56 * k, 0, ((tl - x) / -H) * 0.4, 0.56, x + b.slide, y])); ctx.fillStyle = p;
  }
  function ticks(b, l, r, up, tall) { // a strip of barcode: this block is a piece of the letter
    const k = squash(b), x0 = r - 15 * k; ctx.fillStyle = 'rgba(29, 33, 38, .62)'; let x = x0, i = 0;
    for (const w of [3, 1, 2, 1, 1, 3, 1, 2, 1, 3, 2, 1, 1, 2]) { x -= (w + (i % 3 ? 1.6 : 2.6)) * k; if (x < l + 10) break; ctx.fillRect(x, up + tall * 0.26, w * k, tall * 0.48); i++; }
  }
  function edge(xt, xb, up, y, way, press) { // contact shade, darker the harder they lean on each other
    const w = 7 + press * 12, g = ctx.createLinearGradient(xb, 0, xb + way * w, 0); g.addColorStop(0, `rgba(25, 6, 4, ${0.2 + press * 0.4})`); g.addColorStop(1, 'rgba(25, 6, 4, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(xt - way * 3, up); ctx.lineTo(xt + way * w, up); ctx.lineTo(xb + way * w, y); ctx.lineTo(xb - way * 3, y); ctx.fill();
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W + 2 * PAD, H + 2 * PAD);
    ctx.translate(PAD + sin(clock * 91) * quake, PAD + sin(clock * 73) * quake * 0.6);
    const base = H - 6; rail(base);
    // far ones first: the one nearer the middle covers its neighbour's side
    [...blocks.keys()].sort((i, j) => abs((blocks[j].l + blocks[j].r) / 2 - W / 2) - abs((blocks[i].l + blocks[i].r) / 2 - W / 2)).forEach((i) => box(blocks[i], i, base));
    stops(base);
    for (let i = 0; i < blocks.length - 1; i++) { // the hit itself
      const p = blocks[i], q = blocks[i + 1], f = min(p.flash, q.flash); if (f < 0.05 || q.l - p.r > 4) continue;
      const x = STOP + p.r + (p.lean + q.lean) / 4, g = ctx.createRadialGradient(x, base - H * 0.4, 0, x, base - H * 0.4, H * (0.5 + f * 0.6)); g.addColorStop(0, `rgba(255, 246, 226, ${f * 0.85})`); g.addColorStop(0.35, `rgba(255, 205, 150, ${f * 0.3})`); g.addColorStop(1, 'rgba(255, 190, 130, 0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - H * 1.2, -PAD, H * 2.4, H + 2 * PAD); ctx.globalCompositeOperation = 'source-over';
    }
    for (const b of bits) { ctx.save(); ctx.translate(STOP + b.x, base + b.y); ctx.rotate(b.a); ctx.globalAlpha = clamp((b.life - b.t) * 4, 0, 1); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 2.6, b.s, b.s / 1.3); ctx.restore(); }
  }

  // ---------- running only while someone can see it ----------
  const calm = () => still.matches;
  const wanted = () => seen && !document.hidden && !calm() && blocks.length > 1 && !(say && say.closest('.live') && !say.classList.contains('on'));
  function rest() { plan = []; bits = []; quake = 0; for (const b of blocks) Object.assign(b, { l: b.x, r: b.x + b.w, vl: 0, vr: 0, lean: 0, vlean: 0, hop: 0, vhop: 0, size: 1, vsize: 0, flash: 0, slide: 0, press: 0, push: 0, pull: 0, tilt: 0, crouch: 0 }); if (W) draw(); }
  function frame(now) {
    raf = 0; if (!wanted()) { rest(); return; }
    const dt = min(0.05, max(0, (now - last) / 1000)); last = now;
    for (let left = dt; left > 1e-5; left -= 1 / 240) {
      const h = min(left, 1 / 240); clock += h;
      while (plan.length && plan.some((p) => p.t <= clock)) { const i = plan.findIndex((p) => p.t <= clock); plan.splice(i, 1)[0].run(); }
      step(h);
    }
    if (clock > next && !plan.length) choose();
    quake *= 1 - 7.5 * dt; if (quake < 0.05) quake = 0;
    for (const b of bits) { b.t += dt; b.vy += 620 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; if (b.y > 0 && b.x > -3 && b.x < room() + 3) { b.y = 0; b.vy *= -0.3; b.vx *= 0.6; } }
    bits = bits.filter((b) => b.t < b.life);
    draw(); raf = requestAnimationFrame(frame);
  }
  function wake() { if (raf || !W || !wanted()) return; last = performance.now(); next = clock + 0.7; raf = requestAnimationFrame(frame); }
  function size() {
    const r = bar.getBoundingClientRect(), w = bar.clientWidth, h = bar.clientHeight; if (!w || !r.width || (w === W && h === H && dpr === min(devicePixelRatio || 1, 2.5))) return;
    W = w; H = h; dpr = min(devicePixelRatio || 1, 2.5); canvas.width = Math.round((W + 2 * PAD) * dpr); canvas.height = Math.round((H + 2 * PAD) * dpr);
    for (const k in patterns) delete patterns[k];
    blocks = []; lay(parts); rest(); wake();
  }

  new ResizeObserver(size).observe(bar);
  new IntersectionObserver((e) => { seen = e.at(-1).isIntersecting; wake(); }, { threshold: 0.35 }).observe(bar);
  document.addEventListener('visibilitychange', wake);
  still.addEventListener('change', () => { rest(); wake(); });
  say?.addEventListener('beat', wake);

  // point at a block and it goes for the nearest rival; tap it and it means it
  let hot = -1;
  const under = (e) => { const x = e.clientX - bar.getBoundingClientRect().left - STOP; return blocks.findIndex((b) => x >= b.l && x <= b.r); };
  const provoke = (e, name) => {
    const i = under(e); if (i < 0 || !raf) return; const b = blocks[i], x = e.clientX - bar.getBoundingClientRect().left - STOP;
    fight(b, i === 0 ? 1 : i === blocks.length - 1 ? -1 : sign(x - (b.l + b.r) / 2) || 1, name);
  };
  bar.addEventListener('pointermove', (e) => { const i = under(e); if (e.pointerType === 'mouse' && i !== hot && i >= 0 && !plan.length) provoke(e, 'ram'); hot = i; });
  bar.addEventListener('pointerleave', () => { hot = -1; });
  bar.addEventListener('click', (e) => provoke(e, 'flurry'));

  size();
  return { set(list) { parts = list; if (!W) { size(); return; } lay(parts); if (!raf) rest(); wake(); } };
}
