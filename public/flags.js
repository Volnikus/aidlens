// Red flags: what a financial aid letter hides or makes confusing.
// Pure functions with no page access, so `node --test "tests/*.test.mjs"` can check them.

const GIFT = ['grant', 'scholarship'];
const LOANS = ['subsidized_loan', 'unsubsidized_loan', 'parent_plus_loan', 'private_loan'];
const TOLERANCE = 100; // dollars; rounding on a letter shouldn't raise a flag

export const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const sum = (items) => items.reduce((total, x) => total + x.amount, 0);
const names = (items) => items.map((x) => `"${x.label || 'an unnamed line'}"`).join(', ');

// What the letter says a year costs. The summary, the flags and the plan notes all use this.
// Some letters print only a total cost; that still counts as stating the cost.
export function letterCost(letter) {
  const lines = sum(letter.costs);
  return {
    total: lines || letter.cost_total_stated || 0,
    itemized: lines > 0,
    hasLiving: letter.costs.some((c) => c.kind === 'housing_food' && c.amount > 0),
  };
}

// The letter's bottom line next to the honest price (GAO: cost minus grants and scholarships only).
// `explained` is true when the letter's own loans and work-study account for the whole gap.
export function bottomLineGap(letter) {
  const bottom = letter.bottom_line;
  const cost = letterCost(letter).total;
  if (!bottom || !cost) return null;
  const aid = letter.aid.filter((a) => a.amount > 0);
  const real = cost - sum(aid.filter((a) => GIFT.includes(a.kind)));
  const gap = real - bottom.amount;
  const loans = Math.min(sum(aid.filter((a) => LOANS.includes(a.kind))), Math.max(0, gap));
  const work = Math.min(sum(aid.filter((a) => a.kind === 'work_study')), Math.max(0, gap - loans));
  return { real, bottom: bottom.amount, label: bottom.label, gap, loans, work, explained: gap > TOLERANCE && gap - loans - work <= TOLERANCE };
}

