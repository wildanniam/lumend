use super::*;
use crate::storage::commit;

#[contractimpl]
impl Lumend {
    pub fn preview_repay(env: &Env, id: u64, payment: i128) -> Result<i128, Error> {
        let position = Self::get_position(env, id)?;
        position.preview(env.ledger().timestamp(), payment)
    }

    pub fn repay(env: Env, id: u64, payment: i128, expected_paid: i128) -> Result<i128, Error> {
        let mut position = Self::get_position(&env, id)?;
        let borrower = position.borrower.clone().ok_or(Error::Unavailable)?;
        borrower.require_auth();
        if expected_paid != position.paid {
            return Err(Error::StalePreview);
        }
        let amount = position.preview(env.ledger().timestamp(), payment)?;
        let config = Self::get_config(&env)?;
        let escrow = env.current_contract_address();
        transfer(&env, &config.usdc, &borrower, &escrow, payment)?;
        transfer(&env, &config.xlm, &escrow, &borrower, amount)?;
        position.paid += payment;
        position.released += amount;
        commit(&env, id, position, "repay", borrower)?;
        Ok(amount)
    }

    pub fn withdraw_usdc(env: Env, id: u64) -> Result<i128, Error> {
        let mut position = Self::get_position(&env, id)?;
        let lender = position.lender.clone().ok_or(Error::Unavailable)?;
        lender.require_auth();
        let amount = position.paid - position.withdrawn;
        if amount <= 0 {
            return Err(Error::NothingDue);
        }
        transfer(
            &env,
            &Self::get_config(&env)?.usdc,
            &env.current_contract_address(),
            &lender,
            amount,
        )?;
        position.withdrawn = position.paid;
        commit(&env, id, position, "withdraw_usdc", lender)?;
        Ok(amount)
    }

    pub fn claim_remaining(env: Env, id: u64) -> Result<i128, Error> {
        let mut position = Self::get_position(&env, id)?;
        let lender = position.lender.clone().ok_or(Error::Unavailable)?;
        lender.require_auth();
        if env.ledger().timestamp() < position.due_at.ok_or(Error::Unavailable)? {
            return Err(Error::TooEarly);
        }
        let amount = position.terms.collateral - position.released - position.claimed_xlm;
        if amount <= 0 {
            return Err(Error::NothingDue);
        }
        transfer(
            &env,
            &Self::get_config(&env)?.xlm,
            &env.current_contract_address(),
            &lender,
            amount,
        )?;
        position.claimed_xlm = amount;
        commit(&env, id, position, "claim_remaining", lender)?;
        Ok(amount)
    }
}

impl Position {
    fn preview(&self, now: u64, payment: i128) -> Result<i128, Error> {
        if now >= self.due_at.ok_or(Error::Unavailable)? {
            return Err(Error::Expired);
        }
        release_amount(&self.terms, self.paid, self.released, payment)
    }
}

/// Round the cumulative entitlement once. The final payment releases every remaining unit.
pub fn release_amount(
    terms: &Terms,
    paid: i128,
    released: i128,
    payment: i128,
) -> Result<i128, Error> {
    let due = terms.total_due()?;
    if paid == due {
        return Err(Error::NothingDue);
    }
    if paid < 0 || released < 0 || payment <= 0 || payment > due - paid {
        return Err(Error::InvalidAmount);
    }
    let target = terms
        .collateral
        .checked_mul(paid + payment)
        .ok_or(Error::InvalidAmount)?
        / due;
    if target <= released {
        return Err(Error::InvalidAmount);
    }
    Ok(target - released)
}
