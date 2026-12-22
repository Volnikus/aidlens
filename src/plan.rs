//! Turning a checked award letter into a GradBuddy 4-year repayment plan.

use crate::{AidKind, AwardLetter, years};
use serde::Deserialize;
use serde_json::{Value, json};

pub const GRADBUDDY_URL: &str = "https://plan.gradbuddy.io/v1/plan";

/// GradBuddy requires family_income only to estimate grants. The letter's grants replace that
/// estimate, so the value doesn't change the plan (checked: $30k and $150k gave identical plans).
/// We never ask families for their income.
const PLACEHOLDER_FAMILY_INCOME: u32 = 150_000;
/// no single line of a letter is this big; also keeps the u32 sums far from overflowing
pub(crate) const MAX_AMOUNT: u32 = 1_000_000;
/// it answers in about a second; after this, AidLens estimates the plan itself
const GRADBUDDY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(12);
/// GradBuddy's names for the three kinds of cost, see `CostKind::plan_field`
pub(crate) const COST_FIELDS: [&str; 3] = ["tuition", "room_and_board", "other_expenses"];

#[derive(Debug, Deserialize)]
pub struct PlanRequest {
    pub letter: AwardLetter,
    /// two-letter US state the student lives in
    pub home_state: String,
    pub major: String,
    /// IPEDS id the student picked when the letter's college name wasn't an exact match
    #[serde(default)]
    pub college: Option<String>,
    /// dollars a year the family can pay
    #[serde(default)]
    pub family_pays: u32,
}

pub enum PlanOutcome {
    /// what the page shows
    Plan(Value),
    /// GradBuddy didn't know the college or major and offered close matches
    Pick(Value),
    /// GradBuddy can't plan these inputs, e.g. a college with no bachelor's degree
    Refused(String),
}

impl PlanRequest {
    pub fn check(&self) -> Result<(), String> {
        let state_ok = self.home_state.len() == 2 && self.home_state.bytes().all(|b| b.is_ascii_uppercase());
        if !state_ok {
            return Err("Pick your home state.".into());
        }
        if self.major.trim().is_empty() || self.major.len() > 120 {
            return Err("Type the major you plan to study.".into());
        }
        let college = self.college.as_deref().unwrap_or(&self.letter.college_name);
        if college.trim().is_empty() || college.len() > 200 {
            return Err("Add the college name in step 2.".into());
        }
        if self.letter.aid.len() + self.letter.costs.len() > 60 {
            return Err("The letter has too many lines.".into());
        }
        let amounts = self.letter.costs.iter().map(|c| c.amount).chain(self.letter.aid.iter().map(|a| a.amount));
        if amounts.chain([self.family_pays]).any(|a| a > MAX_AMOUNT) {
            return Err("An amount looks too large. Check for extra zeros.".into());
        }
        Ok(())
    }
}

pub fn gradbuddy_request(req: &PlanRequest) -> Value {
    let letter = &req.letter;
    let aid = |kind: AidKind| -> u32 { letter.aid.iter().filter(|a| a.kind == kind).map(|a| a.amount).sum() };
    let scholarships: Vec<Value> = letter
        .aid
        .iter()
        .filter(|a| a.kind.is_gift())
        // the page tells the student we assume aid repeats when the letter doesn't say
        .map(|a| json!({ "name": a.label, "amount": a.amount, "is_recurring": a.renewable.unwrap_or(true) }))
        .collect();
    let mut person = json!({
        "college": req.college.as_deref().unwrap_or(&letter.college_name),
        "major": req.major.trim(),
        "degree_type": "bachelors",
        "state": req.home_state,
        "family_income": PLACEHOLDER_FAMILY_INCOME,
        "parent_contribution": req.family_pays,
        "student_employment_contribution": aid(AidKind::WorkStudy),
        // eligibility comes from the letter, not from an income estimate
        "subsidized_loan_eligible": aid(AidKind::SubsidizedLoan) > 0,
        "scholarships": scholarships,
    });
    // send only the costs the letter lists; GradBuddy estimates the rest and says which
    for field in COST_FIELDS {
        let total: u32 = letter.costs.iter().filter(|c| c.kind.plan_field() == field).map(|c| c.amount).sum();
        if total > 0 {
            person[field] = json!(total);
        }
    }
    json!({ "person": person })
}

