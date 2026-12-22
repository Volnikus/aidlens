//! Fixes to a fresh reading that code can be sure about. The model copies, code does the arithmetic and the names.

use crate::{AidKind, AwardLetter, StatedLine};

/// longest name or quote worth keeping from one line of a letter
const MAX_TEXT: usize = 200;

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
        a.amount = year_amount(a.amount, &a.term_amounts);
        a.term_amounts.clear();
        // federal program names are unambiguous, so code decides their type, not the model
        // (in testing the model once read "Direct Subsidized Award" as a grant)
        if let Some(kind) = known_kind(&a.label, a.kind) {
            a.kind = kind;
        }
    }

    // the model is told to leave totals out of the lists; one that slips in would be counted twice
    let amounts: Vec<(String, u32)> = letter.costs.iter().map(|c| (c.label.clone(), c.amount)).collect();
    if let Some(i) = total_among(&amounts, letter.cost_total_stated) {
        letter.costs.remove(i);
    }
    let amounts: Vec<(String, u32)> = letter.aid.iter().map(|a| (a.label.clone(), a.amount)).collect();
    if let Some(i) = total_among(&amounts, letter.aid_total_stated) {
        letter.aid.remove(i);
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

/// Finds a "Total ..." line inside a list: named like one, and equal to the printed total or to the rest added up.
fn total_among(lines: &[(String, u32)], stated: Option<u32>) -> Option<usize> {
    if lines.len() < 3 {
        return None; // one line plus its own total looks the same as two equal lines
    }
    let sum: u64 = lines.iter().map(|(_, a)| u64::from(*a)).sum();
    lines.iter().position(|(label, amount)| {
        let named = words(label).iter().any(|w| w == "total" || w == "totals");
        let rest = sum - u64::from(*amount);
        named && *amount > 0 && (rest == u64::from(*amount) || (stated == Some(*amount) && rest > 0))
    })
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
        AidItem { label: label.into(), amount, term_amounts: vec![], kind, renewable: None, quote: None, other: None }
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

    #[test]
    fn a_quote_must_contain_its_amount() {
        assert_eq!(checked_quote("Federal  Pell Grant\n$5,200.00", 5200, &[]).as_deref(), Some("Federal Pell Grant $5,200.00"));
        assert_eq!(checked_quote("Pell Grant 2,600 2,600", 5200, &[2600, 2600]).as_deref(), Some("Pell Grant 2,600 2,600"));
        assert_eq!(checked_quote("Federal Pell Grant $5,300", 5200, &[]), None);
        assert_eq!(checked_quote("Federal Pell Grant", 5200, &[]), None);
        assert_eq!(numbers("A $1,234.50 b 12, 7"), [1234, 12, 7]);
    }
}
