#![no_std]

use soroban_sdk::{Address, Symbol, contracterror, contractevent, contracttype};

#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Profile {
    Standard,
    Accelerated,
}

impl Profile {
    pub fn duration_seconds(self, term: u32) -> Result<u64, Error> {
        if !matches!(term, 7 | 14 | 30) {
            return Err(Error::InvalidTerm);
        }
        let seconds_per_unit = match self {
            Self::Standard => 86_400,
            Self::Accelerated => 60,
        };
        Ok(u64::from(term) * seconds_per_unit)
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
}
