//! Fixes to a fresh reading that code can be sure about. The model copies, code does the arithmetic and the names.

use crate::{AidKind, AwardLetter, StatedLine};

/// longest name or quote worth keeping from one line of a letter
const MAX_TEXT: usize = 200;

/// A line made only of these words and "total" is a sum, never a cost or an award of its own.
const SUM_WORDS: [&str; 27] = [
    "total", "totals", "subtotal", "subtotals", "sub", "grand", "direct", "indirect", "billed", "billable", "non", "estimated", "annual",
    "cost", "costs", "of", "attendance", "coa", "charges", "expenses", "aid", "financial", "awards", "assistance", "your", "and", "the",
];
/// With these the line sums up one group, like "Total Grants & Scholarships" or "Total Housing & Food".
const GROUP_WORDS: [&str; 17] = [
    "tuition", "fees", "housing", "room", "board", "food", "living", "educational", "college", "university", "grants", "scholarships", "gift",
    "loans", "loan", "offered", "award",
];

/// Words that turn "renews" into "renews if".
const CONDITION_WORDS: [&str; 25] = [
    "gpa", "grade", "grades", "satisfactory", "eligibility", "eligible", "credits", "units", "maintain", "maintained", "maintaining", "minimum",
    "fulltime", "enrollment", "reapply", "fafsa", "standing", "contingent", "conditional", "provided", "subject", "must", "require", "requires", "required",
];

pub fn tidy(letter: &mut AwardLetter) {
    for text in letter.costs.iter_mut().map(|c| &mut c.label).chain(letter.aid.iter_mut().map(|a| &mut a.label)) {
        *text = one_line(text);
    }
    letter.college_name = one_line(&letter.college_name);

    // a quote is only worth showing if the amount really is in it
    for c in &mut letter.costs {
        c.quote = c.quote.take().and_then(|q| checked_quote(&q, c.amount, &c.term_amounts));
        c.amount = year_amount(c.amount, &c.term_amounts);
        c.term_amounts.clear();
    }
    for a in &mut letter.aid {
        a.quote = a.quote.take().and_then(|q| checked_quote(&q, a.amount, &a.term_amounts));
        a.condition = a.quote.as_deref().filter(|_| a.kind.is_gift()).and_then(|q| condition(q, &a.label, a.amount, &a.term_amounts));
        a.amount = year_amount(a.amount, &a.term_amounts);
        a.term_amounts.clear();
        // federal program names are unambiguous, so code decides their type, not the model
        // (in testing the model once read "Direct Subsidized Award" as a grant)
        if let Some(kind) = known_kind(&a.label, a.kind) {
            a.kind = kind;
        }
    }

    // the model is told to leave totals out of the lists; one that slips in would be counted twice
    drop_totals(&mut letter.costs, letter.cost_total_stated, |c| (&c.label, c.amount));
    drop_totals(&mut letter.aid, letter.aid_total_stated, |a| (&a.label, a.amount));
    // "Cost of attendance" as the only line is the total of a letter that lists nothing else
    if let [only] = letter.costs.as_slice()
        && letter.cost_total_stated.is_none_or(|total| total == only.amount)
        && words(&only.label).iter().any(|w| w == "attendance" || w == "coa")
        && only.amount > 0
    {
        letter.cost_total_stated = Some(only.amount);
        letter.costs.clear();
    }

    let books = Books::of(letter);
    letter.bottom_line = letter.bottom_line.take().and_then(|line| real_bottom_line(line, &books));
}

/// What the letter's own lines and totals say, to test a final price against.
pub struct Books {
    cost: Option<i64>,
    aid_lines: i64,
    aid_total: Option<i64>,
}

impl Books {
    pub fn of(letter: &AwardLetter) -> Books {
        let costs: i64 = letter.costs.iter().map(|c| i64::from(c.amount)).sum();
        Books {
            cost: letter.cost_total_stated.map(i64::from).or((costs > 0).then_some(costs)),
            aid_lines: letter.aid.iter().map(|a| i64::from(a.amount)).sum(),
            aid_total: letter.aid_total_stated.map(i64::from),
        }
    }

