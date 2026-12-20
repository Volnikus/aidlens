//! Reading a college financial aid letter with Grok and checking what comes back.

pub mod plan;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use vercel_runtime::{Error, Response};

/// JSON reply for the Vercel functions
pub fn json_response(status: u16, body: Value) -> Result<Response<Value>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json")
        .body(body)?)
}

pub fn error_response(status: u16, error: &str) -> Result<Response<Value>, Error> {
    json_response(status, json!({ "error": error }))
}

pub const GROK_URL: &str = "https://api.grok.com/v1/responses";
pub const GROK_MODEL: &str = "grok-4.20-0309-non-reasoning";
pub const MAX_PAGES: usize = 3;
/// data URL length per page; 3 pages stay under Vercel's 4.5 MB request limit
pub const MAX_PAGE_LEN: usize = 1_400_000;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AwardLetter {
    pub college_name: String,
    pub academic_year: Option<String>,
    pub costs: Vec<CostItem>,
    pub cost_total_stated: Option<u32>,
    pub aid: Vec<AidItem>,
    pub aid_total_stated: Option<u32>,
    pub bottom_line: Option<StatedLine>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CostItem {
    pub label: String,
    pub amount: u32,
    /// per-term amounts copied from the letter; code adds them up (the model mis-added them in tests)
    #[serde(default, skip_serializing)]
    pub term_amounts: Vec<u32>,
    pub kind: CostKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CostKind {
    TuitionFees,
    HousingFood,
    BooksSupplies,
    Transportation,
    Personal,
    Other,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AidItem {
    pub label: String,
    pub amount: u32,
    /// per-term amounts copied from the letter; code adds them up (the model mis-added them in tests)
    #[serde(default, skip_serializing)]
    pub term_amounts: Vec<u32>,
    pub kind: AidKind,
    pub renewable: Option<bool>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AidKind {
    Grant,
    Scholarship,
    WorkStudy,
    SubsidizedLoan,
    UnsubsidizedLoan,
    ParentPlusLoan,
    PrivateLoan,
    Other,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StatedLine {
    pub label: String,
    /// negative when the letter promises a refund or credit
    pub amount: i64,
}

const COST_KINDS: [&str; 6] = ["tuition_fees", "housing_food", "books_supplies", "transportation", "personal", "other"];
const AID_KINDS: [&str; 8] = [
    "grant",
    "scholarship",
    "work_study",
    "subsidized_loan",
    "unsubsidized_loan",
    "parent_plus_loan",
    "private_loan",
    "other",
];

const INSTRUCTIONS: &str = "You read US college financial aid award letters and copy their contents into JSON. \
Copy what the letter says. Do not calculate, estimate or invent anything.
Rules:
- Amounts are whole US dollars for the full academic year. If the letter only shows amounts per term (like Fall and Spring), copy each term's amount into term_amounts in order and put their sum in amount; otherwise term_amounts is an empty list.
- costs: every cost line on the letter (tuition, fees, housing, food, books, transportation, personal, other). Never include a total as a line. If the letter shows no costs, return an empty list.
- aid: every aid line on the letter, with the label copied exactly. Never include a total as a line.
- aid kind: classify what the money really is, not what the letter calls it. A loan is a loan even if the letter calls it an award. \
Direct Subsidized -> subsidized_loan. Direct Unsubsidized -> unsubsidized_loan. Parent PLUS -> parent_plus_loan. \
Private or alternative loans -> private_loan. Work-study -> work_study. Pell, state and college grants -> grant. Merit or named scholarships -> scholarship.
- renewable: true only if the letter says the award renews each year; false if it says one-time or first year only; null if the letter does not say.
- cost_total_stated and aid_total_stated: the totals printed on the letter, or null if there are none.
- bottom_line: the final amount the letter says the student owes or will get back, with its label copied. \
Use a negative amount for a refund or credit balance. null if the letter states no such amount. A total of aid is not a bottom line.
- If the image is not a financial aid letter, return an empty college_name and empty lists.";

/// JSON schema Grok must follow; mirrors AwardLetter
pub fn letter_schema() -> Value {
    let nullable = |t: &str| json!({ "type": [t, "null"] });
    json!({
        "type": "object",
        "properties": {
            "college_name": { "type": "string" },
            "academic_year": nullable("string"),
            "costs": { "type": "array", "items": {
                "type": "object",
                "properties": {
                    "label": { "type": "string" },
                    "amount": { "type": "integer", "minimum": 0 },
                    "term_amounts": { "type": "array", "items": { "type": "integer", "minimum": 0 } },
                    "kind": { "type": "string", "enum": COST_KINDS }
                },
                "required": ["label", "amount", "kind", "term_amounts"]
            }},
            "cost_total_stated": nullable("integer"),
            "aid": { "type": "array", "items": {
                "type": "object",
                "properties": {
                    "label": { "type": "string" },
                    "amount": { "type": "integer", "minimum": 0 },
                    "term_amounts": { "type": "array", "items": { "type": "integer", "minimum": 0 } },
                    "kind": { "type": "string", "enum": AID_KINDS },
                    "renewable": nullable("boolean")
                },
                "required": ["label", "amount", "kind", "renewable", "term_amounts"]
            }},
            "aid_total_stated": nullable("integer"),
            "bottom_line": {
                "type": ["object", "null"],
                "properties": { "label": { "type": "string" }, "amount": { "type": "integer" } },
                "required": ["label", "amount"]
            }
        },
        "required": ["college_name", "academic_year", "costs", "cost_total_stated", "aid", "aid_total_stated", "bottom_line"]
    })
}

pub fn grok_request(pages: &[String]) -> Value {
    let mut content: Vec<Value> = pages
        .iter()
        .map(|url| json!({ "type": "input_image", "image_url": url, "detail": "high" }))
        .collect();
    content.push(json!({ "type": "input_text", "text": "Extract this financial aid letter." }));
    json!({
        "model": GROK_MODEL,
        "store": false, // xAI keeps requests for 30 days unless told not to
        "instructions": INSTRUCTIONS,
        "input": [{ "role": "user", "content": content }],
        "text": { "format": { "type": "json_schema", "name": "award_letter", "schema": letter_schema(), "strict": true } }
    })
}

pub fn parse_grok_response(body: &Value) -> Result<AwardLetter, String> {
    let text = body["output"]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|item| item["content"].as_array().into_iter().flatten())
        .find(|part| part["type"] == "output_text")
        .and_then(|part| part["text"].as_str())
        .ok_or("no output_text in Grok response")?;
    let mut letter: AwardLetter =
        serde_json::from_str(text).map_err(|e| format!("Grok output doesn't match the letter format: {e}"))?;
    // the model sometimes reports "your total award" as the bottom line; that's aid, not what the family owes
    let aid_sum: i64 = letter.aid.iter().map(|a| i64::from(a.amount)).sum();
    let aid_total = letter.aid_total_stated.map(i64::from);
    if letter.bottom_line.as_ref().is_some_and(|b| b.amount == aid_sum || Some(b.amount) == aid_total) {
        letter.bottom_line = None;
    }
    // federal program names are unambiguous, so code decides their type, not the model
    // (in testing the model once read "Direct Subsidized Award" as a grant)
    // per-term letters: code does the adding, not the model
    for c in &mut letter.costs {
        if !c.term_amounts.is_empty() {
            c.amount = c.term_amounts.iter().sum();
        }
    }
    for a in &mut letter.aid {
        if !a.term_amounts.is_empty() {
            a.amount = a.term_amounts.iter().sum();
        }
    }
    for item in &mut letter.aid {
        if let Some(kind) = federal_kind(&item.label) {
            item.kind = kind;
        }
    }
    // a refund or credit balance is money back, so it must be negative (the model once dropped the sign)
    if let Some(b) = letter.bottom_line.as_mut() {
        let label = b.label.to_lowercase();
        if b.amount > 0 && (label.contains("refund") || label.contains("credit balance")) {
            b.amount = -b.amount;
        }
    }
    Ok(letter)
}

fn federal_kind(label: &str) -> Option<AidKind> {
    let l = label.to_lowercase();
    let words: Vec<&str> = l.split(|c: char| !c.is_alphanumeric()).collect();
    let federal_loan = ["direct", "stafford", "federal", "loan"].iter().any(|w| words.contains(w));
    if federal_loan && words.contains(&"unsubsidized") {
        Some(AidKind::UnsubsidizedLoan)
    } else if federal_loan && words.contains(&"subsidized") {
        Some(AidKind::SubsidizedLoan)
    } else if words.contains(&"plus") && words.contains(&"parent") {
        Some(AidKind::ParentPlusLoan)
    } else if (words.contains(&"work") && words.contains(&"study")) || words.contains(&"fws") {
        // any dash or space between the words: photos come back with "Work–Study" too
        Some(AidKind::WorkStudy)
    } else {
        None
    }
}

pub fn check_pages(pages: &[String]) -> Result<(), String> {
    if pages.is_empty() || pages.len() > MAX_PAGES {
        return Err(format!("send 1 to {MAX_PAGES} pages"));
    }
    const TYPES: [&str; 3] = ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"];
    for page in pages {
        if !TYPES.iter().any(|t| page.starts_with(t)) {
            return Err("pages must be PNG, JPEG or WebP images".into());
        }
        if page.len() > MAX_PAGE_LEN {
            return Err("a page is too large, try a smaller photo".into());
        }
    }
    Ok(())
}

pub async fn extract(client: &reqwest::Client, key: &str, pages: &[String]) -> Result<AwardLetter, String> {
    let request = grok_request(pages);
    let send = || {
        client
            .post(GROK_URL)
            .bearer_auth(key)
            .json(&request)
            .timeout(std::time::Duration::from_secs(45))
            .send()
    };
    let mut res = send().await.map_err(|e| format!("Grok request failed: {e}"))?;
    // xAI sometimes answers 502/503 for a moment (seen once in 48 test reads); one more try usually works.
    // Timeouts are not retried, so a request stays within the function's time limit.
    if res.status().is_server_error() {
        eprintln!("grok answered {}, trying once more", res.status());
        res = send().await.map_err(|e| format!("Grok request failed: {e}"))?;
    }
    let status = res.status();
    let body: Value = res.json().await.map_err(|e| format!("Grok sent non-JSON ({status}): {e}"))?;
    if !status.is_success() {
        // keep logs short: error bodies can echo parts of the student's letter
        let detail: String = body.to_string().chars().take(200).collect();
        return Err(format!("Grok returned {status}: {detail}"));
    }
    if let Some(ticks) = body["usage"]["cost_in_usd_ticks"].as_i64() {
        eprintln!("grok cost: ${:.5}", ticks as f64 / 1e10);
    }
    parse_grok_response(&body)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLES: [&str; 3] = [
        include_str!("../public/samples/letter-1.json"),
        include_str!("../public/samples/letter-2.json"),
        include_str!("../public/samples/letter-3.json"),
    ];

    fn sample(n: usize) -> AwardLetter {
        serde_json::from_str(SAMPLES[n - 1]).unwrap()
    }

    #[test]
    fn samples_match_the_letter_type() {
        for n in 1..=3 {
            sample(n);
        }
    }

    #[test]
    fn schema_enums_match_rust_enums() {
        for k in COST_KINDS {
            serde_json::from_value::<CostKind>(json!(k)).unwrap();
        }
        for k in AID_KINDS {
            serde_json::from_value::<AidKind>(json!(k)).unwrap();
        }
    }

    #[test]
    fn parses_grok_output_text() {
        let body = json!({ "output": [
            { "type": "reasoning", "summary": [] },
            { "type": "message", "content": [{ "type": "output_text", "text": SAMPLES[0] }] }
        ]});
        assert_eq!(parse_grok_response(&body).unwrap(), sample(1));
    }

    #[test]
    fn drops_aid_total_posing_as_bottom_line() {
        let mut letter: Value = serde_json::from_str(SAMPLES[1]).unwrap();
        letter["bottom_line"] = json!({ "label": "Your total award:", "amount": 36500 });
        let body = json!({ "output": [{ "type": "message", "content": [{ "type": "output_text", "text": letter.to_string() }] }] });
        assert_eq!(parse_grok_response(&body).unwrap().bottom_line, None);
    }

    fn parsed(letter: Value) -> AwardLetter {
        let body = json!({ "output": [{ "type": "message", "content": [{ "type": "output_text", "text": letter.to_string() }] }] });
        parse_grok_response(&body).unwrap()
    }

    #[test]
    fn federal_program_names_fix_the_type() {
        let mut letter: Value = serde_json::from_str(SAMPLES[0]).unwrap();
        let aid = |label: &str, kind: &str| json!({ "label": label, "amount": 1000, "kind": kind, "renewable": null });
        letter["aid"] = json!([
            aid("Direct Subsidized Award", "grant"),
            aid("Federal Direct Stafford Loan - Unsubsidized", "subsidized_loan"),
            aid("Federal PLUS (Parent)", "grant"),
            aid("FWS (estimated earnings)", "grant"),
            aid("Federal Work–Study", "scholarship"),
            aid("University Grant", "grant"),
            aid("Subsidized Housing Grant", "grant"),
        ]);
        let kinds: Vec<AidKind> = parsed(letter).aid.iter().map(|a| a.kind).collect();
        use AidKind::*;
        assert_eq!(kinds, [SubsidizedLoan, UnsubsidizedLoan, ParentPlusLoan, WorkStudy, WorkStudy, Grant, Grant]);
    }

    #[test]
    fn per_term_amounts_are_added_in_code() {
        let mut letter: Value = serde_json::from_str(SAMPLES[2]).unwrap();
        letter["aid"][0]["amount"] = json!(20400); // model mis-added 10,180 + 10,180
        letter["aid"][0]["term_amounts"] = json!([10180, 10180]);
        letter["costs"][0]["term_amounts"] = json!([]);
        let got = parsed(letter);
        assert_eq!(got.aid[0].amount, 20360);
        assert_eq!(got.costs[0].amount, 13200);
    }

    #[test]
    fn a_refund_is_negative() {
        let mut letter: Value = serde_json::from_str(SAMPLES[2]).unwrap();
        letter["bottom_line"] = json!({ "label": "Estimated credit balance (refund to you)", "amount": 5100 });
        assert_eq!(parsed(letter.clone()).bottom_line.unwrap().amount, -5100);
        letter["bottom_line"] = json!({ "label": "Your remaining cost", "amount": 5100 });
        assert_eq!(parsed(letter).bottom_line.unwrap().amount, 5100);
    }

    #[test]
    fn rejects_missing_or_wrong_output() {
        assert!(parse_grok_response(&json!({ "output": [] })).is_err());
        let wrong = json!({ "output": [{ "type": "message", "content": [{ "type": "output_text", "text": "{\"oops\":1}" }] }] });
        assert!(parse_grok_response(&wrong).is_err());
    }

    #[test]
    fn checks_pages() {
        let png = "data:image/png;base64,AAAA".to_string();
        assert!(check_pages(&[png.clone()]).is_ok());
        assert!(check_pages(&[]).is_err());
        assert!(check_pages(&vec![png.clone(); MAX_PAGES + 1]).is_err());
        assert!(check_pages(&["https://example.com/a.png".into()]).is_err());
        assert!(check_pages(&["data:text/html;base64,AAAA".into()]).is_err());
        assert!(check_pages(&[format!("{png}{}", "A".repeat(MAX_PAGE_LEN))]).is_err());
    }

    #[test]
    fn request_turns_off_storage_and_sends_every_page() {
        let req = grok_request(&["data:image/png;base64,AAAA".into(), "data:image/png;base64,BBBB".into()]);
        assert_eq!(req["store"], false);
        assert_eq!(req["input"][0]["content"].as_array().unwrap().len(), 3);
    }

    /// share of expected fields Grok got right; invented extra lines count against it
    fn accuracy(expected: &AwardLetter, got: &AwardLetter) -> f64 {
        let gift = |k: AidKind| matches!(k, AidKind::Grant | AidKind::Scholarship);
        let same_kind = |a: AidKind, b: AidKind| a == b || (gift(a) && gift(b));
        let (mut right, mut total) = (0usize, 0usize);
        for e in &expected.costs {
            total += 1;
            right += usize::from(got.costs.iter().any(|g| g.amount == e.amount && g.kind == e.kind));
        }
        for e in &expected.aid {
            total += 2;
            if let Some(g) = got.aid.iter().find(|g| g.amount == e.amount) {
                right += usize::from(same_kind(e.kind, g.kind)) + usize::from(e.renewable == g.renewable);
            }
        }
        let bottom = |l: &AwardLetter| l.bottom_line.as_ref().map(|b| b.amount);
        total += 3;
        right += usize::from(expected.cost_total_stated == got.cost_total_stated)
            + usize::from(expected.aid_total_stated == got.aid_total_stated)
            + usize::from(bottom(expected) == bottom(got));
        total += got.costs.len().saturating_sub(expected.costs.len()) + got.aid.len().saturating_sub(expected.aid.len());
        right as f64 / total as f64
    }

    #[tokio::test]
    #[ignore = "calls the real Grok API and costs about a cent: cargo test -- --ignored"]
    async fn grok_reads_the_samples() {
        use base64::Engine;
        let env = std::fs::read_to_string(".env").expect(".env with XAI_API_KEY");
        let key = env.lines().find_map(|l| l.strip_prefix("XAI_API_KEY=")).expect("XAI_API_KEY in .env").trim();
        let client = reqwest::Client::new();
        let mut scores = Vec::new();
        for n in 1..=3 {
            let png = std::fs::read(format!("public/samples/letter-{n}.png")).unwrap();
            let page = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png));
            let got = extract(&client, key, &[page]).await.unwrap();
            let score = accuracy(&sample(n), &got);
            eprintln!("letter-{n}: {:.0}% right", score * 100.0);
            if score < 1.0 {
                eprintln!("{}", serde_json::to_string_pretty(&got).unwrap());
            }
            scores.push(score);
        }
        assert!(scores.iter().all(|s| *s >= 0.95), "accuracy below 95%: {scores:?}");
    }
}
