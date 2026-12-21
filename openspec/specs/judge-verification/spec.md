# Judge verification

## Purpose

Make both Testnet loan journeys reproducible without requiring reviewers to sign transactions.

## Requirements

### Requirement: DEMO-01 Reproducible two-wallet proof

The submission SHALL document a clean setup, Stellar Testnet asset identities, two independent wallets with USDC trustlines, spendable funds, XLM reserves and fees, and all mocked or incomplete paths. It SHALL provide confirmed Testnet receipts for both loans, including the contract and position IDs, transaction hashes, ledger times, participants and balance changes with network fees accounted for separately.

#### Scenario: Two deployments of the same program

- **GIVEN** the submission identifies the source revision and two Testnet contract IDs
- **WHEN** a reviewer inspects their deployed code and configuration
- **THEN** the IDs differ, the Wasm hashes match, and the profiles show Standard terms in days and Accelerated terms in minutes. The shortened proof is labelled as such wherever shown.

#### Scenario: Loan A on Standard from a funded offer to early repayment

- **GIVEN** the lender posts an 8 USDC offer against 100 XLM for 30 days with 0.20 USDC fixed interest
- **WHEN** the borrower takes the offer, receives 8 USDC, pays 4.10 USDC twice before maturity and the lender withdraws the proceeds
- **THEN** the reviewer can trace the same position from funding through both 50 XLM releases, full repayment and the lender's receipt of 8.20 USDC. No collateral or payment remains to claim.

#### Scenario: Loan B on Accelerated from a borrower request to maturity

- **GIVEN** the borrower posts 100 XLM for 8 USDC plus 0.20 USDC fixed interest over 7 minutes and disconnects
- **WHEN** the lender funds the request, the borrower returns and pays 4.10 USDC before maturity, then the lender claims the remaining collateral at or after maturity and withdraws USDC
- **THEN** the funding authorizations show no second borrower signature. The deadline is 420 seconds after disbursement. The borrower recovered 50 XLM and the lender received the other 50 XLM plus 4.10 USDC. A rejected duplicate claim or clearly labelled simulation demonstrates the single-claim rule.

#### Scenario: No wallet available

- **GIVEN** a judge cannot fund an account or the market is empty
- **WHEN** they inspect an example and the supplied transaction references
- **THEN** the example can be changed, actual historical receipts link to the test network and neither is presented as a newly executed loan.

### Requirement: DEMO-02 Claims match evidence

The team SHALL identify each claim as a verified transaction, simulation, local test, historical price observation or unvalidated assumption.

#### Scenario: Shortened demonstration

- **GIVEN** the presentation starts with an existing position or skips waiting time
- **WHEN** the reviewer inspects the maturity proof
- **THEN** the actual profile, funding time, deadline and claim time remain visible. An Accelerated result or local clock test cannot be advertised as a completed multi-day Testnet run.

#### Scenario: Evidence review

- **GIVEN** a demo includes an XLM price drop
- **WHEN** the viewer inspects the loan
- **THEN** the presentation distinguishes illustrative or historical prices from the contract's timing rules. No fabricated liquidation at a competing protocol is shown.

#### Scenario: Market fit check

- **GIVEN** a potential borrower and lender are shown the same offer or no interview is available
- **WHEN** submission claims are prepared
- **THEN** record acceptance, objections or lack of testing honestly. A self-funded testnet interaction is not customer adoption.