/// The parts of GradBuddy's answer the page shows, plus our own look at each of the four years.
pub fn plan_view(gb: &Value, req: &PlanRequest) -> Value {
    let feasible = gb["outcome"]["kind"] == "plan";
    let (borrowed, monthly, total_repaid) = if feasible {
        // a "no-loans" plan has no payment in its headline
        let monthly = if gb["headline"]["kind"] == "no-loans" { json!(0) } else { gb["headline"]["monthly_payment"].clone() };
        (gb["result"]["total_borrowed"].clone(), monthly, gb["result"]["total_cost"].clone())
    } else {
        // over budget: show the cheapest fixed payment that would still work
        let cheapest = &gb["lowest_fixed_payment"];
        (gb["outcome"]["borrowed_if_funded"]["borrowed"].clone(), cheapest["monthly_payment"].clone(), cheapest["result"]["total_cost"].clone())
    };
    let filled = gb["defaults"]["filled"].as_array();
    let estimated: Vec<&str> = COST_FIELDS
        .into_iter()
        .filter(|f| filled.is_some_and(|list| list.iter().any(|x| x == f)))
        .collect();
    // only ever link to GradBuddy itself
    let link = gb["link"]["url"]
        .as_str()
        .filter(|u| u.starts_with("https://uat.gradbuddy.io/") || u.starts_with("https://gradbuddy.io/"));
    let person = &gb["person"];
    let by_year = borrowed.as_f64().and_then(|total| years::behind_plan(req, person, total)).unwrap_or_default();
    json!({
        "source": "gradbuddy",
        "feasible": feasible,
        "college_name": gb["context"]["college_name"],
        "title": gb["explanation"]["title"],
        "lead": gb["explanation"]["lead"],
        "details": gb["explanation"]["details"],
        "fixes": gb["explanation"]["fixes"],
        "borrowed": borrowed,
        "monthly_payment": monthly,
        "total_repaid": total_repaid,
        "loans": gb["headline"]["breakdown"]["loans"],
        "starting_salary": person["starting_income"],
        "salary_year": person["starting_income_source"]["data_year"],
        "estimated": estimated,
        "link": link,
        "years": by_year["years"],
        "if_aid_stops": by_year["if_aid_stops"],
    })
}

/// GradBuddy's "did you mean" answer for an unknown college or major.
pub fn suggestions(gb: &Value) -> Option<Value> {
    let field = gb["field"].as_str().filter(|f| *f == "college" || *f == "major")?;
    let closest: Vec<Value> = gb["closest"]
        .as_array()?
        .iter()
        .take(5)
        .filter_map(|c| Some(json!({ "value": c["value"].as_str()?, "label": c["label"].as_str()? })))
        .collect();
    Some(json!({ "field": field, "closest": closest }))
}

pub async fn fetch_plan(client: &reqwest::Client, req: &PlanRequest) -> Result<PlanOutcome, String> {
    let request = gradbuddy_request(req);
    let send = || client.post(GRADBUDDY_URL).json(&request).timeout(GRADBUDDY_TIMEOUT).send();
    // a hiccup or a dropped connection gets one more try; a timeout doesn't, the student has waited long enough
    let mut res = send().await;
    if res.as_ref().map_or_else(|e| !e.is_timeout(), |r| r.status().is_server_error()) {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        res = send().await;
    }
    let res = res.map_err(|e| format!("GradBuddy didn't answer: timeout {}, connect {}", e.is_timeout(), e.is_connect()))?;
    let status = res.status();
    let body: Value = res.json().await.map_err(|_| format!("GradBuddy sent something that isn't JSON ({status})"))?;
    read_answer(status, &body, req)
}

