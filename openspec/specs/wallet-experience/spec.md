# Wallet experience

## Purpose

Keep both sides of a loan accessible from one wallet and make decisions, signatures and confirmed balances clear.

## Requirements

### Requirement: UX-01 Entry and no-liquidity state

The app SHALL present Lumend and the exact tagline “Liquidation-free lending on Stellar”, the current network and profile, Borrow USDC and Lend USDC. Reading and previewing terms SHALL work without signing in. A single connected wallet SHALL be able to use both sides from one dashboard, with its role determined per position.

#### Scenario: No live offers

- **GIVEN** the market has no eligible offers
- **WHEN** an unconnected visitor selects Borrow USDC
- **THEN** they may preview a clearly labelled example or start a request. No sample can be accepted as a live offer.

#### Scenario: No borrower requests

- **GIVEN** no requests match the lender's filter
- **WHEN** Budi enters Lend USDC
- **THEN** he can start a public offer and see that no matching borrower is guaranteed.

#### Scenario: Returning account

- **GIVEN** Sari has borrowed on one loan, lent on another and posted a request
- **WHEN** she reconnects and opens My activity
- **THEN** she sees each position's ID, role, status and next action. Changing accounts clears the previous account's actions and preserves pending records for its return.

#### Scenario: Identical IDs on separate deployments

- **GIVEN** Standard and Accelerated each have a position with ID 12
- **WHEN** Sari switches profiles or opens a saved link for one of the two positions
- **THEN** the displayed profile, cached listing, history and actions all refer to the linked deployment. Late responses from the other deployment cannot overwrite them.

### Requirement: UX-02 Informed review

Before signing, the app SHALL show the account, network, profile, outgoing and incoming amounts and recipients, applicable listing lifetime or expiry, loan duration, any confirmed deadline with timezone and estimated network fee. It SHALL separate preview, escrow, withdrawable funds and confirmed wallet balances. For both posting and taking a listing, it SHALL show fixed interest as a percentage for the selected term, the exact USDC interest and total repayment. Any indicative LTV SHALL identify its price assumption or source and SHALL NOT be a liquidation trigger.

#### Scenario: Borrower review

- **GIVEN** Sari selects the 80 USDC offer
- **WHEN** she reviews the transaction
- **THEN** she sees 1,000 XLM locked, 80 USDC received, total 82 USDC including 2 USDC interest (2.5% for 30 days), time remaining to accept, protection from price-triggered liquidation and lender rights over unpaid collateral at maturity.

#### Scenario: Posting before going offline

- **GIVEN** Sari creates a request or Budi creates an offer
- **WHEN** the maker reviews the listing
- **THEN** the app shows the escrowed asset, editable listing lifetime defaulting to 24 hours, cancellation and refund rights and that disbursement starts the loan term without another maker signature. On return, the dashboard shows the confirmed status and any actual start and due times.

#### Scenario: Explicit short-term warning

- **GIVEN** Standard offers 7, 14 or 30 days and Accelerated offers 7, 14 or 30 minutes
- **WHEN** a maker or taker reviews an Accelerated request for 8 USDC with 0.20 USDC interest and term 7
- **THEN** the app identifies the Testnet demo and warns that the borrower has only 7 minutes from funding, even if offline. It shows 2.5% for that term and 8.20 USDC due, with no annualized return. The 24-hour default listing lifetime is unchanged.

#### Scenario: Lender review

- **GIVEN** Budi considers lending 80 USDC against 1,000 XLM for a total repayment of 82 USDC
- **WHEN** he reviews downside scenarios
- **THEN** at an illustrative price of 0.06 USDC per XLM, the UI distinguishes 82 USDC on full repayment, 1,000 XLM worth 60 USDC on full default and 41 USDC plus 500 XLM worth 71 USDC in total on half payment. No yield is guaranteed.

#### Scenario: Preview and confirm

- **GIVEN** Sari enters 41 of 82
- **WHEN** she previews then confirms repayment
- **THEN** the preview shows 500 XLM to release and 41 USDC remaining. After network confirmation, Budi sees 41 USDC available to withdraw. Only a confirmed withdrawal moves that amount to his wallet.

#### Scenario: A claim leaves a separate payment available

- **GIVEN** Budi is owed 41 USDC already paid to the contract and can claim 500 XLM at maturity
- **WHEN** his collateral claim succeeds before he withdraws USDC
- **THEN** the position shows 500 XLM claimed and still offers Withdraw 41 USDC. It has no second claim action.

#### Scenario: Small screen and keyboard

