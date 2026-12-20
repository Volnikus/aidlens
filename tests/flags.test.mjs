// Run with: node --test "tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bottomLineGap, letterCost, letterFlags, money } from '../public/flags.js';

const sample = (n) => JSON.parse(readFileSync(new URL(`../public/samples/letter-${n}.json`, import.meta.url), 'utf8'));
const ids = (letter) => letterFlags(letter).map((f) => f.id).sort();

test('each sample letter raises exactly its traps', () => {
  assert.deepEqual(ids(sample(1)), ['bottom_line_counts_loans', 'loan_called_award', 'parent_loan_as_aid', 'work_study']);
  assert.deepEqual(ids(sample(2)), ['no_cost', 'one_year_aid', 'work_study']);
  assert.deepEqual(ids(sample(3)), ['bottom_line_counts_loans', 'missing_living_costs', 'renewal_unclear']);
});

test('the bottom line flag shows the real cost', () => {
  const umn = letterFlags(sample(1)).find((f) => f.id === 'bottom_line_counts_loans');
  assert.match(umn.detail, /\$9,900/);
  assert.match(umn.detail, /\$23,900/);
  assert.match(umn.detail, /\$14,000 is loans and work-study/);
  const asu = letterFlags(sample(3)).find((f) => f.id === 'bottom_line_counts_loans');
  assert.match(asu.title, /refund/i);
  assert.match(asu.detail, /\$5,100 back/);
});

test('an honest bottom line is not flagged, even with rounding', () => {
  const letter = sample(1);
  letter.bottom_line = { label: 'You owe', amount: 23_900 };
  assert.ok(!ids(letter).includes('bottom_line_counts_loans'));
  letter.bottom_line.amount = 23_800; // within $100
  assert.ok(!ids(letter).includes('bottom_line_counts_loans'));
  letter.bottom_line.amount = 23_799;
  assert.ok(ids(letter).includes('bottom_line_counts_loans'));
});

test('a bottom line below the real cost is not blamed on loans the letter does not have', () => {
  const letter = {
    costs: [
      { label: 'Tuition', amount: 20_000, kind: 'tuition_fees' },
      { label: 'Housing', amount: 10_000, kind: 'housing_food' },
    ],
    aid: [{ label: 'Grant', amount: 5000, kind: 'grant', renewable: true }],
    bottom_line: { label: 'Tuition bill', amount: 15_000 },
    cost_total_stated: null,
    aid_total_stated: null,
  };
  assert.ok(!ids(letter).includes('bottom_line_counts_loans'));
  const flag = letterFlags(letter).find((f) => f.id === 'bottom_line_leaves_out_costs');
  assert.doesNotMatch(flag.detail, /is loans and work-study/);
  assert.match(flag.detail, /other \$10,000 is for/);

  letter.aid.push({ label: 'Direct Loan', amount: 4000, kind: 'unsubsidized_loan', renewable: null });
  const partly = letterFlags(letter).find((f) => f.id === 'bottom_line_leaves_out_costs');
  assert.match(partly.detail, /\$4,000 of the \$10,000 difference is loans and work-study/);
  assert.match(partly.detail, /other \$6,000 is for/);
});

test('the letter cost is its lines, or its printed total when it has none', () => {
  assert.deepEqual(letterCost(sample(1)), { total: 33_950, itemized: true, hasLiving: true });
  assert.deepEqual(letterCost(sample(3)), { total: 13_200, itemized: true, hasLiving: false });
  const totalOnly = { ...sample(2), cost_total_stated: 70_000 };
  assert.deepEqual(letterCost(totalOnly), { total: 70_000, itemized: false, hasLiving: false });
  assert.deepEqual(letterCost(sample(2)), { total: 0, itemized: false, hasLiving: false });
});

