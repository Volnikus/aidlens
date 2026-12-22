# Receipt Swirl Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the card-hand receipt fan on the landing page with:
- a desk fan on the right;
- a clip-on-top stack of receipts;
- an endless canvas swirl of plain receipts;
- 6 real receipts that each fly in, slap onto the "window" with a zoom, rest, then slide off.

**Architecture:**
- A 2D `<canvas>` behind the content draws about 80 plain paper pieces orbiting a vortex. It is driven by time plus a "wind" value that rises with scroll speed.
- The 6 real receipts stay HTML `article.rx-r`. They are placed each frame from the existing scroll progress `cur` (0..N+1).
- One rAF loop drives the swirl, fan blades, receipts and captions. It runs only while the section is on screen.

**Tech Stack:** vanilla JS (ES module `public/app.js`), CSS (`public/style.css`), static HTML (`public/index.html`). Checks run as Playwright scripts against the local CSP server.

**Spec:** `docs/superpowers/specs/2026-12-21-receipt-swirl-design.md`

## Global Constraints

- No build step, no npm packages, no frameworks.
- CSP: no inline `<script>`, no `style=""` attributes. Setting `el.style.*` from JS is allowed.
- Build DOM with `createElement`/`textContent`, never `innerHTML`.
- Do not touch `README`, `src/`, `api/`, `vercel.json`, `public/vendor/`, `public/samples/`, `tests/`, `eval/`, `.env`.
- Under `prefers-reduced-motion: reduce`, the page keeps the current static receipt grid: no canvas, no fan, no swirl.
- Commits are made as `git -c user.name=nurasR02 -c user.email=157454745+nurasR02@users.noreply.github.com commit`. Messages are 3–4 lowercase words with no trailers.
- Check scripts live in the scratchpad, not `tests/`. Run them with `PW=$(npm root -g)/playwright node <script>.mjs <WxH>` while `csp_server.py` serves `public/` on :8097.

## Review Focus

1. **Resize or rotate mid-scroll.** The canvas re-sizes without stretching, and the landed receipt stays fully inside the viewport. Test in Task 2.
2. **Fast flick across several steps.** Receipts never pile up on screen: at a rest point, only the current receipt is inside the viewport. Test in Task 2.
3. **Scrolling back up.** Every receipt returns to the stack under the clip, and none is left stranded. Test in Task 2.
4. **Short laptop screen (1366×650).** The landed receipt fits top to bottom. Test in Task 2.
5. **Off screen or hidden tab.** The swirl stops drawing to save battery. Test in Task 3.

---

### Task 1: Stage markup and layout

**Files:**
- Modify: `public/index.html`:
  - Inside `.rx-pin`, add `<canvas class="rx-swirl" aria-hidden="true"></canvas>` as its first child.
  - Add `<svg class="rx-blower" aria-hidden="true">`, a desk fan facing left: round cage, hub, and a `<g class="rx-blades">` of 3 blades centred at the hub, plus a stand.
  - Keep `svg.rx-clip` inside `.rx-fan`, now placed above the receipts.
- Modify: `public/style.css`:
  - Replace the `.rx-on .rx-fan`, `.rx-on .rx-r` and `.rx-on .rx-clip` rules, and their 760px mobile lines.
  - Add `.rx-swirl` and `.rx-blower` rules.
  - Static mode hides `.rx-swirl` and `.rx-blower`.
- Test: `scratchpad/rx2.mjs` (new). This task adds the `stage` checks.

**Interfaces:**
- Produces: `.rx-swirl` (canvas, `position:absolute; inset:0; z-index:0`), `.rx-blower` (z 5), `.rx-blades` (rotated by JS through `style.transform`, with `transform-box: fill-box; transform-origin: center`).
- `.rx-fan` is the stack anchor: a 0×0 box at the clip's pin point.
  - Desktop: `left: 70%; top: 9%`.
  - Mobile (<760px): `left: 74%; top: 50%`, with receipts inside scaled through `--stack: .55`.
- `.rx-r` in on-mode: `position:absolute; left:-150px; top:8px; transform-origin: 50% 0`. It hangs down from the clip.
- `.rx-clip`: `left:-48px; top:-40px; z-index:60`, so it sits above every hanging receipt.
- Desktop fan: `right: 2vw; top: 46%; width: clamp(170px, 18vw, 260px)`.
- Mobile fan: `right: -30px; top: 66%; width: 150px`.
- Caption, intro and end layers sit above the canvas (z ≥ 10). Receipts flying or landed use z 50+.

