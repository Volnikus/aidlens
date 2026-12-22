//! The four years one at a time: what each year costs, what pays for it and what is left to borrow.
//!
//! GradBuddy answers with one total. The same steps here show where that total comes from, count
//! one-time aid only in the year it is paid, and stand in for the plan when GradBuddy doesn't answer.

use crate::plan::{COST_FIELDS, MAX_AMOUNT, PlanRequest};
use crate::{AidItem, AidKind, AwardLetter, CostKind};
use serde::Serialize;
use serde_json::{Value, json};

pub const YEARS: usize = 4;
/// how much prices rise each year when nobody says: between GradBuddy's 3.3% for public colleges and 3.7% for private
const PRICE_GROWTH: f64 = 0.035;
/// the most a dependent student may take in federal loans each year
const FEDERAL_LIMIT: [u32; YEARS] = [5_500, 6_500, 7_500, 7_500];
/// the most all parents together may borrow for one student in Parent PLUS loans, in a year and in total.
/// New in July 2026; before that parents could borrow up to the full cost.
const PARENT_LIMIT: u32 = 20_000;
const PARENT_LIMIT_TOTAL: u32 = 65_000;
/// how much of that can be subsidized, so no interest grows during college
const SUBSIDIZED_LIMIT: [u32; YEARS] = [3_500, 4_500, 5_500, 5_500];
/// undergraduate loans from July 2026 to June 2027
const FEDERAL_RATE: f64 = 0.0652;
/// what GradBuddy assumes for a private loan; Parent PLUS is 9.07% plus a 4% fee, so close to it
const OTHER_RATE: f64 = 0.10;
const REPAY_MONTHS: i32 = 120;
/// GradBuddy's total and ours are the same sum, so they may differ only by rounding
const SAME_TOTAL: f64 = 5.0;

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Year {
    pub cost: u32,
    /// grants and scholarships paid this year
    pub free: u32,
    pub work: u32,
    pub family: u32,
    pub borrow: u32,
    /// the part of `borrow` federal loans in the student's own name can cover
    pub federal: u32,
    /// the part of the rest Parent PLUS loans can cover; only private loans are left after that
    pub parent: u32,
}

/// Free money the student can't count on after the first year: the letter doesn't say it renews, or says "only if".
fn may_stop(aid: &AidItem) -> bool {
    aid.kind.is_gift() && aid.amount > 0 && (aid.renewable.is_none() || (aid.renewable == Some(true) && aid.condition.is_some()))
}

/// Aid that may stop counts every year, or only in the first when `it_stops`.
fn four_years(req: &PlanRequest, first_year: f64, growth: f64, it_stops: bool) -> [Year; YEARS] {
    let gifts = |year: usize| -> u32 {
        let paid = |a: &AidItem| year == 0 || (a.renewable != Some(false) && !(it_stops && may_stop(a)));
        req.letter.aid.iter().filter(|a| a.kind.is_gift() && paid(a)).map(|a| a.amount).sum()
    };
    let work = req.letter.aid.iter().filter(|a| a.kind == AidKind::WorkStudy).map(|a| a.amount).sum();
    // rounding the running total keeps the four years adding up to the rounded sum
    let (mut exact, mut shown) = (0.0, 0);
    let mut parent_left = PARENT_LIMIT_TOTAL;
    std::array::from_fn(|i| {
        exact += first_year * (1.0 + growth).powi(i as i32);
        let cost = exact.round() as u32 - shown;
        shown += cost;
        let free = gifts(i);
        let borrow = cost.saturating_sub(free + work + req.family_pays);
        let federal = borrow.min(FEDERAL_LIMIT[i]);
        let parent = (borrow - federal).min(PARENT_LIMIT).min(parent_left);
        parent_left -= parent;
        Year { cost, free, work, family: req.family_pays, borrow, federal, parent }
    })
}

fn borrowed(years: &[Year]) -> u32 {
    years.iter().map(|y| y.borrow).sum()
}

