mod common;

use common::{Fixture, Line, UNIT, assert_auth, terms};
use lumend::{Error, Position, Profile, Terms, release_amount};
use soroban_sdk::{IntoVal, Val, testutils::Ledger as _};

const HALF: i128 = 41 * UNIT / 10;

fn eighty_usdc() -> Terms {
    Terms {
        collateral: 1_000 * UNIT,
        principal: 80 * UNIT,
        interest: 2 * UNIT,
        term: 30,
        ..terms()
    }
}

fn borrow(f: &Fixture, terms: &Terms) -> u64 {
    let c = f.client();
    let id = c.fund_offer(&f.lender, terms);
    c.accept(&id, &f.borrower);
    id
}

// Compare the complete record and [XLM, USDC] at all three destinations on rollback.
#[derive(Debug, PartialEq)]
struct Snapshot {
    loan: Position,
    borrower: [i128; 2],
    lender: [i128; 2],
    escrow: [i128; 2],
}

fn snapshot(f: &Fixture, id: u64) -> Snapshot {
    let balances = |owner| [f.balance(&f.xlm, owner), f.balance(&f.usdc, owner)];
    Snapshot {
        loan: f.client().get_position(&id),
        borrower: balances(&f.borrower),
        lender: balances(&f.lender),
        escrow: balances(&f.id),
    }
}

fn pay(f: &Fixture, id: u64, payment: i128, release: i128) {
    let c = f.client();
    let mut expected = snapshot(f, id);
    assert_eq!(c.preview_repay(&id, &payment), release);
    assert_eq!(snapshot(f, id), expected);
    assert_eq!(c.repay(&id, &payment, &expected.loan.paid), release);
    expected.loan.paid += payment;
    expected.loan.released += release;
    expected.loan.revision += 1;
    expected.borrower[0] += release;
    expected.borrower[1] -= payment;
    expected.escrow[0] -= release;
    expected.escrow[1] += payment;
    assert_eq!(snapshot(f, id), expected);
}

#[test]
fn settlement_cannot_spend_unmatched_escrow() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let offer = c.fund_offer(&f.lender, &terms());
    let request = c.post_request(&f.borrower, &terms());
    for id in [offer, request] {
        let before = snapshot(&f, id);
        assert_eq!(c.try_preview_repay(&id, &HALF), Err(Ok(Error::Unavailable)));
        assert_eq!(c.try_repay(&id, &HALF, &0), Err(Ok(Error::Unavailable)));
        assert_eq!(c.try_withdraw_usdc(&id), Err(Ok(Error::Unavailable)));
        assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::Unavailable)));
        assert_eq!(snapshot(&f, id), before);
    }
}

#[test]
fn day_28_no_early_claim_and_full_interest_despite_early_repayment() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let id = borrow(&f, &eighty_usdc());
    let original = snapshot(&f, id);
    // A market price change is not an input to any settlement call.
    f.time(original.loan.accepted_at.unwrap() + 28 * 86_400);
    assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::TooEarly)));
    assert_eq!(snapshot(&f, id), original);
    pay(&f, id, 41 * UNIT, 500 * UNIT);
    pay(&f, id, 41 * UNIT, 500 * UNIT);
    let p = c.get_position(&id);
    assert_eq!(p.paid, p.terms.total_due().unwrap());
    assert_eq!(p.released, p.terms.collateral);
    assert_eq!(p.due_at, original.loan.due_at);
    assert_eq!(c.withdraw_usdc(&id), 82 * UNIT);
}

