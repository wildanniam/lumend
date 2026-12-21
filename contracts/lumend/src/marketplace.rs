use super::*;
use crate::storage::commit;

#[contractimpl]
impl Lumend {
    pub fn post_request(env: Env, maker: Address, terms: Terms) -> Result<u64, Error> {
        post(&env, Kind::Request, maker, terms)
    }

    pub fn fund_offer(env: Env, maker: Address, terms: Terms) -> Result<u64, Error> {
        post(&env, Kind::Offer, maker, terms)
    }

    pub fn accept(env: Env, id: u64, taker: Address) -> Result<(), Error> {
        let mut position = Self::get_position(&env, id)?;
        let now = env.ledger().timestamp();
        position.ensure_open(now)?;
        if taker == position.maker {
            return Err(Error::Unauthorized);
        }
        taker.require_auth();
        let config = Self::get_config(&env)?;
        let duration = config.profile.duration_seconds(position.terms.term)?;
        let due_at = now.checked_add(duration).ok_or(Error::InvalidWindow)?;
        let escrow = env.current_contract_address();
        let (borrower, lender) = match position.kind {
            Kind::Request => {
                // The maker has already locked XLM. The taker pays the maker directly.
                transfer(
                    &env,
                    &config.usdc,
                    &taker,
                    &position.maker,
                    position.terms.principal,
                )?;
                (position.maker.clone(), taker.clone())
            }
            Kind::Offer => {
                transfer(
                    &env,
                    &config.xlm,
                    &taker,
                    &escrow,
                    position.terms.collateral,
                )?;
                transfer(
                    &env,
                    &config.usdc,
                    &escrow,
                    &taker,
                    position.terms.principal,
                )?;
                (taker.clone(), position.maker.clone())
            }
        };
        position.borrower = Some(borrower);
        position.lender = Some(lender);
        position.accepted_at = Some(now);
        position.due_at = Some(due_at);
        commit(&env, id, position, "accept", taker)
    }

    pub fn cancel(env: Env, id: u64) -> Result<(), Error> {
        let mut position = Self::get_position(&env, id)?;
        position.ensure_open(env.ledger().timestamp())?;
        let maker = position.maker.clone();
        maker.require_auth();
        position.cancelled = true;
        commit(&env, id, position, "cancel", maker)
    }

    pub fn refund(env: Env, id: u64) -> Result<(), Error> {
        let mut position = Self::get_position(&env, id)?;
        if position.accepted_at.is_some() || position.refunded {
            return Err(Error::Unavailable);
        }
        if !position.cancelled && env.ledger().timestamp() < position.expires_at {
            return Err(Error::TooEarly);
        }
        let maker = position.maker.clone();
        maker.require_auth();
        let config = Self::get_config(&env)?;
        let (asset, amount) = position.deposit(&config);
        transfer(&env, asset, &env.current_contract_address(), &maker, amount)?;
        position.refunded = true;
        commit(&env, id, position, "refund", maker)
    }
}

impl Position {
    fn ensure_open(&self, now: u64) -> Result<(), Error> {
        if self.accepted_at.is_some() || self.cancelled || self.refunded {
            Err(Error::Unavailable)
        } else if now >= self.expires_at {
            Err(Error::Expired)
        } else {
            Ok(())
        }
    }

    fn deposit<'a>(&self, config: &'a Config) -> (&'a Address, i128) {
        match self.kind {
            Kind::Request => (&config.xlm, self.terms.collateral),
            Kind::Offer => (&config.usdc, self.terms.principal),
        }
    }
}

fn post(env: &Env, kind: Kind, maker: Address, terms: Terms) -> Result<u64, Error> {
    maker.require_auth();
    let config = Lumend::get_config(env)?;
    terms.total_due()?;
    config.profile.duration_seconds(terms.term)?;
    let posted_at = env.ledger().timestamp();
    let expires_at = posted_at
        .checked_add(terms.listing_seconds)
        .filter(|end| *end > posted_at)
        .ok_or(Error::InvalidWindow)?;
    let id = Lumend::last_id(env)?
        .checked_add(1)
        .ok_or(Error::Unavailable)?;
    let position = Position {
        revision: 0,
        kind,
        maker: maker.clone(),
        terms,
        posted_at,
        expires_at,
        cancelled: false,
        refunded: false,
        borrower: None,
        lender: None,
        accepted_at: None,
        due_at: None,
        paid: 0,
        released: 0,
        withdrawn: 0,
        claimed_xlm: 0,
    };
    let (asset, amount) = position.deposit(&config);
    transfer(env, asset, &maker, &env.current_contract_address(), amount)?;
    env.storage().instance().set(&symbol_short!("last_id"), &id);
    let action = match kind {
        Kind::Request => "post_request",
        Kind::Offer => "fund_offer",
    };
    commit(env, id, position, action, maker)?;
    Ok(id)
}
