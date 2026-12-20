// Builds 24 fictional SAMPLE aid letters with known answers, to measure how well AidLens reads letters.
// The answers come from the same spec that draws each letter, never from the AI's output.
// Run: node eval/make-cases.mjs, then render every eval/cases/*.html to PNG (see eval/RESULTS.md).
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('./cases/', import.meta.url);
mkdirSync(OUT, { recursive: true });

let seed = 20261220; // fixed, so the same letters come out every time
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const usd = (n) => `$${n.toLocaleString('en-US')}`;

const COLLEGES = [
  'Ohio State University', 'The University of Texas at Austin', 'Michigan State University', 'Rutgers University',
  'University of California, Davis', 'Purdue University', 'Georgia State University', 'Temple University',
  'University of Massachusetts Amherst', 'University of Florida', 'University of Washington', 'Penn State University',
];
const COSTS = {
  tuition_fees: [['Tuition & Fees', 'Tuition and Required Fees', 'Tuition/Fees'], 9000, 58000],
  housing_food: [['Housing & Food', 'Room and Board', 'On-Campus Housing & Dining'], 9000, 16000],
  books_supplies: [['Books & Supplies', 'Books, Course Materials, Supplies'], 600, 1400],
  transportation: [['Transportation', 'Travel Allowance'], 400, 1800],
  personal: [['Personal Expenses', 'Personal/Miscellaneous'], 1000, 3000],
};
const AID = {
  grant: [['Federal Pell Grant', 'Federal SEOG', 'State Need Grant', 'University Grant', 'Cal Grant A', 'Institutional Need-Based Grant'], 1000, 22000],
  scholarship: [['Presidential Scholarship', 'Merit Scholarship', "Dean's Scholarship", 'Honors Award', 'Achievement Scholarship'], 1000, 20000],
  work_study: [['Federal Work-Study', 'Federal Work Study Program', 'FWS (estimated earnings)'], 1500, 4000],
  subsidized_loan: [['Federal Direct Subsidized Loan', 'Direct Subsidized Award', 'Federal Direct Stafford Loan - Subsidized'], 3500, 3500],
  unsubsidized_loan: [['Federal Direct Unsubsidized Loan', 'Direct Unsubsidized Award', 'Federal Direct Stafford Loan - Unsubsidized'], 2000, 2000],
  parent_plus_loan: [['Parent PLUS Loan', 'Parent PLUS Award', 'Federal PLUS (Parent)'], 4000, 15000],
  private_loan: [['Alternative Loan (estimated)', 'Private Education Loan', 'Recommended Alternative Loan'], 2000, 10000],
};
const RENEWS = { true: ['Yes', 'Renewable for up to 4 years with a 3.0 GPA'], false: ['No', 'First year only'] };