fn read_answer(status: reqwest::StatusCode, body: &Value, req: &PlanRequest) -> Result<PlanOutcome, String> {
    if status.is_success() {
        // an answer without an outcome isn't a plan, and showing it would look like one
        if body["outcome"]["kind"].as_str().is_none() {
            // answers repeat the family's numbers, so the log only gets the names of the fields
            let fields: Vec<&String> = body.as_object().into_iter().flat_map(|o| o.keys()).collect();
            return Err(format!("GradBuddy's answer has no plan, only {fields:?}"));
        }
        return Ok(PlanOutcome::Plan(plan_view(body, req)));
    }
    if status.is_client_error() {
        if let Some(pick) = suggestions(body) {
            return Ok(PlanOutcome::Pick(pick));
        }
        // retrying won't help; GradBuddy's own sentence says what is wrong
        let reason = body["error"].as_str().unwrap_or("GradBuddy couldn't use these numbers.");
        return Ok(PlanOutcome::Refused(reason.chars().take(300).collect()));
    }
    Err(format!("GradBuddy returned {status}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(sample: &str) -> PlanRequest {
        PlanRequest {
            letter: serde_json::from_str(sample).unwrap(),
            home_state: "MN".into(),
            major: " Economics ".into(),
            college: None,
            family_pays: 0,
        }
    }

    const LETTER_1: &str = include_str!("../public/samples/letter-1.json");
    const LETTER_2: &str = include_str!("../public/samples/letter-2.json");
    const LETTER_3: &str = include_str!("../public/samples/letter-3.json");

    #[test]
    fn request_uses_the_letter_numbers() {
        let person = &gradbuddy_request(&request(LETTER_1))["person"];
        assert_eq!(person["college"], "University of Minnesota-Twin Cities");
        assert_eq!(person["major"], "Economics");
        assert_eq!(person["tuition"], 17850);
        assert_eq!(person["room_and_board"], 12400);
        assert_eq!(person["other_expenses"], 1000 + 900 + 1800);
        assert_eq!(person["student_employment_contribution"], 2500);
        assert_eq!(person["subsidized_loan_eligible"], true);
        // grants and scholarships only: loans and Parent PLUS are not free money
        let names: Vec<&str> = person["scholarships"].as_array().unwrap().iter().map(|s| s["name"].as_str().unwrap()).collect();
        assert_eq!(names, ["Federal Pell Grant", "Minnesota State Grant", "U Promise Scholarship"]);
    }

    #[test]
    fn missing_costs_are_left_to_gradbuddy() {
        let asu = &gradbuddy_request(&request(LETTER_3))["person"];
        assert_eq!(asu["tuition"], 13200);
        assert!(asu.get("room_and_board").is_none() && asu.get("other_expenses").is_none());
        assert_eq!(asu["subsidized_loan_eligible"], false);
        // renewal not stated on the letter -> assumed to repeat
        assert!(asu["scholarships"].as_array().unwrap().iter().all(|s| s["is_recurring"] == true));

        let bu = &gradbuddy_request(&request(LETTER_2))["person"];
        assert!(bu.get("tuition").is_none());
        assert_eq!(bu["scholarships"][0]["is_recurring"], false); // "first year only"
    }

    #[test]
    fn picked_college_and_family_money_are_sent() {
        let mut req = request(LETTER_3);
        req.college = Some("104151".into());
        req.family_pays = 4000;
        let person = &gradbuddy_request(&req)["person"];
        assert_eq!(person["college"], "104151");
        assert_eq!(person["parent_contribution"], 4000);
    }

    #[test]
    fn check_rejects_bad_input() {
        assert!(request(LETTER_1).check().is_ok());
        for state in ["", "mn", "MNN", "M1"] {
            let mut req = request(LETTER_1);
            req.home_state = state.into();
            assert!(req.check().is_err(), "state {state:?}");
        }
        let mut req = request(LETTER_1);
        req.major = "  ".into();
        assert!(req.check().is_err());
        req.major = "x".repeat(121);
        assert!(req.check().is_err());

        let mut req = request(LETTER_1);
        req.letter.aid[0].amount = MAX_AMOUNT;
        assert!(req.check().is_ok());
        req.letter.aid[0].amount = MAX_AMOUNT + 1;
        assert!(req.check().is_err());
        let mut req = request(LETTER_1);
        req.family_pays = MAX_AMOUNT + 1;
        assert!(req.check().is_err());
    }

    #[test]
    fn view_of_a_plan_that_fits() {
        let gb = json!({
            "outcome": { "kind": "plan" },
            "headline": { "total_borrowed": 105961.07, "monthly_payment": 1754.62,
                          "breakdown": { "loans": [{ "name": "Federal, unsubsidized", "borrowed": 26715 }] } },
            "result": { "total_borrowed": 105961.07, "total_cost": 189012.45 },
            "explanation": { "title": "Borrow $105,961.", "lead": "lead", "details": ["d"], "fixes": [] },
            "person": { "starting_income": 105277, "starting_income_source": { "data_year": 2022 } },
            "defaults": { "filled": ["starting_income", "room_and_board", "other_expenses"] },
            "context": { "college_name": "Arizona State University Campus Immersion" },
            "link": { "url": "https://uat.gradbuddy.io/undergrad-planner?plan=abc" }
        });
        let view = plan_view(&gb, &request(LETTER_1));
        assert_eq!(view["feasible"], true);
        assert_eq!(view["borrowed"], 105961.07);
        assert_eq!(view["monthly_payment"], 1754.62);
        assert_eq!(view["total_repaid"], 189012.45);
        assert_eq!(view["estimated"], json!(["room_and_board", "other_expenses"]));
        assert_eq!(view["loans"][0]["borrowed"], 26715);
        assert_eq!(view["link"], "https://uat.gradbuddy.io/undergrad-planner?plan=abc");
    }

    #[test]
    fn view_of_a_plan_over_budget() {
        let gb = json!({
            "outcome": { "kind": "no-plan", "borrowed_if_funded": { "borrowed": 92471 } },
            "lowest_fixed_payment": { "monthly_payment": 1353, "result": { "total_cost": 175373.33 } },
            "explanation": { "title": "Paying this back would take more than your budget" },
            "link": { "url": "javascript:alert(1)" }
        });
        let view = plan_view(&gb, &request(LETTER_1));
        assert_eq!(view["feasible"], false);
        assert_eq!(view["borrowed"], 92471);
        assert_eq!(view["monthly_payment"], 1353);
        assert_eq!(view["total_repaid"], 175373.33);
        assert_eq!(view["link"], Value::Null);
    }

    #[test]
    fn view_of_a_plan_with_no_loans() {
        // live GradBuddy shape when grants cover everything
        let gb = json!({
            "outcome": { "kind": "plan" },
            "headline": { "kind": "no-loans" },
            "result": { "total_borrowed": 0, "total_cost": 0 },
            "explanation": { "title": "No loans needed" }
        });
        let view = plan_view(&gb, &request(LETTER_1));
        assert_eq!(view["feasible"], true);
        assert_eq!(view["borrowed"], 0);
        assert_eq!(view["monthly_payment"], 0);
        assert_eq!(view["total_repaid"], 0);
    }

    #[test]
    fn answers_map_to_outcomes() {
        use reqwest::StatusCode;
        let req = request(LETTER_1);
        let plan = json!({ "outcome": { "kind": "plan" }, "explanation": { "title": "No loans needed" } });
        assert!(matches!(read_answer(StatusCode::OK, &plan, &req), Ok(PlanOutcome::Plan(_))));
        assert!(read_answer(StatusCode::OK, &json!({}), &req).is_err());
        assert!(read_answer(StatusCode::OK, &json!({ "outcome": {} }), &req).is_err());
        let unknown_major = json!({ "field": "major", "closest": [{ "value": "Economics", "label": "Economics" }] });
        assert!(matches!(read_answer(StatusCode::BAD_REQUEST, &unknown_major, &req), Ok(PlanOutcome::Pick(_))));
        // live GradBuddy answer for a two-year college
        let no_bachelors = json!({ "error": "Arizona Western College does not award a bachelors degree. It awards: associates.",
                                   "field": "degree_type", "closest": [{ "value": "associates", "label": "Associate's (2 years)" }] });
        match read_answer(StatusCode::BAD_REQUEST, &no_bachelors, &req) {
            Ok(PlanOutcome::Refused(reason)) => assert!(reason.contains("does not award a bachelors degree")),
            _ => panic!("a college without bachelor's degrees should be refused with GradBuddy's reason"),
        }
        assert!(read_answer(StatusCode::BAD_GATEWAY, &json!({ "error": "down" }), &req).is_err());
    }

    #[test]
    fn suggestions_only_for_college_or_major() {
        let gb = json!({ "error": "unknown", "field": "college",
                         "closest": [{ "value": "104151", "label": "Arizona State University Campus Immersion" }] });
        assert_eq!(suggestions(&gb).unwrap(), json!({ "field": "college",
            "closest": [{ "value": "104151", "label": "Arizona State University Campus Immersion" }] }));
        assert!(suggestions(&json!({ "error": "x", "field": "family_income" })).is_none());
    }

    #[tokio::test]
    #[ignore = "calls the real GradBuddy API (free): cargo test -- --ignored"]
    async fn gradbuddy_plans_the_samples() {
        let client = reqwest::Client::new();
        let PlanOutcome::Plan(view) = fetch_plan(&client, &request(LETTER_1)).await.unwrap() else {
            panic!("expected a plan for letter 1");
        };
        assert!(view["borrowed"].as_f64().unwrap() > 0.0);
        assert!(view["title"].as_str().is_some());

        let mut asu = request(LETTER_3);
        asu.home_state = "AZ".into();
        asu.major = "Computer Science".into();
        let PlanOutcome::Pick(pick) = fetch_plan(&client, &asu).await.unwrap() else {
            panic!("expected GradBuddy to ask which Arizona State campus");
        };
        assert_eq!(pick["field"], "college");
        assert!(pick["closest"].as_array().unwrap().iter().any(|c| c["value"] == "104151"));
    }
}
