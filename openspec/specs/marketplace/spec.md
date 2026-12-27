# Marketplace

## Purpose

Define how borrowers and lenders escrow assets, agree to fixed terms and open a loan on Stellar Testnet.

## Requirements

### Requirement: MKT-01 Binding terms and identity

The contract SHALL bind the authenticated maker, side, fixed asset pair, USDC principal P, fixed USDC interest F for the entire term, XLM collateral C, term and listing expiry to an immutable listing. Each deployment SHALL start last_id at zero, allocate the next consecutive ID only on successful posting across both sides and never reuse an allocated ID. The maker SHALL choose P > 0, C > 0 and F ≥ 0 without a protocol collateral ratio. Amounts SHALL be integers in 10⁻⁷ units of their respective assets. The contract SHALL check addition and require C and D = P + F each to fit a positive signed 64-bit integer before taking a deposit.

The term SHALL be any whole number from 1 to 3,650 in the deployment's fixed unit (MKT-05). The cap only guards against typing mistakes. The contract SHALL bind a positive listingSeconds independent of the term and set expiresAt to the successful posting ledger timestamp postedAt plus listingSeconds using checked arithmetic. The UI SHALL default to 24 hours and allow the maker to change the window before posting.

#### Scenario: Separate listing expiry from loan duration

- **GIVEN** Sari selects 80 USDC principal, 2 USDC interest, 1,000 XLM and a 30-day Standard loan
- **WHEN** she posts a request using the default 24-hour window
- **THEN** expiresAt is postedAt plus 86,400 seconds regardless of how long wallet approval took. The 30-day loan clock starts only on successful disbursement.

#### Scenario: Failed posting leaves no gap

- **GIVEN** a deployment has issued request ID 1
- **WHEN** a deposit fails before a subsequent offer is successfully posted
- **THEN** the failed submission leaves last_id at 1. The offer receives ID 2 and both records can be recovered by ID.

#### Scenario: Term choices on both sides

- **GIVEN** a borrower or lender selects their principal, collateral and fixed term interest
- **WHEN** they post an otherwise valid listing
- **THEN** Standard accepts any term from 1 day and Accelerated any term from 1 minute, up to 3,650 units. A term of 0 or 3,651 fails before any deposit is retained. Both profiles use the same 24-hour default listing window.

#### Scenario: Reject invalid terms

- **GIVEN** a caller supplies an unauthorized creator, a different token, a nonpositive listing window, overflow or an invalid amount
- **WHEN** the action is submitted
- **THEN** authorization or validation fails with no new record or asset transfer.

#### Scenario: Asset limits

- **GIVEN** P is 9,223,372,036,854,775,807 USDC base units and F is one USDC base unit
- **WHEN** either maker attempts to post the terms
- **THEN** the contract rejects the listing because D exceeds the signed 64-bit limit. C above the same limit also fails, even if P and F are small.

### Requirement: MKT-02 Escrow at posting

Posting SHALL require maker authorization for the listing terms and atomically escrow exactly C XLM from the borrower for a request or P USDC from the lender for an offer. Posting authorizes any other eligible account to start the loan on those exact terms before cancellation or expiry, without another signature from the creator.

#### Scenario: Borrower posts first

- **GIVEN** Sari wants 80 USDC against 1,000 XLM
- **WHEN** she authorizes the request and deposits 1,000 XLM
- **THEN** the contract holds her collateral and lists the request. No debt exists yet.

#### Scenario: Lender posts first

- **GIVEN** Budi has 80 USDC available
- **WHEN** he posts a public offer for 80 USDC
- **THEN** the contract holds his 80 USDC and lists the offer. No debt exists yet.

#### Scenario: Insufficient deposit

- **GIVEN** the creator cannot deposit the full required asset
- **WHEN** posting fails
- **THEN** no listing is created and no partial deposit is retained.

### Requirement: MKT-03 Cancellation and refund

Only the authenticated maker SHALL be able to cancel an open listing. Cancellation or reaching expiresAt on an unmatched listing SHALL prevent matching and enable a separate refund of the entire deposit to the maker. Only the maker SHALL authorize the refund, which SHALL succeed at most once.

#### Scenario: Cancel a request