#[test]
fn execution_ledger_controls_payment_and_claim_in_both_profiles_and_both_orders() {
    for profile in [Profile::Standard, Profile::Accelerated] {
        for (claim_first, delay) in [(true, 0), (false, 0), (true, 1)] {
            let f = Fixture::new(profile);
            let c = f.client();
            let id = borrow(&f, &eighty_usdc());
            let due = c.get_position(&id).due_at.unwrap();
            f.time(due - 1);
            pay(&f, id, 41 * UNIT, 500 * UNIT);
            assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::TooEarly)));
            assert_eq!(c.preview_repay(&id, &(41 * UNIT)), 500 * UNIT);
            let before = snapshot(&f, id);
            f.time(due + delay);
            assert_eq!(
                c.try_preview_repay(&id, &(41 * UNIT)),
                Err(Ok(Error::Expired))
            );
            assert_eq!(
                c.try_repay(&id, &(41 * UNIT), &(41 * UNIT)),
                Err(Ok(Error::Expired))
            );
            assert_eq!(snapshot(&f, id), before);
            if claim_first {
                assert_eq!(c.claim_remaining(&id), 500 * UNIT);
                assert_eq!(c.withdraw_usdc(&id), 41 * UNIT);
            } else {
                assert_eq!(c.withdraw_usdc(&id), 41 * UNIT);
                assert_eq!(c.claim_remaining(&id), 500 * UNIT);
            }
            let after = snapshot(&f, id);
            let p = after.loan;
            assert_eq!(after.borrower, before.borrower);
            assert_eq!(
                after.lender,
                [before.lender[0] + 500 * UNIT, before.lender[1] + 41 * UNIT]
            );
            assert_eq!(after.escrow, [0, 0]);
            assert_eq!(p.claimed_xlm + p.released, p.terms.collateral);
            assert_eq!(p.withdrawn, p.paid);
            assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::NothingDue)));
            assert_eq!(c.try_withdraw_usdc(&id), Err(Ok(Error::NothingDue)));
        }
    }
}

#[test]
fn only_recorded_parties_can_settle_and_repayment_binds_the_signed_arguments() {
    let f = Fixture::new(Profile::Accelerated);
    let c = f.client();
    let id = borrow(&f, &terms());
    let before = snapshot(&f, id);
    let args: soroban_sdk::Vec<Val> = (id, HALF, 0_i128).into_val(&f.env);
    f.sign_as(&f.lender, "repay", args.clone());
    assert!(c.try_repay(&id, &HALF, &0).is_err());
    assert_eq!(snapshot(&f, id), before);

    f.env.mock_all_auths();
    assert_eq!(c.repay(&id, &HALF, &0), 50 * UNIT);
    assert_auth(&f, &f.borrower, "repay", args, (&f.usdc, &f.id, HALF));

    let before = snapshot(&f, id);
    f.time(before.loan.due_at.unwrap());
    for signer in [&f.other, &f.borrower] {
        f.sign_as(signer, "withdraw_usdc", (id,).into_val(&f.env));
        assert!(c.try_withdraw_usdc(&id).is_err());
        f.sign_as(signer, "claim_remaining", (id,).into_val(&f.env));
        assert!(c.try_claim_remaining(&id).is_err());
        assert_eq!(snapshot(&f, id), before);
    }
    f.sign_as(&f.lender, "withdraw_usdc", (id,).into_val(&f.env));
    assert_eq!(c.withdraw_usdc(&id), HALF);
    f.sign_as(&f.lender, "claim_remaining", (id,).into_val(&f.env));
    assert_eq!(c.claim_remaining(&id), 50 * UNIT);
}

#[test]
fn stale_second_tab_cannot_replay_and_splitting_matches_one_payment() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let a = borrow(&f, &eighty_usdc());
    let b = borrow(&f, &eighty_usdc());
    let quarter = 205 * UNIT / 10;
    pay(&f, a, quarter, 250 * UNIT);
    let before = snapshot(&f, a);
    assert_eq!(c.try_repay(&a, &quarter, &0), Err(Ok(Error::StalePreview)));
    let overpayment = 3 * quarter + 1;
    assert_eq!(
        c.try_preview_repay(&a, &overpayment),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        c.try_repay(&a, &overpayment, &quarter),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(snapshot(&f, a), before);
    pay(&f, a, quarter, 250 * UNIT);
    pay(&f, b, 41 * UNIT, 500 * UNIT);
    let (a, b) = (c.get_position(&a), c.get_position(&b));
    assert_eq!((a.paid, a.released), (b.paid, b.released));
}

