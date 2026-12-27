mod common;

use common::{Fixture, Line, UNIT, assert_auth, terms};
use lumend::{Error, Kind, Lumend, LumendClient, MAX_TERM, Profile, Terms};
use soroban_sdk::{ConstructorArgs, IntoVal, Symbol, Val, symbol_short, testutils::Ledger as _};

fn balances(f: &Fixture) -> [[i128; 2]; 4] {
    [&f.borrower, &f.lender, &f.other, &f.id]
        .map(|owner| [f.balance(&f.xlm, owner), f.balance(&f.usdc, owner)])
}

#[test]
fn both_posting_orders_escrow_one_asset_then_disburse_on_taker_authority_alone() {
    let t = Terms {
        collateral: 1_000 * UNIT,
        principal: 80 * UNIT,
        interest: 2 * UNIT,
        term: 30,
        ..terms()
    };
    for side in [Kind::Request, Kind::Offer] {
        let f = Fixture::new(Profile::Standard);
        let c = f.client();
        let [[b_xlm, b_usdc], [l_xlm, l_usdc], other, escrow] = balances(&f);
        assert_eq!(escrow, [0, 0]);
        let posted = f.env.ledger().timestamp() + 67;
        f.time(posted);
        let p = t.principal;
        let x = t.collateral;
        let (maker, taker, action, token, deposit, id) = match side {
            Kind::Request => (
                &f.borrower,
                &f.lender,
                "post_request",
                &f.xlm,
                x,
                c.post_request(&f.borrower, &t),
            ),
            Kind::Offer => (
                &f.lender,
                &f.borrower,
                "fund_offer",
                &f.usdc,
                p,
                c.fund_offer(&f.lender, &t),
            ),
        };
        assert_auth(
            &f,
            maker,
            action,
            (maker, &t).into_val(&f.env),
            (token, &f.id, deposit),
        );
        let expected = match side {
            Kind::Request => [[b_xlm - x, b_usdc], [l_xlm, l_usdc], other, [x, 0]],
            Kind::Offer => [[b_xlm, b_usdc], [l_xlm, l_usdc - p], other, [0, p]],
        };
        assert_eq!(balances(&f), expected);
        let listing = c.get_position(&id);
        assert_eq!(listing.kind, side);
        assert_eq!(listing.maker, *maker);
        assert_eq!(listing.terms, t);
        assert_eq!(listing.revision, 1);
        assert_eq!(listing.posted_at, posted);
        assert_eq!(listing.expires_at, posted + 86_400);
        assert_eq!((listing.accepted_at, listing.due_at), (None, None));
        assert!(!listing.cancelled && !listing.refunded);
        assert_eq!(
            [
                listing.paid,
                listing.released,
                listing.withdrawn,
                listing.claimed_xlm
            ],
            [0; 4]
        );

        let accepted = listing.expires_at - 1;
        f.time(accepted);
        c.accept(&id, taker);
        let transfer = match side {
            Kind::Request => (&f.usdc, &f.borrower, p),
            Kind::Offer => (&f.xlm, &f.id, x),
        };
        assert_auth(&f, taker, "accept", (id, taker).into_val(&f.env), transfer);
        assert_eq!(
            balances(&f),
            [[b_xlm - x, b_usdc + p], [l_xlm, l_usdc - p], other, [x, 0]]
        );
        let loan = c.get_position(&id);
        assert_eq!(loan.revision, 2);
        assert_eq!(loan.terms, t);
        assert_eq!(loan.borrower, Some(f.borrower.clone()));
        assert_eq!(loan.lender, Some(f.lender.clone()));
        assert_eq!(loan.accepted_at, Some(accepted));
        assert_eq!(loan.due_at, Some(accepted + 30 * 86_400));
        assert_eq!(c.last_id(), id);
    }
}