export function letterFlags(letter) {
  const flags = [];
  // each flag carries a question the student can send to the financial aid office
  const add = (id, level, title, detail, question) => flags.push({ id, level, title, detail, question });
  // $0 rows are blanks the student added or aid they turned down
  const aid = letter.aid.filter((a) => a.amount > 0);
  const gifts = aid.filter((a) => GIFT.includes(a.kind));
  const ofKind = (kind) => sum(aid.filter((a) => a.kind === kind));
  const costLines = sum(letter.costs);
  const { total: cost, itemized, hasLiving } = letterCost(letter);
  if (!cost && !aid.length) return flags; // nothing entered yet

  // Parent PLUS has its own card below
  const awardLoans = aid.filter((a) => LOANS.includes(a.kind) && a.kind !== 'parent_plus_loan' && !/loan/i.test(a.label));
  if (awardLoans.length) {
    const many = awardLoans.length > 1;
    add('loan_called_award', 'danger', 'Loans are called awards',
      `${names(awardLoans)} ${many ? 'are loans' : 'is a loan'}. You must pay ${many ? 'them' : 'it'} back, even though the letter doesn't say "loan".`,
      `Which items in my offer, like ${names(awardLoans)}, are loans I have to repay, and at what interest rate?`);
  }

  const plus = ofKind('parent_plus_loan');
  if (plus) {
    add('parent_loan_as_aid', 'danger', "Your parents' loan is listed as aid",
      `The letter counts a ${money(plus)} Parent PLUS loan as aid. Your parents would borrow it in their own name, at a higher interest rate than student loans, and must repay it.`,
      `Is the ${money(plus)} Parent PLUS loan optional? What does my offer look like without it?`);
  }

  const privateLoans = ofKind('private_loan');
  if (privateLoans) {
    add('private_loan', 'danger', 'A private loan is suggested',
      `Private loans (${money(privateLoans)} here) usually cost more than federal loans and have fewer protections if you lose your job. Use federal loans first.`,
      `Can the ${money(privateLoans)} private loan be replaced with federal loans or more grant aid?`);
  }

  if (!cost) {
    add('no_cost', 'danger', "The letter doesn't say what college costs",
      "Without the full cost, you can't tell how much you'd still owe. Ask the college for its cost of attendance. Step 3 estimates it for you.",
      'What is your full cost of attendance for one year, including housing, food, books and transportation?');
  } else if (itemized && !hasLiving) {
    add('missing_living_costs', 'warning', "Housing and food aren't in the cost",
      'The cost on the letter leaves out where you live and what you eat, often the biggest part of the bill. Step 3 adds an estimate.',
      'What will housing, food, books and transportation cost me per year, and which of them are on my bill?');
  }

  const g = bottomLineGap(letter);
  if (g?.explained) {
    const real = Math.max(0, g.real);
    const question = `Does "${g.label}" subtract loans or work-study? What do I owe after grants and scholarships only?`;
    if (g.bottom < 0) {
      add('bottom_line_counts_loans', 'danger', 'The "refund" is borrowed money',
        `The letter promises ${money(-g.bottom)} back, but after grants and scholarships the costs on this letter still come to ${money(real)}. The refund comes from loans you must repay.`,
        question);
    } else {
      add('bottom_line_counts_loans', 'danger', 'The bottom line treats loans as discounts',
        `The letter says "${g.label}": ${money(g.bottom)}. After grants and scholarships, this year really costs ${money(g.real)}. The other ${money(g.gap)} is loans and work-study.`,
        question);
    }
  } else if (g && g.gap > TOLERANCE) {
    const covered = g.loans + g.work;
    const part = covered ? `${money(covered)} of the ${money(g.gap)} difference is loans and work-study. ` : '';
    add('bottom_line_leaves_out_costs', 'warning', 'The bottom line leaves out part of the cost',
      `The letter says "${g.label}": ${money(g.bottom)}. After grants and scholarships, the costs on this letter come to ${money(Math.max(0, g.real))}. ${part}Ask the college what the other ${money(g.gap - covered)} is for: the bottom line may only show what you pay the college directly, not housing or other costs.`,
      `What does "${g.label}" include? What else will I need to pay for during the year?`);
  }

  const oneYear = gifts.filter((a) => a.renewable === false);
  if (oneYear.length) {
    add('one_year_aid', 'warning', 'Some free money is for one year only',
      `${names(oneYear)} won't come back after the first year. Over the next three years, that's ${money(sum(oneYear) * 3)} you'd have to cover another way.`,
      `Can ${names(oneYear)} be renewed after the first year? If not, what aid replaces it?`);
  }

  const unclear = gifts.filter((a) => a.renewable === null);
  if (unclear.length) {
    add('renewal_unclear', 'warning', "The letter doesn't say if aid repeats",
      `Ask the college whether ${names(unclear)} renew each year and what you need to keep them, like a minimum GPA.`,
      `Do ${names(unclear)} renew every year? What do I need to do to keep them, like a minimum GPA?`);
  }

  const workStudy = ofKind('work_study');
  if (workStudy) {
    add('work_study', 'warning', "Work-study isn't money off your bill",
      `The ${money(workStudy)} in work-study is pay from a campus job you'd have to find and work during the year. It doesn't lower what you owe the college upfront.`,
      `How do I find a work-study job, how many hours a week would it be, and what happens if I don't get one?`);
  }

  for (const [what, stated, lines] of [['aid', letter.aid_total_stated, sum(aid)], ['cost', letter.cost_total_stated, costLines]]) {
    // a total with no lines under it is the only number we have, not a mismatch
    if (stated != null && lines && Math.abs(stated - lines) > TOLERANCE) {
      add(`${what}_total_off`, 'warning', "The totals don't add up",
        `The letter's total ${what} is ${money(stated)}, but its lines add up to ${money(lines)}. Check the numbers in step 2 against your letter.`,
        `My offer's total ${what} is ${money(stated)}, but its lines add up to ${money(lines)}. Which number is right?`);
    }
  }

  // red flags first, the order within each level stays as above
  return flags.sort((a, b) => (a.level === b.level ? 0 : a.level === 'danger' ? -1 : 1));
}

// "Renews" can mean "renews if". Kept apart from letterFlags: the condition comes from the printed line,
// which only a letter read by the AI has.
export function keepingAid(letter) {
  const tied = letter.aid.filter((a) => GIFT.includes(a.kind) && a.amount > 0 && a.renewable && a.condition);
  if (!tied.length) return [];
  const rules = [...new Set(tied.map((a) => a.condition))]; // several awards often share one
  const says = rules.map((rule) => `for ${names(tied.filter((a) => a.condition === rule))}: "${rule}"`).join(' and ');
  return [{
    id: 'aid_condition',
    level: 'warning',
    title: 'You can lose some of the free money',
    detail: `The letter has ${rules.length > 1 ? 'rules' : 'a rule'} ${says}. Miss ${rules.length > 1 ? 'them' : 'it'} and you could lose ${money(sum(tied))} a year.`,
    question: `What exactly do I need to keep ${names(tied)} every year, like grades and credits? If I miss it one year, can I get it back?`,
  }];
}