    /// cost minus all listed aid is what most letters print at the bottom
    pub fn balance_is(&self, amount: i64) -> bool {
        self.cost.is_some_and(|cost| cost - self.aid_lines == amount || self.aid_total.is_some_and(|aid| cost - aid == amount))
    }

    fn aid_is(&self, amount: i64) -> bool {
        amount == self.aid_lines || Some(amount) == self.aid_total
    }
}

/// The model sometimes reports "your total award" as the final price. That is aid, not what the family owes.
/// It also once dropped the minus sign of a refund.
fn real_bottom_line(mut line: StatedLine, books: &Books) -> Option<StatedLine> {
    line.label = one_line(&line.label);
    let words = words(&line.label);
    let has = |list: &[&str]| list.iter().any(|w| words.iter().any(|x| x == w));
    let refund = has(&["refund", "refunds", "refunded", "overage"])
        || words.windows(2).any(|w| w[0] == "credit" && w[1] == "balance" || w[0] == "estimated" && w[1] == "credit");
    let owed = has(&["owe", "owed", "owing", "due", "balance", "remaining", "pay", "payment", "net", "bill", "after", "need", "gap", "responsibility"]);
    let about_aid = has(&["aid", "award", "awards", "awarded", "assistance", "package", "offer", "offered", "grants", "scholarships"]);
    let about_cost = has(&["cost", "costs", "price", "attendance", "coa", "expenses"]);

    // arithmetic first: cost minus aid settles both what the number is and its sign
    if books.balance_is(line.amount) && (owed || refund || about_cost || !about_aid) {
        return Some(line);
    }
    // a positive "remaining cost" stays as printed: only a word like "refund" may turn a bill into money back
    if line.amount != 0 && books.balance_is(-line.amount) && (refund || (owed && line.amount < 0)) {
        line.amount = -line.amount;
        return Some(line);
    }
    if !owed && !refund {
        // "Your total award: $36,500", or any unnamed number that equals the aid
        if (about_aid && !about_cost) || books.aid_is(line.amount) {
            return None;
        }
        // "Total cost of attendance: $33,950" is the start of the sum, not its end
        if about_cost && books.cost == Some(line.amount) {
            return None;
        }
    }
    // money back is negative; "balance due (or refund)" keeps the sign the model copied
    if refund && !has(&["due", "owe", "owed", "pay"]) {
        line.amount = -line.amount.abs();
    }
    Some(line)
}

/// Per-term letters: code adds the terms up, not the model.
fn year_amount(amount: u32, terms: &[u32]) -> u32 {
    let sum = |list: &[u32]| list.iter().fold(0u32, |total, t| total.saturating_add(*t));
    match terms {
        // one term says nothing about the year that the model's amount doesn't
        [] | [_] => amount,
        // "Fall, Spring, Total": the last column already is the sum
        [parts @ .., last] if parts.len() > 1 && sum(parts) == *last && amount == *last => amount,
        _ => sum(terms),
    }
}

/// Federal programs and plain loans by name. `None` leaves the model's answer alone.
fn known_kind(label: &str, read: AidKind) -> Option<AidKind> {
    let words = words(label);
    let has = |w: &str| words.iter().any(|x| x == w);
    let gift_name = ["grant", "grants", "scholarship", "scholarships", "gift"].iter().any(|w| has(w));
    let federal_loan = ["direct", "stafford", "federal", "loan", "loans"].iter().any(|w| has(w));
    if federal_loan && (has("unsubsidized") || has("unsub")) {
        Some(AidKind::UnsubsidizedLoan)
    } else if federal_loan && (has("subsidized") || has("sub")) {
        // "Federal Subsidized Housing Grant" would be a gift, "Direct Subsidized Award" is not
        (!gift_name).then_some(AidKind::SubsidizedLoan)
    } else if has("plus") && (has("parent") || (!gift_name && (has("loan") || has("direct") || has("federal")))) {
        Some(AidKind::ParentPlusLoan)
    } else if (has("work") && has("study")) || has("workstudy") || has("fws") {
        // any dash or space between the words: photos come back with "Work–Study" too
        Some(AidKind::WorkStudy)
    } else if (has("loan") || has("loans")) && !gift_name && (read.is_gift() || read == AidKind::WorkStudy) {
        // a line that says "loan" is never free money ("No-Loan Scholarship" and "Loan Replacement Grant" are)
        Some(AidKind::PrivateLoan)
    } else {
        None
    }
}

