//! Two readings of the same letter, side by side.
//!
//! The first reading is the answer. Where the second one disagrees, the letter's own printed total decides if it
//! can; if not, the line is marked so the page can ask the student to look at it.

use crate::tidy::{Books, words};
use crate::{AidItem, AidKind, AwardLetter, Check, CostItem, Other, StatedLine};

/// more open questions than this and the total can't tell which reading is right
const MAX_OPEN: usize = 8;

pub fn compare(mut first: AwardLetter, second: AwardLetter) -> AwardLetter {
    let mut check = Check { reads: 2, ..Check::default() };
    (first.costs, first.cost_total_stated, check.extra_costs) =
        merge(first.costs, second.costs, first.cost_total_stated, second.cost_total_stated);
    (first.aid, first.aid_total_stated, check.extra_aid) =
        merge(first.aid, second.aid, first.aid_total_stated, second.aid_total_stated);

    let amount = |l: &AwardLetter| l.bottom_line.as_ref().map(|b| b.amount);
    let second_bottom = second.bottom_line;
    if amount(&first) != second_bottom.as_ref().map(|b| b.amount) {
        // cost minus aid is what most letters print, so a reading that matches it is the right one
        let books = Books::of(&first);
        let fits = |b: &Option<StatedLine>| b.as_ref().is_some_and(|b| books.balance_is(b.amount));
        if fits(&second_bottom) && !fits(&first.bottom_line) {
            first.bottom_line = second_bottom;
        } else if !fits(&first.bottom_line) {
            check.bottom_line = Some(second_bottom);
        }
    }
    if first.college_name.trim().is_empty() {
        first.college_name = second.college_name;
    }
    first.academic_year = first.academic_year.or(second.academic_year);
    first.check = Some(check);
    first
}

/// What costs and aid have in common, so one merge serves both.
trait Line {
    fn label(&self) -> &str;
    fn amount(&mut self) -> &mut u32;
    fn quote(&mut self) -> &mut Option<String>;
    /// Notes what the second reading saw differently; `None` means it didn't see this line.
    /// An amount the printed total has settled is no longer open.
    fn mark(&mut self, second: Option<&Self>, amount_settled: bool);
}

impl Line for CostItem {
    fn label(&self) -> &str {
        &self.label
    }
    fn amount(&mut self) -> &mut u32 {
        &mut self.amount
    }
    fn quote(&mut self) -> &mut Option<String> {
        &mut self.quote
    }
    fn mark(&mut self, second: Option<&Self>, amount_settled: bool) {
        self.other = open(Other {
            amount: second.map(|s| s.amount).filter(|a| !amount_settled && *a != self.amount),
            kind: second.map(|s| s.kind).filter(|k| k.plan_field() != self.kind.plan_field()),
            renewable: None,
            missing: second.is_none(),
        });
    }
}

impl Line for AidItem {
    fn label(&self) -> &str {
        &self.label
    }
    fn amount(&mut self) -> &mut u32 {
        &mut self.amount
    }
    fn quote(&mut self) -> &mut Option<String> {
        &mut self.quote
    }
    fn mark(&mut self, second: Option<&Self>, amount_settled: bool) {
        // only the reading that quotes the letter knows the condition, and it holds whatever the amount
        self.condition = self.condition.take().or_else(|| second.and_then(|s| s.condition.clone())).filter(|_| self.kind.is_gift());
        let same_type = |a: AidKind, b: AidKind| a == b || (a.is_gift() && b.is_gift());
        self.other = open(Other {
            amount: second.map(|s| s.amount).filter(|a| !amount_settled && *a != self.amount),
            kind: second.map(|s| s.kind).filter(|k| !same_type(*k, self.kind)),
            // only free money can stop after a year; for loans and jobs the answer changes nothing
            renewable: second.filter(|s| self.kind.is_gift() && s.kind.is_gift()).map(|s| s.renewable).filter(|r| *r != self.renewable),
            missing: second.is_none(),
        });
    }
}

fn open<K>(other: Other<K>) -> Option<Other<K>> {
    (other.amount.is_some() || other.kind.is_some() || other.renewable.is_some() || other.missing).then_some(other)
}

