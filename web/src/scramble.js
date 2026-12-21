// Pixel-block scramble for the tour's titles, the same effect as the page headings in public/app.js:
// letters start as blocks and settle one by one. Text nodes are rewritten in place; React never
// re-renders these (their text never changes), and screen readers get the real text from aria-label.
const GLYPHS = '█▓▒░▚▞▙▛▜▟';
const originals = new WeakMap();
const runs = new WeakMap();

export function scramble(el) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const parts = [];
  let at = 0;
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!originals.has(n)) originals.set(n, n.data);
    const text = originals.get(n);
    parts.push({ n, text, start: at });
    at += text.length;
  }
  const run = (runs.get(el) || 0) + 1;
  runs.set(el, run);
  const t0 = performance.now();
  const frame = (now) => {
    if (runs.get(el) !== run) return;
    const t = now - t0;
    let done = true;
    for (const { n, text, start } of parts) {
      let line = '';
      for (let k = 0; k < text.length; k++) {
        const ch = text[k];
        if (/\s/.test(ch) || t >= 100 + (start + k) * 22) line += ch;
        else { done = false; line += GLYPHS[Math.floor(Math.random() * GLYPHS.length)]; }
      }
      n.data = line;
    }
    if (!done) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
