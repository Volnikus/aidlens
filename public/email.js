// The email a student can send to the financial aid office: their numbers, then a question for every catch.
// Pure functions with no page access, like flags.js.
import { letterCost, money } from '/flags.js';

export const emailSubject = (letter) => `Questions about my ${letter.academic_year ? `${letter.academic_year} ` : ''}financial aid offer`;

// what the student understood, so the office can correct it
function reading(letter) {
  const { total, itemized, hasLiving } = letterCost(letter);
  if (itemized && !hasLiving) return [`The letter lists ${money(total)} in costs, but I don't see housing or food there, so I can't tell what a year would really cost me.`];
  const free = letter.aid.filter((a) => a.kind === 'grant' || a.kind === 'scholarship').reduce((t, a) => t + a.amount, 0);
  if (total <= free) return [];
  const gifts = free ? `${money(free)} of my aid is grants and scholarships` : 'none of my aid is grants or scholarships';
  return [`The way I read it, one year costs ${money(total)} and ${gifts}. That leaves ${money(total - free)} for my family and me to pay, earn or borrow. Please tell me if I have that wrong.`];
}

export function emailText(letter, questions) {
  return [
    'Hello,',
    `I'm comparing my financial aid offers and have ${questions.length === 1 ? 'a question' : 'some questions'} about ${letter.college_name ? `the one from ${letter.college_name}` : 'yours'}.`,
    ...reading(letter),
    questions.map((q, i) => (questions.length > 1 ? `${i + 1}. ${q}` : q)).join('\n'),
    'Thank you,\n[Your name]\n[Your student ID]',
  ].join('\n\n');
}

// mail programs expect \r\n between lines
export const emailLink = (letter, questions) =>
  `mailto:?subject=${encodeURIComponent(emailSubject(letter))}&body=${encodeURIComponent(emailText(letter, questions).replaceAll('\n', '\r\n'))}`;