function makeCase(i) {
  const layout = i < 12 ? 'table' : i < 18 ? 'prose' : 'semester';
  const pages = [3, 7, 10].includes(i) ? 2 : 1;
  const photo = i % 3 === 2;
  const used = new Set();
  // even amounts in $20 steps: unique within a letter, and per-term halves stay whole dollars
  const amount = (lo, hi) => {
    for (;;) {
      const a = Math.round((lo + rand() * (hi - lo)) / 20) * 20;
      if (!used.has(a)) return used.add(a), a;
    }
  };
  const line = (pool, kind, extra = {}) => ({ label: pick(pool[kind][0]), amount: amount(pool[kind][1], pool[kind][2]), kind, ...extra });

  const costMode = pick(['full', 'full', 'full', 'tuition', 'tuition+housing', 'none']);
  const costKinds = { full: Object.keys(COSTS), tuition: ['tuition_fees'], 'tuition+housing': ['tuition_fees', 'housing_food'], none: [] }[costMode];
  const costs = costKinds.map((k) => line(COSTS, k));

  const renewMode = pick(['column', 'notes', 'none']);
  const giftKinds = [pick(['grant', 'grant', 'scholarship']), ...(rand() < 0.7 ? ['scholarship'] : []), ...(rand() < 0.4 ? ['grant'] : [])];
  const aid = [];
  for (const k of giftKinds) {
    let item;
    do item = line(AID, k, { renewable: renewMode === 'none' ? null : rand() < 0.7 });
    while (aid.some((a) => a.label === item.label));
    aid.push(item);
  }
  if (rand() < 0.5) aid.push(line(AID, 'work_study', { renewable: null }));
  if (rand() < 0.7) aid.push(line(AID, 'subsidized_loan', { renewable: null }), line(AID, 'unsubsidized_loan', { renewable: null }));
  if (rand() < 0.3) aid.push(line(AID, 'parent_plus_loan', { renewable: null }));
  if (rand() < 0.15) aid.push(line(AID, 'private_loan', { renewable: null }));

  const sum = (items) => items.reduce((t, x) => t + x.amount, 0);
  const cost = sum(costs);
  const gifts = sum(aid.filter((a) => a.kind === 'grant' || a.kind === 'scholarship'));
  const cost_total_stated = costs.length && rand() < 0.7 ? cost : null;
  // two letters print a wrong aid total, like a typo on a real letter
  const aid_total_stated = [5, 15].includes(i) ? sum(aid) + 1000 : rand() < 0.75 ? sum(aid) : null;

  let bottom_line = null;
  if (costs.length) {
    const mode = cost - sum(aid) < 0 ? 'refund' : pick(['honest', 'all', 'all', 'none']);
    if (mode === 'refund') bottom_line = { label: 'Estimated credit balance (refund to you)', amount: cost - sum(aid) };
    if (mode === 'honest') bottom_line = { label: pick(['Estimated net price', 'Your net cost after grants']), amount: cost - gifts };
    if (mode === 'all') bottom_line = { label: pick(['Your remaining cost', 'Amount you owe', 'Estimated balance due']), amount: cost - sum(aid) };
  }

  const letter = {
    college_name: COLLEGES[i % COLLEGES.length],
    academic_year: '2027-2028',
    costs,
    cost_total_stated,
    aid,
    aid_total_stated,
    bottom_line,
    _case: { layout, pages, photo },
  };
  return { letter, renewMode };
}

const CSS = `body { font-family: Georgia, serif; width: 760px; margin: 0; padding: 40px 45px; color: #222; background: #fff; }
.wm { position: fixed; top: 38%; left: 12%; font: bold 140px Arial, sans-serif; color: rgba(200, 0, 0, .12); transform: rotate(-30deg); }
h1 { font-size: 24px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 22px 0 4px; } .sub { color: #555; margin: 0 0 18px; }
table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; } th, td { padding: 6px 8px; border-bottom: 1px solid #ddd; text-align: left; }
.n { text-align: right; } .total td { font-weight: bold; border-top: 2px solid #222; } .big { font-size: 18px; margin-top: 18px; }
.note { font-size: 12px; color: #666; border-top: 1px solid #aaa; padding-top: 8px; margin-top: 26px; }`;
const PHOTO = `html { background: #d6d0c2; } body { background: #fbf8f1; transform: rotate(-1.4deg) translate(10px, 12px);
filter: blur(.6px) contrast(.9) brightness(.97); box-shadow: 0 6px 24px rgba(0, 0, 0, .3); }`;

const page = (title, body, photo) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>${CSS}${photo ? PHOTO : ''}</style></head><body><div class="wm">SAMPLE</div>${body}</body></html>`;
const footer = (college) => `<p class="note">SAMPLE created to test AidLens. Fictional student. Not issued by ${college}. All numbers are made up.</p>`;
const header = (l) => `<h1>${l.college_name}</h1><p class="sub">Office of Financial Aid · 2027–2028 Financial Aid Offer</p>
<p>Student: Jordan Sample &nbsp;·&nbsp; ID: 0000000</p>`;
const bottomText = (b) => (b ? `<p class="big">${b.label}: <strong>${usd(Math.abs(b.amount))}</strong></p>` : '');
const renewCell = (a, mode) => (a.renewable === null ? '' : RENEWS[a.renewable][mode === 'column' ? 0 : 1]);
const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

function tableHtml(l, renewMode) {
  const costs = l.costs.length
    ? `<h2>Estimated Cost of Attendance</h2><table><tr><th>Item</th><th class="n">Annual</th></tr>
${l.costs.map((c) => `<tr><td>${c.label}</td><td class="n">${usd(c.amount)}</td></tr>`).join('')}
${l.cost_total_stated != null ? `<tr class="total"><td>Total Cost of Attendance</td><td class="n">${usd(l.cost_total_stated)}</td></tr>` : ''}</table>`
    : '';
  const extraHead = { column: '<th>Renews each year?</th>', notes: '<th>Notes</th>', none: '' }[renewMode];
  const aid = `<h2>Your Financial Aid</h2><table><tr><th>Award</th>${extraHead}<th class="n">Annual</th></tr>