- [ ] **Step 1:** Write the `stage` part of `rx2.mjs`. At 1440×900 and 390×844, at s=0, assert:
  - `.rx-swirl` and `.rx-blower` are visible.
  - The clip's top edge is within the top 20% of the viewport on desktop.
  - Every `.rx-r` top edge is within 30px below the clip's bottom edge.
  - The page does not scroll sideways (`scrollWidth <= innerWidth`).
  - With `reducedMotion: 'reduce'`, `.rx-swirl` and `.rx-blower` have `display:none` and the receipts sit in the wrapped grid. Their tops differ by less than 1 row.
- [ ] **Step 2:** Run it. Expected: FAIL, because `.rx-swirl` was not found.
- [ ] **Step 3:** Make the markup and CSS changes above. Delete the old card-hand rotation in JS only if it breaks the stage check. Task 2 replaces it.
- [ ] **Step 4:** Run `rx2.mjs 1440x900` and `rx2.mjs 390x844`. Expected: all `stage` checks pass, and the error list is empty.
- [ ] **Step 5:** Commit `public/index.html public/style.css` with message `receipt swirl stage`.

### Task 2: Real receipt path (stack → fly → slap → rest → slide off)

**Files:**
- Modify: `public/app.js`, the receipts block starting at `const rx = document.querySelector('.rx');`.
- Test: `scratchpad/rx2.mjs`. This task adds the `path` checks.

**Interfaces:**
- Consumes: Task 1 classes. It also uses the existing `cur`, `STEPS`, `N`, `clamp`, `ease`, the caption logic and `scramble`. Keep them as they are.
- Produces: `place(card, i, d, t, wind)`, which sets `transform` and `zIndex` on one receipt. `d = cur - (i + 1)`, `t` is seconds, and `wind` runs 1..5 (from Task 3; use 1 until then).
- Landing spot (unchanged numbers):
  - centre at `innerWidth * (narrow ? .5 : .62)`, `innerHeight * (narrow ? .64 : .52)`;
  - rest scale `k = min(narrow ? 1.05 : 1.3, innerHeight * (narrow ? .6 : .82) / cardHeight)`.
  - Compute offsets relative to the `.rx-fan` anchor rect, as the code does now.

Phases of `d` for receipt `i`:

| d | phase | pose |
|---|---|---|
| `< -1` | hanging | Offset 0. `rot = (i - 2.5) * 1.2 + sin(t*3 + i) * 1.5 * wind` degrees. `s = 1` (times `--stack` on mobile). `z = N - i`, so receipt 0 is in front. |
| `-1 .. -0.35` | flight | `e = ease((d+1)/0.65)`. Position `fx*e - sin(e*π) * 0.32*innerWidth`, `fy*e - sin(e*2π) * 0.16*innerHeight`. `rot = 420*(1-e) - 4`. `s = 1 - 0.45*sin(e*π)` (small mid-air). `rotateX = sin(e*π*3) * 40` for the flutter. `z = 50 + i`. |
| `-0.35 .. -0.15` | slap | `z2 = clamp((d+0.35)/0.2)`. Scale uses easeOutBack (overshoot about 10%): `s = 0.55 + (k - 0.55) * easeOutBack(z2)`. Squish: `scaleX(1 + 0.05*sin(z2*π))`, `scaleY(1 - 0.08*sin(z2*π))`. `rot = -4 + 2*z2`. |
| `-0.15 .. 0.35` | rest | At the landing spot, `s = k`, `rot = -2`, no flutter. |
| `0.35 .. 1+` | slide off | `e = ease(clamp((d-0.35)/0.65))`. Add `x -= e*0.6*innerWidth`, `y += e*1.15*innerHeight`, `rot -= e*22`. Opacity stays 1; it leaves by moving off screen. |

- The loop no longer stops when `cur` settles. It runs while a `live` flag is true (set by an IntersectionObserver on `.rx`). Task 3 feeds the same loop.
- Step 5 points need `cur` to reach its target exactly, so the existing snap (`< 0.001`) stays.

- [ ] **Step 1:** Add the `path` checks to `rx2.mjs`. Helper `go(s)` scrolls to `rx.offsetTop + s/STEPS*(rx.offsetHeight - innerHeight)`, then waits 1300ms. Assert:
  - **Rest:** for each `i` in 0..5 at `s = i+1`, receipt i's rect is fully inside the viewport, its centre is within 12% of the viewport size from the landing spot, and `.rx-caps li.on` is caption i.
  - **Gone:** at `s = i+2`, receipt i's rect does not overlap the viewport.
  - **Flick (Review 2):** call `go(1)` then `go(4)` without the extra waits, then wait 1300ms. Only receipt 3 overlaps the area `x < innerWidth*0.9, y < innerHeight*0.9`.
  - **Reverse (Review 3):** `go(5)` then `go(0)`. Every receipt's top is within 40px of the clip's bottom.
  - **Resize (Review 1):** at `go(3)`, `setViewportSize` 1440×900 → 900×700 → 1440×900 with 400ms waits. Receipt 2 stays fully inside the viewport after each change.
  - **Short screen (Review 4):** at 1366×650, `go(2)`. Receipt 1 is fully inside the viewport.
  - At `s = 7`, `.rx-end.on` exists.