/// Merges one list and its printed total. The third part is what only the second reading saw.
fn merge<L: Line>(mut first: Vec<L>, mut second: Vec<L>, total: Option<u32>, second_total: Option<u32>) -> (Vec<L>, Option<u32>, Vec<L>) {
    let read = |list: &mut Vec<L>| -> Vec<(Vec<String>, u32)> { list.iter_mut().map(|l| (words(l.label()), *l.amount())).collect() };
    let (a, b) = (read(&mut first), read(&mut second));
    let pairs = pair_up(&a, &b);
    let amounts: Vec<(Option<u32>, Option<u32>)> = pairs.iter().map(|(i, j)| (i.map(|i| a[i].1), j.map(|j| b[j].1))).collect();
    let mut totals: Vec<u32> = total.into_iter().chain(second_total).collect();
    totals.dedup();
    let settled = settle(&amounts, &totals);

    let mut first: Vec<Option<L>> = first.into_iter().map(Some).collect();
    let mut second: Vec<Option<L>> = second.into_iter().map(Some).collect();
    let (mut lines, mut extra) = (Vec::new(), Vec::new());
    for (n, (i, j)) in pairs.into_iter().enumerate() {
        // Some(true): the printed total only works with the second reading of this line
        let use_second = settled.as_ref().map(|(picks, _)| picks[n]);
        match (i.and_then(|i| first[i].take()), j.and_then(|j| second[j].take())) {
            (Some(mut a), Some(mut b)) => {
                if use_second == Some(true) {
                    *a.amount() = *b.amount();
                    *a.quote() = None;
                }
                // a quote belongs to its amount: the second reading's proves nothing about a different number
                if a.amount() == b.amount() && a.quote().is_none() {
                    *a.quote() = b.quote().take();
                }
                a.mark(Some(&b), use_second.is_some());
                lines.push(a);
            }
            (Some(mut a), None) => {
                if use_second.is_none() {
                    a.mark(None, false);
                }
                if use_second != Some(true) {
                    lines.push(a);
                }
            }
            (None, Some(b)) => match use_second {
                Some(true) => lines.push(b),
                Some(false) => {}
                None => extra.push(b),
            },
            (None, None) => {}
        }
    }
    (lines, settled.map(|(_, total)| total).or(total).or(second_total), extra)
}

type Pair = (Option<usize>, Option<usize>);

/// Finds the same line in both readings: by name and amount first, then by whatever still matches.
/// Keeps the first reading's order; a line only the second one saw goes where that reading had it.
fn pair_up(first: &[(Vec<String>, u32)], second: &[(Vec<String>, u32)]) -> Vec<Pair> {
    let mut partner: Vec<Option<usize>> = vec![None; first.len()];
    let mut taken = vec![false; second.len()];
    type Test = fn(&(Vec<String>, u32), &(Vec<String>, u32)) -> bool;
    let tests: [Test; 5] = [
        |a, b| a == b,
        |a, b| a.0 == b.0,
        |a, b| a.1 == b.1 && alike(&a.0, &b.0),
        |a, b| alike(&a.0, &b.0),
        |a, b| a.1 == b.1 && a.1 > 0,
    ];
    for same in tests {
        for (i, a) in first.iter().enumerate() {
            if partner[i].is_none() {
                partner[i] = second.iter().enumerate().position(|(j, b)| !taken[j] && same(a, b));
                if let Some(j) = partner[i] {
                    taken[j] = true;
                }
            }
        }
    }
    let mut pairs: Vec<Pair> = partner.into_iter().enumerate().map(|(i, j)| (Some(i), j)).collect();
    for j in (0..second.len()).filter(|j| !taken[*j]) {
        let after = j.checked_sub(1).and_then(|before| pairs.iter().position(|p| p.1 == Some(before)));
        pairs.insert(after.map_or(0, |at| at + 1), (None, Some(j)));
    }
    pairs
}

/// At least half of the words are shared.
fn alike(a: &[String], b: &[String]) -> bool {
    let shared = a.iter().filter(|w| b.contains(w)).count();
    shared * 2 >= a.len().max(b.len()) && shared > 0
}