#[test]
fn invalid_payments_leave_no_credit_and_thirds_return_the_final_unit() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let id = borrow(
        &f,
        &Terms {
            principal: 3 * UNIT,
            interest: 0,
            collateral: UNIT,
            ..terms()
        },
    );
    let before = snapshot(&f, id);
    for amount in [i128::MIN, -1, 0, 1, 3 * UNIT + 1, i128::MAX] {
        assert_eq!(
            c.try_preview_repay(&id, &amount),
            Err(Ok(Error::InvalidAmount))
        );
        assert_eq!(c.try_repay(&id, &amount, &0), Err(Ok(Error::InvalidAmount)));
        assert_eq!(snapshot(&f, id), before);
    }
    for release in [3_333_333, 3_333_333, 3_333_334] {
        pay(&f, id, UNIT, release);
    }
    assert_eq!(f.balance(&f.xlm, &f.id), 0);
    assert_eq!(
        c.try_repay(&id, &1, &(3 * UNIT)),
        Err(Ok(Error::NothingDue))
    );
}

#[test]
fn full_range_preview_does_not_overflow_or_mutate() {
    let f = Fixture::new(Profile::Standard);
    // A synthetic zero reserve lets a classic account escrow exactly i64::MAX.
    f.env.ledger().set_base_reserve(0);
    f.xlm_capacity(&f.borrower, false);
    let max = i128::from(i64::MAX);
    let id = borrow(
        &f,
        &Terms {
            collateral: max,
            principal: 1,
            interest: max - 1,
            ..terms()
        },
    );
    let before = snapshot(&f, id);
    assert_eq!(f.client().preview_repay(&id, &max), max);
    assert_eq!(snapshot(&f, id), before);
}

#[test]
fn seeded_partitions_preserve_the_cumulative_floor_and_return_all_units() {
    // Xorshift64 with a fixed nonzero seed. Exercise tiny and near-limit ratios.
    let mut seed = 0x4c55_4d45_4e44_u64;
    let mut draw = |limit: i128| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        1 + i128::from(seed) % limit
    };
    for case in 0..1024 {
        let max = i128::from(i64::MAX);
        let due = draw(if case % 2 == 0 { max } else { 100 });
        let collateral = draw(if case % 3 == 0 { 100 } else { max });
        let t = Terms {
            principal: due,
            interest: 0,
            collateral,
            ..terms()
        };
        let (mut paid, mut released) = (0, 0);
        for step in 1..=8 {
            let remaining = due - paid;
            let payment = if step == 8 {
                remaining
            } else {
                draw(remaining)
            };
            let delta = release_amount(&t, paid, released, payment);
            if (paid + payment) * collateral < (released + 1) * due {
                assert_eq!(delta, Err(Error::InvalidAmount));
                continue;
            }
            let amount = delta.unwrap();
            assert!(amount > 0);
            released += amount;
            paid += payment;
            // An exact floor has nonnegative remainder strictly below the divisor.
            assert!((0..due).contains(&(paid * collateral - released * due)));
            if paid == due {
                break;
            }
        }
        assert_eq!((paid, released), (due, collateral));
    }
}

#[test]
fn failed_usdc_receipt_or_xlm_release_rolls_back_both_legs() {
    let f = Fixture::new(Profile::Accelerated);
    let c = f.client();
    let id = borrow(&f, &terms());
    f.line(&f.borrower, Line::Frozen);
    let before = snapshot(&f, id);
    assert_eq!(c.try_repay(&id, &HALF, &0), Err(Ok(Error::TransferFailed)));
    assert_eq!(snapshot(&f, id), before);

    f.line(&f.borrower, Line::Ready);
    f.xlm_capacity(&f.borrower, false);
    let before = snapshot(&f, id);
    assert_eq!(c.try_repay(&id, &HALF, &0), Err(Ok(Error::TransferFailed)));
    assert_eq!(snapshot(&f, id), before);

    f.xlm_capacity(&f.borrower, true);
    f.time(before.loan.due_at.unwrap() - 1);
    assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::TooEarly)));
    pay(&f, id, 2 * HALF, 100 * UNIT);
    assert_eq!(c.withdraw_usdc(&id), 82 * UNIT / 10);
}

