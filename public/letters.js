// The 24 fictional test letters (eval/cases), typeset small for the evidence board: the same schools, lines and
// amounts the reader was tested on. Each is drawn once and becomes one layer of a texture array.
import { rnd, reseed } from '/gl.js';

export const LW = 400, LH = 560, RATIO = LH / LW;
// school, form (t table, p paragraphs, s semesters; 2 two pages, x phone photo), costs, their total, aid with its kind (0 free, 1 job, 2 loan), its total, bottom line
export const TESTS = [
  ['Ohio State University', 't', [['Tuition/Fees', 28540], ['Room and Board', 10140], ['Books & Supplies', 1240], ['Transportation', 880], ['Personal Expenses', 1620]], 42420, [['Honors Award', 9760, 0], ['Federal Work Study Program', 2040, 1], ['Federal Direct Stafford Loan - Subsidized', 3500, 2], ['Federal Direct Stafford Loan - Unsubsidized', 2000, 2]], 17300, ['Estimated balance due', 25120]],
  ['The University of Texas at Austin', 't', [], 0, [['Achievement Scholarship', 18200, 0], ['Honors Award', 6260, 0], ['Cal Grant A', 18780, 0], ['Direct Subsidized Award', 3500, 2], ['Federal Direct Unsubsidized Loan', 2000, 2]], 48740, 0],
  ['Michigan State University', 'tx', [['Tuition & Fees', 37580], ['On-Campus Housing & Dining', 13660], ['Books & Supplies', 1240], ['Transportation', 1460], ['Personal Expenses', 1580]], 55520, [['University Grant', 9540, 0], ['Presidential Scholarship', 19220, 0], ['Federal Direct Stafford Loan - Subsidized', 3500, 2], ['Federal Direct Unsubsidized Loan', 2000, 2], ['Private Education Loan', 6460, 2]], 40720, ['Amount you owe', 14800]],
  ['Rutgers University', 't2', [], 0, [['Federal SEOG', 21920, 0], ['Presidential Scholarship', 8160, 0], ['Federal Work-Study', 2880, 1]], 32960, 0],
  ['University of California, Davis', 't', [['Tuition/Fees', 44060], ['Room and Board', 11040], ['Books & Supplies', 1220], ['Transportation', 1380], ['Personal Expenses', 2520]], 60220, [['State Need Grant', 4260, 0], ['Presidential Scholarship', 8820, 0], ['Alternative Loan (estimated)', 4460, 2]], 0, ['Estimated balance due', 42680]],
  ['Purdue University', 'tx', [['Tuition/Fees', 50540], ['Room and Board', 12480]], 63020, [['Federal SEOG', 6460, 0], ['Federal Work-Study', 3620, 1], ['Federal Direct Stafford Loan - Subsidized', 3500, 2], ['Federal Direct Unsubsidized Loan', 2000, 2]], 16580, ['Your remaining cost', 47440]],
  ['Georgia State University', 't', [['Tuition & Fees', 27040], ['On-Campus Housing & Dining', 11180], ['Books, Course Materials, Supplies', 1080], ['Transportation', 1240], ['Personal Expenses', 2720]], 43260, [['Dean’s Scholarship', 9380, 0], ['Achievement Scholarship', 5680, 0], ['Federal Direct Subsidized Loan', 3500, 2], ['Federal Direct Stafford Loan - Unsubsidized', 2000, 2]], 20560, ['Amount you owe', 22700]],
  ['Temple University', 't2', [], 0, [['Federal SEOG', 10620, 0], ['Merit Scholarship', 12500, 0], ['Institutional Need-Based Grant', 17480, 0]], 0, 0],
  ['University of Massachusetts Amherst', 'tx', [['Tuition/Fees', 57100], ['Housing & Food', 14120], ['Books & Supplies', 1140], ['Transportation', 1340], ['Personal Expenses', 2360]], 76060, [['Federal SEOG', 20140, 0], ['Dean’s Scholarship', 3960, 0], ['Federal Work-Study', 2560, 1]], 26660, ['Estimated balance due', 49400]],
  ['University of Florida', 't', [], 0, [['Federal Pell Grant', 1440, 0], ['Direct Subsidized Award', 3500, 2], ['Federal Direct Unsubsidized Loan', 2000, 2], ['Private Education Loan', 9180, 2]], 16120, 0],
  ['University of Washington', 't2', [['Tuition and Required Fees', 52300], ['On-Campus Housing & Dining', 11140], ['Books, Course Materials, Supplies', 880], ['Travel Allowance', 1340], ['Personal/Miscellaneous', 1640]], 67300, [['Federal SEOG', 15860, 0], ['FWS (estimated earnings)', 3800, 1], ['Direct Subsidized Award', 3500, 2], ['Federal Direct Stafford Loan - Unsubsidized', 2000, 2]], 25160, 0],
  ['Penn State University', 'tx', [['Tuition & Fees', 15420], ['Housing & Food', 11560], ['Books & Supplies', 1300], ['Travel Allowance', 1360], ['Personal/Miscellaneous', 2440]], 0, [['Federal SEOG', 15360, 0], ['Achievement Scholarship', 17000, 0], ['Direct Subsidized Award', 3500, 2], ['Federal Direct Stafford Loan - Unsubsidized', 2000, 2], ['Recommended Alternative Loan', 2220, 2]], 40080, ['Estimated credit balance (refund to you)', -8000]],
  ['Ohio State University', 'p', [['Tuition/Fees', 10660], ['Housing & Food', 10640], ['Books & Supplies', 1060], ['Travel Allowance', 740], ['Personal Expenses', 1680]], 24780, [['Honors Award', 17860, 0], ['Merit Scholarship', 17660, 0], ['Federal Work Study Program', 2160, 1], ['Federal Direct Stafford Loan - Subsidized', 3500, 2], ['Federal Direct Unsubsidized Loan', 2000, 2]], 43180, ['Estimated credit balance (refund to you)', -18400]],
  ['The University of Texas at Austin', 'p', [], 0, [['University Grant', 8440, 0], ['Honors Award', 4220, 0], ['Federal SEOG', 18640, 0], ['Federal Work-Study', 3540, 1], ['Parent PLUS Loan', 6120, 2]], 40960, 0],
  ['Michigan State University', 'px', [['Tuition & Fees', 54360], ['On-Campus Housing & Dining', 12900], ['Books, Course Materials, Supplies', 920], ['Travel Allowance', 620], ['Personal Expenses', 1560]], 70360, [['Merit Scholarship', 15160, 0], ['Honors Award', 9720, 0], ['Federal PLUS (Parent)', 10260, 2], ['Private Education Loan', 3300, 2]], 0, ['Estimated balance due', 31920]],
  ['Rutgers University', 'p', [['Tuition & Fees', 47600], ['Housing & Food', 10700], ['Books & Supplies', 820], ['Travel Allowance', 400], ['Personal Expenses', 1900]], 61420, [['Federal Pell Grant', 3780, 0], ['Merit Scholarship', 19080, 0], ['Cal Grant A', 10540, 0], ['Federal Work Study Program', 3300, 1], ['Alternative Loan (estimated)', 5380, 2]], 43080, ['Estimated balance due', 19340]],
  ['University of California, Davis', 'p', [['Tuition & Fees', 11700]], 11700, [['Institutional Need-Based Grant', 11780, 0], ['Dean’s Scholarship', 18120, 0], ['Federal Pell Grant', 18200, 0], ['Federal Direct Stafford Loan - Subsidized', 3500, 2], ['Federal Direct Unsubsidized Loan', 2000, 2]], 53600, ['Estimated credit balance (refund to you)', -41900]],
  ['Purdue University', 'px', [], 0, [['Institutional Need-Based Grant', 11740, 0], ['Presidential Scholarship', 3920, 0], ['FWS (estimated earnings)', 2340, 1], ['Parent PLUS Award', 6940, 2], ['Private Education Loan', 8180, 2]], 33120, 0],
  ['Georgia State University', 's', [], 0, [['Cal Grant A', 4980, 0], ['Honors Award', 5180, 0], ['Federal SEOG', 6480, 0], ['Federal Direct Subsidized Loan', 3500, 2], ['Direct Unsubsidized Award', 2000, 2], ['Federal PLUS (Parent)', 8140, 2]], 30280, 0],
  ['Temple University', 's', [['Tuition and Required Fees', 49480]], 49480, [['Federal Pell Grant', 19140, 0], ['Achievement Scholarship', 13860, 0], ['State Need Grant', 4120, 0], ['Federal Work-Study', 2200, 1], ['Federal Direct Stafford Loan - Subsidized', 3500, 2], ['Direct Unsubsidized Award', 2000, 2], ['Parent PLUS Loan', 5160, 2], ['Private Education Loan', 2860, 2]], 0, ['Estimated credit balance (refund to you)', -3360]],
  ['University of Massachusetts Amherst', 'sx', [['Tuition & Fees', 45800]], 45800, [['University Grant', 1460, 0], ['Achievement Scholarship', 14320, 0], ['Institutional Need-Based Grant', 19400, 0], ['Federal Direct Subsidized Loan', 3500, 2], ['Federal Direct Stafford Loan - Unsubsidized', 2000, 2], ['Parent PLUS Award', 6100, 2]], 46780, ['Estimated credit balance (refund to you)', -980]],
  ['University of Florida', 's', [['Tuition & Fees', 38400]], 38400, [['University Grant', 14960, 0]], 14960, 0],
  ['University of Washington', 's', [['Tuition/Fees', 39960], ['On-Campus Housing & Dining', 15060], ['Books & Supplies', 900], ['Transportation', 1480], ['Personal/Miscellaneous', 2520]], 0, [['Cal Grant A', 20360, 0], ['Honors Award', 19740, 0]], 40100, ['Your remaining cost', 19820]],
  ['Penn State University', 'sx', [['Tuition & Fees', 45760], ['On-Campus Housing & Dining', 10120], ['Books, Course Materials, Supplies', 760], ['Transportation', 400], ['Personal Expenses', 1040]], 58080, [['Presidential Scholarship', 1180, 0], ['Dean’s Scholarship', 13720, 0], ['Direct Subsidized Award', 3500, 2], ['Federal Direct Stafford Loan - Unsubsidized', 2000, 2]], 20400, ['Estimated balance due', 37680]],
];

