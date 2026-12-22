// Everything the landing's scenes print: receipts, stamps, tapes, polaroids and the 24 test letters.
// Each is drawn once on a 2D canvas and becomes one layer of a texture array.
import { rnd, reseed } from '/gl.js';

export const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

// ---------- figures (public/samples/letter-1.json and plan-1.json) ----------
export const LETTER_PRICE = 9900;
export const AWARDS = [ // in the letter's order; kind is a row on the stamp sheet: 0 free, 1 job, 2 loan, 3 parents' loan
  { name: ['Federal', 'Pell Grant'], amount: 5200, kind: 0 },
  { name: ['Minnesota', 'State Grant'], amount: 3100, kind: 0 },
  { name: ['U Promise', 'Scholarship'], amount: 1750, kind: 0 },
  { name: ['Federal', 'Work-Study'], amount: 2500, kind: 1 },
  { name: ['Direct', 'Subsidized', 'Award'], amount: 3500, kind: 2 },
  { name: ['Direct', 'Unsubsidized', 'Award'], amount: 2000, kind: 2 },
  { name: ['Parent', 'PLUS', 'Award'], amount: 6000, kind: 3 },
];
export const DEBTS = [['Minnesota', 92471], ['Arizona State', 105961], ['Boston', 331268]];
export const TAPE = 340000; // dollars from the top of the tape to its end
const STAMPS = [['FREE MONEY', 'You keep it', '#0b7a4b'], ['A JOB', 'You earn it', '#8a5a00'], ['LOAN', 'You pay it back', '#c9261f'], ['LOAN', 'Your parents pay it back', '#c9261f']];
export const LISTS = [
  { title: 'Real price', rows: [['Total cost', '33,950'], ['Grants', '-8,300'], ['Scholarship', '-1,750']], total: '$23,900', foot: 'One year', red: true },
  { title: 'Total cost', rows: [['Tuition, fees', '17,850'], ['Housing, food', '12,400'], ['Books, travel', '1,900'], ['Personal', '1,800']], total: '$33,950', foot: 'One year' },
  { title: 'Free money', rows: [['Pell Grant', '5,200'], ['State Grant', '3,100'], ['U Promise', '1,750']], total: '$10,050', foot: 'Never paid back' },
  { title: 'Four years', rows: [['Borrowed', '92,471'], ['Per month', '~1,360']], total: '$175,373', foot: 'Repaid in total, estimate' },
];

// ---------- layers ----------
export const TW = 512, TH = 912;
export const TORN = [4, 5, 6, 3]; // the awards that are not free, in the order the fan tears them off
export const STAMPED = [0, 1, 2, 3]; // layers: those four, already stamped
export const LISTED = [8, 9, 10, 11, 12, 13, 14]; // layers: all seven, worded as the letter words them
export const LAYER = { list: 4, stamps: 15, tape: 16, polaroids: 17, card: 18, blank: 19, letters: 20 };
export const FACES = 24;
export const STAMP_ROW = 182 / TH, STAMP_AT = 692 / TH; // a stamp's height on its sheet, and where it lands on a receipt

const INK = '#1d2126', RED = '#c9261f', M = 40;
const mono = (w, s) => `${w} ${s}px "Space Mono", monospace`, big = (s) => `800 ${s}px "Archivo", Arial, sans-serif`;

