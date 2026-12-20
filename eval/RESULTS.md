# How well AidLens reads aid letters

Run on 2026-12-20 against https://aidlens-three.vercel.app/api/extract (the same path a student uses).

The 24 test letters are fictional SAMPLE letters made by `eval/make-cases.mjs` with a fixed random seed.
They mix tables, plain paragraphs and per-term columns that must be added up, three two-page letters,
and eight letters made to look like phone photos (tilted, blurred, shadowed). The right answers come
from the same spec that draws each letter, not from the AI's output.

| Measure | Result | Count |
|---|---|---|
| Lines found with the right amount | 99% | 168 of 169 |
| Found lines with the right type (gift, work-study, each loan type) | 100% | 168 of 168 |
| Grants and scholarships with the right "renews" answer | 100% | 50 of 50 |
| Printed totals read right | 97% | 34 of 35 |
| Bottom line read right (including "none") | 100% | 24 of 24 |
| Letters with exactly the right red flags | 100% | 24 of 24 |
| Letters with everything right | 96% | 23 of 24 |
| Invented lines (not on the letter) | 1 |  |

## Each letter

| Letter | Format | Mistakes |
|---|---|---|
| 01 | table | all right |
| 02 | table | all right |
| 03 | table, photo | all right |
| 04 | table, 2 pages | all right |
| 05 | table | all right |
| 06 | table, photo | all right |
| 07 | table | all right |
| 08 | table, 2 pages | all right |
| 09 | table, photo | all right |
| 10 | table | all right |
| 11 | table, 2 pages | all right |
| 12 | table, photo | all right |
| 13 | prose | all right |
| 14 | prose | all right |
| 15 | prose, photo | all right |
| 16 | prose | all right |
| 17 | prose | all right |
| 18 | prose, photo | all right |
| 19 | semester | all right |
| 20 | semester | all right |
| 21 | semester, photo | all right |
| 22 | semester | all right |
| 23 | semester | missing 20360; extra 20260; aid_total_stated 40000 |
| 24 | semester, photo | all right |

## Rerun

```
node eval/make-cases.mjs     # rewrites the HTML letters and answers
# render each eval/cases/*.html to a PNG of the same name (880x1400), e.g. with a headless browser
node eval/score.mjs          # reads them through the live site and rewrites this file
```

## What went wrong earlier, and what changed

- **First run (before the code checks): 21 of 24 letters fully right.** The model read "Direct Subsidized Award" on a photo letter as a grant, dropped the minus sign of an "Estimated credit balance (refund to you)", and mis-added one per-term column.
- **Fix:** AidLens now decides two things in code instead of trusting the model: federal program names (Direct/Stafford Subsidized and Unsubsidized, Parent PLUS, Work-Study) always get their loan or work-study type, and a "refund" or "credit balance" is always negative (`src/lib.rs`, `federal_kind`).
- **A second run** hit one temporary 502 error from the xAI API. AidLens now retries once when xAI answers with a server error.
- **Still a weak spot:** adding up per-term (Fall + Spring) columns. In different runs the model mis-added one of the six per-term letters by $40–$160. When the letter prints a total that the lines don't match, the "totals don't add up" red flag warns the student; step 2 always asks the student to check every number.
