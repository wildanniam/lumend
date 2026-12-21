mod common;

use common::{Fixture, UNIT, terms};
use lumend::{Error, LumendClient, PositionChanged, Profile, Terms};
use soroban_sdk::{
    Address, Event, IntoVal, Symbol, TryFromVal, Val,
    testutils::{Deployer, Events, Ledger, storage::Persistent},
    xdr::{Limits, ScVal, WriteXdr},
};
use std::fs;

fn wasm() -> Vec<u8> {
    fs::read(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../target/wasm32v1-none/release/lumend.wasm"
    ))
    .expect("run pnpm build:wasm first")
}

// Check exactly one business event on the last call, excluding SAC transfers.
// Save the actual event and a separate read result for the generated TS client.
fn record(c: &LumendClient, id: u64, action: &str, actor: &Address) -> serde_json::Value {
    let env = &c.env;
    let events = env.events().all().filter_by_contract(&c.address);
    assert_eq!(events.events().len(), 1);
    let event = &events.events()[0];
    let position = c.get_position(&id);
    assert!(env.events().all().events().is_empty());
    let value: Val = position.into_val(env);
    let read = ScVal::try_from_val(env, &value).unwrap();
    let expected = PositionChanged {
        position_id: id,
        action: Symbol::new(env, action),
        actor: actor.clone(),
        timestamp: env.ledger().timestamp(),
        position,
    };
    assert_eq!(event, &expected.to_xdr(env, &c.address));
    serde_json::json!({
        "contractId": c.address.to_string().to_string(),
        "event": event.to_xdr_base64(Limits::none()).unwrap(),
        "position": read.to_xdr_base64(Limits::none()).unwrap(),
    })
}

#[test]
#[ignore = "requires the optimized Wasm and output path supplied by pnpm check:abi"]
fn wasm_event_streams_match_position_reads() {
    let binary = wasm();
    let f = Fixture::with_contract(Profile::Standard, binary.as_slice());
    let env = &f.env;
    let a = f.client();
    let second = env.register(binary.as_slice(), (Profile::Accelerated, &f.xlm, &f.usdc));
    let b = LumendClient::new(env, &second);
    let mut rows = vec![];
    let half = 41 * UNIT / 10;
    let first = a.fund_offer(
        &f.lender,
        &Terms {
            term: 30,
            ..terms()
        },
    );
    rows.push(record(&a, first, "fund_offer", &f.lender));
    let other = b.post_request(&f.borrower, &terms());
    rows.push(record(&b, other, "post_request", &f.borrower));
    assert_eq!((first, other), (1, 1));
    a.accept(&first, &f.borrower);
    rows.push(record(&a, first, "accept", &f.borrower));
    b.accept(&other, &f.lender);
    rows.push(record(&b, other, "accept", &f.lender));
    let due = b.get_position(&other).due_at.unwrap();
    assert_eq!(due, env.ledger().timestamp() + 420);
    assert_eq!(
        a.get_position(&first).due_at,
        Some(env.ledger().timestamp() + 30 * 86400)
    );

    let before = b.get_position(&other);
    assert_eq!(a.preview_repay(&first, &half), 50 * UNIT);
    assert!(env.events().all().events().is_empty());
    for paid in [0, half] {
        assert_eq!(a.repay(&first, &half, &paid), 50 * UNIT);
        rows.push(record(&a, first, "repay", &f.borrower));
    }
    assert_eq!(a.withdraw_usdc(&first), half * 2);
    rows.push(record(&a, first, "withdraw_usdc", &f.lender));
    assert_eq!(b.get_position(&other), before);

    f.xlm_capacity(&f.borrower, false);
    assert_eq!(
        b.try_repay(&other, &half, &0),
        Err(Ok(Error::TransferFailed))
    );
    assert!(env.events().all().events().is_empty());
    f.xlm_capacity(&f.borrower, true);
    assert_eq!(b.get_position(&other), before);
    assert_eq!(b.repay(&other, &half, &0), 50 * UNIT);
    rows.push(record(&b, other, "repay", &f.borrower));
    f.time(due);
    assert_eq!(b.get_position(&other).claimed_xlm, 0);
    assert!(env.events().all().events().is_empty());
    assert_eq!(b.claim_remaining(&other), 50 * UNIT);
    rows.push(record(&b, other, "claim_remaining", &f.lender));
    assert_eq!(b.withdraw_usdc(&other), half);
    rows.push(record(&b, other, "withdraw_usdc", &f.lender));

    let cancelled = a.fund_offer(&f.lender, &terms());
    rows.push(record(&a, cancelled, "fund_offer", &f.lender));
    a.cancel(&cancelled);
    rows.push(record(&a, cancelled, "cancel", &f.lender));
    a.refund(&cancelled);
    rows.push(record(&a, cancelled, "refund", &f.lender));
    for id in [&f.id, &second] {
        for token in [&f.xlm, &f.usdc] {
            assert_eq!(f.balance(token, id), 0);
        }
    }
    let path = std::env::var("LUMEND_XDR_PATH").unwrap();
    fs::write(path, serde_json::to_vec(&rows).unwrap()).unwrap();
}

#[test]
#[ignore = "requires the optimized Wasm built by pnpm check:abi"]
fn wasm_lifetimes_cover_the_position_instance_and_code() {
    let binary = wasm();
    for (profile, duration) in [
        (Profile::Standard, 30 * 86_400),
        (Profile::Accelerated, 30 * 60),
    ] {
        let f = Fixture::with_contract(profile, binary.as_slice());
        let c = f.client();
        let id = c.post_request(
            &f.borrower,
            &Terms {
                term: 30,
                listing_seconds: 60,
                ..terms()
            },
        );
        c.accept(&id, &f.lender);
        let target = (duration + 14 * 86_400) / 5;
        assert_eq!(f.env.deployer().get_contract_code_ttl(&f.id), target);
        assert_eq!(f.env.deployer().get_contract_instance_ttl(&f.id), target);
        assert_eq!(
            f.env
                .as_contract(&f.id, || f.env.storage().persistent().get_ttl(&id)),
            target
        );
    }
}