#[test]
fn two_instances_use_local_ids_and_scale_only_the_deadline() {
    let f = Fixture::new(Profile::Standard);
    let a = f.client();
    let second = f.deploy(Profile::Accelerated);
    let b = LumendClient::new(&f.env, &second);
    assert_ne!(f.id, second);
    for (client, profile, unit) in [
        (&a, Profile::Standard, 86_400),
        (&b, Profile::Accelerated, 60),
    ] {
        let config = client.get_config();
        assert_eq!(config.version, 1);
        assert_eq!(config.profile, profile);
        assert_eq!(config.seconds_per_unit, unit);
        assert_eq!(config.xlm, f.xlm);
        assert_eq!(config.usdc, f.usdc);
        assert_eq!(client.last_id(), 0);
        for term in [1, 20, 90, MAX_TERM] {
            let t = Terms { term, ..terms() };
            let request = client.post_request(&f.borrower, &t);
            let offer = client.fund_offer(&f.lender, &t);
            assert_eq!(offer, request + 1);
            client.accept(&request, &f.lender);
            client.accept(&offer, &f.borrower);
            for id in [request, offer] {
                let p = client.get_position(&id);
                assert_eq!(p.terms, t);
                assert_eq!(p.expires_at, p.posted_at + 86_400);
                assert_eq!(
                    p.due_at.unwrap(),
                    p.accepted_at.unwrap() + u64::from(term) * u64::from(unit)
                );
            }
        }
        assert_eq!(client.last_id(), 8);
    }
    let accelerated = b.get_position(&1);
    assert_eq!(a.get_position(&1).accepted_at, accelerated.accepted_at);
    a.repay(&1, &(41 * UNIT / 10), &0);
    assert_eq!(b.get_position(&1), accelerated);
}

#[test]
fn constructor_rejects_wrong_network_assets_and_unknown_profile_and_cannot_be_called_again() {
    use std::panic::{AssertUnwindSafe, catch_unwind};
    let f = Fixture::new(Profile::Standard);
    let env = &f.env;
    let args = (Profile::Accelerated, &f.xlm, &f.usdc);
    let original = f.client().get_config();
    assert!(
        env.try_invoke_contract::<(), Error>(
            &f.id,
            &Symbol::new(env, "__constructor"),
            args.into_val(env),
        )
        .is_err()
    );
    assert_eq!(f.client().get_config(), original);

    // Env::register invokes the constructor and panics on rejected registrations.
    fn reject(f: &Fixture, args: impl ConstructorArgs) {
        assert!(catch_unwind(AssertUnwindSafe(|| f.env.register(Lumend, args))).is_err());
    }
    let unknown = soroban_sdk::vec![env, Symbol::new(env, "Unknown")];
    reject(&f, (unknown, &f.xlm, &f.usdc));
    for (xlm, usdc) in [(&f.usdc, &f.xlm), (&f.xlm, &f.xlm), (&f.usdc, &f.usdc)] {
        reject(&f, (Profile::Standard, xlm, usdc));
    }
    // Same arguments succeed on Testnet and fail when only the ledger network changes.
    env.register(Lumend, args);
    env.ledger().set_network_id([0; 32]);
    reject(&f, args);
}

#[test]
fn both_sides_reject_invalid_economics_windows_and_terms_before_taking_funds() {
    let max = i128::from(i64::MAX);
    for profile in [Profile::Standard, Profile::Accelerated] {
        let f = Fixture::new(profile);
        let c = f.client();
        let before = balances(&f);
        let t = terms();
        f.time(f.env.ledger().timestamp() + 1);
        let reject = |bad: Terms, error| {
            assert_eq!(c.try_post_request(&f.borrower, &bad), Err(Ok(error)));
            assert_eq!(c.try_fund_offer(&f.lender, &bad), Err(Ok(error)));
        };
        for (principal, interest, collateral) in [
            (0, 0, 1),
            (-1, 2, 1),
            (1, -1, 1),
            (1, 0, 0),
            (max, 1, 1),
            (i128::MAX, 1, 1),
            (1, 0, max + 1),
        ] {
            let bad = Terms {
                principal,
                interest,
                collateral,
                ..t
            };
            reject(bad, Error::InvalidAmount);
        }
        for term in [0, MAX_TERM + 1] {
            reject(Terms { term, ..t }, Error::InvalidTerm);
        }
        for listing_seconds in [0, u64::MAX] {
            reject(
                Terms {
                    listing_seconds,
                    ..t
                },
                Error::InvalidWindow,
            );
        }
        assert_eq!(c.last_id(), 0);
        assert_eq!(balances(&f), before);
    }
}

#[test]
fn failed_deposits_have_no_effect_on_balances_or_the_next_id() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let first = c.post_request(&f.borrower, &terms());
    assert_eq!(first, 1);
    let before = balances(&f);
    let insufficient = Terms {
        collateral: 20_000 * UNIT,
        principal: 2_000 * UNIT,
        ..terms()
    };
    assert_eq!(
        c.try_post_request(&f.borrower, &insufficient),
        Err(Ok(Error::TransferFailed))
    );
    assert_eq!(
        c.try_fund_offer(&f.lender, &insufficient),
        Err(Ok(Error::TransferFailed))
    );
    assert_eq!(balances(&f), before);
    assert_eq!(c.last_id(), 1);
    assert_eq!(c.try_get_position(&2), Err(Ok(Error::Unavailable)));
    let next = c.fund_offer(
        &f.lender,
        &Terms {
            interest: 0,
            ..terms()
        },
    );
    assert_eq!(next, 2);
    assert_eq!(c.get_position(&first).kind, Kind::Request);
    assert_eq!(c.get_position(&next).kind, Kind::Offer);
}