${l.aid.map((a) => `<tr><td>${a.label}</td>${renewMode === 'none' ? '' : `<td>${renewCell(a, renewMode)}</td>`}<td class="n">${usd(a.amount)}</td></tr>`).join('')}
${l.aid_total_stated != null ? `<tr class="total"><td>Total Financial Aid</td>${renewMode === 'none' ? '' : '<td></td>'}<td class="n">${usd(l.aid_total_stated)}</td></tr>` : ''}</table>`;
  return { costs, aid };
}

function semesterHtml(l, renewMode) {
  const half = (n) => usd(n / 2);
  const costs = l.costs.length
    ? `<h2>Estimated Costs by Term</h2><table><tr><th>Item</th><th class="n">Fall 2027</th><th class="n">Spring 2028</th></tr>
${l.costs.map((c) => `<tr><td>${c.label}</td><td class="n">${half(c.amount)}</td><td class="n">${half(c.amount)}</td></tr>`).join('')}</table>
${l.cost_total_stated != null ? `<p>Total cost for the year: ${usd(l.cost_total_stated)}</p>` : ''}`
    : '';
  const aid = `<h2>Financial Aid by Term</h2><table><tr><th>Award</th><th class="n">Fall 2027</th><th class="n">Spring 2028</th></tr>
${l.aid.map((a) => `<tr><td>${a.label}${a.renewable === null || renewMode === 'none' ? '' : ` (${lowerFirst(RENEWS[a.renewable][1])})`}</td><td class="n">${half(a.amount)}</td><td class="n">${half(a.amount)}</td></tr>`).join('')}</table>
${l.aid_total_stated != null ? `<p>Total aid for the year: ${usd(l.aid_total_stated)}</p>` : ''}`;
  return { costs, aid };
}

function proseHtml(l, renewMode) {
  const list = (items) => items.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const costs = l.costs.length
    ? `<p>For the 2027–2028 academic year, your estimated cost of attendance is ${list(l.costs.map((c) => `${c.label.toLowerCase()} of ${usd(c.amount)}`))}${l.cost_total_stated != null ? `, for a total of ${usd(l.cost_total_stated)}` : ''}.</p>`
    : '';
  const say = (a) => `${a.label} of ${usd(a.amount)}${a.renewable === null || renewMode === 'none' ? '' : ` (${lowerFirst(RENEWS[a.renewable][1])})`}`;
  const aid = `<p>We are pleased to offer you the following aid for the year: ${list(l.aid.map(say))}.${l.aid_total_stated != null ? ` Your total aid is ${usd(l.aid_total_stated)}.` : ''}</p>`;
  return { costs: costs && `<h2>Your Costs</h2>${costs}`, aid: `<h2>Your Aid Package</h2>${aid}` };
}

for (let i = 0; i < 24; i++) {
  const { letter, renewMode } = makeCase(i);
  const id = String(i + 1).padStart(2, '0');
  const { layout, pages, photo } = letter._case;
  const parts = { table: tableHtml, semester: semesterHtml, prose: proseHtml }[layout](letter, renewMode);
  const intro = `${header(letter)}<p>Dear Jordan, congratulations on your admission. Here is your financial aid offer.</p>`;
  const end = `${bottomText(letter.bottom_line)}${footer(letter.college_name)}`;
  if (pages === 2) {
    writeFileSync(new URL(`${id}.html`, OUT), page(`Case ${id} page 1`, `${intro}${parts.costs}<p><em>Continued on the next page.</em></p>${footer(letter.college_name)}`, photo));
    writeFileSync(new URL(`${id}-p2.html`, OUT), page(`Case ${id} page 2`, `<h1>${letter.college_name}</h1><p class="sub">Financial Aid Offer, page 2</p>${parts.aid}${end}`, photo));
  } else {
    writeFileSync(new URL(`${id}.html`, OUT), page(`Case ${id}`, `${intro}${parts.costs}${parts.aid}${end}`, photo));
  }
  writeFileSync(new URL(`${id}.expected.json`, OUT), `${JSON.stringify(letter, null, 2)}\n`);
}
console.log('wrote 24 cases to eval/cases/');
