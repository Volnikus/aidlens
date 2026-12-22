//! AidLens on the server: reading a college financial aid letter and planning four years of it.
//!
//! - `read` asks Grok to copy the letter into JSON, twice at the same time
//! - `tidy` fixes what code can know for sure: sums, federal loan names, the sign of a refund
//! - `compare` puts the two readings side by side and marks every line they disagree on
//! - `plan` turns the checked letter into a 4-year plan with GradBuddy
//! - `years` splits that plan into its four years, and makes one of its own when GradBuddy is down

pub mod compare;
pub mod plan;
pub mod read;
pub mod tidy;
pub mod years;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use vercel_runtime::{Error, Request, Response};

/// JSON reply for the Vercel functions
pub fn json_response(status: u16, body: Value) -> Result<Response<Value>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json")
        .header("cache-control", "no-store") // a family's numbers don't belong in any cache
        .body(body)?)
}

pub fn error_response(status: u16, error: &str) -> Result<Response<Value>, Error> {
    json_response(status, json!({ "error": error }))
}

/// Every reading costs money, so other websites can't send their visitors' browsers here.
/// Browsers add this header themselves; scripts like eval/score.mjs don't send it and still work.
pub fn from_another_site(req: &Request) -> bool {
    req.headers().get("sec-fetch-site").is_some_and(|v| v == "cross-site")
}

/// One HTTP client for the life of the function, so a warm function reuses its open connections.
pub fn http() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(reqwest::Client::new)
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AwardLetter {
    pub college_name: String,
    pub academic_year: Option<String>,
    pub costs: Vec<CostItem>,
    pub cost_total_stated: Option<u32>,
    pub aid: Vec<AidItem>,
    pub aid_total_stated: Option<u32>,
    pub bottom_line: Option<StatedLine>,
    /// what the second reading said; only on letters the AI has just read
    #[serde(default, skip_deserializing, skip_serializing_if = "Option::is_none")]
    pub check: Option<Check>,
}

impl AwardLetter {
    /// nothing on the page looked like an aid letter
    pub fn is_blank(&self) -> bool {
        self.college_name.trim().is_empty() && !self.has_amounts()
    }

    pub fn has_amounts(&self) -> bool {
        let totals = [self.cost_total_stated, self.aid_total_stated];
        !self.costs.is_empty() || !self.aid.is_empty() || self.bottom_line.is_some() || totals.iter().any(Option::is_some)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CostItem {
    pub label: String,
    pub amount: u32,
    /// per-term amounts copied from the letter; code adds them up (the model mis-added them in tests)
    #[serde(default, skip_serializing)]
    pub term_amounts: Vec<u32>,
    pub kind: CostKind,
    /// the line as printed on the letter, kept only when the amount really is in it
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
    /// how the second reading saw this line, when it saw it differently
    #[serde(default, skip_deserializing, skip_serializing_if = "Option::is_none")]
    pub other: Option<Other<CostKind>>,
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

impl CostKind {
    /// the GradBuddy field this cost goes to; tuition, housing and "everything else" are planned apart
    pub fn plan_field(self) -> &'static str {
        match self {
            CostKind::TuitionFees => "tuition",
            CostKind::HousingFood => "room_and_board",
            CostKind::BooksSupplies | CostKind::Transportation | CostKind::Personal | CostKind::Other => "other_expenses",
        }
    }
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
    /// what the letter wants for it to come back each year, in its own words: "Renewable with a 3.0 GPA"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<String>,
    /// the line as printed on the letter, kept only when the amount really is in it
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
    /// how the second reading saw this line, when it saw it differently
    #[serde(default, skip_deserializing, skip_serializing_if = "Option::is_none")]
    pub other: Option<Other<AidKind>>,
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

impl AidKind {
    /// free money: grant or scholarship is only a name, no number in AidLens depends on which
    pub fn is_gift(self) -> bool {
        matches!(self, AidKind::Grant | AidKind::Scholarship)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StatedLine {
    pub label: String,
    /// negative when the letter promises a refund or credit
    pub amount: i64,
}

/// Only the parts of a line the second reading saw differently.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Other<K> {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amount: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<K>,
    /// `Some(None)` is sent as null: the second reading says the letter doesn't tell
    #[serde(skip_serializing_if = "Option::is_none")]
    pub renewable: Option<Option<bool>>,
    /// the second reading didn't see this line at all
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub missing: bool,
}

/// What two readings of the same letter add up to. The page asks the student to look at whatever is in here.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Check {
    /// 2 when both readings came back
    pub reads: u8,
    /// lines only the second reading saw
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub extra_costs: Vec<CostItem>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub extra_aid: Vec<AidItem>,
    /// the second reading's final price, when it differs; null means it saw none
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bottom_line: Option<Option<StatedLine>>,
}