#[test]
fn repayment_survives_missing_lender_trustline_and_only_new_credit_can_be_withdrawn() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let id = borrow(&f, &eighty_usdc());
    let payment = 41 * UNIT;
    f.line(&f.lender, Line::Missing);
    assert_eq!(c.repay(&id, &payment, &0), 500 * UNIT);
    let p = c.get_position(&id);
    assert_eq!((p.paid, p.withdrawn), (payment, 0));
    assert_eq!(c.try_withdraw_usdc(&id), Err(Ok(Error::TransferFailed)));
    assert_eq!(c.get_position(&id), p);
    assert_eq!(f.balance(&f.usdc, &f.id), payment);

    f.line(&f.lender, Line::Ready);
    let balance = f.balance(&f.usdc, &f.lender);
    assert_eq!(c.withdraw_usdc(&id), payment);
    assert_eq!(c.try_withdraw_usdc(&id), Err(Ok(Error::NothingDue)));
    pay(&f, id, payment, 500 * UNIT);
    assert_eq!(c.withdraw_usdc(&id), payment);
    assert_eq!(c.try_withdraw_usdc(&id), Err(Ok(Error::NothingDue)));
    assert_eq!(f.balance(&f.usdc, &f.lender), balance + 2 * payment);
    assert_eq!(f.balance(&f.usdc, &f.id), 0);
}

#[test]
fn failed_delayed_claim_preserves_both_credits_for_retry() {
    let f = Fixture::new(Profile::Accelerated);
    let c = f.client();
    let id = c.post_request(&f.borrower, &terms());
    c.accept(&id, &f.lender);
    pay(&f, id, HALF, 50 * UNIT);
    let before = snapshot(&f, id);
    f.time(before.loan.due_at.unwrap() + 60);
    assert_eq!(snapshot(&f, id), before);
    f.xlm_capacity(&f.lender, false);
    let unavailable = snapshot(&f, id);
    assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::TransferFailed)));
    assert_eq!(snapshot(&f, id), unavailable);
    f.xlm_capacity(&f.lender, true);
    let balance = f.balance(&f.xlm, &f.lender);
    assert_eq!(c.claim_remaining(&id), 50 * UNIT);
    assert_eq!(c.try_claim_remaining(&id), Err(Ok(Error::NothingDue)));
    assert_eq!(f.balance(&f.xlm, &f.lender), balance + 50 * UNIT);
    assert_eq!(c.withdraw_usdc(&id), HALF);
    assert_eq!(snapshot(&f, id).escrow, [0, 0]);
}

#[test]
fn interleaved_full_repayment_and_full_default_cannot_spend_each_others_balances() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let repaid = borrow(&f, &eighty_usdc());
    let defaulted = c.post_request(&f.lender, &terms());
    c.accept(&defaulted, &f.borrower);
    let unpaid = c.get_position(&defaulted);
    pay(&f, repaid, 82 * UNIT, 1_000 * UNIT);
    assert_eq!(c.get_position(&defaulted), unpaid);
    let settled = c.get_position(&repaid);
    assert_eq!(snapshot(&f, repaid).escrow, [100 * UNIT, 82 * UNIT]);

    f.time(settled.due_at.unwrap());
    assert_eq!(c.try_withdraw_usdc(&defaulted), Err(Ok(Error::NothingDue)));
    assert_eq!(c.try_claim_remaining(&repaid), Err(Ok(Error::NothingDue)));
    assert_eq!(c.get_position(&defaulted), unpaid);
    assert_eq!(c.get_position(&repaid), settled);
    let balance = f.balance(&f.xlm, &f.borrower);
    assert_eq!(c.claim_remaining(&defaulted), 100 * UNIT);
    assert_eq!(f.balance(&f.xlm, &f.borrower), balance + 100 * UNIT);
    assert_eq!(c.get_position(&repaid), settled);
    let claimed = c.get_position(&defaulted);
    assert_eq!(claimed.claimed_xlm, unpaid.terms.collateral);
    assert_eq!(c.withdraw_usdc(&repaid), 82 * UNIT);
    assert_eq!(c.get_position(&defaulted), claimed);
    assert_eq!(snapshot(&f, repaid).escrow, [0, 0]);
}
