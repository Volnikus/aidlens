//! Asking Grok to copy a letter into JSON.
//!
//! Every letter is read twice at the same time: once with the prompt our 24 test letters were scored with, and once
//! with a prompt that has to quote each line before it names the amount. `compare` puts the two together.

use crate::{AwardLetter, compare::compare, tidy::tidy};
use reqwest::StatusCode;
use serde_json::{Value, json};
use std::future::Future;
use std::time::Duration;

pub const GROK_URL: &str = "https://api.grok.com/v1/responses";
pub const GROK_MODEL: &str = "grok-4.20-0309-non-reasoning";
pub const MAX_PAGES: usize = 3;
/// data URL length per page; 3 pages stay under Vercel's 4.5 MB request limit
pub const MAX_PAGE_LEN: usize = 1_400_000;

const GROK_TIMEOUT: Duration = Duration::from_secs(45);
/// how long the reading that finished waits for the other one
const WAIT_FOR_FIRST: Duration = Duration::from_secs(20);
const WAIT_FOR_SECOND: Duration = Duration::from_secs(10);
/// A reading takes 2 to 4 seconds, but now and then a request hangs. After this long the same one goes out again.
const ASK_AGAIN: Duration = Duration::from_secs(5);

/// Why a letter couldn't be read. Each reason needs a different thing from the student.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReadError {
    /// no key, a refused key, no credit or a retired model: only we can fix it
    Off,
    /// too many requests or a hiccup at xAI
    Busy,
    Slow,
    /// Grok refused the picture itself
    BadImage,
    /// an answer came back, but not a usable one
    Garbled,
    NotALetter,
    NoAmounts,
}

