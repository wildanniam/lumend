# Loan settlement

## Purpose

Specify how repayments release collateral and how lenders withdraw payments or claim remaining collateral after maturity.

## Requirements

### Requirement: SET-01 Price-independent term

Only the authenticated borrower SHALL be able to repay an active loan, and only while the execution ledger timestamp is strictly less than dueAt. Both profiles SHALL use the disbursement deadline from MKT-04. Early repayment SHALL retain the full fixed interest F. Price changes SHALL NOT authorize a collateral transfer, alter the due date or change total due D = P + F.

#### Scenario: Price decline

- **GIVEN** a 30-day loan has 1,000 XLM locked and external prices fall 30% in 28 days
- **WHEN** the lender tries to claim early
- **THEN** the claim fails, the due date and balances are unchanged and the borrower can still repay.

#### Scenario: Boundary at expiry

- **GIVEN** the borrower signed before dueAt
- **WHEN** the payment executes at or after dueAt
- **THEN** the payment fails without changing balances. An otherwise valid payment executing at dueAt minus one second succeeds.

#### Scenario: Device time and unauthorized payment

- **GIVEN** Sari's Accelerated loan has 8.20 USDC due and Budi's device clock shows the 7-minute deadline has passed
- **WHEN** the ledger is still before dueAt
- **THEN** Budi cannot claim or repay for Sari. Sari can settle for 8.20 USDC, including the original 0.20 interest.

### Requirement: SET-02 Cumulative redemption

Preview and repayment SHALL share one exact calculation in seven-decimal base units. The contract SHALL check 0 < payment ≤ D − paid before multiplying, use checked signed 128-bit intermediates and release floor(C × (paid + payment) / D) minus previously released XLM. It SHALL reject zero output. Execution SHALL require the borrower's authorized position ID, payment and expectedPaid matching the current paid value. Receipt of USDC, credit to the lender, accounting updates and XLM release to the recorded borrower SHALL be atomic.

#### Scenario: Half and full

- **GIVEN** C is 1,000 XLM, D is 82 USDC and paid is zero
- **WHEN** Sari repays 41 then 41 before expiry
- **THEN** the first transaction unlocks 500 XLM and makes 41 USDC withdrawable. The second releases the remaining 500 XLM and marks the debt repaid with no collateral remaining.

#### Scenario: Rounding across payments

- **GIVEN** C is 1 XLM and D is 3 USDC
- **WHEN** Sari pays three times 1 USDC
- **THEN** the releases are 0.3333333, 0.3333333 and 0.3333334 XLM. All units are accounted for.

#### Scenario: Largest supported calculation

- **GIVEN** C and D each equal 2⁶³ − 1 base units and paid is zero
- **WHEN** the borrower previews payment of D
- **THEN** the calculation returns exactly C without overflow and leaves the position unchanged.

#### Scenario: Two tabs

- **GIVEN** two signed payments both expect paid to be zero
- **WHEN** the first payment is recorded
- **THEN** the stale payment is rejected even if it would otherwise fit. A new preview is required.

#### Scenario: Reject invalid payment

- **GIVEN** payment is negative, zero, greater than outstanding, unrepresentable or too small to release one unit
- **WHEN** preview or repayment is requested
- **THEN** both paths reject the amount without changing state.

#### Scenario: Atomic release

- **GIVEN** USDC receipt or XLM release would fail
- **WHEN** repayment executes
- **THEN** the transaction leaves both token transfers, claimable balances and loan state unchanged except for network fees.

### Requirement: SET-03 Separate lender balances

Only the authenticated lender SHALL be able to withdraw the full positive USDC balance of paid less prior withdrawals, independent of loan closure and collateral claims. Repayment SHALL credit the contract even if the lender cannot currently receive USDC. A failed withdrawal SHALL preserve the credit. The transfer destination SHALL be the recorded lender.

#### Scenario: Receiver temporarily unavailable

- **GIVEN** Sari owes 82 USDC against 1,000 XLM and Budi cannot currently receive USDC
- **WHEN** Sari pays 41 USDC successfully and Budi's withdrawal fails
- **THEN** 500 XLM returns to Sari, 41 USDC remains withdrawable by Budi, and after restoring the trustline he may withdraw 41 USDC once.

#### Scenario: No double withdrawal

- **GIVEN** Budi has already withdrawn 41 and Sari later repays the last 41
- **WHEN** Budi withdraws again then repeats the call
- **THEN** only the newly accrued 41 is paid and the repeated withdrawal fails. A different account may never withdraw.

### Requirement: SET-04 Expiry and conservation

At or after dueAt only the authenticated lender SHALL be entitled to claim the remaining XLM on an unpaid loan once. Time alone SHALL move no funds. A successful claim SHALL transfer the entire unreleased balance to the recorded lender. A failed transfer SHALL leave the claim intact. Each disbursed position SHALL conserve its own balances independently, with locked + released + claimed = C and available + withdrawn = paid.

#### Scenario: Partial default

- **GIVEN** Sari paid 41 of 82 and received 500 of 1,000 XLM
- **WHEN** Budi claims at dueAt then withdraws the outstanding credit, or performs these two operations in reverse
- **THEN** Budi receives exactly 500 XLM and 41 USDC in either order. Sari keeps the 500 already returned.

#### Scenario: Full default and full payment

- **GIVEN** one loan has no repayments and another is fully repaid
- **WHEN** their deadlines pass
- **THEN** only the first permits the lender to claim all its collateral. Repeated or third-party claims fail. The paid loan retains any outstanding USDC credit.

#### Scenario: Delayed claim and recovery

- **GIVEN** an Accelerated loan expires after payment of 4.10 of 8.20 USDC and release of 50 of 100 XLM
- **WHEN** no one transacts at dueAt and Budi's first later claim fails to deliver XLM
- **THEN** 50 XLM remains claimable and the 4.10 USDC credit is unchanged. A successful retry pays exactly 50 XLM once.

#### Scenario: Interleaved loans

- **GIVEN** positions A and B share token contracts
- **WHEN** a successful or failed operation touches A
- **THEN** B's balances and rights stay unchanged. For every active or settled loan, locked plus returned plus claimed equals C and withdrawable plus withdrawn equals paid.

### Requirement: SET-05 Durable positions and recovery

The contract SHALL keep configuration and the last allocated ID in instance storage and each listing or loan with its remaining rights in persistent storage. On mutation it SHALL extend the affected record, instance and code lifetimes as needed toward the relevant expiry or due date plus a 14-day buffer, subject to network limits. Storage lifetimes SHALL use ledger counts independent of the loan profile. Archival SHALL NOT expire a refund, credit or claim, change a deadline or permit ID reuse.

#### Scenario: Long loan on Testnet

- **GIVEN** a Standard 30-day loan starts with a shorter initial storage lifetime
- **WHEN** the match commits
- **THEN** the contract targets coverage through dueAt plus the buffer, capped at the network maximum. The same 14-day buffer applies to a 30-minute Accelerated loan.

#### Scenario: Storage restoration

- **GIVEN** a listing with a pending refund or a loan with an unclaimed balance is archived
- **WHEN** the record is restored and read
- **THEN** the original identifiers, amounts, previous withdrawals and deadlines survive. Missing data cannot be treated as a free ID, zero debt or a new claim.

#### Scenario: Restoration after maturity

- **GIVEN** a partially repaid position is restored after dueAt
- **WHEN** the borrower attempts another repayment
- **THEN** the payment fails. The lender can still claim the remaining XLM and withdraw the previously paid but unwithdrawn USDC in either order.
