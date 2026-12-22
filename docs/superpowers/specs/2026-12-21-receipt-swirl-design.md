# Receipt swirl landing — design

## Why
The landing page should be fun and easy to remember. Money flies away while the site
explains what college really costs. This replaces the card-hand fan from `02adc34`.

## What you see
- **Right side:** a desk fan, drawn as an SVG, with blades that spin.
- **Top:** a clip holds a hanging stack of receipts.
- **Swirl:** dozens of plain paper receipts blow out of the stack and keep flying around the screen. They keep drifting slowly when you stop scrolling. Scrolling makes the fan spin faster and blow harder.
- **Story:** the 6 topic receipts come one at a time. They are costs, free money, loans, work-study, real price and the 4-year plan. Each one:
  1. breaks out of the swirl, small and tilted;
  2. flies at the screen and zooms past full size;
  3. squishes flat on the glass with a small bounce, like paper hitting a car window;
  4. sits still so you can read it, while the left caption matches it;
  5. slides off the screen (down and left).

  Then the next receipt flies in. After the 6th, the end card "Now read your own letter" shows.
- The first screen keeps the hero text, as it does now.

## Goals / non-goals / anti-goals
- Goal: smooth on a mid phone, and every number readable while a receipt is landed.
- Non-goal: 3D, real physics, or text on the swirl receipts.
- Anti-goal: lag like the old school. If it stutters, cut the number of pieces before cutting the story.

## Constraints
- Vanilla JS in `public/app.js` and CSS in `public/style.css`. No build step, no npm packages.
- The CSP allows no inline scripts and no inline style attributes. Changing styles from JS is fine.
- Readers with reduce-motion turned on keep the current static receipt grid.
- Build the page with `textContent` and `createElement`, never `innerHTML`.

## Approaches
- **A. DOM for everything:** about 30 divs swirl. Simple, but may lag past 30–40 pieces.
- **B. Canvas swirl, DOM real receipts (picked):** the plain pieces are drawn on a 2D `<canvas>` behind the content, so 100+ pieces can stay smooth. The 6 real receipts stay HTML, so they are readable and screen readers can read them.
- **C. three.js:** dropped. It needs a build step again and lagged before.

## Decided
- Approach B.
- All 6 receipts land in turn, and each slides off before the next one comes in.
- Fan on the right, clip on top, many receipts, the swirl never stops while on screen.

## Builder's calls
- Swirl count: start near 80 and scale down on small or slow screens.
- Canvas sized to the sticky pin with devicePixelRatio capped at 2. The loop pauses when the section is off screen (IntersectionObserver).
- Scroll mapping: keep the existing 0..N+1 progress and lerp loop, and replace the per-card transforms.
- Exact timing, easing, colours and fan art, matching the current blue stage.
