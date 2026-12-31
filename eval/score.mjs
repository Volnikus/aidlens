// Reads every test letter through the live AidLens API and compares it with its known answer.
// Run: node eval/score.mjs [site]   → prints the results and writes eval/RESULTS.md
// Costs about $0.05 of AI credit; pauses between letters because the site allows 10 API calls a minute per IP.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { letterFlags } from '../public/flags.js';

const SITE = process.argv[2] ?? 'https://aidlens-three.vercel.app';
const DIR = new URL('./cases/', import.meta.url);
const PAUSE_MS = 7000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const png = (file) => `data:image/png;base64,${readFileSync(new URL(file, DIR)).toString('base64')}`;
// grant vs scholarship changes no number in AidLens, so they count as the same type
const family = (kind) => (kind === 'grant' || kind === 'scholarship' ? 'gift' : kind);
const pct = (right, total) => (total ? `${Math.round((100 * right) / total)}%` : '—');

const ids = readdirSync(DIR).filter((f) => f.endsWith('.expected.json')).map((f) => f.replace('.expected.json', '')).sort();
const t = { lines: 0, found: 0, typed: 0, gifts: 0, renew: 0, invented: 0, totals: 0, totalsOk: 0, bottoms: 0, bottomsOk: 0, perfect: 0, flagsOk: 0, letters: 0, twice: 0, asks: 0, asked: 0, silent: 0 };
const rows = [];

for (const id of ids) {
  const want = JSON.parse(readFileSync(new URL(`${id}.expected.json`, DIR), 'utf8'));
  const pages = [`${id}.png`, `${id}-p2.png`].filter((f) => existsSync(new URL(f, DIR))).map(png);
  const res = await fetch(`${SITE}/api/extract`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pages }),
  });
  const got = await res.json().catch(() => ({}));
  t.letters++;
  const { layout, photo } = want._case;
  const kind = `${layout}${pages.length > 1 ? ', 2 pages' : ''}${photo ? ', photo' : ''}`;
  if (!res.ok) {
    rows.push(`| ${id} | ${kind} | error ${res.status}: ${got.error ?? ''} |`);
    console.log(id, 'error', res.status, got.error);
    await sleep(PAUSE_MS);
    continue;
  }

  const misses = [];
  const compare = (section) => {
    for (const w of want[section]) {
      t.lines++;
      const g = got[section].find((x) => x.amount === w.amount);
      if (!g) {
        misses.push(`missing ${w.amount}`);
        continue;
      }
      t.found++;
      if (family(g.kind) === family(w.kind)) t.typed++;
      else misses.push(`${w.label}: ${g.kind}`);
      if (section === 'aid' && family(w.kind) === 'gift') {
        t.gifts++;
        if (g.renewable === w.renewable) t.renew++;
        else misses.push(`${w.label} renews: ${g.renewable}`);
      }
    }
    const extra = got[section].filter((g) => !want[section].some((w) => w.amount === g.amount));
    t.invented += extra.length;
    misses.push(...extra.map((g) => `extra ${g.amount}`));
  };
  compare('costs');
  compare('aid');
  for (const field of ['cost_total_stated', 'aid_total_stated']) {
    if (want[field] == null && got[field] == null) continue;
    t.totals++;
    if (want[field] === got[field]) t.totalsOk++;
    else misses.push(`${field} ${got[field]}`);
  }
  t.bottoms++;
  if ((want.bottom_line?.amount ?? null) === (got.bottom_line?.amount ?? null)) t.bottomsOk++;
  else misses.push(`bottom line ${got.bottom_line?.amount ?? 'none'}`);

  // where the two readings disagree the page asks the student, so a mistake with a question is one they get to see
  const questions = [...got.costs, ...got.aid].filter((x) => x.other).length
    + (got.check?.extra_costs?.length ?? 0) + (got.check?.extra_aid?.length ?? 0) + (got.check && 'bottom_line' in got.check ? 1 : 0);
  if (got.check?.reads === 2) t.twice++;
  t.asks += questions;
  if (questions) t.asked++;

  const flagIds = (letter) => letterFlags(letter).map((f) => f.id).sort().join(',');
  if (flagIds(want) === flagIds(got)) t.flagsOk++;
  else misses.push(`flags: ${flagIds(got)}`);
  if (!misses.length) t.perfect++;
  else if (!questions) t.silent++;
  rows.push(`| ${id} | ${kind} | ${misses.length ? misses.join('; ') : 'all right'} |`);
  console.log(id, misses.length ? misses.join('; ') : 'all right');
  await sleep(PAUSE_MS);
}

const summary = [
  ['Lines found with the right amount', pct(t.found, t.lines), `${t.found} of ${t.lines}`],
  ['Found lines with the right type (gift, work-study, each loan type)', pct(t.typed, t.found), `${t.typed} of ${t.found}`],
  ['Grants and scholarships with the right "renews" answer', pct(t.renew, t.gifts), `${t.renew} of ${t.gifts}`],
  ['Printed totals read right', pct(t.totalsOk, t.totals), `${t.totalsOk} of ${t.totals}`],
  ['Bottom line read right (including "none")', pct(t.bottomsOk, t.bottoms), `${t.bottomsOk} of ${t.bottoms}`],
  ['Letters with exactly the right red flags', pct(t.flagsOk, t.letters), `${t.flagsOk} of ${t.letters}`],
  ['Letters with everything right', pct(t.perfect, t.letters), `${t.perfect} of ${t.letters}`],
  ['Invented lines (not on the letter)', String(t.invented), ''],
  ['Letters where both readings came back', pct(t.twice, t.letters), `${t.twice} of ${t.letters}`],
  ['Letters where the page asks the student to check something', pct(t.asked, t.letters), `${t.asked} of ${t.letters}, ${t.asks} questions`],
  ['Letters with a mistake and no question', String(t.silent), ''],
];
const report = `# How well AidLens reads aid letters

Run on ${new Date().toISOString().slice(0, 10)} against ${SITE}/api/extract (the same path a student uses).

The ${t.letters} test letters are fictional SAMPLE letters made by \`eval/make-cases.mjs\` with a fixed random seed.
They mix tables, plain paragraphs and per-term columns that must be added up, three two-page letters,
and eight letters made to look like phone photos (tilted, blurred, shadowed). The right answers come
from the same spec that draws each letter, not from the AI's output.

| Measure | Result | Count |
|---|---|---|
${summary.map((r) => `| ${r.join(' | ')} |`).join('\n')}

## Each letter

| Letter | Format | Mistakes |
|---|---|---|
${rows.join('\n')}

## Rerun

\`\`\`
node eval/make-cases.mjs     # rewrites the HTML letters and answers
# render each eval/cases/*.html to a PNG of the same name (880x1400), e.g. with a headless browser
node eval/score.mjs          # reads them through the live site and rewrites this file
\`\`\`
`;
writeFileSync(new URL('./RESULTS.md', import.meta.url), report);
console.log(`\n${summary.map((r) => `${r[0]}: ${r[1]} ${r[2]}`).join('\n')}`);