impl ReadError {
    /// HTTP status and the sentence the page shows
    pub fn reply(self) -> (u16, &'static str) {
        match self {
            ReadError::Off => (503, "AI reading is off right now. Try a sample letter or type the numbers in."),
            ReadError::Busy => (503, "The AI is busy right now. Wait a minute and try again, or type the numbers in."),
            ReadError::Slow => (504, "The AI took too long. Try again, or upload only the page with the numbers."),
            ReadError::BadImage => (422, "The AI couldn't open this picture. Try a screenshot or another photo."),
            ReadError::Garbled => (502, "Couldn't read this letter. Try a sharper photo or type the numbers in."),
            ReadError::NotALetter => (422, "This doesn't look like a financial aid letter."),
            ReadError::NoAmounts => (422, "There are no dollar amounts here. Upload the page that lists your costs and aid."),
        }
    }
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

/// The scored prompt. Changing a word here means running eval/score.mjs again.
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

const QUOTE_RULE: &str = "
- quote: first copy the whole printed line this item comes from, name and amounts exactly as they appear, on one line. \
Then fill in the other fields from that quote only.";

/// JSON schema Grok must follow; mirrors AwardLetter. With `quotes`, every line starts with its own words from the letter.
pub fn letter_schema(quotes: bool) -> Value {
    let nullable = |t: &str| json!({ "type": [t, "null"] });
    let mut schema = json!({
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
    });
    if quotes {
        for list in ["costs", "aid"] {
            let item = &mut schema["properties"][list]["items"];
            item["properties"]["quote"] = json!({ "type": "string" });
            item["required"].as_array_mut().expect("a list above").insert(0, json!("quote"));
        }
    }
    schema
}

pub fn grok_request(pages: &[String], quotes: bool) -> Value {
    let mut content: Vec<Value> = pages
        .iter()
        .map(|url| json!({ "type": "input_image", "image_url": url, "detail": "high" }))
        .collect();
    content.push(json!({ "type": "input_text", "text": "Extract this financial aid letter." }));
    let instructions = if quotes { format!("{INSTRUCTIONS}{QUOTE_RULE}") } else { INSTRUCTIONS.to_string() };
    json!({
        "model": GROK_MODEL,
        "store": false, // xAI keeps requests for 30 days unless told not to
        "instructions": instructions,
        "input": [{ "role": "user", "content": content }],
        "text": { "format": { "type": "json_schema", "name": "award_letter", "schema": letter_schema(quotes), "strict": true } }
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
    // serde's own message can repeat a piece of the letter, so the log only gets the place
    let mut letter: AwardLetter = serde_json::from_str(text)
        .map_err(|e| format!("Grok output doesn't match the letter format at line {} column {}", e.line(), e.column()))?;
    tidy(&mut letter);
    Ok(letter)
}

/// Checks the pages before anything is paid for.
pub fn check_pages(pages: &[String]) -> Result<(), String> {
    if pages.is_empty() || pages.len() > MAX_PAGES {
        return Err(format!("send 1 to {MAX_PAGES} pages"));
    }
    // each type with how its files begin, in base64: a renamed document fails here
    const TYPES: [(&str, &str); 3] = [
        ("data:image/png;base64,", "iVBORw0KGgo"),
        ("data:image/jpeg;base64,", "/9j/"),
        ("data:image/webp;base64,", "UklGR"),
    ];
    for page in pages {
        let Some((data, start)) = TYPES.iter().find_map(|(head, start)| Some((page.strip_prefix(head)?, start))) else {
            return Err("pages must be PNG, JPEG or WebP images".into());
        };
        if page.len() > MAX_PAGE_LEN {
            return Err("a page is too large, try a smaller photo".into());
        }
        if !data.starts_with(start) || !data.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'=')) {
            return Err("a page is damaged, try saving it as a new PNG or JPEG".into());
        }
    }
    Ok(())
}

/// Reads a letter: two readings, compared line by line. One is enough when the other fails.
pub async fn extract(client: &reqwest::Client, key: &str, pages: &[String]) -> Result<AwardLetter, ReadError> {
    let (scored, quoting) = (grok_request(pages, false), grok_request(pages, true));
    let url = grok_url();
    let first = with_backup(|| ask(client, &url, key, &scored), ASK_AGAIN);
    let second = with_backup(|| ask(client, &url, key, &quoting), ASK_AGAIN);
    let letter = combine(first, second, WAIT_FOR_FIRST, WAIT_FOR_SECOND).await?;
    if letter.is_blank() {
        return Err(ReadError::NotALetter);
    }
    if !letter.has_amounts() {
        return Err(ReadError::NoAmounts);
    }
    Ok(letter)
}

/// Sends the request a second time if the first try is still silent after `patience`, and takes the first good answer.
async fn with_backup<F>(send: impl Fn() -> F, patience: Duration) -> Result<AwardLetter, ReadError>
where
    F: Future<Output = Result<AwardLetter, ReadError>>,
{
    let try_one = send();
    tokio::pin!(try_one);
    if let Ok(answer) = tokio::time::timeout(patience, &mut try_one).await {
        return answer;
    }
    eprintln!("a reading is taking long, asking again");
    let try_two = send();
    tokio::pin!(try_two);
    tokio::select! {
        a = &mut try_one => if a.is_ok() { a } else { try_two.await },
        b = &mut try_two => if b.is_ok() { b } else { try_one.await },
    }
}

/// Runs both readings at once and settles for one if the other fails or lags too far behind.
async fn combine(
    first: impl Future<Output = Result<AwardLetter, ReadError>>,
    second: impl Future<Output = Result<AwardLetter, ReadError>>,
    wait_for_first: Duration,
    wait_for_second: Duration,
) -> Result<AwardLetter, ReadError> {
    tokio::pin!(first, second);
    let (first, second) = tokio::select! {
        a = &mut first => {
            // a failed first reading leaves everything to the second one, so that one gets all its time
            let b = if a.is_ok() { tokio::time::timeout(wait_for_second, second).await.unwrap_or(Err(ReadError::Slow)) } else { second.await };
            (a, b)
        }
        b = &mut second => {
            let a = if b.is_ok() { tokio::time::timeout(wait_for_first, first).await.unwrap_or(Err(ReadError::Slow)) } else { first.await };
            (a, b)
        }
    };
    let once = |mut letter: AwardLetter| {
        letter.check = Some(crate::Check { reads: 1, ..Default::default() });
        letter
    };
    match (first, second) {
        (Ok(a), Ok(b)) if a.is_blank() || !a.has_amounts() => Ok(once(if b.has_amounts() { b } else { a })),
        (Ok(a), Ok(b)) if !b.has_amounts() => Ok(once(a)),
        (Ok(a), Ok(b)) => Ok(compare(a, b)),
        (Ok(one), Err(e)) | (Err(e), Ok(one)) => {
            eprintln!("only one reading came back, the other: {e:?}");
            Ok(once(one))
        }
        (Err(a), Err(_)) => Err(a),
    }
}

/// Local debug builds can talk to a stand-in for Grok; the deployed release build never looks at the variable.
fn grok_url() -> String {
    let stand_in = if cfg!(debug_assertions) { std::env::var("GROK_STAND_IN").ok() } else { None };
    stand_in.unwrap_or_else(|| GROK_URL.to_string())
}

/// One reading.
async fn ask(client: &reqwest::Client, url: &str, key: &str, request: &Value) -> Result<AwardLetter, ReadError> {
    let send = || client.post(url).bearer_auth(key).json(request).timeout(GROK_TIMEOUT).send();
    let mut res = send().await.map_err(no_answer)?;
    // xAI sometimes answers 502/503 for a moment (seen once in 48 test reads); one more try usually works.
    // Timeouts are not retried, so a request stays within the function's time limit.
    if res.status().is_server_error() || res.status() == StatusCode::TOO_MANY_REQUESTS {
        eprintln!("grok answered {}, trying once more", res.status());
        tokio::time::sleep(Duration::from_millis(800)).await;
        res = send().await.map_err(no_answer)?;
    }
    let status = res.status();
    let body = res.bytes().await.map_err(no_answer)?;
    if !status.is_success() {
        let reason = refusal(status, &String::from_utf8_lossy(&body));
        // the body can echo parts of the student's letter, so it stays out of the logs
        eprintln!("grok answered {status}: {reason:?}");
        return Err(reason);
    }
    let body: Value = serde_json::from_slice(&body).map_err(|_| {
        eprintln!("grok sent something that isn't JSON");
        ReadError::Garbled
    })?;
    if let Some(ticks) = body["usage"]["cost_in_usd_ticks"].as_i64() {
        eprintln!("grok cost: ${:.5}", ticks as f64 / 1e10);
    }
    parse_grok_response(&body).map_err(|e| {
        eprintln!("{e} (answer status: {})", body["status"].as_str().unwrap_or("none"));
        ReadError::Garbled
    })
}

fn no_answer(e: reqwest::Error) -> ReadError {
    eprintln!("no answer from grok: timeout {}, connect {}", e.is_timeout(), e.is_connect());
    if e.is_timeout() { ReadError::Slow } else { ReadError::Busy }
}

/// What a refused request means. A 400 is about the picture only if it says so; a wrong key can be a 400 too.
fn refusal(status: StatusCode, body: &str) -> ReadError {
    let about_image = body.to_lowercase().contains("image");
    match status.as_u16() {
        408 | 504 => ReadError::Slow,
        429 | 500.. => ReadError::Busy,
        400 | 413 | 415 | 422 if about_image => ReadError::BadImage,
        413 => ReadError::BadImage,
        _ => ReadError::Off,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{AidKind, CostKind};

    const SAMPLES: [&str; 3] = [
        include_str!("../public/samples/letter-1.json"),
        include_str!("../public/samples/letter-2.json"),
        include_str!("../public/samples/letter-3.json"),
    ];

    fn sample(n: usize) -> AwardLetter {
        serde_json::from_str(SAMPLES[n - 1]).unwrap()
    }

    /// Runs `with_backup` where each try takes (milliseconds, works); returns the answer and how many tries went out.
    async fn tries(plan: [(u64, bool); 2]) -> (Result<AwardLetter, ReadError>, usize) {
        let sent = std::cell::Cell::new(0);
        let send = || {
            let n = sent.get();
            sent.set(n + 1);
            let (ms, works) = plan[n];
            async move {
                tokio::time::sleep(Duration::from_millis(ms)).await;
                if works { Ok(sample(n + 1)) } else { Err(ReadError::Busy) }
            }
        };
        let answer = tokio::time::timeout(Duration::from_secs(2), with_backup(send, Duration::from_millis(40))).await;
        (answer.expect("should not wait for a hung request"), sent.get())
    }

    #[tokio::test]
    async fn a_hung_request_is_sent_again() {
        let (answer, sent) = tries([(60_000, true), (1, true)]).await;
        assert_eq!((answer.unwrap().college_name, sent), (sample(2).college_name, 2));
    }

    #[tokio::test]
    async fn a_quick_answer_is_asked_for_once() {
        assert_eq!(tries([(1, true), (1, true)]).await.1, 1);
        let (answer, sent) = tries([(1, false), (1, true)]).await;
        assert_eq!((answer.err(), sent), (Some(ReadError::Busy), 1));
    }

    #[tokio::test]
    async fn a_slow_answer_still_counts_if_the_backup_fails() {
        let (answer, sent) = tries([(150, true), (1, false)]).await;
        assert_eq!((answer.unwrap().college_name, sent), (sample(1).college_name, 2));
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
        let png = "data:image/png;base64,iVBORw0KGgoAAAA".to_string();
        assert!(check_pages(std::slice::from_ref(&png)).is_ok());
        assert!(check_pages(&[]).is_err());
        assert!(check_pages(&vec![png.clone(); MAX_PAGES + 1]).is_err());
        assert!(check_pages(&["https://example.com/a.png".into()]).is_err());
        assert!(check_pages(&["data:text/html;base64,AAAA".into()]).is_err());
        assert!(check_pages(&["data:image/png;base64,AAAA".into()]).is_err()); // not a PNG inside
        assert!(check_pages(&[format!("{png}<svg>")]).is_err());
        assert!(check_pages(&["data:image/jpeg;base64,/9j/4AAQ==".into()]).is_ok());
        assert!(check_pages(&[format!("{png}{}", "A".repeat(MAX_PAGE_LEN))]).is_err());
    }

    #[test]
    fn request_turns_off_storage_and_sends_every_page() {
        for quotes in [false, true] {
            let req = grok_request(&["data:image/png;base64,AAAA".into(), "data:image/png;base64,BBBB".into()], quotes);
            assert_eq!(req["store"], false);
            assert_eq!(req["input"][0]["content"].as_array().unwrap().len(), 3);
        }
    }

    #[test]
    fn only_the_second_reading_quotes() {
        let first = grok_request(&[], false).to_string();
        assert!(!first.contains("quote"));
        let second = grok_request(&[], true);
        assert!(second["instructions"].as_str().unwrap().starts_with(INSTRUCTIONS));
        for list in ["costs", "aid"] {
            let item = &second["text"]["format"]["schema"]["properties"][list]["items"];
            assert_eq!(item["required"][0], "quote");
            assert_eq!(item["properties"]["quote"]["type"], "string");
        }
    }

    #[test]
    fn the_test_letters_answers_survive_the_checks() {
        // tidy may only touch mistakes: the right answer to every test letter goes through unchanged, alone or compared
        let mut seen = 0;
        for file in std::fs::read_dir("eval/cases").unwrap().map(|f| f.unwrap().path()) {
            if file.extension().is_none_or(|e| e != "json") {
                continue;
            }
            let right: AwardLetter = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
            let got = parsed(serde_json::to_value(&right).unwrap());
            assert_eq!(got, right, "{}", file.display());
            let mut both = compare(got.clone(), got);
            assert_eq!(both.check.take(), Some(crate::Check { reads: 2, ..Default::default() }), "{}", file.display());
            assert_eq!(both, right);
            seen += 1;
        }
        assert_eq!(seen, 24);
    }

    #[test]
    fn refusals_have_their_own_reasons() {
        let why = |code: u16, body: &str| refusal(StatusCode::from_u16(code).unwrap(), body);
        assert_eq!(why(400, "Incorrect API key provided"), ReadError::Off);
        assert_eq!(why(401, ""), ReadError::Off);
        assert_eq!(why(404, "model not found"), ReadError::Off);
        assert_eq!(why(400, "Unable to decode IMAGE"), ReadError::BadImage);
        assert_eq!(why(429, ""), ReadError::Busy);
        assert_eq!(why(503, "image service down"), ReadError::Busy);
        assert_eq!(why(504, ""), ReadError::Slow);
    }

    #[test]
    fn logs_never_repeat_the_letter() {
        let wrong = json!({ "output": [{ "content": [{ "type": "output_text", "text": "{\"college_name\": 5, \"x\": \"Jane Doe\"}" }] }] });
        let message = parse_grok_response(&wrong).unwrap_err();
        assert!(!message.contains("Jane") && !message.contains("college_name"), "{message}");
    }

    const MS: fn(u64) -> Duration = Duration::from_millis;

    async fn after(ms: u64, answer: Result<AwardLetter, ReadError>) -> Result<AwardLetter, ReadError> {
        tokio::time::sleep(MS(ms)).await;
        answer
    }

    fn reads(got: &Result<AwardLetter, ReadError>) -> u8 {
        got.as_ref().unwrap().check.as_ref().unwrap().reads
    }

    #[tokio::test]
    async fn two_readings_are_compared_and_one_is_enough() {
        let ok = || Ok(sample(1));
        let wait = |a, b| combine(a, b, MS(60), MS(60));
        assert_eq!(reads(&wait(after(1, ok()), after(5, ok())).await), 2);
        assert_eq!(reads(&wait(after(5, ok()), after(1, ok())).await), 2);
        // one fails, whichever it is and whenever it happens
        for (a, b) in [(1, 5), (5, 1)] {
            assert_eq!(reads(&wait(after(a, ok()), after(b, Err(ReadError::Busy))).await), 1);
            assert_eq!(reads(&wait(after(a, Err(ReadError::Busy)), after(b, ok())).await), 1);
        }
        // one hangs: the finished one doesn't wait forever
        assert_eq!(reads(&wait(after(1, ok()), after(5_000, ok())).await), 1);
        assert_eq!(reads(&wait(after(5_000, ok()), after(1, ok())).await), 1);
        // but a failure waits for the only reading left
        assert_eq!(reads(&wait(after(1, Err(ReadError::Busy)), after(150, ok())).await), 1);
        assert_eq!(wait(after(1, Err(ReadError::Slow)), after(5, Err(ReadError::Busy))).await.unwrap_err(), ReadError::Slow);
    }

    #[tokio::test]
    async fn a_reading_with_amounts_beats_an_empty_one() {
        let blank = || {
            let mut l = sample(1);
            (l.college_name, l.costs, l.cost_total_stated, l.aid, l.aid_total_stated, l.bottom_line) = (String::new(), vec![], None, vec![], None, None);
            l
        };
        let got = combine(after(1, Ok(blank())), after(2, Ok(sample(1))), MS(60), MS(60)).await.unwrap();
        assert_eq!(got.aid, sample(1).aid);
        let got = combine(after(1, Ok(sample(1))), after(2, Ok(blank())), MS(60), MS(60)).await.unwrap();
        assert_eq!(got.aid, sample(1).aid);
        assert!(combine(after(1, Ok(blank())), after(2, Ok(blank())), MS(60), MS(60)).await.unwrap().is_blank());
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
            eprintln!("{:?}", got.check);
            let score = accuracy(&sample(n), &got);
            eprintln!("letter-{n}: {:.0}% right", score * 100.0);
            if score < 1.0 {
                eprintln!("{}", serde_json::to_string_pretty(&got).unwrap());
            }
            scores.push(score);
        }
        assert!(scores.iter().all(|s| *s >= 0.95), "accuracy below 95%: {scores:?}");
    }

    /// A tiny server that gives these answers in order, then stops. Returns its address.
    fn stand_in(answers: Vec<(u16, String)>) -> (String, std::thread::JoinHandle<usize>) {
        use std::io::{BufRead, BufReader, Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/", listener.local_addr().unwrap());
        let served = std::thread::spawn(move || {
            let count = answers.len();
            for (status, body) in answers {
                let (mut stream, _) = listener.accept().unwrap();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut length = 0;
                loop {
                    let mut line = String::new();
                    reader.read_line(&mut line).unwrap();
                    if let Some(n) = line.to_lowercase().strip_prefix("content-length:") {
                        length = n.trim().parse().unwrap();
                    }
                    if line.trim().is_empty() {
                        break;
                    }
                }
                reader.read_exact(&mut vec![0; length]).unwrap();
                write!(stream, "HTTP/1.1 {status} X\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len()).unwrap();
            }
            count
        });
        (url, served)
    }

    #[tokio::test]
    async fn one_hiccup_is_retried_and_each_refusal_has_its_reason() {
        let letter = json!({ "college_name": "Test College", "academic_year": null, "costs": [], "cost_total_stated": 100, "aid": [], "aid_total_stated": null, "bottom_line": null });
        let good = json!({ "output": [{ "content": [{ "type": "output_text", "text": letter.to_string() }] }] }).to_string();
        let busy = || (503, "upstream".to_string());
        let cases = [
            (vec![busy(), (200, good)], Ok(Some(100))),
            (vec![busy(), busy()], Err(ReadError::Busy)),
            (vec![(400, "Unable to process image".into())], Err(ReadError::BadImage)),
            (vec![(400, "Incorrect API key provided".into())], Err(ReadError::Off)),
            (vec![(401, String::new())], Err(ReadError::Off)),
            (vec![(200, "<html>".into())], Err(ReadError::Garbled)),
            (vec![(200, "{}".into())], Err(ReadError::Garbled)),
        ];
        let client = reqwest::Client::builder().no_proxy().build().unwrap();
        for (answers, expected) in cases {
            let calls = answers.len();
            let (url, served) = stand_in(answers);
            let got = ask(&client, &url, "test", &json!({})).await.map(|l| l.cost_total_stated);
            assert_eq!(got, expected);
            assert_eq!(served.join().unwrap(), calls, "every answer was asked for");
        }
    }
}