#[test]
fn creation_and_acceptance_reject_missing_auth_and_injected_terms() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let before = balances(&f);
    let unsigned = c.set_auths(&[]);
    assert!(unsigned.try_post_request(&f.borrower, &terms()).is_err());
    assert!(unsigned.try_fund_offer(&f.lender, &terms()).is_err());
    assert_eq!(c.last_id(), 0);
    assert_eq!(balances(&f), before);
    let id = c.post_request(&f.borrower, &terms());
    let posted = balances(&f);
    assert!(unsigned.try_accept(&id, &f.lender).is_err());
    assert_eq!(balances(&f), posted);
    assert_eq!(c.get_position(&id).revision, 1);

    // Bypass the typed client to try adding a different principal to the match.
    let changed = Terms {
        principal: UNIT,
        ..terms()
    };
    let args = (id, &f.lender, changed).into_val(&f.env);
    assert!(
        f.env
            .try_invoke_contract::<(), Error>(&f.id, &symbol_short!("accept"), args)
            .is_err()
    );
    assert_eq!(balances(&f), posted);
    assert_eq!(c.get_position(&id).terms, terms());
}

#[test]
fn maker_cancellation_blocks_matching_and_enables_one_separate_refund_on_either_side() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let initial = balances(&f);
    for (maker, taker, id) in [
        (
            &f.borrower,
            &f.lender,
            c.post_request(&f.borrower, &terms()),
        ),
        (&f.lender, &f.borrower, c.fund_offer(&f.lender, &terms())),
    ] {
        let posted = balances(&f);
        assert_eq!(c.try_refund(&id), Err(Ok(Error::TooEarly)));
        let args: soroban_sdk::Vec<Val> = (id,).into_val(&f.env);
        f.sign_as(&f.other, "cancel", args.clone());
        assert!(c.try_cancel(&id).is_err());
        f.sign_as(maker, "cancel", (id + 1,).into_val(&f.env));
        assert!(c.try_cancel(&id).is_err());
        f.sign_as(maker, "cancel", args.clone());
        c.cancel(&id);
        f.env.mock_all_auths();
        assert_eq!(balances(&f), posted);
        assert!(c.try_accept(&id, taker).is_err());
        assert!(c.try_cancel(&id).is_err());
        f.sign_as(&f.other, "refund", args.clone());
        assert!(c.try_refund(&id).is_err());
        f.sign_as(maker, "refund", args);
        c.refund(&id);
        f.env.mock_all_auths();
        assert!(c.try_refund(&id).is_err());
        let closed = c.get_position(&id);
        assert!(closed.cancelled && closed.refunded);
        assert_eq!(closed.revision, 3);
    }
    assert_eq!(balances(&f), initial);
}

#[test]
fn matching_wins_over_later_cancellation_and_competing_takers_in_one_ledger() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    for (maker, taker, id) in [
        (
            &f.borrower,
            &f.lender,
            c.post_request(&f.borrower, &terms()),
        ),
        (&f.lender, &f.borrower, c.fund_offer(&f.lender, &terms())),
    ] {
        let before = balances(&f);
        assert_eq!(c.try_accept(&id, maker), Err(Ok(Error::Unauthorized)));
        assert_eq!(balances(&f), before);
        c.accept(&id, taker);
        let after = balances(&f);
        let matched = c.get_position(&id);
        assert!(c.try_accept(&id, &f.other).is_err());
        assert!(c.try_accept(&id, taker).is_err());
        assert!(c.try_cancel(&id).is_err());
        assert!(c.try_refund(&id).is_err());
        assert_eq!(c.get_position(&id), matched);
        assert_eq!(balances(&f), after);
    }
}

#[test]
fn expiry_closes_both_sides_and_makes_deposits_refundable_without_cancellation() {
    let f = Fixture::new(Profile::Accelerated);
    let c = f.client();
    let initial = balances(&f);
    let t = Terms {
        listing_seconds: 13,
        ..terms()
    };
    for delay in [0, 1] {
        let posted = f.env.ledger().timestamp();
        let request = c.post_request(&f.borrower, &t);
        let offer = c.fund_offer(&f.lender, &t);
        f.time(posted + 13 + delay);
        for (id, taker) in [(request, &f.lender), (offer, &f.borrower)] {
            assert_eq!(c.try_accept(&id, taker), Err(Ok(Error::Expired)));
            assert_eq!(c.try_cancel(&id), Err(Ok(Error::Expired)));
            c.refund(&id);
            assert!(c.try_refund(&id).is_err());
            let p = c.get_position(&id);
            assert!(p.refunded && !p.cancelled);
        }
        assert_eq!(balances(&f), initial);
    }
}