- [ ] **Step 2:** Run it. Expected: FAIL on rest or gone (the old path blows receipts up and left).
- [ ] **Step 3:** Implement `place` and the always-running loop gated by `live`, following the table above.
- [ ] **Step 4:** Run at 1440×900, 390×844 and 1366×650. Expected: every `stage` and `path` check passes, with no errors.
- [ ] **Step 5:** Commit `public/app.js` with message `receipt slap path`.

### Task 3: Canvas swirl, fan spin, demo

**Files:**
- Modify: `public/app.js`, in the same receipts block.
- Test: `scratchpad/rx2.mjs`. This task adds the `swirl` checks.
- Demo: regenerate `scratchpad/demo/{index.html,style.css,app.js}` the way it was done before (`./` paths plus `demo-data.js`). Then update the artifact `faab79fe-d1ab-4224-8a0a-0c1ca722f299` with `publish_files`.

**Interfaces:**
- Consumes: the loop and `live` from Task 2, and `.rx-swirl` and `.rx-blades` from Task 1.
- Produces: `wind` (1..5), read by `place`. `wind = 1 + min(4, |Δcur per second| * 6)`, smoothed by `wind += (goal - wind) * 0.08` per frame.

Swirl algorithm (parametric, no physics):
- **Count:** 80 pieces, or 40 when `innerWidth < 760`.
- **Each piece** has:
  - `θ` (random 0..2π);
  - base radius `R0` (0.15..0.48 of `min(W,H)`);
  - radius wobble `A` (0.04..0.1) and wobble rate `f` (0.2..0.6 Hz);
  - orbit speed `ω` (0.15..0.4 rad/s);
  - spin rate (-2..2 rad/s), flip rate (1..3 Hz);
  - width `w` (34..64 px), height `1.5w`;
  - seed `ph`.
- **Vortex centre:** `(W*0.66, H*0.5)` on desktop, `(W*0.6, H*0.62)` on mobile. Orbits are stretched 1.5× in x.
- **Each frame:**
  - `θ += ω * wind * dt`, `R = R0 + A*sin(t*f*2π + ph)`, and position = centre + `(cos θ * R * 1.5, sin θ * R)`.
  - Draw with `ctx.setTransform(dpr*sx, …)`, rotated by `spin*t + ph`. Fake the 3D flip with an x-scale of `|cos(t*flip + ph)|`, at least 0.15.
  - Fill `#fbfaf6` at alpha 0.85, or 0.35 when `x < W*0.42` so the left captions stay readable.
  - Add 3 short grey lines (`#c9c8c0`) and no shadows.
- **Canvas size:** `W*dpr × H*dpr`, with `dpr = min(devicePixelRatio, 2)`. Re-size on `resize`.
- **Fan blades:** `bladeAngle += (0.8 + wind * 1.4) * 360 * dt` degrees. Set `blades.style.transform = rotate(…)`.
- **Pause:** while `live` is false or `document.hidden`, no draws happen, because the rAF loop is not scheduled.

- [ ] **Step 1:** Add the `swirl` checks to `rx2.mjs`:
  - **Size:** the canvas width equals `round(innerWidth * min(dpr, 2))`.
  - **Alive:** at `go(0)`, two `toDataURL()` snapshots 250ms apart differ, so the swirl moves without scrolling.
  - **Paused (Review 5):** scroll to `#faq`, wait 500ms, then two snapshots 250ms apart are equal.
  - **Smooth:** count rAF frames for 1s during a scripted scroll from s=0 to s=3. Log it, and fail if it is under 40 at 1440×900.
- [ ] **Step 2:** Run it. Expected: FAIL on alive.
- [ ] **Step 3:** Implement the swirl, wind and blade spin as above.
- [ ] **Step 4:** Run all checks at 1440×900, 390×844 and 1366×650. Expected: all pass, with no console errors. Take screenshots at s = 0, 0.7, 1, 1.6, 7 for the user.
- [ ] **Step 5:** Commit `public/app.js` with message `receipt swirl canvas`. Push to `claude/nice-bardeen-espp9l` and update the demo artifact. Do not push to main without the user's word.
