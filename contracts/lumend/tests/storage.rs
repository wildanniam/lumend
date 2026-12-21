mod common;

use common::{Fixture, terms};
use lumend::{Error, Profile, Terms};
use soroban_sdk::{
    symbol_short,
    testutils::{
        Ledger,
        storage::{Instance, Persistent},
    },
};

#[test]
fn storage_extension_is_capped_and_missing_state_cannot_reset_ids() {
    let f = Fixture::new(Profile::Standard);
    let env = &f.env;
    let c = f.client();
    env.ledger().with_mut(|info| info.max_entry_ttl = 130_000);
    let id = c.fund_offer(
        &f.lender,
        &Terms {
            listing_seconds: u64::MAX - env.ledger().timestamp(),
            ..terms()
        },
    );
    let before = c.get_position(&id);
    assert_eq!(before.expires_at, u64::MAX);
    env.as_contract(&f.id, || {
        assert_eq!(env.storage().persistent().get_ttl(&id), 129_999);
        assert_eq!(env.storage().instance().get_ttl(), 129_999);
    });
    assert_eq!(c.try_get_position(&(id + 1)), Err(Ok(Error::Unavailable)));
    // Controlled corruption: an absent allocator must not default to zero.
    env.as_contract(&f.id, || {
        env.storage().instance().remove(&symbol_short!("last_id"))
    });
    assert_eq!(c.try_last_id(), Err(Ok(Error::Unavailable)));
    assert_eq!(
        c.try_post_request(&f.borrower, &terms()),
        Err(Ok(Error::Unavailable))
    );
    assert_eq!(c.get_position(&id), before);
}
