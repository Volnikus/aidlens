# AidLens

[Try AidLens](https://aidlens-three.vercel.app/) · [See the accuracy results](eval/RESULTS.md) · [Cosmo Hacks 2026](https://www.cosmohacks.com/)

The Minnesota sample letter says the student has **$9,900** left to pay. After grants and scholarships, the year costs **$23,900**. What explains the **$14,000** gap?

The letter counted $11,500 in loans and $2,500 in work-study as aid. The family would have to repay the loans. The student would have to earn the wages. AidLens shows how those amounts fit together and gives the student questions to take to the financial aid office.

![Step 2 of the Minnesota example. The price bar adds $9,900 on the letter, $11,500 in loans and $2,500 in work-study to reach $23,900. Four warnings explain the offer.](docs/screenshot.png)

## Try two offers in the demo

1. Open the [live demo](https://aidlens-three.vercel.app/) and choose **University of Minnesota**. Try these fictional letters without uploading a personal document.
2. In **Review costs**, check the price bar and the $6,000 Parent PLUS loan. Choose **Copy the questions** to get a list you can paste into an email.
3. For **Your 4-year plan**, choose **Minnesota**, enter **Economics** and leave the annual family contribution at **$0**. Select **Show my plan**, then **Add to comparison**. In this example, GradBuddy estimates $92,471 in borrowing over four years.
4. Choose **Check another letter** and select **Arizona State University**. Use the same answers and select **Arizona State University Campus Immersion** if prompted. Look for the renewal scenario before adding the second offer.

The Arizona sample lists $12,800 in grants and scholarships without saying whether they renew. With these inputs, the live plan estimated **$105,961** in borrowing if they renew and **$144,361** if both stop after year one. With **$38,400** at stake, the student can ask what it takes to keep each award before committing.

## Why this matters

The [U.S. Government Accountability Office](https://www.gao.gov/products/gao-23-104708) estimated that about 9 in 10 colleges omitted or understated the net price in their offers. [New America and uAspire](https://www.newamerica.org/education-policy/policy-papers/decoding-cost-college/) found 136 different names for the same federal loan in 515 letters.

AidLens is for high school seniors comparing offers, especially students who are the first in their families to attend college, and the counselors who help them. It was built for the **Tech for Student & Community Life** theme at Cosmo Hacks 2026.

[TuitionFit](https://tuitionfit.org/) helps families evaluate award letters. The CFPB’s [Your financial path to graduation](https://www.consumerfinance.gov/paying-for-college/your-financial-path-to-graduation/) helps students estimate costs and debt. AidLens connects those decisions by tracing a gap back to the student’s own offer, turning each warning into a question and showing how an uncertain answer could change borrowing.

## What it does

- **Read and check a letter.** Upload a photo, screenshot or PDF of up to three pages, or enter the figures by hand. Adjust the college, costs, aid types, amounts and renewal terms. The summary and warnings update as you edit.
- **Explain the price.** AidLens subtracts grants and scholarships from the listed costs. When loans and work-study account for the gap, a bar shows the breakdown. It also flags missing living costs, one-year awards, parent loans and inconsistent totals.
- **Estimate borrowing.** The [GradBuddy Plan API](https://uat.gradbuddy.io/developers) estimates four years of debt, monthly payments and total repayment. When renewal terms are unclear, AidLens requests a second plan with that aid ending after the first year.
- **Compare up to four offers.** Plans within budget appear first, then lower debt. Different states, majors or family contributions trigger a warning and suppress the lowest-debt label. The list lasts only while the page stays open.

## How well does it read letters?

On December 20, 2026, **23 of 24 fictional letters** passed every scored check through the live extraction endpoint, up from 21 in the first run. The set includes tables, paragraphs, semester columns, three letters spanning two pages and eight simulated phone photos.

| Check | Matches |
| --- | ---: |
| Line amounts | 168 / 169 |
| Categories of matched lines | 168 / 168 |
| Grant and scholarship renewal terms | 50 / 50 |
| Printed cost and aid totals | 34 / 35 |
| Final balance or refund, including when absent | 24 / 24 |
| Set of warning types per letter | 24 / 24 |

In [case 23](eval/cases/23.png), the reader reported $20,260 for a grant worth $20,360 and understated total aid by $100. The scorer counted one missing amount and one extra amount. Across runs, errors on semester sums ranged from $40 to $160. Check those columns against the original before relying on a plan.

The [scorer](eval/score.mjs) matches lines by amount within costs or aid and groups grants and scholarships together. It does not check the college name or exact wording. The warning check runs the same rules on expected and extracted data. These results describe this generated set. They do not establish performance on letters from real students. [Full results and method](eval/RESULTS.md)

## How it works

1. **Browser.** Plain HTML, CSS and JavaScript run without a build step. [Mozilla pdf.js](https://mozilla.github.io/pdf.js/) renders PDFs locally. The browser resizes the pages before sending them.
2. **Extraction.** The Rust function [`/api/extract`](api/extract.rs) sends page images to [xAI Grok](https://docs.grok.com/) with a JSON schema and `store: false`. [Rust checks](src/lib.rs) handle federal program names, refund signs and totals mistaken for balances. Students can cover their name and ID before uploading, then review the extracted figures before requesting a plan.
3. **Review.** [JavaScript rules](public/flags.js) calculate the price, identify issues and generate questions in the browser. Editing an amount does not send the letter back to Grok.
4. **Planning.** [`/api/plan`](api/plan.rs) sends the checked financial details, school, state, major and family contribution to GradBuddy. The [mapping](src/plan.rs) supplies the grants from the letter and a fixed placeholder for the API’s required income field. AidLens does not ask for household income.

### Limits and saved examples

Plans cover U.S. bachelor’s degrees. Missing costs may require estimates. If a letter lists only a total, the review uses it and the plan explains why GradBuddy estimates the individual costs. AidLens displays estimated monthly payments rounded up to a multiple of $10. Confirm the figures with the college before deciding.

If extraction fails, sample letters have saved readings. If planning fails, AidLens can show a dated plan when the sample figures and campus match the saved example. Use Minnesota as the home state, Economics as the major and $0 as the annual family contribution. The extra renewal calculation requires a live response.

## Run locally

From the repository root, start the static site with Python 3.

```sh
python -m http.server 8765 --directory public
```

Open [localhost:8765](http://localhost:8765/). This serves the interface and saved examples. Use the live demo for the Rust functions on Vercel.

## Tests

Run the 18 Rust tests and 15 Node tests from the repository root.

```sh
cargo test
node --test "tests/*.test.mjs"
```

Two additional Rust tests call external services and are skipped by default. Run them with `cargo test -- --ignored`. The Grok test uses paid API credits and requires `XAI_API_KEY` in a local `.env` file. See [the example configuration](.env.example).

## How AI was used

- **xAI Grok** (`grok-4.20-0309-non-reasoning`) reads the letter images into structured fields. Rust checks the response, JavaScript applies the warning rules, and GradBuddy provides the repayment estimates.
- **Claude Code** helped plan the project, write implementation code and review it.
- **ChatGPT and Codex (Astra)** helped redesign and implement the frontend, test the site in a browser, audit financial edge cases and prepare the submission materials.

## Credits

The sample letters and evaluation cases are fictional. The named universities did not issue them. AidLens uses [GradBuddy](https://uat.gradbuddy.io/developers), [xAI](https://docs.grok.com/), [pdf.js under Apache 2.0](public/vendor/pdfjs/LICENSE) and the Rust libraries listed in [Cargo.toml](Cargo.toml).