- **GIVEN** Sari has an open request
- **WHEN** Sari cancels it before funding
- **THEN** only Sari can recover the deposited XLM. A later funding attempt fails.

#### Scenario: Cancel an offer

- **GIVEN** Budi has an open offer
- **WHEN** another account tries to cancel it and Budi subsequently cancels it before acceptance
- **THEN** only Budi's cancellation succeeds and only he can recover the deposited USDC.

#### Scenario: Expiry without intervention

- **GIVEN** an unmatched request or offer reaches its listing expiry
- **WHEN** the execution ledger timestamp equals or exceeds expiresAt
- **THEN** the maker can withdraw the original deposit without a prior cancellation or action by another account.

#### Scenario: Refund recovery

- **GIVEN** Budi is entitled to a refund but cannot receive USDC
- **WHEN** his first withdrawal fails and he then restores the receiving trustline
- **THEN** the full refund remains available until one successful withdrawal. A repeat is rejected.

### Requirement: MKT-04 Atomic matching and disbursement

The contract SHALL require a distinct authenticated counterparty to accept the exact listing by ID while open and before expiresAt. A successful match SHALL atomically pay P USDC to the borrower, secure C XLM for the loan, consume the listing and its refund rights and preserve its ID as the loan ID. The contract SHALL set acceptedAt to the successful disbursement ledger timestamp in whole Unix seconds and compute dueAt = acceptedAt + term × secondsPerUnit with checked arithmetic. All transfers SHALL use the recorded terms and parties.

#### Scenario: Lender funds an offline borrower's request

- **GIVEN** Sari escrowed C XLM and went offline
- **WHEN** Budi funds her open request with P USDC
- **THEN** Sari receives P and the loan starts immediately against the existing C. The funding authorization requires Budi alone and the original request cannot be refunded.

#### Scenario: Borrower takes a public offer

- **GIVEN** Budi escrowed P USDC and went offline
- **WHEN** Sari accepts his open offer by depositing C XLM
- **THEN** Sari receives the escrowed P and the loan starts without another debit or signature from Budi.

#### Scenario: Invalid match or competing actions

- **GIVEN** a listing is subject to competing matches or cancellation
- **WHEN** the ledger executes the actions
- **THEN** at most one succeeds. Self-matches, changed terms, repeat matches and matches at or after listing expiry always fail without moving assets.

#### Scenario: Transfer cannot complete

- **GIVEN** the counterparty cannot provide the required asset or the borrower cannot receive USDC
- **WHEN** a match fails
- **THEN** no loan starts, the counterparty loses no principal or collateral and the original listing and deposit remain unchanged. Network fees are separate.

#### Scenario: Borrower loses receiving capacity while offline

- **GIVEN** Sari posted a request and her USDC trustline was then removed, frozen or filled
- **WHEN** Budi attempts to fund it without Sari online
- **THEN** disbursement fails atomically. Budi keeps P, no loan clock starts and Sari's original XLM remains refundable after cancellation or expiry.

### Requirement: MKT-05 Immutable deployment profiles

The two Testnet deployments SHALL use the same Wasm under distinct contract IDs. The constructor SHALL fix the profile, secondsPerUnit and network-specific native XLM and Circle USDC asset contract IDs. Standard SHALL use 86,400 seconds per unit. Accelerated SHALL use 60 seconds per unit and SHALL reject initialization outside Stellar Testnet. Only the loan duration SHALL scale. The contract SHALL expose its version, profile, unit and asset IDs for verification and SHALL provide no clock override, configuration setter, upgrade path or administrator withdrawal.

#### Scenario: Same terms in distinct deployments

- **GIVEN** both profiles have a listing with local ID 1, term 7 and identical amounts
- **WHEN** both disburse at the same ledger timestamp in a controlled test
- **THEN** Standard adds 604,800 seconds to acceptedAt and Accelerated adds 420. Interest stays fixed. Paying one loan leaves the other unchanged.

#### Scenario: Reject misconfiguration and later overrides

- **GIVEN** the constructor receives an unknown profile, a mismatched asset pair or Accelerated on a non-Testnet network
- **WHEN** the deployment is attempted
- **THEN** initialization fails. A correctly initialized deployment cannot be reinitialized, switched to another profile or made to shorten an existing loan.
