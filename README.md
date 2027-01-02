# AidLens

[Try AidLens](https://aidlens-three.vercel.app/) · [See the accuracy results](eval/RESULTS.md) · [Cosmo Hacks 2026](https://www.cosmohacks.com/)

The Minnesota sample letter says the student has **$9,900** left to pay. After grants and scholarships, the year costs **$23,900**. What explains the **$14,000** gap?

The letter counted $11,500 in loans and $2,500 in work-study as aid. The family would have to repay the loans. The student would have to earn the wages. AidLens shows how those amounts fit together and gives the student questions to take to the financial aid office.

![Step 2 of the Minnesota example. A receipt puts the real price, $23,900, next to the $9,900 on the letter. The price bar adds $9,900, $11,500 in loans and $2,500 in work-study. Four catches explain the offer.](docs/screenshot.png)

## Try two offers in the demo

1. Open the [live demo](https://aidlens-three.vercel.app/) and choose **University of Minnesota**. Try these fictional letters without uploading a personal document.
2. In **Review costs**, check the price bar and the $6,000 Parent PLUS loan. Choose **Copy as an email** to get a message with the numbers and a question for every catch, ready to send.
3. For **Your 4-year plan**, choose **Minnesota**, enter **Economics** and leave the annual family contribution at **$0**. Select **Show my plan**, then **Add to comparison**. In this example, GradBuddy estimates $92,471 in borrowing over four years. **How the debt grows** shows what each year adds.
4. Choose **Check another letter** and select **Arizona State University**. Use the same answers and select **Arizona State University Campus Immersion** if prompted. Look for the renewal scenario before adding the second offer.

The Arizona sample lists $12,800 in grants and scholarships without saying whether they renew. With these inputs, the live plan estimated **$105,961** in borrowing if they renew and **$144,361** if both stop after year one. With **$38,400** at stake, the student can ask what it takes to keep each award before committing.

## Why this matters

The [U.S. Government Accountability Office](https://www.gao.gov/products/gao-23-104708) estimated that about 9 in 10 colleges omitted or understated the net price in their offers. [New America and uAspire](https://www.newamerica.org/education-policy/policy-papers/decoding-cost-college/) found 136 different names for the same federal loan in 515 letters.

AidLens is for high school seniors comparing offers, especially students who are the first in their families to attend college, and the counselors who help them. It was built for the **Tech for Student & Community Life** theme at Cosmo Hacks 2026.

[TuitionFit](https://tuitionfit.org/) helps families evaluate award letters. The CFPB’s [Your financial path to graduation](https://www.consumerfinance.gov/paying-for-college/your-financial-path-to-graduation/) helps students estimate costs and debt. AidLens connects those decisions by tracing a gap back to the student’s own offer, turning each warning into a question and showing how an uncertain answer could change borrowing.

## What it does

- **Read and check a letter.** Upload a photo, screenshot or PDF of up to three pages, or enter the figures by hand. The AI is asked to read every letter twice. Where the two readings differ, the page asks the student which one is right, and it can show the line it read each amount from. Adjust the college, costs, aid types, amounts and renewal terms. The summary and warnings update as you edit.
- **Explain the price.** AidLens subtracts grants and scholarships from the listed costs. When loans and work-study account for the gap, a bar shows the breakdown. It also flags missing living costs, one-year awards, parent loans and inconsistent totals. If a grant only renews under a rule, such as a 3.0 GPA, it shows the letter's own words and what losing the grant would cost.
- **Estimate borrowing.** The [GradBuddy Plan API](https://uat.gradbuddy.io/developers) estimates four years of debt, monthly payments and total repayment. AidLens shows what each year adds to the debt and who could lend it. Federal loans cover only part of it, because [parents can borrow at most $20,000 a year and $65,000 in total](https://studentaid.gov/announcements-events/big-updates) for one student since July 2026. The rest would take private loans. When aid may not renew, it also shows the debt if that aid ends after the first year.
- **Compare up to four offers.** Plans within budget appear first, then lower debt. Different states, majors or family contributions trigger a warning and suppress the lowest-debt label. The list lasts only while the page stays open.

## How well does it read letters?

On January 2, 2027, **all 24 fictional letters** passed every scored check through the live extraction endpoint, as they did on December 20 and 31. Earlier runs passed 21 and 23. The set includes tables, paragraphs, semester columns, three letters spanning two pages and eight simulated phone photos.

| Check | Matches |
| --- | ---: |
| Line amounts | 169 / 169 |
| Categories of matched lines | 169 / 169 |
| Grant and scholarship renewal terms | 51 / 51 |
| Printed cost and aid totals | 35 / 35 |
| Final balance or refund, including when absent | 24 / 24 |
| Set of warning types per letter | 24 / 24 |

Earlier runs missed semester sums by $40 to $160, so the reader now copies each term's amount and Rust adds them. Results still vary between runs: one run read a work-study line from a photo as a scholarship, and another misread a printed total. Check the figures against the original before relying on a plan.

The January 2 run scored both readings together. The second one arrived in time for 23 of the 24 letters, up from 20 on December 31. One simulated phone photo used the first reading alone, as it has in every run since the second reading was added. The two never disagreed, so the page had no question to ask, and this run doesn't show how well the second reading catches a mistake.

The [scorer](eval/score.mjs) matches lines by amount within costs or aid and groups grants and scholarships together. It does not check the college name or exact wording. The warning check runs the same rules on expected and extracted data. The renewal rules AidLens quotes from a letter are newer and not part of these scores. These results describe this generated set. They do not establish performance on letters from real students. [Full results and method](eval/RESULTS.md)

### Checking the loan math

We independently recomputed the three saved sample plans with standard loan formulas and a month-by-month simulation. The monthly payments matched GradBuddy exactly, and total repaid matched within one cent. This covers fixed-payment plans only. The yearly amounts AidLens shows add up to GradBuddy's total in all three plans, to the dollar. If they ever don't, the page leaves them out. Test requests also showed that GradBuddy spreads a one-time award across four years (Boston's $10,000 scholarship counts as $2,500 a year). The yearly amounts count it in the first year only. Plans remain estimates.

## How it works

1. **Browser.** Plain HTML, CSS and JavaScript run without a build step. [Mozilla pdf.js](https://mozilla.github.io/pdf.js/) renders PDFs locally. The browser resizes the pages before sending them.
2. **Extraction.** The Rust function [`/api/extract`](api/extract.rs) sends page images to [xAI Grok](https://docs.grok.com/) with a JSON schema and `store: false`. It asks [twice at the same time](src/read.rs), and the second request also copies the printed line behind each amount. [Rust checks](src/tidy.rs) handle federal program names, refund signs, totals mistaken for balances and subtotals that would be counted twice. They also find the rule for keeping a grant in its printed line. [Another step](src/compare.rs) lines up the two readings, uses a printed total to settle an amount when it can, and leaves the rest as questions for the student. A request that stays silent for five seconds is sent once more. If only one reading arrives, the page uses it without claiming a second look. Students can cover their name and ID before uploading, then review the extracted figures before requesting a plan.
3. **Review.** [JavaScript rules](public/flags.js) calculate the price, identify issues and generate questions in the browser. Editing an amount does not send the letter back to Grok.
4. **Planning.** [`/api/plan`](api/plan.rs) sends the checked financial details, school, state, major and family contribution to GradBuddy. The [mapping](src/plan.rs) supplies the grants from the letter and a fixed placeholder for the API’s required income field. AidLens does not ask for household income. [Our own calculation](src/years.rs) splits the plan into years. If GradBuddy doesn't answer, it also makes the estimate, and the page says so. For the Minnesota sample, its total debt is within 1% of GradBuddy's and its monthly payment within 6%.

### Limits and saved examples

Plans cover U.S. bachelor’s degrees. Missing costs may require estimates. If a letter lists only a total, the review uses it and the plan explains why GradBuddy estimates the individual costs. AidLens displays estimated monthly payments rounded up to a multiple of $10. Confirm the figures with the college before deciding.

If extraction fails, sample letters have saved readings. If GradBuddy fails, AidLens can show a dated plan when the sample figures and campus match the saved example. Use Minnesota as the home state, Economics as the major and $0 as the annual family contribution. Saved plans leave out the yearly amounts. Any other letter gets our own estimate, which needs housing and food costs or a printed total cost. Loan limits are the [2026–27 federal ones](https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027/vol8/ch4-annual-aggregate-and-lifetime-loan-limits) for dependent students, as most high school seniors are. A lender can still say no.

## Run locally

From the repository root, start the static site with Python 3.

```sh
python -m http.server 8765 --directory public
```

Open [localhost:8765](http://localhost:8765/). This serves the interface and saved examples. Use the live demo for the Rust functions on Vercel.

## Tests

Run the 63 Rust tests and 15 Node tests from the repository root.

```sh
cargo test
node --test "tests/*.test.mjs"
```

Two additional Rust tests call external services and are skipped by default. Run them with `cargo test -- --ignored`. The Grok test uses paid API credits and requires `XAI_API_KEY` in a local `.env` file. See [the example configuration](.env.example).

## Credits

AidLens is open source under the [MIT License](LICENSE). The sample letters and evaluation cases are fictional. The named universities did not issue them. AidLens uses [GradBuddy](https://uat.gradbuddy.io/developers), [xAI](https://docs.grok.com/), [pdf.js under Apache 2.0](public/vendor/pdfjs/LICENSE) and the Rust libraries listed in [Cargo.toml](Cargo.toml).
