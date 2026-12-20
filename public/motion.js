// Scroll-reveal: things rise into place as they come into view, and in a grid they follow each other.
// Only JS-observed elements are ever hidden, so anything rendered later still shows without it.
const SELECTOR = [
  'section > h2', '.section-head', 'section > h2 + p', '.section-head + p',
  '.upload', '.samples', '.samples button',
  '#privacy', '#summary > div', '.gap', '.flag', '#questions-box',
  '.table-wrap', '#plan-numbers > div', '.fix', '.plan-form', '.plan-actions',
].join(',');

if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  document.documentElement.classList.add('motion');

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });

  const watch = (root) => {
    let group = null;
    let i = 0;
    for (const el of root.querySelectorAll(SELECTOR)) {
      if (el.classList.contains('reveal')) continue;
      // restart the stagger for each new set of siblings
      i = el.parentElement === group ? i + 1 : 0;
      group = el.parentElement;
      el.style.setProperty('--delay', `${Math.min(i, 6) * 65}ms`);
      el.classList.add('reveal');
      io.observe(el);
    }
  };

  watch(document);
  // steps 2-4 start hidden: pick up their contents when they are shown
  new MutationObserver((ms) => {
    for (const m of ms) if (!m.target.hidden) watch(m.target);
  }).observe(document.querySelector('main'), { attributes: true, attributeFilter: ['hidden'], subtree: true });
}
