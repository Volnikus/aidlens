// The page's side of the film: counters, the lens under the mouse, receipts you can pick up, and links that
// land on a moment of the film instead of a place on the page.
import { AWARDS, LETTER_PRICE, usd } from '/paper.js';

const free = AWARDS.map((a) => (a.kind ? 0 : a.amount)), owed = AWARDS.map((a) => (a.kind ? a.amount : 0));
const sum = (list, n) => list.slice(0, n).reduce((a, b) => a + b, 0);

export function wire(film, story) {
  const q = (s) => film.querySelector(s), beats = [...film.querySelectorAll('.beat')];
  const live = () => film.classList.contains('live') && story();

  // a number runs to its new value instead of jumping
  const running = new WeakMap();
  const count = (el, to, write = usd) => {
    if (!el) return; const from = running.get(el)?.now ?? 0, job = { now: from }, t0 = performance.now(); running.set(el, job);
    const tick = (now) => { if (running.get(el) !== job) return; const t = Math.min(1, Math.max(0, (now - t0) / 520)); job.now = from + (to - from) * (1 - (1 - t) ** 3); el.textContent = write(job.now); if (t < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };

  const parts = [...film.querySelectorAll('.tally i')];
  film.addEventListener('tally', ({ detail: n }) => {
    count(q('[data-free]'), sum(free, n)); count(q('[data-owed]'), sum(owed, n)); count(q('[data-price-now]'), LETTER_PRICE + sum(owed, n));
    parts.forEach((p, i) => p.classList.toggle('in', i < n));
  });
  film.addEventListener('checked', ({ detail: n }) => {
    q('[data-lines]').textContent = Math.round((169 * n) / 24); q('[data-letters]').textContent = n;
  });

  // how far into a beat its moment is
  const still = { 'beat-look': 0.25, awards: 0.03, accuracy: 0.5, results: 0.5, questions: 0.45 };
  const moment = (el) => { const r = el.getBoundingClientRect(), f = still[el.id] ?? (el.matches('[data-award]') ? 0.42 : 0.5); return scrollY + r.top + r.height * f; };
  const go = (el, behavior = 'smooth') => scrollTo({ top: Math.min(moment(el), scrollY + film.getBoundingClientRect().bottom - innerHeight), behavior });
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href^="#"]'), to = link && live() && film.querySelector(`${link.getAttribute('href')}.beat, ${link.getAttribute('href')}.tour`);
    if (!to) return; e.preventDefault(); history.replaceState(null, '', link.getAttribute('href')); go(to.matches('.tour') ? to.querySelector('.beat') : to);
  });
  // words that are not on screen still take keyboard focus: bring their moment up
  film.addEventListener('focusin', (e) => { const say = e.target.closest('.say'); if (say && live() && !say.classList.contains('on')) go(say.closest('.beat')); });

  // pointer: the lens, and picking a receipt up
  const place = (e) => [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1];
  film.addEventListener('pointermove', (e) => {
    const s = live(); if (!s) return; const [x, y] = place(e); s.point(x, y, e.pointerType === 'mouse');
    if (e.pointerType === 'mouse') film.classList.toggle('over', (s.pick(x, y) >= 0 || s.note(x, y) >= 0) && !e.target.closest('a, button, summary, details, .pricebar'));
  });
  film.addEventListener('click', (e) => {
    const s = live(); if (!s || e.target.closest('a, button, summary, details, .pricebar')) return;
    const i = s.pick(...place(e)); s.tap(...place(e), e.pointerType); if (i >= 0) scrollTo({ top: s.awardTop(i), behavior: 'smooth' });
  });

  // each question owns one card on the board
  const asks = [...film.querySelectorAll('.asks details')];
  asks.forEach((d, i) => d.addEventListener('toggle', () => { if (d.open) story()?.open(i); else if (!asks.some((x) => x.open)) story()?.open(-1); }));

  return {
    here: () => beats.findLast((b) => b.getBoundingClientRect().top < innerHeight / 2 && b.getBoundingClientRect().height > 0),
    arrive() { const to = location.hash.length > 1 && film.querySelector(`${CSS.escape(location.hash).replace('\\#', '#')}`); const land = () => go(to.matches('.tour') ? to.querySelector('.beat') : to, 'instant'); if (!to) return; if (document.readyState === 'complete') land(); else addEventListener('load', () => setTimeout(land, 60), { once: true }); }, // after the browser's own jump
  };
}