export function print(c, k) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, TW, TH); c.textBaseline = 'alphabetic';
  const text = (s, x, y, font, color = INK, al = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = al; c.fillText(s, x, y); };
  const fit = (s, x, y, size, w, color, al) => { let z = size; do { c.font = big(z); z -= 3; } while (c.measureText(s).width > w && z > 12); text(s, x, y, big(z + 3), color, al); };
  const rule = (y, dash) => { c.strokeStyle = INK; c.lineWidth = 3; c.setLineDash(dash ? [11, 9] : []); c.beginPath(); c.moveTo(M, y); c.lineTo(TW - M, y); c.stroke(); c.setLineDash([]); };
  const paper = (x, y, w, h, a = '#fbfaf7', b = '#eeeeec') => { const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(x, y, w, h); };
  const bars = (y, h, s) => { let x = M; reseed(s); c.fillStyle = INK; while (x < TW - M - 8) { const w = 2 + Math.floor(rnd(0, 4)) * 2; c.fillRect(x, y, w, h); x += w + 3 + Math.floor(rnd(0, 3)) * 2; } };
  const stamp = ([word, note, color], y) => { // 512 wide, 182 tall, centred on y
    c.save(); c.translate(TW / 2, y); c.rotate(-0.07); c.globalAlpha *= 0.93; c.strokeStyle = color; c.lineWidth = 8;
    c.strokeRect(-196, -68, 392, 100); fit(word, 0, 11, 78, 350, color, 'center'); c.restore();
    text(note.toUpperCase(), TW / 2, y + 74, mono(700, note.length > 18 ? 24 : 27), color, 'center');
  };

  if (k < LAYER.stamps) receipt(); else if (k === LAYER.stamps) {
    STAMPS.forEach((s, i) => stamp(s, i * 182 + 91));
    const y = 4 * 182 + 91; c.fillStyle = '#12805a'; c.beginPath(); c.arc(TW / 2, y, 82, 0, 7); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 20; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(TW / 2 - 36, y + 4); c.lineTo(TW / 2 - 9, y + 30); c.lineTo(TW / 2 + 38, y - 26); c.stroke(); c.lineCap = 'butt'; c.lineJoin = 'miter';
  } else if (k === LAYER.tape) tape(); else if (k === LAYER.blank) blank(); else if (k >= LAYER.letters) letters(); else snaps();

  function receipt() {
    const edge = (y, d) => { for (let i = 0; i <= 32; i++) c.lineTo(d > 0 ? (i / 32) * TW : TW - (i / 32) * TW, y + (i % 2 ? 0 : 13) * (d > 0 ? 1 : -1)); };
    c.save(); c.beginPath(); c.moveTo(0, 13); edge(2, 1); c.lineTo(TW, TH - 13); edge(TH - 2, -1); c.closePath(); c.clip();
    paper(0, 0, TW, TH);
    text('AID OFFER 2027-2028', TW / 2, 176, mono(700, 27), INK, 'center');
    text('SAMPLE LETTER', TW / 2, 212, mono(400, 24), INK, 'center');
    rule(240, true);
    const listed = LISTED.indexOf(k), r = listed >= 0 ? AWARDS[listed] : AWARDS[TORN[k]];
    if (r) {
      r.name.forEach((w, i) => fit(w, M, 312 + i * 62, 60, TW - 2 * M));
      const y = 312 + r.name.length * 62;
      rule(y - 14, true);
      fit(usd(r.amount), M, y + 98, 112, TW - 2 * M);
      if (listed < 0) stamp(STAMPS[r.kind], STAMP_AT * TH);
    } else {
      const l = LISTS[k - LAYER.list];
      fit(l.title, M, 316, 70, TW - 2 * M);
      l.rows.forEach(([a, b], i) => { const y = 376 + i * 46; text(a.toUpperCase(), M, y, mono(400, 28)); text(b, TW - M, y, mono(700, 28), INK, 'right'); });
      const y = 376 + l.rows.length * 46;
      rule(y - 12); rule(y - 3);
      fit(l.total, M, y + 108, 116, TW - 2 * M, l.red ? RED : INK);
      text(l.foot.toUpperCase(), M, y + 158, mono(700, 25));
    }
    bars(TH - 132, 78, 31 + k * 97);
    // thermal print is never perfect: a few pale feed lines
    reseed(5 + k * 13); c.globalAlpha = 0.05; c.fillStyle = '#fff';
    for (let i = 0; i < 26; i++) c.fillRect(0, rnd(0, TH), TW, rnd(1, 5));
    c.restore();
  }

  function tape() { // a ruler for debt: one tick per $10,000. The real tape is far longer than this layer, so it is drawn squashed
    const long = 3.35, H = TH * long; c.save(); c.scale(1, 1 / long); paper(0, 0, TW, H);
    for (let v = 10000; v < TAPE; v += 10000) {
      const y = (v / TAPE) * H, main = v % 50000 === 0; c.fillStyle = INK; c.fillRect(0, y - 3, main ? 190 : 96, main ? 9 : 5);
      if (main) text(`$${v / 1000}K`, TW - M, y + 26, mono(700, 80), INK, 'right');
    }
    c.restore();
  }

  function snaps() { // polaroids, two to a layer; the last half layer is a question card
    const half = TH / 2, at = (k - LAYER.polaroids) * 2;
    for (const i of [0, 1]) {
      c.save(); c.translate(0, i * half);
      if (at + i > 2) { paper(0, 0, TW, half, '#fff', '#f0efeb'); c.save(); c.translate(TW / 2, half / 2); c.scale(1, 0.98); text('?', 0, 128, big(370), INK, 'center'); c.restore(); } else {
        const [name, debt] = DEBTS[at + i]; paper(0, 0, TW, half, '#fdfcf9', '#eceae4');
        const g = c.createLinearGradient(0, 30, TW, half); g.addColorStop(0, '#1c2c3a'); g.addColorStop(1, '#0a121a'); c.fillStyle = g; c.fillRect(34, 30, TW - 68, half - 140);
        fit(usd(debt), TW / 2, 215, 96, TW - 116, at + i === 2 ? '#ff8d82' : '#fff', 'center');
        c.save(); c.scale(1, 1); fit(name, TW / 2, half - 40, 62, TW - 80, INK, 'center'); c.restore();
      }
      c.restore();
    }
  }

  function blank() { // the 25th sheet: a drop zone waiting for a letter
    paper(0, 0, TW, TH, '#fdfcf9', '#f1efe9'); c.strokeStyle = '#8fa6b3'; c.lineWidth = 3; c.setLineDash([16, 12]); c.strokeRect(20, 34, TW - 40, TH - 68); c.setLineDash([]);
  }

  function letters() { // six test letters to a layer: number, layout and grey lines, no invented figures
    const kinds = ['table', 'table', 'photo', 'pages', 'table', 'photo', 'table', 'pages', 'photo', 'table', 'pages', 'photo', 'prose', 'prose', 'photoprose', 'prose', 'prose', 'photoprose', 'terms', 'terms', 'phototerms', 'terms', 'terms', 'phototerms'];
    for (let i = 0; i < 6; i++) {
      const n = (k - LAYER.letters) * 6 + i, kind = kinds[n], w = 256, h = 304, photo = kind.startsWith('photo'); reseed(91 + n * 37);
      c.save(); c.translate((i % 2) * w, Math.floor(i / 2) * h); c.beginPath(); c.rect(0, 0, w, h); c.clip();
      if (photo) { c.fillStyle = '#3a3a38'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2); c.rotate(n % 2 ? 0.07 : -0.06); c.scale(0.9, 0.9); c.translate(-w / 2, -h / 2); paper(0, 0, w, h, '#f4efe2', '#c9c3b5'); } else paper(0, 0, w, h, '#fdfcf8', '#ecebe5');
      text(String(n + 1).padStart(2, '0'), 20, 62, big(56)); c.fillStyle = INK; c.fillRect(104, 28, 130, 10); c.fillStyle = '#9aa3aa'; c.fillRect(104, 48, 86, 7);
      c.fillStyle = INK; c.fillRect(20, 80, w - 40, 3);
      const line = (x, y, l, dark) => { c.fillStyle = dark ? '#5c666e' : '#aab1b6'; c.fillRect(x, y, l, 7); };
      if (kind.endsWith('prose')) for (let j = 0; j < 12; j++) line(20, 98 + j * 16, j % 5 === 4 ? rnd(70, 130) : rnd(180, 214), j % 5 === 2);
      else if (kind.endsWith('terms')) for (let j = 0; j < 10; j++) { line(20, 98 + j * 19, rnd(44, 76)); for (const x of [116, 160, 204]) line(x, 98 + j * 19, 32, x === 204); }
      else for (let j = 0; j < 10; j++) { line(20, 98 + j * 19, rnd(70, 138), j === 4 || j === 9); line(196, 98 + j * 19, rnd(28, 40), true); }
      if (kind === 'pages') { c.fillStyle = '#d3d1ca'; c.beginPath(); c.moveTo(w, h - 42); c.lineTo(w, h); c.lineTo(w - 42, h); c.fill(); }
      c.restore();
    }
  }
}