fn drop_totals<L>(list: &mut Vec<L>, stated: Option<u32>, read: impl Fn(&L) -> (&str, u32)) {
    // one at a time: a grand total only fits once the subtotals above it are gone
    loop {
        let lines: Vec<(&str, u32)> = list.iter().map(&read).collect();
        let Some(i) = total_among(&lines, stated) else { return };
        list.remove(i);
    }
}

/// Finds a line that repeats others: named like a sum, and equal to one. Letters print a grand total,
/// and often one more for each group: "Total direct costs", "Total grants".
fn total_among(lines: &[(&str, u32)], stated: Option<u32>) -> Option<usize> {
    let sum: u64 = lines.iter().map(|(_, a)| u64::from(*a)).sum();
    (0..lines.len()).find(|&i| {
        let (amount, words) = (u64::from(lines[i].1), words(lines[i].0));
        let has = |list: &[&str]| words.iter().any(|w| list.contains(&w.as_str()));
        let only = |a: &[&str], b: &[&str]| words.iter().all(|w| a.contains(&w.as_str()) || b.contains(&w.as_str()));
        let named = has(&["total", "totals", "subtotal", "subtotals"]);
        let group_header = has(&["direct", "indirect", "billed", "billable"]) && has(&["costs", "charges", "expenses"]);
        // how many lines it must add up: "Total housing" next to an equal "Tuition" is a cost of its own
        let least = match () {
            _ if named && only(&SUM_WORDS, &[]) => 1,
            _ if (named || group_header) && only(&SUM_WORDS, &GROUP_WORDS) => 2,
            _ => usize::MAX,
        };
        let adds_up = |group: &mut dyn Iterator<Item = &(&str, u32)>| {
            let mut so_far = 0;
            group.enumerate().any(|(n, (_, a))| {
                so_far += u64::from(*a);
                so_far == amount && n + 1 >= least
            })
        };
        let rest = sum - amount;
        let whole = named && lines.len() > 2 && (rest == amount || (stated.map(u64::from) == Some(amount) && rest > 0));
        amount > 0 && (whole || adds_up(&mut lines[..i].iter().rev()) || adds_up(&mut lines[i + 1..].iter()))
    })
}

/// What a grant's line says about keeping it: "BU Grant Renewable with a 3.0 GPA $18,000" is "Renewable with a 3.0 GPA".
fn condition(quote: &str, label: &str, amount: u32, terms: &[u32]) -> Option<String> {
    let own = |word: &str| numbers(word).iter().all(|n| *n == u64::from(amount) || terms.iter().any(|t| *n == u64::from(*t)));
    // a sentence about several awards can't say which one the condition is for
    if quote.split(' ').any(|w| w.contains('$') && !own(w)) {
        return None;
    }
    // the award's own name goes first: "Minimum Need Grant" isn't a condition
    let at = quote.to_ascii_lowercase().find(&label.to_ascii_lowercase())?;
    let rest: Vec<&str> = quote[at + label.len()..]
        .split(' ')
        .filter(|w| !w.is_empty() && !(numbers(w).iter().any(|n| *n >= 100) && own(w)))
        .collect();
    let filler = |w: &&str| words(w).iter().all(|w| matches!(w.as_str(), "of" | "which" | "that" | "is" | "and" | "yes"));
    let text = rest.into_iter().skip_while(filler).collect::<Vec<_>>().join(" ");
    let text = text.trim_matches(|c: char| !c.is_alphanumeric());
    let words = words(text);
    let full_time = words.windows(2).any(|w| w[0] == "full" && w[1] == "time");
    (words.len() > 1 && (full_time || words.iter().any(|w| CONDITION_WORDS.contains(&w.as_str())))).then(|| text.to_string())
}