/// Which reading of each line makes the lines add up to the total printed on the letter.
/// Only an answer with no second way to get there counts.
fn settle(amounts: &[(Option<u32>, Option<u32>)], totals: &[u32]) -> Option<(Vec<bool>, u32)> {
    let open: Vec<usize> = (0..amounts.len()).filter(|n| amounts[*n].0 != amounts[*n].1).collect();
    if open.len() > MAX_OPEN {
        return None;
    }
    let mut answer = None;
    for mask in 0..1usize << open.len() {
        let picks: Vec<bool> = (0..amounts.len()).map(|n| open.iter().position(|o| *o == n).is_some_and(|bit| mask >> bit & 1 == 1)).collect();
        let sum: u64 = amounts.iter().zip(&picks).map(|((a, b), second)| u64::from(if *second { *b } else { *a }.unwrap_or(0))).sum();
        for total in totals.iter().filter(|t| u64::from(**t) == sum && sum > 0) {
            if answer.is_some() {
                return None;
            }
            answer = Some((picks.clone(), *total));
        }
    }
    answer
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::CostKind;

    fn aid(label: &str, amount: u32, kind: AidKind) -> AidItem {
        let quote = Some(format!("{label} ${amount}"));
        AidItem { label: label.into(), amount, term_amounts: vec![], kind, renewable: Some(true), condition: None, quote, other: None }
    }

    fn cost(label: &str, amount: u32) -> CostItem {
        CostItem { label: label.into(), amount, term_amounts: vec![], kind: CostKind::TuitionFees, quote: None, other: None }
    }

    fn letter() -> AwardLetter {
        AwardLetter {
            college_name: "Test College".into(),
            academic_year: None,
            costs: vec![cost("Tuition", 30000)],
            cost_total_stated: Some(30000),
            aid: vec![
                aid("Pell Grant", 5200, AidKind::Grant),
                aid("State Grant", 3100, AidKind::Grant),
                aid("Direct Subsidized Loan", 3500, AidKind::SubsidizedLoan),
            ],
            aid_total_stated: Some(11800),
            bottom_line: Some(StatedLine { label: "Amount due".into(), amount: 18200 }),
            check: None,
        }
    }

    fn amounts(l: &AwardLetter) -> Vec<u32> {
        l.aid.iter().map(|a| a.amount).collect()
    }

    #[test]
    fn two_equal_readings_leave_nothing_to_check() {
        let got = compare(letter(), letter());
        assert_eq!(got.check, Some(Check { reads: 2, ..Check::default() }));
        assert!(got.aid.iter().all(|a| a.other.is_none() && a.quote.is_some()));
        assert_eq!(got.bottom_line, letter().bottom_line);
    }

    #[test]
    fn the_printed_total_backs_the_first_reading() {
        let mut second = letter();
        second.aid[1].amount = 3700;
        let got = compare(letter(), second);
        assert_eq!(amounts(&got), [5200, 3100, 3500]);
        assert!(got.aid.iter().all(|a| a.other.is_none()));
    }

    #[test]
    fn the_printed_total_corrects_the_first_reading() {
        let mut first = letter();
        first.aid[1].amount = 3700;
        first.aid[1].quote = None;
        let got = compare(first, letter());
        assert_eq!(amounts(&got), [5200, 3100, 3500]);
        assert_eq!(got.aid[1].quote.as_deref(), Some("State Grant $3100"));
        assert!(got.aid.iter().all(|a| a.other.is_none()));
    }

    #[test]
    fn the_printed_total_brings_back_a_missed_line_and_drops_an_invented_one() {
        let mut first = letter();
        first.aid.remove(1);
        let got = compare(first, letter());
        assert_eq!(amounts(&got), [5200, 3100, 3500]); // in its place on the letter
        assert!(got.check.unwrap().extra_aid.is_empty());

        let mut first = letter();
        first.aid.push(aid("Tuition waiver", 900, AidKind::Grant));
        assert_eq!(amounts(&compare(first, letter())), [5200, 3100, 3500]);
    }

    #[test]
    fn without_a_total_every_difference_is_marked() {
        let (mut first, mut second) = (letter(), letter());
        first.aid_total_stated = None;
        second.aid_total_stated = None;
        first.bottom_line = None;
        second.bottom_line = None;
        first.aid.push(aid("Dean's Award", 1000, AidKind::Scholarship));
        second.aid[0].amount = 5300;
        second.aid[2].kind = AidKind::Grant;
        second.aid.push(aid("Travel grant", 450, AidKind::Grant));
        let got = compare(first, second);
        assert_eq!(amounts(&got), [5200, 3100, 3500, 1000]);
        assert_eq!(got.aid[0].other.as_ref().unwrap().amount, Some(5300));
        assert_eq!(got.aid[1].other, None);
        assert_eq!(got.aid[2].other.as_ref().unwrap().kind, Some(AidKind::Grant));
        assert!(got.aid[3].other.as_ref().unwrap().missing);
        assert_eq!(got.check.unwrap().extra_aid[0].amount, 450);
    }

    #[test]
    fn a_total_that_fits_two_ways_settles_nothing() {
        // 100 + 200 = 200 + 100: swapping both misreadings adds up as well
        assert_eq!(settle(&[(Some(100), Some(200)), (Some(200), Some(100))], &[300]), None);
        assert_eq!(settle(&[(Some(100), Some(200)), (Some(50), Some(50))], &[250]), Some((vec![true, false], 250)));
        assert_eq!(settle(&[(Some(1), Some(2)); 9], &[9]), None); // too many open lines to trust it
    }

    #[test]
    fn a_misread_total_is_fixed_by_its_lines() {
        let mut first = letter();
        first.aid_total_stated = Some(11300);
        assert_eq!(compare(first, letter()).aid_total_stated, Some(11800));
    }

    #[test]
    fn renewal_and_type_are_marked_even_when_the_total_fits() {
        let mut second = letter();
        second.aid[0].renewable = None;
        second.aid[1].kind = AidKind::Scholarship; // same thing as a grant here
        second.aid[2].renewable = None; // a loan: changes nothing
        let got = compare(letter(), second);
        let other = got.aid[0].other.as_ref().unwrap();
        assert_eq!((other.amount, other.renewable), (None, Some(None)));
        assert!(got.aid[1].other.is_none() && got.aid[2].other.is_none());
        let sent = serde_json::to_value(&got).unwrap();
        assert_eq!(sent["aid"][0]["other"], serde_json::json!({ "renewable": null }));
    }

    #[test]
    fn a_cost_type_matters_only_when_the_plan_changes() {
        let typed = |kind| {
            let mut l = letter();
            l.costs[0].kind = kind;
            l
        };
        let got = compare(typed(CostKind::Personal), typed(CostKind::Transportation));
        assert!(got.costs[0].other.is_none());
        let got = compare(typed(CostKind::Other), typed(CostKind::HousingFood));
        assert_eq!(got.costs[0].other.as_ref().unwrap().kind, Some(CostKind::HousingFood));
    }

    #[test]
    fn cost_minus_aid_picks_the_final_price() {
        let with = |amount: i64| {
            let mut l = letter();
            l.bottom_line = Some(StatedLine { label: "Amount due".into(), amount });
            l
        };
        let none = || AwardLetter { bottom_line: None, ..letter() };
        let price = |l: &AwardLetter| l.bottom_line.as_ref().map(|b| b.amount);
        for (first, second) in [(with(18200), with(18700)), (with(18700), with(18200)), (none(), with(18200)), (with(18200), none())] {
            let got = compare(first, second);
            assert_eq!(price(&got), Some(18200));
            assert_eq!(got.check.unwrap().bottom_line, None);
        }
        // neither fits: keep the first and show the second
        let got = compare(with(18700), with(19000));
        assert_eq!(price(&got), Some(18700));
        assert_eq!(got.check.unwrap().bottom_line.unwrap().unwrap().amount, 19000);
        assert_eq!(compare(with(18700), none()).check.unwrap().bottom_line, Some(None));
    }

    #[test]
    fn the_same_name_twice_stays_two_lines() {
        let two = || {
            let mut l = letter();
            l.aid = vec![aid("Direct Loan", 1750, AidKind::SubsidizedLoan), aid("Direct Loan", 1750, AidKind::UnsubsidizedLoan)];
            l.aid_total_stated = Some(3500);
            l
        };
        let got = compare(two(), two());
        assert_eq!(amounts(&got), [1750, 1750]);
        assert!(got.aid.iter().all(|a| a.other.is_none()));
    }
}
