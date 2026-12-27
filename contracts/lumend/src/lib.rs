#![no_std]

mod marketplace;
mod settlement;
mod storage;

use soroban_sdk::{
    Address, Bytes, Env, Symbol, contract, contracterror, contractevent, contractimpl,
    contracttype, symbol_short, token,
};

pub use settlement::release_amount;

#[contract]
pub struct Lumend;

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Config {
    pub version: u32,
    pub profile: Profile,
    pub seconds_per_unit: u32,
    pub xlm: Address,
    pub usdc: Address,
}

#[contractimpl]
impl Lumend {
    pub fn __constructor(
        env: Env,
        profile: Profile,
        xlm: Address,
        usdc: Address,
    ) -> Result<(), Error> {
        // The only supported deployment is Stellar Testnet, for both profiles.
        let passphrase = Bytes::from_slice(&env, b"Test SDF Network ; September 2015");
        if env.ledger().network_id() != env.crypto().sha256(&passphrase).to_bytes()
            || xlm
                != Address::from_str(
                    &env,
                    "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
                )
            || usdc
                != Address::from_str(
                    &env,
                    "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
                )
            || env.storage().instance().has(&symbol_short!("config"))
        {
            return Err(Error::InvalidConfig);
        }
        let config = Config {
            version: 1,
            profile,
            seconds_per_unit: profile.seconds_per_unit(),
            xlm,
            usdc,
        };
        env.storage()
            .instance()
            .set(&symbol_short!("config"), &config);
        env.storage()
            .instance()
            .set(&symbol_short!("last_id"), &0_u64);
        Ok(())
    }

    pub fn get_config(env: &Env) -> Result<Config, Error> {
        env.storage()
            .instance()
            .get(&symbol_short!("config"))
            .ok_or(Error::Unavailable)
    }

    pub fn last_id(env: &Env) -> Result<u64, Error> {
        env.storage()
            .instance()
            .get(&symbol_short!("last_id"))
            .ok_or(Error::Unavailable)
    }

    pub fn get_position(env: &Env, id: u64) -> Result<Position, Error> {
        env.storage()
            .persistent()
            .get(&id)
            .ok_or(Error::Unavailable)
    }
}

// SAC errors have their own numbering. Do not decode them as Lumend errors.
fn transfer(
    env: &Env,
    asset: &Address,
    from: &Address,
    to: &Address,
    amount: i128,
) -> Result<(), Error> {
    match token::TokenClient::new(env, asset).try_transfer(from, to, &amount) {
        Ok(Ok(())) => Ok(()),
        _ => Err(Error::TransferFailed),
    }
}

/// Longest term in the profile's own unit. Ten years of days, only to stop typing mistakes.
pub const MAX_TERM: u32 = 3_650;

#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Profile {
    Standard,
    Accelerated,
}

impl Profile {
    fn seconds_per_unit(self) -> u32 {
        match self {
            Self::Standard => 86_400,
            Self::Accelerated => 60,
        }
    }

    pub fn duration_seconds(self, term: u32) -> Result<u64, Error> {
        if !(1..=MAX_TERM).contains(&term) {
            return Err(Error::InvalidTerm);
        }
        Ok(u64::from(term) * u64::from(self.seconds_per_unit()))
    }
}

#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Request,
    Offer,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Role {
    Maker,
    Taker,
    Borrower,
    Lender,
}

/// Role required for each mutation. Authorization is per position.
pub const ACTION_ROLES: [(&str, Role); 8] = [
    ("post_request", Role::Maker),
    ("fund_offer", Role::Maker),
    ("cancel", Role::Maker),
    ("refund", Role::Maker),
    ("accept", Role::Taker),
    ("repay", Role::Borrower),
    ("withdraw_usdc", Role::Lender),
    ("claim_remaining", Role::Lender),
];

/// Amounts are integers in 10^-7 units. Interest is fixed for the entire term.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Terms {
    pub principal: i128,
    pub interest: i128,
    pub collateral: i128,
    pub term: u32,
    pub listing_seconds: u64,
}

impl Terms {
    /// Bound transfers to the amounts representable by classic Stellar accounts.
    pub fn total_due(&self) -> Result<i128, Error> {
        let max = i128::from(i64::MAX);
        if self.principal <= 0 || self.interest < 0 || !(1..=max).contains(&self.collateral) {
            return Err(Error::InvalidAmount);
        }
        self.principal
            .checked_add(self.interest)
            .filter(|&due| due <= max)
            .ok_or(Error::InvalidAmount)
    }
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Position {
    pub revision: u64,
    pub kind: Kind,
    pub maker: Address,
    pub terms: Terms,
    pub posted_at: u64,
    pub expires_at: u64,
    pub cancelled: bool,
    pub refunded: bool,
    pub borrower: Option<Address>,
    pub lender: Option<Address>,
    pub accepted_at: Option<u64>,
    pub due_at: Option<u64>,
    pub paid: i128,
    pub released: i128,
    pub withdrawn: i128,
    pub claimed_xlm: i128,
}

#[contractevent(topics = ["v1"])]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PositionChanged {
    #[topic]
    pub action: Symbol,
    #[topic]
    pub position_id: u64,
    pub actor: Address,
    pub timestamp: u64,
    pub position: Position,
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    Unauthorized = 1,
    Unavailable = 2,
    Expired = 3,
    TooEarly = 4,
    StalePreview = 5,
    InvalidAmount = 6,
    NothingDue = 7,
    InvalidTerm = 8,
    InvalidWindow = 9,
    InvalidConfig = 10,
    TransferFailed = 11,
}