#[test]
#[ignore = "requires the optimized Wasm built by pnpm check:abi"]
fn archived_entries_restore_existing_claim_credit_refund_and_id_sequence() {
    let binary = wasm();
    for claim_first in [true, false] {
        let f = Fixture::with_contract(Profile::Accelerated, binary.as_slice());
        let env = &f.env;
        let c = f.client();
        let refund = c.post_request(&f.borrower, &terms());
        c.cancel(&refund);
        let loan = c.fund_offer(&f.lender, &terms());
        c.accept(&loan, &f.borrower);
        let quarter = 205 * UNIT / 100;
        c.repay(&loan, &quarter, &0);
        assert_eq!(c.withdraw_usdc(&loan), quarter);
        c.repay(&loan, &quarter, &quarter);
        let before = [refund, loan].map(|id| c.get_position(&id));
        let config = c.get_config();

        // Advance beyond every live-until ledger, including the Wasm and both SACs.
        // The host restores persistent entries from its ledger on first access.
        let last = env
            .to_ledger_snapshot()
            .ledger_entries
            .iter()
            .filter_map(|(_, (_, live_until))| *live_until)
            .max()
            .unwrap();
        let elapsed = last + 1 - env.ledger().sequence();
        env.ledger().set_sequence_number(last + 1);
        f.time(env.ledger().timestamp() + u64::from(elapsed) * 5);
        assert_eq!(c.get_config(), config);
        assert_eq!(c.last_id(), loan);
        assert_eq!([refund, loan].map(|id| c.get_position(&id)), before);
        assert!(env.deployer().get_contract_code_ttl(&f.id) > 0);
        assert!(env.deployer().get_contract_instance_ttl(&f.id) > 0);
        for id in [refund, loan] {
            assert!(env.as_contract(&f.id, || env.storage().persistent().get_ttl(&id)) > 0);
        }

        assert_eq!(
            c.try_repay(&loan, &quarter, &(quarter * 2)),
            Err(Ok(Error::Expired))
        );
        c.refund(&refund);
        assert_eq!(c.try_refund(&refund), Err(Ok(Error::Unavailable)));
        if claim_first {
            assert_eq!(c.claim_remaining(&loan), 50 * UNIT);
        }
        assert_eq!(c.withdraw_usdc(&loan), quarter);
        if !claim_first {
            assert_eq!(c.claim_remaining(&loan), 50 * UNIT);
        }
        assert_eq!(c.try_claim_remaining(&loan), Err(Ok(Error::NothingDue)));
        assert_eq!(c.try_withdraw_usdc(&loan), Err(Ok(Error::NothingDue)));
        assert_eq!(f.balance(&f.xlm, &f.id), 0);
        assert_eq!(f.balance(&f.usdc, &f.id), 0);
        assert_eq!(c.post_request(&f.borrower, &terms()), loan + 1);
    }
}

#[test]
#[ignore = "requires the optimized Wasm built by pnpm check:abi"]
fn simulated_match_is_isolated_and_execution_requires_the_exact_debit() {
    use soroban_sdk::{
        Env,
        testutils::{EnvTestConfig, MockAuthInvoke},
        xdr::{SorobanAuthorizationEntry, SorobanCredentials},
    };

    let binary = wasm();
    let f = Fixture::with_contract(Profile::Standard, binary.as_slice());
    let c = f.client();
    let id = c.fund_offer(&f.lender, &terms());
    let listing = c.get_position(&id);

    // Simulate against a separate local ledger. Only its copy sees the proposed event.
    let mut sim = Env::from_snapshot(f.env.to_snapshot());
    sim.set_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    sim.mock_all_auths();
    let contract = Address::from_str(&sim, &f.id.to_string().to_string());
    let taker = Address::from_str(&sim, &f.borrower.to_string().to_string());
    let preview = LumendClient::new(&sim, &contract);
    preview.accept(&id, &taker);
    assert_eq!(
        sim.events()
            .all()
            .filter_by_contract(&contract)
            .events()
            .len(),
        1
    );
    assert!(f.env.events().all().events().is_empty());
    assert_eq!(c.get_position(&id), listing);

    // Enforce a classic source-account entry with the SAC transfer nested under accept.
    let accept = |amount: i128| {
        let debit = MockAuthInvoke {
            contract: &f.xlm,
            fn_name: "transfer",
            args: (&f.borrower, &f.id, amount).into_val(&f.env),
            sub_invokes: &[],
        };
        let root = MockAuthInvoke {
            contract: &f.id,
            fn_name: "accept",
            args: (id, &f.borrower).into_val(&f.env),
            sub_invokes: &[debit],
        };
        f.env
            .host()
            .set_source_account((&f.borrower).try_into().unwrap())
            .unwrap();
        f.env.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::SourceAccount,
            root_invocation: root.into(),
        }]);
        c.try_accept(&id, &f.borrower)
    };
    assert!(accept(listing.terms.collateral - 1).is_err());
    assert!(f.env.events().all().events().is_empty());
    assert_eq!(c.get_position(&id), listing);
    accept(listing.terms.collateral).unwrap().unwrap();
    assert_eq!(c.get_position(&id).revision, 2);
}
