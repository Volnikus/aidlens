# AidLens: see what your college aid letter really costs

**Live demo: https://aidlens-three.vercel.app** (click a sample letter, no upload needed)

Built for Cosmo Hacks 2026 · theme: Tech for Student & Community Life

## The problem

When high-school seniors get into college, they get financial aid letters. These letters mix grants, loans and work-study into one "aid" number, and many leave out the real price.

- About 9 in 10 colleges leave out or understate the net price in their aid offers ([GAO-23-104708](https://www.gao.gov/products/gao-23-104708), 2022).
- In 515 letters, the same federal loan had 136 different names, and 24 letters never used the word "loan" ([uAspire & New America](https://www.newamerica.org/education-policy/policy-papers/decoding-cost-college/), 2018).

So students compare colleges by "total aid" and can pick the one that leaves them tens of thousands of dollars deeper in debt.

**Who it's for:** high-school seniors, especially the first in their family to go to college, who compare offers between December and the May 1 decision day, and the counselors who help them.

## What it does

1. **Reads the letter.** Upload a photo, screenshot or PDF. An AI model copies every line into a strict format.
2. **Lets you check it.** Every number is editable. A summary splits free money, money you must earn, and loans.
3. **Shows red flags.** Rules catch what the letter hides: loans called "awards", a parent loan counted as aid, a bottom line that subtracts loans, one-year-only grants, missing housing costs, totals that don't add up.
4. **Plans 4 years.** The [GradBuddy Plan API](https://uat.gradbuddy.io/developers) turns the real numbers into how much you'd borrow, your monthly payment and when you'd be debt-free, compared with the expected salary for your major at that college.
5. **Compares offers.** Up to 4 letters side by side, plans that fit your budget first.

**Example** (sample letter, fictional student): the University of Minnesota sample says *"Your remaining cost: $9,900"*. AidLens shows that $11,500 of the "aid" is loans, that the real cost this year is $23,900, and that over four years an Economics student would borrow $92,471, more than the expected $74,244 salary can comfortably repay.

## How it works

```
browser (HTML/CSS/JS, no build step)
  │  photo / PDF → page images (PDF pages drawn with pdf.js)
  ▼
/api/extract  (Rust, Vercel Function)
  │  → xAI Grok vision with a strict JSON schema, storage turned off
  │  ← typed letter; Rust rejects anything that doesn't fit the schema
  ▼
editable table + summary + red flags (public/flags.js, runs on every edit)
  ▼
/api/plan  (Rust, Vercel Function)
  │  → GradBuddy Plan API with the checked numbers
  ▼
4-year plan → comparison table
```

Decisions worth knowing:

- **Rust for the server.** Strict types turn the AI's answer into checked data. Rust also fixes a mistake the model made in testing: it read "Your total award" as the amount owed.
- **Red flags in the browser.** They update instantly while the student edits the table, with no network call.
- **No family income asked.** GradBuddy needs it only to estimate grants. We send the letter's real grants instead; I checked that the income value then doesn't change the plan.
- **Privacy.** Nothing is stored. The Grok request uses `store: false`. pdf.js is served from this site, not a CDN, and a Content Security Policy only allows the site's own files.
- **Cost control.** The AI key lives only on the server, requests are size-limited and rate-limited, and sample letters fall back to saved readings if the AI is unavailable.

## What works and its limits

Working on the live site: reading photos, screenshots and PDFs; editing; red flags; 4-year plans; comparison.

Limits: US colleges only (GradBuddy uses federal IPEDS data); bachelor's degrees only (two-year colleges get a clear message); up to 3 pages per letter; the AI can misread a blurry photo, so step 2 asks the student to check every number. AidLens gives estimates, not financial advice.

## Tests

```
cargo test                          # 16 Rust tests: letter format, parsing, page checks, GradBuddy mapping
node --test "tests/*.test.mjs"      # 11 tests for the red-flag rules
cargo test -- --ignored             # live checks: Grok reads the 3 samples (~$0.005), GradBuddy plans them (free)
```

The live checks need `XAI_API_KEY` in a `.env` file (see `.env.example`). Grok reads all three sample letters at 100% accuracy against the expected values in `public/samples/*.json`.

## How AI was used

- **In the product:** xAI Grok (`grok-4.20-0309-non-reasoning`) reads the letter images and returns JSON. Rust checks its output, and the student checks every number before anything else happens.
- **While building:** I used an AI coding assistant (Claude Code) to help plan, write and review code. I reviewed and tested every part, and I can explain how each piece works and why it was built that way.

## Credits

- [GradBuddy Plan API](https://uat.gradbuddy.io/developers): costs, aid and salary data and repayment plans
- [xAI Grok API](https://docs.grok.com): reading the letters
- [Mozilla pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0, copy in `public/vendor/pdfjs`)
- Rust crates: `vercel_runtime`, `tokio`, `serde`, `serde_json`, `reqwest`, `http-body-util`
- Research: GAO-23-104708; uAspire & New America, *Decoding the Cost of College* (2018)
- The sample letters in `samples/` are fictional and were made for this demo. They were not issued by the colleges named.

**Built with:** Rust, JavaScript, HTML, CSS, Vercel, xAI Grok, GradBuddy API