/// Keeps a quote only if every number behind the amount is printed in it.
fn checked_quote(quote: &str, amount: u32, terms: &[u32]) -> Option<String> {
    let quote = one_line(quote);
    let printed = numbers(&quote);
    let there = |n: u32| printed.contains(&u64::from(n));
    (there(amount) || (terms.len() > 1 && terms.iter().all(|t| there(*t)))).then_some(quote)
}

/// Dollar amounts in a piece of text: "$3,500.00" is 3500.
fn numbers(text: &str) -> Vec<u64> {
    let mut found = Vec::new();
    let mut digits = String::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if c.is_ascii_digit() {
            digits.push(c);
            continue;
        }
        let more = chars.peek().is_some_and(char::is_ascii_digit);
        if c == ',' && more && !digits.is_empty() {
            continue;
        }
        if !digits.is_empty() {
            found.extend(digits.parse::<u64>().ok());
            digits.clear();
            if c == '.' {
                while chars.next_if(char::is_ascii_digit).is_some() {} // cents
            }
        }
    }
    found.extend(digits.parse::<u64>().ok());
    found
}

/// Lower-case words of a label, without punctuation.
pub fn words(label: &str) -> Vec<String> {
    label.to_lowercase().split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(String::from).collect()
}

fn one_line(text: &str) -> String {
    let flat = text.split_whitespace().collect::<Vec<_>>().join(" ");
    flat.chars().filter(|c| !c.is_control()).take(MAX_TEXT).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{AidItem, CostItem, CostKind};

    fn cost(label: &str, amount: u32) -> CostItem {
        CostItem { label: label.into(), amount, term_amounts: vec![], kind: CostKind::Other, quote: None, other: None }
    }

    fn aid(label: &str, amount: u32, kind: AidKind) -> AidItem {
        AidItem { label: label.into(), amount, term_amounts: vec![], kind, renewable: None, condition: None, quote: None, other: None }
    }

    fn letter(costs: &[u32], gifts: &[u32], bottom: (&str, i64)) -> AwardLetter {
        AwardLetter {
            college_name: "Test College".into(),
            academic_year: None,
            costs: costs.iter().map(|c| cost("Tuition", *c)).collect(),
            cost_total_stated: None,
            aid: gifts.iter().map(|a| aid("College Grant", *a, AidKind::Grant)).collect(),
            aid_total_stated: None,
            bottom_line: Some(StatedLine { label: bottom.0.into(), amount: bottom.1 }),
            check: None,
        }
    }

    fn bottom(mut l: AwardLetter) -> Option<i64> {
        tidy(&mut l);
        l.bottom_line.map(|b| b.amount)
    }

    #[test]
    fn an_honest_price_equal_to_the_aid_is_kept() {
        // half of the cost is covered, so what is left equals the aid
        assert_eq!(bottom(letter(&[40000], &[20000], ("Your remaining cost", 20000))), Some(20000));
        assert_eq!(bottom(letter(&[], &[20000], ("Amount due", 20000))), Some(20000));
        assert_eq!(bottom(letter(&[40000], &[20000], ("Net price after aid", 20000))), Some(20000));
    }

    #[test]
    fn aid_totals_never_pose_as_the_price() {
        assert_eq!(bottom(letter(&[], &[36500], ("Your total award:", 36500))), None);
        // the same line when the model missed one of the grants, so the amounts no longer match
        assert_eq!(bottom(letter(&[60000], &[30000], ("Total financial aid", 36500))), None);
        assert_eq!(bottom(letter(&[], &[36500], ("Grand total", 36500))), None);
        // half covered: the amount alone can't tell, the name can
        assert_eq!(bottom(letter(&[40000], &[20000], ("Total aid offered", 20000))), None);
    }

    #[test]
    fn the_full_cost_is_not_the_price_either() {
        assert_eq!(bottom(letter(&[30000, 3950], &[10000], ("Total cost of attendance", 33950))), None);
        assert_eq!(bottom(letter(&[30000, 3950], &[], ("Estimated amount you owe", 33950))), Some(33950));
    }

    #[test]
    fn refunds_are_negative_and_bills_are_not() {
        assert_eq!(bottom(letter(&[], &[5000], ("Estimated credit balance (refund to you)", 5100))), Some(-5100));
        assert_eq!(bottom(letter(&[], &[5000], ("Refund", -5100))), Some(-5100));
        // "non-refundable" is not a refund
        assert_eq!(bottom(letter(&[], &[5000], ("Balance due, deposit is non-refundable", 700))), Some(700));
        // one label for both cases: cost minus aid decides
        assert_eq!(bottom(letter(&[10000], &[12000], ("Balance due or refund", 2000))), Some(-2000));
        assert_eq!(bottom(letter(&[12000], &[10000], ("Balance due or refund", 2000))), Some(2000));
    }

    #[test]
    fn terms_are_added_once() {
        assert_eq!(year_amount(20400, &[10180, 10180]), 20360); // the model mis-added
        assert_eq!(year_amount(9760, &[]), 9760);
        assert_eq!(year_amount(9760, &[4880]), 9760); // only one term was copied
        assert_eq!(year_amount(9760, &[4880, 4880, 9760]), 9760); // the third column is the total
        assert_eq!(year_amount(900, &[300, 300, 300]), 900);
        assert_eq!(year_amount(1, &[u32::MAX, 5]), u32::MAX);
    }

    #[test]
    fn names_decide_the_type() {
        use AidKind::*;
        let cases = [
            ("Direct Subsidized Award", Grant, Some(SubsidizedLoan)),
            ("Fed Direct Unsub Loan", Grant, Some(UnsubsidizedLoan)),
            ("Federal Direct Sub Loan", Scholarship, Some(SubsidizedLoan)),
            ("Federal Direct PLUS Loan", Grant, Some(ParentPlusLoan)),
            ("Federal PLUS (Parent)", Grant, Some(ParentPlusLoan)),
            ("College Loan", Grant, Some(PrivateLoan)),
            ("Federal Work–Study", Scholarship, Some(WorkStudy)),
            // not loans, whatever their names look like
            ("Promise Plus Scholarship", Scholarship, None),
            ("Loan Replacement Grant", Grant, None),
            ("No-Loan Scholarship", Scholarship, None),
            ("Subsidized Housing Grant", Grant, None),
            ("Federal Subsidized Housing Grant", Grant, None),
            // the model already knows it's a loan, and which one
            ("Perkins Loan", Other, None),
            ("College Loan", PrivateLoan, None),
        ];
        for (label, read, want) in cases {
            assert_eq!(known_kind(label, read), want, "{label}");
        }
    }

    #[test]
    fn a_total_in_the_list_is_dropped() {
        let mut l = letter(&[], &[], ("Amount due", 1));
        l.costs = vec![cost("Tuition", 20000), cost("Housing", 10000), cost("Total direct costs", 30000)];
        l.aid = vec![aid("Grant A", 500, AidKind::Grant), aid("Grant B", 700, AidKind::Grant), aid("Total Access Grant", 900, AidKind::Grant)];
        tidy(&mut l);
        assert_eq!(l.costs.iter().map(|c| c.amount).collect::<Vec<_>>(), [20000, 10000]);
        assert_eq!(l.aid.len(), 3); // only its name has "total" in it
    }

    /// labels of the lines left after the totals are gone
    fn kept(lines: &[(&str, u32)], stated: Option<u32>) -> Vec<String> {
        let mut l = letter(&[], &[], ("Amount due", 1));
        l.costs = lines.iter().map(|(label, amount)| cost(label, *amount)).collect();
        l.cost_total_stated = stated;
        tidy(&mut l);
        l.costs.into_iter().map(|c| c.label).collect()
    }

    #[test]
    fn a_total_under_each_group_is_dropped() {
        let direct = [("Tuition", 20000), ("Fees", 1000), ("Total Direct Costs", 21000)];
        let indirect = [("Housing", 12000), ("Books", 1000), ("Total Indirect Costs", 13000), ("Estimated Cost of Attendance Total", 34000)];
        let all: Vec<_> = direct.into_iter().chain(indirect).collect();
        assert_eq!(kept(&all, Some(34000)), ["Tuition", "Fees", "Housing", "Books"]);
        assert_eq!(kept(&all, None), ["Tuition", "Fees", "Housing", "Books"]);
        // printed above its group, without the word "total"
        assert_eq!(kept(&[("Direct Costs", 21000), ("Tuition", 20000), ("Fees", 1000), ("Housing", 12000)], None), ["Tuition", "Fees", "Housing"]);
        assert_eq!(kept(&[("Tuition & Fees", 13200), ("Total Direct Costs", 13200)], None), ["Tuition & Fees"]);
    }

    #[test]
    fn a_cost_that_only_sounds_like_a_total_stays() {
        assert_eq!(kept(&[("Direct Costs", 10000), ("Indirect Costs", 10000)], None).len(), 2);
        assert_eq!(kept(&[("Tuition", 12000), ("Total Housing & Food", 12000)], None).len(), 2);
        assert_eq!(kept(&[("Tuition", 20000), ("Fees", 1000), ("Direct Loan Fees", 21000)], None).len(), 3);
        assert_eq!(kept(&[("Tuition", 20000), ("Housing", 12000), ("Total Direct Costs", 25000)], None).len(), 3); // adds up to nothing
        assert_eq!(kept(&[("Total Fees", 0), ("Tuition", 5000)], None).len(), 2);
    }

    #[test]
    fn a_lone_cost_of_attendance_is_the_total() {
        let mut l = letter(&[], &[5000], ("Amount due", 28950));
        l.costs = vec![cost("Estimated Cost of Attendance", 33950)];
        tidy(&mut l);
        assert_eq!((l.costs.len(), l.cost_total_stated), (0, Some(33950)));
        assert_eq!(kept(&[("Tuition", 33950)], None), ["Tuition"]);
    }

    #[test]
    fn a_grants_condition_comes_from_its_line() {
        let says = |quote: &str, label: &str, amount: u32, terms: &[u32]| condition(quote, label, amount, terms);
        assert_eq!(says("BU Grant Renewable with continued eligibility $18,000", "BU Grant", 18000, &[]).as_deref(), Some("Renewable with continued eligibility"));
        assert_eq!(
            says("Merit Award (renewable for up to 4 years with a 3.0 GPA) $2,500 $2,500", "Merit Award", 5000, &[2500, 2500]).as_deref(),
            Some("renewable for up to 4 years with a 3.0 GPA")
        );
        assert_eq!(says("a State Grant of $4,000, which is renewable if you maintain a 2.5 GPA.", "State Grant", 4000, &[]).as_deref(), Some("renewable if you maintain a 2.5 GPA"));
        assert_eq!(says("State Grant ..... Yes | Minimum GPA: 2.5 | $4,000", "State Grant", 4000, &[]).as_deref(), Some("Minimum GPA: 2.5"));
        assert_eq!(says("State Grant 4,000 Full-time students only", "State Grant", 4000, &[]).as_deref(), Some("Full-time students only"));
        // nothing to keep in mind, or nothing we can pin on this award
        assert_eq!(says("U Promise Scholarship Yes $1,750", "U Promise Scholarship", 1750, &[]), None);
        assert_eq!(says("Minimum Need Grant $1,750", "Minimum Need Grant", 1750, &[]), None);
        assert_eq!(says("State Grant of $4,000 and Merit Award of $5,000 (3.0 GPA)", "State Grant", 4000, &[]), None);
        assert_eq!(says("4,000 with a 3.0 GPA", "State Grant", 4000, &[]), None);
    }

    #[test]
    fn a_quote_must_contain_its_amount() {
        assert_eq!(checked_quote("Federal  Pell Grant\n$5,200.00", 5200, &[]).as_deref(), Some("Federal Pell Grant $5,200.00"));
        assert_eq!(checked_quote("Pell Grant 2,600 2,600", 5200, &[2600, 2600]).as_deref(), Some("Pell Grant 2,600 2,600"));
        assert_eq!(checked_quote("Federal Pell Grant $5,300", 5200, &[]), None);
        assert_eq!(checked_quote("Federal Pell Grant", 5200, &[]), None);
        assert_eq!(numbers("A $1,234.50 b 12, 7"), [1234, 12, 7]);
    }
}
