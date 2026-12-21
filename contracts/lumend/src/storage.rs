use crate::{Error, Position, PositionChanged};
use soroban_sdk::{Address, Env, Symbol};

// Testnet targets five seconds per ledger. This is a storage estimate only.
// Authorization windows always use the actual close timestamp.
const LEDGER_SECONDS: u64 = 5;
const BUFFER: u64 = 14 * 86_400;

pub(super) fn commit(
    env: &Env,
    id: u64,
    mut position: Position,
    action: &str,
    actor: Address,
) -> Result<(), Error> {
    position.revision = position.revision.checked_add(1).ok_or(Error::Unavailable)?;
    let timestamp = env.ledger().timestamp();
    let deadline = position.due_at.unwrap_or(position.expires_at);
    let target = deadline
        .saturating_sub(timestamp)
        .saturating_add(BUFFER)
        .div_ceil(LEDGER_SECONDS)
        .min(u64::from(env.storage().max_ttl())) as u32;
    let records = env.storage().persistent();
    records.set(&id, &position);
    records.extend_ttl(&id, target, target);
    env.storage().instance().extend_ttl(target, target);
    PositionChanged {
        action: Symbol::new(env, action),
        position_id: id,
        actor,
        timestamp,
        position,
    }
    .publish(env);
    Ok(())
}