- **GIVEN** the screen is 390 CSS pixels wide or uses keyboard navigation
- **WHEN** a user changes the payment amount without a slider
- **THEN** the unlock amount, remaining balance, deadline and next action remain readable. Focus is visible and feedback does not depend on color.

### Requirement: UX-03 Transaction recovery

The app SHALL check network, signer, allowed contract ID, on-chain profile, asset identities, spendable balances after reserve and fees, and receiving capacity for the requested transfers. It SHALL simulate the current action with a finite validity window and verify the target, arguments, authorizations and transfers before requesting a wallet signature. Before sending, it SHALL persist the signed transaction's hash, expiry, network, deployment, account, action and position ID if known. Signing keys SHALL stay in the wallet.

#### Scenario: Wrong wallet or unusable line

- **GIVEN** the wallet is on mainnet, its active signer changed or the payout cannot be received
- **WHEN** the user tries to continue
- **THEN** the UI blocks submission, identifies the problem and offers a way to recheck. A request requires the XLM deposit and a valid USDC destination. Recheck the destination when funding.

#### Scenario: Context changes during approval

- **GIVEN** the simulated deployment, terms, recipients or authorizations differ from the reviewed action, or the account or profile changes during signing
- **WHEN** the app checks the transaction before signature or submission
- **THEN** it discards the invalid review, sends nothing and requires a fresh check and simulation.

#### Scenario: User declines

- **GIVEN** the wallet refuses signature
- **WHEN** the user returns to the form
- **THEN** the input survives, no success is shown and retry reviews current terms.

#### Scenario: Ambiguous submission

- **GIVEN** the response is lost, submission returns PENDING or DUPLICATE, or a hash lookup returns NOT_FOUND
- **WHEN** the user refreshes or clicks twice
- **THEN** the app checks the saved hash and current position. It displays an unresolved status and prevents a second submission until a final result or reconciliation after expiry. Any retry requires a new review.

#### Scenario: Payment reaches the ledger too late

- **GIVEN** Sari signs before the deadline but her repayment is not included before it
- **WHEN** the app checks the transaction after the deadline
- **THEN** it reconciles the hash and current position, gives no credit for the signature alone and offers no late repayment.

#### Scenario: Offer taken during review

- **GIVEN** another party has already taken the displayed offer
- **WHEN** simulation or execution rejects acceptance
- **THEN** the UI returns to current offers and keeps the intended amount. It never reports loan activation.

### Requirement: READ-01 Trustworthy reads

The read layer SHALL return bounded cursor pages and position detail scoped to network, deployment, contract ID and profile. It SHALL identify the data source, corresponding ledger sequence and time, freshness and history coverage, plus immutable terms, applicable role, status and balances for each position. Indexed results SHALL identify the last fully processed ledger. Asset amounts in base units and numeric position IDs SHALL be base-10 integer strings. The server SHALL hold no signing keys.

#### Scenario: Sparse pages

- **GIVEN** the first scanned page contains only unrelated or closed positions
- **WHEN** a user seeks an older position
- **THEN** the cursor advances over inspected IDs and subsequent pages expose the older item exactly once. A filtered page is not proof of an empty market.

#### Scenario: History gap

- **GIVEN** RPC events for an older loan are missing
- **WHEN** the user revisits its direct link
- **THEN** the app uses current contract data for rights and status, identifies missing historical evidence and does not fabricate a transaction hash.

#### Scenario: Repayment while the indexer lags

- **GIVEN** the dashboard is stale but a healthy RPC can read the loan before maturity
- **WHEN** Sari opens its deployment-specific detail link to repay
- **THEN** the app labels the lag and allows review using the current contract position and a fresh simulation. After confirmed success it shows the receipt and keeps older indexed values from replacing newer confirmed data.

#### Scenario: Deadline without a new transaction

- **GIVEN** a partially paid loan has no further activity
- **WHEN** the processed ledger time reaches its deadline
- **THEN** the lender sees the remaining collateral as claimable and the borrower can no longer repay. No transfer is displayed until confirmed. Changing the device clock alone cannot grant eligibility.

#### Scenario: No live RPC

- **GIVEN** cached balances exist but all RPC connections are unavailable
- **WHEN** a user opens the dashboard
- **THEN** the app labels the last known data with its age, warns that deadlines continue and offers a recheck. It cannot authorize a new action from cached data alone.

#### Scenario: Read failure

- **GIVEN** the ledger cannot be read consistently or an entry needs restoration
- **WHEN** a listing or position loads
- **THEN** the view shows an uncertain or unavailable state with retry or restore instructions and never treats unavailable data as zero balances.