const INK = '#23272c', PALE = '#6d757c', PEN = '#d0231c';
const COATS = ['#7d1d2b', '#1f3f73', '#1e5a45', '#5a3b7a', '#a24a16', '#25506b', '#6b1f3d', '#2f4a1f']; // letterhead colours
const serif = (s, w = 400) => `${w} ${s}px Georgia, "Times New Roman", serif`, wide = (s) => `800 ${s}px "Archivo", Arial, sans-serif`;
const usd = (n) => `$${Math.abs(n).toLocaleString('en-US')}`;

export function letter(c, i, k = 1) {
  const [school, form, costs, costSum, aid, aidSum, end] = TESTS[i], coat = COATS[(i * 5) % COATS.length];
  c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, LW, LH); c.textBaseline = 'alphabetic'; reseed(91 + i * 37);
  if (form.includes('x')) photo(); else page();

  function text(s, x, y, font, color = INK, al = 'left', max) { c.font = font; c.fillStyle = color; c.textAlign = al; c.fillText(s, x, y, max); }

  function photo() { // a glossy print of a letter somebody shot on a table
    let g = c.createLinearGradient(0, 0, LW, LH); g.addColorStop(0, '#fdfdfb'); g.addColorStop(1, '#e9e8e3'); c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    c.save(); c.beginPath(); c.rect(17, 17, LW - 34, LH - 34); c.clip();
    const top = ['#4b3527', '#39424a', '#5a4a3c', '#2f3a35'][(i >> 1) % 4]; c.fillStyle = top; c.fillRect(0, 0, LW, LH);
    for (let j = 0; j < 70; j++) { c.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,220' : '0,0,0'},${rnd(0.015, 0.06)})`; c.fillRect(0, rnd(0, LH), LW, rnd(1, 9)); }
    c.translate(LW / 2 + rnd(-6, 6), LH / 2 + rnd(-4, 10)); c.rotate((i % 2 ? 1 : -1) * rnd(0.045, 0.085)); c.scale(0.83, 0.83); c.translate(-LW / 2, -LH / 2);
    c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 26 * k; c.shadowOffsetX = 9 * k; c.shadowOffsetY = 14 * k; c.fillStyle = '#fff'; c.fillRect(0, 0, LW, LH); c.shadowColor = 'transparent';
    page(); c.restore();
    c.save(); c.beginPath(); c.rect(17, 17, LW - 34, LH - 34); c.clip(); // lamp falloff and a thumb-wide glare
    g = c.createRadialGradient(LW * 0.36, LH * 0.3, 60, LW * 0.42, LH * 0.42, 440); g.addColorStop(0, 'rgba(255,236,196,.12)'); g.addColorStop(0.5, 'rgba(60,46,30,.12)'); g.addColorStop(1, 'rgba(14,10,6,.62)'); c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    g = c.createLinearGradient(LW * 0.35, 0, LW, LH * 0.5); g.addColorStop(0.42, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.24)'); g.addColorStop(0.505, 'rgba(255,255,255,.09)'); g.addColorStop(0.72, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    c.restore();
  }

  function page() {
    const g = c.createLinearGradient(0, 0, LW, LH); g.addColorStop(0, '#fefdf9'); g.addColorStop(1, '#f3f0e8'); c.fillStyle = g; c.fillRect(0, 0, LW, LH);
    // letterhead: a band, a crest or a centred name
    const kind = i % 3, short = school.replace('The University of ', '').replace('University of ', '').replace(' University', ''), first = short[0], M = 28; let y;
    const fit = (s, x, at, size, color, al, room = LW - 2 * M) => { let z = size; do { c.font = serif(z, 700); z -= 1; } while (c.measureText(s).width > room && z > 12); text(s, x, at, serif(z + 1, 700), color, al); };
    const crest = (x, at, r) => { c.fillStyle = coat; c.beginPath(); c.moveTo(x - r, at - r); c.lineTo(x + r, at - r); c.lineTo(x + r, at + r * 0.2); c.quadraticCurveTo(x + r * 0.8, at + r, x, at + r * 1.3); c.quadraticCurveTo(x - r * 0.8, at + r, x - r, at + r * 0.2); c.fill(); text(first, x, at + r * 0.52, serif(r * 1.6, 700), '#fff', 'center'); };
    if (kind === 0) { c.fillStyle = coat; c.fillRect(0, 0, LW, 74); fit(school, M, 40, 27, '#fff'); text('Office of Financial Aid', M, 61, serif(14), 'rgba(255,255,255,.8)'); y = 74; }
    else if (kind === 1) { crest(M + 21, 47, 21); fit(school, M + 58, 48, 25, INK, 'left', LW - 2 * M - 58); text('Office of Financial Aid', M + 58, 69, serif(14), PALE); c.fillStyle = coat; c.fillRect(M, 87, LW - 2 * M, 3); y = 90; }
    else { fit(school, LW / 2, 52, 27, coat, 'center'); text('Financial Aid Offer 2027-2028', LW / 2, 74, serif(14), PALE, 'center'); c.fillStyle = INK; c.fillRect(M, 88, LW - 2 * M, 1.5); c.fillRect(M, 91.5, LW - 2 * M, 1.5); y = 93; }

    text('Fictional sample letter', LW / 2, LH - 12, serif(11), '#9aa1a6', 'center');
    c.save(); c.translate(LW / 2, LH * 0.58); c.rotate(-0.62); text('SAMPLE', 0, 34, wide(94), 'rgba(208,35,28,.1)', 'center'); c.restore();

    const marker = (x, at, w, h) => { c.fillStyle = 'rgba(255,214,48,.62)'; c.beginPath(); c.moveTo(x - 5, at - h * 0.74 + rnd(-1, 2)); c.lineTo(x + w + 6, at - h * 0.8 + rnd(-2, 1)); c.lineTo(x + w + 3, at + h * 0.26 + rnd(-1, 2)); c.lineTo(x - 3, at + h * 0.3); c.fill(); };
    const circled = (x, at, w, h) => { c.strokeStyle = PEN; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); for (let a = -2.4; a < 4.5; a += 0.12) { const r = 1 + 0.06 * Math.sin(a * 1.7) + (a > 3.6 ? 0.07 * (a - 3.6) : 0); c.lineTo(x + w / 2 + Math.cos(a) * w * 0.56 * r, at - h * 0.3 + Math.sin(a) * h * 0.86 * r); } c.stroke(); };
    const finish = (at, size) => { // bottom line, circled by a reader's pen, then a signature if there is room
      if (end) { const s = `${end[1] < 0 ? '-' : ''}${usd(end[1])}`; text(end[0].replace(' (refund to you)', ''), M, at, serif(size, 700)); c.font = serif(size * 1.15, 700); const w = c.measureText(s).width; text(s, LW - M, at, serif(size * 1.15, 700), INK, 'right'); circled(LW - M - w, at, w, size * 1.7); at += size * 1.5; }
      if (LH - at > 96) { const b = Math.min(at + 62, LH - 54); c.strokeStyle = '#274a8f'; c.lineWidth = 2; c.beginPath(); c.moveTo(M, b - 14); for (let j = 1; j < 9; j++) c.quadraticCurveTo(M + j * 15 - 11, b - 14 - rnd(6, 30), M + j * 15, b - 14 + rnd(-6, 7)); c.stroke(); c.fillStyle = '#b9bec2'; c.fillRect(M, b, 142, 1.2); text('Director of Financial Aid', M, b + 17, serif(12.5), PALE); }
    };

    const base = form[0];
    if (base === 'p') { // plain paragraphs, the hardest kind to read
      const size = 16.5, gap = 24, list = (a) => a.map(([n, v, t]) => [`${n} of ${usd(v)},`, t]);
      const flow = (words, at) => { let x = M; c.font = serif(size); for (const [w, mark] of words) { const l = c.measureText(`${w} `).width; if (x + l - 5 > LW - M) { x = M; at += gap; } if (mark === 2) marker(x, at, l - 7, size + 2); text(w, x, at, serif(size)); x += l; } return at + gap; };
      const say = (s) => s.split(' ').map((w) => [w]), parts = (a) => list(a).flatMap(([s, t]) => s.split(' ').map((w) => [w, t]));
      y = flow(say('Dear Jordan, congratulations on your admission. Here is your aid offer.'), y + 36) + 6;
      if (costs.length) y = flow([...say('For the year, your costs are'), ...parts(costs), ...(costSum ? say(`for a total of ${usd(costSum)}.`) : [])], y) + 6;
      y = flow([...say('We are pleased to offer you'), ...parts(aid), ...(aidSum ? say(`for a total of ${usd(aidSum)}.`) : [])], y) + 10; finish(y, 17);
      return;
    }
    const heads = (costs.length ? 1 : 0) + 1, lines = costs.length + (costSum ? 1 : 0) + aid.length + (aidSum ? 1 : 0) + heads * 1.35 + (end ? 2 : 0), gap = Math.max(19, Math.min(30, (LH - y - 40) / (lines + 1.2))), size = Math.min(17, gap * 0.66);
    y += gap * 1.25;
    const table = (title, rows, sum) => {
      text(title, M, y, serif(size * 1.08, 700), coat); if (base === 's') { text('Fall', LW - M - 78, y, serif(size * 0.9), PALE, 'right'); text('Spring', LW - M, y, serif(size * 0.9), PALE, 'right'); }
      c.fillStyle = coat; c.fillRect(M, y + gap * 0.32, LW - 2 * M, 1.6); y += gap * 1.2;
      for (const [n, v, t] of rows) {
        if (t === 2) marker(M, y, LW - 2 * M, size + 4); text(n, M, y, serif(size), INK, 'left', base === 's' ? 196 : 262);
        if (base === 's') { text(usd(v / 2), LW - M - 78, y, serif(size), INK, 'right'); text(usd(v / 2), LW - M, y, serif(size), INK, 'right'); } else text(usd(v), LW - M, y, serif(size), INK, 'right');
        c.fillStyle = 'rgba(35,39,44,.16)'; c.fillRect(M, y + gap * 0.32, LW - 2 * M, 1); y += gap;
      }
      if (sum) { text('Total', M, y, serif(size, 700)); text(usd(sum), LW - M, y, serif(size, 700), INK, 'right'); y += gap; }
      y += gap * 0.35;
    };
    if (costs.length) table(base === 's' ? 'Costs by term' : 'Cost of attendance', costs, costSum);
    table('Your financial aid', aid, aidSum); finish(y + gap * 0.5, Math.min(19, size * 1.12));
  }
}