test('every flag comes with a question for the financial aid office', () => {
  for (const n of [1, 2, 3]) {
    for (const f of letterFlags(sample(n))) assert.match(f.question, /\?$/, `${f.id} on letter ${n}`);
  }
  const plus = letterFlags(sample(1)).find((f) => f.id === 'parent_loan_as_aid');
  assert.match(plus.question, /\$6,000 Parent PLUS loan optional/);
});

test('the bottom line gap splits into the letter price, loans and work-study', () => {
  assert.deepEqual(bottomLineGap(sample(1)), {
    real: 23_900, bottom: 9900, label: 'Your remaining cost', gap: 14_000, loans: 11_500, work: 2500, explained: true,
  });
  const refund = bottomLineGap(sample(3));
  assert.equal(refund.explained, true);
  assert.equal(refund.loans, 5500);
  assert.equal(bottomLineGap(sample(2)), null); // no cost, no bottom line
});

test('one-year aid shows what years 2 to 4 lose', () => {
  const flag = letterFlags(sample(2)).find((f) => f.id === 'one_year_aid');
  assert.match(flag.detail, /"Presidential Scholarship"/);
  assert.match(flag.detail, /\$30,000/);
});

test('totals that do not add up are flagged', () => {
  const letter = sample(2);
  letter.aid_total_stated = 40_000;
  assert.ok(ids(letter).includes('aid_total_off'));
});

test('a private loan is flagged and red flags come first', () => {
  const letter = sample(3);
  letter.aid.push({ label: 'Alternative Loan', amount: 4000, kind: 'private_loan', renewable: null });
  const flags = letterFlags(letter);
  assert.ok(flags.some((f) => f.id === 'private_loan'));
  const firstWarning = flags.findIndex((f) => f.level === 'warning');
  assert.ok(flags.slice(firstWarning).every((f) => f.level === 'warning'));
});

test('a blank hand-entered letter raises nothing, and $0 rows are ignored', () => {
  const blank = {
    college_name: '',
    costs: [{ label: 'Tuition & fees', amount: 0, kind: 'tuition_fees' }],
    aid: [{ label: '', amount: 0, kind: 'grant', renewable: null }],
    bottom_line: null,
  };
  assert.deepEqual(ids(blank), []);
  const letter = sample(2);
  letter.aid.push({ label: 'Parent PLUS', amount: 0, kind: 'parent_plus_loan', renewable: null }); // declined
  letter.aid.push({ label: '', amount: 0, kind: 'grant', renewable: null }); // "+ Add aid"
  assert.deepEqual(ids(letter), ['no_cost', 'one_year_aid', 'work_study']);
});

test('a letter with only a total cost still states its cost', () => {
  const letter = sample(2);
  letter.cost_total_stated = 70_000;
  const got = ids(letter);
  assert.ok(!got.includes('no_cost'));
  assert.ok(!got.includes('cost_total_off'));
  assert.ok(!got.includes('missing_living_costs'));
});

test('Parent PLUS gets one card, not two', () => {
  const awards = letterFlags(sample(1)).find((f) => f.id === 'loan_called_award');
  assert.ok(!awards.detail.includes('Parent PLUS'));
});

test('no flag shows a negative cost when grants exceed the listed costs', () => {
  const tooBig = sample(3);
  tooBig.aid[0].amount = 9000; // grants now exceed the listed cost
  tooBig.bottom_line.amount = -9000; // bigger refund than the $5,500 loan explains
  for (const f of letterFlags(tooBig)) assert.doesNotMatch(f.detail, /come to -\$/);
  assert.ok(ids(tooBig).includes('bottom_line_leaves_out_costs'));

  const fromLoan = sample(3);
  fromLoan.aid[0].amount = 9000;
  fromLoan.bottom_line.amount = -7300; // exactly the loan on top of the grant surplus
  const refund = letterFlags(fromLoan).find((f) => f.id === 'bottom_line_counts_loans');
  assert.match(refund.detail, /still come to \$0\./);
});

test('money shows negative amounts with the sign first', () => {
  assert.equal(money(-500), '-$500');
  assert.equal(money(1234.5), '$1,235');
});
