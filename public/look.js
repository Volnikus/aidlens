// Every letter is read twice. This is what the page asks about the lines the two readings saw differently.
// Pure functions with no page access, like flags.js.

/** The parts of a line that are still open, in the order to ask about them. */
export function openParts(item) {
  const other = item.other ?? {};
  return ['missing', 'amount', 'kind', 'renewable'].filter((part) => part in other);
}

/** The answer is in: that part is no longer open. */
export function settle(item, part) {
  if (!item.other) return;
  delete item.other[part];
  if (!openParts(item).length) delete item.other;
}

/** How many places of the letter still need the student's eyes. */
export function openCount(letter) {
  const check = letter.check ?? {};
  const lines = [...letter.costs, ...letter.aid].reduce((n, item) => n + openParts(item).length, 0);
  return lines + (check.extra_costs?.length ?? 0) + (check.extra_aid?.length ?? 0) + ('bottom_line' in check ? 1 : 0);
}

/** The sentence above the numbers. `before` is how many places were open when the letter came in. */
export function lookText(letter, before) {
  const open = openCount(letter);
  const places = (n) => (n === 1 ? 'one place' : `${n} places`);
  if (open) {
    return open === before
      ? `We read your letter twice and got different answers in ${places(open)}. Tell us what it really says.`
      : `${open === 1 ? 'One place' : `${open} places`} left to check.`;
  }
  if (before) return 'Thanks, that settles it. Check the other amounts against your letter too.';
  if (letter.check?.reads === 2) return 'We read your letter twice and got the same numbers. Still, check each amount against it.';
  return 'Check each amount against your letter. You can edit the costs and aid below.';
}

/** The letter without what only this page needs, for the 4-year plan. */
export function plain({ check, ...letter }) {
  const line = ({ quote, other, ...item }) => item;
  return { ...letter, costs: letter.costs.map(line), aid: letter.aid.map(line) };
}

/** Splits a printed line into [text, isAmount] pieces, so the amount can be marked like with a highlighter. */
export function markAmount(quote, amount) {
  const numbers = [...quote.matchAll(/\$?\s?\d[\d,]*(?:\.\d\d)?/g)].map((m) => ({ at: m.index, text: m[0], value: Math.floor(Number(m[0].replace(/[^\d.]/g, ''))) }));
  const exact = numbers.filter((n) => n.value === amount);
  // per-term letters print the parts, not the sum
  let hits = exact.length ? exact.slice(-1) : [];
  if (!hits.length) {
    for (let from = 0; from < numbers.length && !hits.length; from++) {
      const rest = numbers.slice(from);
      if (rest.length > 1 && rest.reduce((t, n) => t + n.value, 0) === amount) hits = rest;
    }
  }
  const pieces = [];
  let done = 0;
  for (const { at, text } of hits) {
    if (at > done) pieces.push([quote.slice(done, at), false]);
    pieces.push([text, true]);
    done = at + text.length;
  }
  if (done < quote.length) pieces.push([quote.slice(done), false]);
  return pieces;
}