/// What the page shows about the years, for a known first-year cost.
fn view(req: &PlanRequest, first_year: f64, growth: f64) -> (Value, [Year; YEARS]) {
    let years = four_years(req, first_year, growth, false);
    let if_aid_stops = req.letter.aid.iter().any(may_stop).then(|| borrowed(&four_years(req, first_year, growth, true)));
    (json!({ "years": years, "if_aid_stops": if_aid_stops }), years)
}

/// The years behind GradBuddy's plan, from the costs and price growth it used.
/// Nothing when they don't add up to GradBuddy's own total: two different answers would only confuse.
pub fn behind_plan(req: &PlanRequest, person: &Value, total: f64) -> Option<Value> {
    let first_year = COST_FIELDS.iter().map(|f| person[f].as_f64()).sum::<Option<f64>>()?;
    let growth = person["tuition_increase_rate"].as_f64()?;
    // a cost or growth this large isn't a plan, and the sums below are in whole u32 dollars
    if !(0.0..1e7).contains(&first_year) || !(0.0..0.5).contains(&growth) {
        return None;
    }
    let (view, years) = view(req, first_year, growth);
    ((f64::from(borrowed(&years)) - total).abs() <= SAME_TOTAL).then_some(view)
}

/// One year's full cost from the letter alone, or nothing when it leaves out housing and food.
fn letter_cost(letter: &AwardLetter) -> Option<u32> {
    let lines: u32 = letter.costs.iter().map(|c| c.amount).sum();
    if letter.costs.iter().any(|c| c.kind == CostKind::HousingFood && c.amount > 0) {
        return Some(lines);
    }
    // a printed total above the lines includes what the lines leave out
    letter.cost_total_stated.filter(|total| *total > lines && *total <= MAX_AMOUNT)
}

/// Loans grow from the autumn they are taken until the first payment, half a year after a May graduation.
fn months_before_paying(year: usize) -> f64 {
    50.0 - 12.0 * year as f64
}

/// The same payment every month until the loan is gone.
fn level_payment(balance: f64, rate: f64) -> f64 {
    let month = rate / 12.0;
    balance * month / (1.0 - (1.0 + month).powi(-REPAY_MONTHS))
}

fn monthly_payment(years: &[Year; YEARS], subsidized: bool) -> f64 {
    let owed = |amount: u32, rate: f64, year: usize| f64::from(amount) * (1.0 + rate / 12.0 * months_before_paying(year));
    let (mut federal, mut other) = (0.0, 0.0);
    for (i, y) in years.iter().enumerate() {
        let no_interest_yet = if subsidized { y.federal.min(SUBSIDIZED_LIMIT[i]) } else { 0 };
        federal += f64::from(no_interest_yet) + owed(y.federal - no_interest_yet, FEDERAL_RATE, i);
        other += owed(y.borrow - y.federal, OTHER_RATE, i);
    }
    level_payment(federal, FEDERAL_RATE) + level_payment(other, OTHER_RATE)
}

/// AidLens's own plan, for when GradBuddy doesn't answer. Same shape as `plan::plan_view`,
/// without what only GradBuddy knows: the salary, whether it fits a budget, and how to close the gap.
pub fn estimate(req: &PlanRequest) -> Option<Value> {
    let (mut plan, years) = view(req, f64::from(letter_cost(&req.letter)?), PRICE_GROWTH);
    let total = borrowed(&years);
    let monthly = monthly_payment(&years, req.letter.aid.iter().any(|a| a.kind == AidKind::SubsidizedLoan && a.amount > 0));
    let assumed = format!(
        "This assumes prices rise {}% a year, federal loans cost {}% interest, other loans cost {}%, and you pay everything back in {} years.",
        percent(PRICE_GROWTH), percent(FEDERAL_RATE), percent(OTHER_RATE), REPAY_MONTHS / 12
    );
    let rest = json!({
        "source": "aidlens",
        "feasible": null,
        "college_name": req.letter.college_name,
        "title": if total > 0 { "What four years would add up to" } else { "No loans needed" },
        "borrowed": total,
        "monthly_payment": monthly.round(),
        "total_repaid": (monthly * f64::from(REPAY_MONTHS)).round(),
        "details": if total > 0 { vec![assumed] } else { vec![] },
    });
    plan.as_object_mut()?.extend(rest.as_object()?.clone());
    Some(plan)
}

