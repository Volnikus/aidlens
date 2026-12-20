# How well AidLens reads aid letters

Run on 2026-12-20 against https://aidlens-three.vercel.app/api/extract (the same path a student uses).

The 24 test letters are fictional SAMPLE letters made by `eval/make-cases.mjs` with a fixed random seed.
They mix tables, plain paragraphs and per-term columns that must be added up, three two-page letters,
and eight letters made to look like phone photos (tilted, blurred, shadowed). The right answers come
from the same spec that draws each letter, not from the AI's output.

| Measure | Result | Count |
|---|---|---|
| Lines found with the right amount | 100% | 169 of 169 |
| Found lines with the right type (gift, work-study, each loan type) | 99% | 168 of 169 |
| Grants and scholarships with the right "renews" answer | 100% | 51 of 51 |
| Printed totals read right | 97% | 34 of 35 |
| Bottom line read right (including "none") | 100% | 24 of 24 |
| Letters with exactly the right red flags | 92% | 22 of 24 |
| Letters with everything right | 88% | 21 of 24 |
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
| 09 | table, photo | Federal Work-Study: scholarship; flags: aid_total_off,renewal_unclear,work_study |
| 10 | table | all right |
| 11 | table, 2 pages | all right |
| 12 | table, photo | aid_total_stated 40800; flags: aid_total_off,bottom_line_counts_loans,loan_called_award,private_loan,renewal_unclear |
| 13 | prose | all right |
| 14 | prose | all right |
| 15 | prose, photo | all right |
| 16 | prose | all right |
| 17 | prose | extra 0 |
| 18 | prose, photo | all right |
| 19 | semester | all right |
| 20 | semester | all right |
| 21 | semester, photo | all right |
| 22 | semester | all right |
| 23 | semester | all right |
| 24 | semester, photo | all right |

## Rerun

```
node eval/make-cases.mjs     # rewrites the HTML letters and answers
# render each eval/cases/*.html to a PNG of the same name (880x1400), e.g. with a headless browser
node eval/score.mjs          # reads them through the live site and rewrites this file
```

## Per-term fix (latest run above)

The model now copies each term's amount and Rust adds them up. In this run every line amount was right (169 of 169), including all six per-term letters. The remaining mistakes vary from run to run (a misread printed total, a "$0" line, one type); the "totals don't add up" flag and the review step are the safety net.