#[test]
fn failed_usdc_refund_can_be_retried_once_after_repair() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let initial = balances(&f);
    let id = c.fund_offer(&f.lender, &terms());
    c.cancel(&id);
    let pending = c.get_position(&id);
    f.line(&f.lender, Line::Full);
    assert_eq!(c.try_refund(&id), Err(Ok(Error::TransferFailed)));
    assert_eq!(c.get_position(&id), pending);
    assert_eq!(f.balance(&f.usdc, &f.id), terms().principal);
    f.line(&f.lender, Line::Ready);
    c.refund(&id);
    assert!(c.try_refund(&id).is_err());
    assert_eq!(balances(&f), initial);
}

#[test]
fn offline_borrower_cannot_receive_usdc_so_deposit_remains_refundable() {
    for line in [Line::Missing, Line::Frozen, Line::Full] {
        let f = Fixture::new(Profile::Standard);
        let c = f.client();
        let id = c.post_request(&f.borrower, &terms());
        let posted = c.get_position(&id);
        let before = balances(&f);
        f.line(&f.borrower, line);
        assert_eq!(c.try_accept(&id, &f.lender), Err(Ok(Error::TransferFailed)));
        assert_eq!(c.get_position(&id), posted);
        assert_eq!(f.balance(&f.usdc, &f.lender), before[1][1]);
        assert_eq!(f.balance(&f.xlm, &f.id), terms().collateral);
        c.cancel(&id);
        c.refund(&id);
        assert_eq!(
            f.balance(&f.xlm, &f.borrower),
            before[0][0] + terms().collateral
        );
        assert_eq!(f.balance(&f.xlm, &f.id), 0);
    }
}

#[test]
fn failed_usdc_disbursement_rolls_back_the_takers_xlm_transfer() {
    let f = Fixture::new(Profile::Accelerated);
    let c = f.client();
    let id = c.fund_offer(&f.lender, &terms());
    let offer = c.get_position(&id);
    let before = balances(&f);
    f.line(&f.borrower, Line::Full);
    assert_eq!(
        c.try_accept(&id, &f.borrower),
        Err(Ok(Error::TransferFailed))
    );
    f.line(&f.borrower, Line::Ready);
    assert_eq!(balances(&f), before);
    assert_eq!(c.get_position(&id), offer);
    c.accept(&id, &f.borrower);
    assert_eq!(c.get_position(&id).revision, 2);
}

#[test]
fn id_or_deadline_overflow_cannot_allocate_an_id_or_move_the_deposit() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    f.time(u64::MAX - 10);
    let t = Terms {
        listing_seconds: 5,
        ..terms()
    };
    let id = c.fund_offer(&f.lender, &t);
    let listing = c.get_position(&id);
    let posted = balances(&f);
    assert_eq!(
        c.try_accept(&id, &f.borrower),
        Err(Ok(Error::InvalidWindow))
    );
    assert_eq!(c.get_position(&id), listing);
    assert_eq!(balances(&f), posted);

    f.env.as_contract(&f.id, || {
        f.env
            .storage()
            .instance()
            .set(&symbol_short!("last_id"), &u64::MAX);
    });
    assert_eq!(
        c.try_post_request(&f.borrower, &t),
        Err(Ok(Error::Unavailable))
    );
    assert_eq!(c.last_id(), u64::MAX);
    assert_eq!(c.get_position(&id), listing);
    assert_eq!(balances(&f), posted);
}

#[test]
fn a_taker_with_insufficient_funds_cannot_consume_a_listing() {
    let f = Fixture::new(Profile::Standard);
    let c = f.client();
    let request = c.post_request(
        &f.borrower,
        &Terms {
            principal: 2_000 * UNIT,
            ..terms()
        },
    );
    let offer = c.fund_offer(
        &f.lender,
        &Terms {
            collateral: 20_000 * UNIT,
            ..terms()
        },
    );
    let before = balances(&f);
    for (id, taker) in [(request, &f.lender), (offer, &f.borrower)] {
        let listing = c.get_position(&id);
        assert_eq!(c.try_accept(&id, taker), Err(Ok(Error::TransferFailed)));
        assert_eq!(c.get_position(&id), listing);
        assert_eq!(balances(&f), before);
    }
}