/// 0.035 -> "3.5"
fn percent(rate: f64) -> f64 {
    (rate * 10_000.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(sample: &str) -> PlanRequest {
        PlanRequest {
            letter: serde_json::from_str(sample).unwrap(),
            home_state: "MN".into(),
            major: "Economics".into(),
            college: None,
            family_pays: 0,
        }
    }

    const MINNESOTA: &str = include_str!("../public/samples/letter-1.json");
    const BOSTON: &str = include_str!("../public/samples/letter-2.json");
    const ARIZONA: &str = include_str!("../public/samples/letter-3.json");

    /// the costs and price growth in the three saved GradBuddy plans
    fn person(tuition: u32, room_and_board: u32, other_expenses: u32, growth: f64) -> Value {
        json!({ "tuition": tuition, "room_and_board": room_and_board, "other_expenses": other_expenses, "tuition_increase_rate": growth })
    }

    fn column(view: &Value, field: &str) -> Vec<u64> {
        view["years"].as_array().unwrap().iter().map(|y| y[field].as_u64().unwrap()).collect()
    }

    #[test]
    fn years_add_up_to_gradbuddys_totals() {
        let saved = [
            (MINNESOTA, person(17850, 12400, 3700, 0.033), 92471.0),
            (BOSTON, person(75944, 21211, 3440, 0.037), 331268.0),
            (ARIZONA, person(13200, 18422, 5776, 0.033), 105961.07),
        ];
        for (letter, person, total) in saved {
            let view = behind_plan(&request(letter), &person, total).expect("the same total as GradBuddy");
            assert_eq!(column(&view, "borrow").iter().sum::<u64>(), total as u64);
        }
    }

    #[test]
    fn first_year_is_the_real_price_minus_the_job() {
        let view = behind_plan(&request(MINNESOTA), &person(17850, 12400, 3700, 0.033), 92471.0).unwrap();
        assert_eq!(view["years"][0], json!({ "cost": 33950, "free": 10050, "work": 2500, "family": 0, "borrow": 21400, "federal": 5500, "parent": 15900 }));
        assert_eq!(column(&view, "federal"), [5500, 6500, 7500, 7500]);
        assert_eq!(view["if_aid_stops"], Value::Null); // this letter says every grant renews
    }

    #[test]
    fn parents_can_only_borrow_so_much() {
        // Minnesota stays under $20,000 a year and still runs into the $65,000 total in year 4
        let view = behind_plan(&request(MINNESOTA), &person(17850, 12400, 3700, 0.033), 92471.0).unwrap();
        assert_eq!(column(&view, "parent"), [15900, 16020, 16178, 65000 - 15900 - 16020 - 16178]);
        let view = behind_plan(&request(BOSTON), &person(75944, 21211, 3440, 0.037), 331268.0).unwrap();
        assert_eq!(column(&view, "parent"), [20000, 20000, 20000, 5000]);
        // nothing to borrow, nothing to split
        let mut req = request(MINNESOTA);
        req.family_pays = 60_000;
        assert_eq!(column(&estimate(&req).unwrap(), "parent"), [0, 0, 0, 0]);
    }

    #[test]
    fn one_time_aid_counts_only_in_its_year() {
        let view = behind_plan(&request(BOSTON), &person(75944, 21211, 3440, 0.037), 331268.0).unwrap();
        assert_eq!(column(&view, "free"), [28000, 18000, 18000, 18000]);
    }

    #[test]
    fn unclear_aid_is_also_counted_as_stopping() {
        // $12,800 a year that may stop after the first: three more years to borrow it
        let view = behind_plan(&request(ARIZONA), &person(13200, 18422, 5776, 0.033), 105961.07).unwrap();
        assert_eq!(view["if_aid_stops"], 105961 + 3 * 12800);
    }

    #[test]
    fn aid_with_a_condition_may_stop_too() {
        let mut req = request(MINNESOTA);
        req.letter.aid[2].condition = Some("renewable with a 3.0 GPA".into()); // $1,750 a year
        let view = behind_plan(&req, &person(17850, 12400, 3700, 0.033), 92471.0).unwrap();
        assert_eq!(view["if_aid_stops"], 92471 + 3 * 1750);
        // one-time aid stops anyway, and the plan already counts on that
        let mut req = request(BOSTON);
        req.letter.aid[0].condition = Some("first year only, 3.0 GPA required".into());
        assert_eq!(behind_plan(&req, &person(75944, 21211, 3440, 0.037), 331268.0).unwrap()["if_aid_stops"], Value::Null);
    }

    #[test]
    fn years_that_disagree_with_gradbuddy_stay_hidden() {
        let req = request(MINNESOTA);
        assert!(behind_plan(&req, &person(17850, 12400, 3700, 0.033), 95000.0).is_none());
        assert!(behind_plan(&req, &json!({ "tuition": 17850 }), 92471.0).is_none());
        assert!(behind_plan(&req, &person(17850, 12400, 3700, 9.0), 92471.0).is_none());
        assert!(behind_plan(&req, &Value::Null, 92471.0).is_none());
    }

    #[test]
    fn own_estimate_stays_close_to_gradbuddy() {
        let plan = estimate(&request(MINNESOTA)).unwrap();
        assert_eq!(plan["source"], "aidlens");
        assert_eq!(plan["feasible"], Value::Null); // no salary, so no opinion about the budget
        let close = |field: &str, theirs: f64, within: f64| {
            let ours = plan[field].as_f64().unwrap();
            assert!((ours / theirs - 1.0).abs() < within, "{field}: ours {ours}, GradBuddy {theirs}");
        };
        close("borrowed", 92471.0, 0.01);
        close("monthly_payment", 1353.0, 0.07);
        close("total_repaid", 175373.0, 0.07);
        assert_eq!(column(&plan, "borrow").iter().sum::<u64>(), plan["borrowed"].as_u64().unwrap());
        assert_eq!(plan["details"][0], "This assumes prices rise 3.5% a year, federal loans cost 6.52% interest, other loans cost 10%, and you pay everything back in 10 years.");
    }

    #[test]
    fn no_estimate_without_housing_and_food() {
        assert!(estimate(&request(ARIZONA)).is_none()); // tuition only
        assert!(estimate(&request(BOSTON)).is_none()); // no costs at all
        let mut total_only = request(BOSTON);
        total_only.letter.cost_total_stated = Some(90_000);
        assert_eq!(estimate(&total_only).unwrap()["years"][0]["cost"], 90_000);
        total_only.letter.cost_total_stated = Some(u32::MAX);
        assert!(estimate(&total_only).is_none());
    }

    #[test]
    fn aid_above_the_cost_leaves_nothing_to_borrow() {
        let mut req = request(MINNESOTA);
        req.family_pays = 60_000;
        let plan = estimate(&req).unwrap();
        assert_eq!((&plan["borrowed"], &plan["monthly_payment"], &plan["total_repaid"]), (&json!(0), &json!(0.0), &json!(0.0)));
        assert_eq!(plan["title"], "No loans needed");
    }

    #[test]
    fn subsidized_loans_cost_less() {
        let years = four_years(&request(MINNESOTA), 20_000.0, 0.0, false);
        assert!(monthly_payment(&years, true) < monthly_payment(&years, false));
        // $10,000 at 10% over ten years is $132.15 a month in any loan table
        assert!((level_payment(10_000.0, 0.10) - 132.15).abs() < 0.01);
    }
}
