# Indexed data

## Purpose

Keep public reads consistent with the contracts across event ingestion, outages, restarts and recovery.

## Requirements

### Requirement: EVT-01 Reconstructible position changes

For each committed position mutation the Lumend contract SHALL publish exactly one versioned business event. The event SHALL identify the deployment by emitting contract, action, position ID, increasing per-position revision starting at 1, actor, ledger timestamp and resulting position including immutable terms, parties, lifecycle fields and cumulative asset amounts. An unsuccessful transaction, simulation, read or passage of time SHALL NOT create a committed Lumend event.

#### Scenario: Projecting settlement

- **GIVEN** a 100 XLM position with 8.20 USDC due and no prior payment
- **WHEN** the borrower pays 4.10, the lender claims after maturity and then withdraws
- **THEN** the three ordered revisions show 50 XLM released, then 50 XLM claimed with 4.10 USDC still available, then 4.10 withdrawn. The indexer never counts token transfer events as extra payments.

#### Scenario: Reverted transfer and elapsed deadline

- **GIVEN** a release fails during repayment and the deadline later passes without another transaction
- **WHEN** the worker processes both ledgers
- **THEN** no repayment or claim is credited. The time-based right to claim becomes visible without changing balances or inventing a transaction.

### Requirement: IDX-01 Ordered and replay-safe ingestion

One logical writer per deployment SHALL ingest committed contract events from its deployment ledger, filter by emitter and event type, preserve raw evidence and deduplicate on (deployment, event ID). Event storage, projection and checkpoint advancement SHALL commit together in PostgreSQL. A checkpoint SHALL distinguish an RPC continuation cursor from the last fully processed ledger and its actual close time, even when that ledger contains no matching events. The worker SHALL NOT infer completeness from page length, provider head or the last event alone.

#### Scenario: Historical batch without matching events

- **GIVEN** the provider head closed at T+10 but the last fully covered ledger closed at T−1 and contains no Lumend event
- **WHEN** the worker records progress for a loan due at T
- **THEN** it uses the covered ledger's own close time. It never marks the loan claimable using the ahead-of-index provider time and does not advance on missing close-time data.

#### Scenario: Crash and replay

- **GIVEN** a page contains a repayment and the worker stops before the database commit
- **WHEN** the worker restarts, processes the page and receives it again after commit
- **THEN** the first attempt left no partial writes. Exactly one event and one repayment are visible and the checkpoint never skips the page.

#### Scenario: Bounded scans and pagination

- **GIVEN** an empty scan covers only part of the requested history and a later response hits a byte or event limit
- **WHEN** the worker continues from the returned cursor
- **THEN** it omits explicit ledger bounds on cursor requests, consumes all relevant events and advances the completed ledger only through verified coverage. A repeated cursor with no progress does not trigger an unbounded retry loop.

#### Scenario: Same ledger and transaction

- **GIVEN** two distinct revisions in one transaction share the same ledger, time and transaction hash
- **WHEN** separate pages contain the revisions and omit the legacy inSuccessfulContractCall field
- **THEN** the unique event IDs and canonical order preserve both successful changes. A partial ledger is not advertised as fully processed.

#### Scenario: Unexpected revision or schema

- **GIVEN** a new event skips a revision or uses an unsupported version
- **WHEN** the worker attempts to decode and apply it
- **THEN** the affected stream stops before the gap, records a diagnostic and reports stale data until reconciliation or decoder correction. The other deployment remains readable.

### Requirement: IDX-02 Recovery and data isolation

The system SHALL scope events, positions, cursors, health and evidence to a specific deployment. On retention loss it SHALL rebuild current rights from the contract's last ID and persistent position records in bounded batches, preserve known receipts and report unavailable history. No older event SHALL overwrite a newer contract snapshot. Unreadable or archived state SHALL NOT be replaced with zero balances.

#### Scenario: Outage beyond retention

- **GIVEN** the next required ledger precedes the provider's oldest ledger and a 30-day loan has a partial repayment
- **WHEN** the worker reconciles a snapshot at revision 5, then obtains events for revisions 4 and 6
- **THEN** it can store the older evidence without reverting revision 5 and applies revision 6 once. Missing history remains marked until verified, even if current balances are known.

#### Scenario: Archived entry during rebuild

- **GIVEN** a position below the last allocated ID cannot be read from the provider
- **WHEN** the worker rebuilds the projection
- **THEN** it exposes the missing position as unresolved, retains known evidence and retries after restoration. It never creates a receipt or marks the position settled from absence.

#### Scenario: Profiles and reset

- **GIVEN** both profiles have local position 1 or a reset invalidates the original deployment
- **WHEN** a worker starts against a different network, deployment identity or contract configuration
- **THEN** it rejects the mismatched source. A verified new deployment starts its own history, with prior receipts separated from its current balances.

### Requirement: API-01 Bounded public reads

The Next.js read API SHALL expose market listings, position detail, activity by address and sync health for an allowlisted deployment. Reads SHALL report network, contract ID, deployment, profile, fully processed ledger and close time when available, freshness and history completeness. List pagination SHALL use bounded, filter-scoped cursors with deterministic ordering. Monetary amounts and position IDs SHALL be decimal strings of integers. The API SHALL NOT hold a signing key or initiate a transfer.

#### Scenario: Scoped pagination and input validation

- **GIVEN** an address appears as borrower and lender on distinct positions and two events share a timestamp
- **WHEN** the client pages activity and reuses the cursor with another address, deployment or filter
- **THEN** valid pages traverse each matching item exactly once in an unchanged dataset. The mismatched cursor, invalid limits, invalid addresses and unknown deployments are rejected before querying unrelated data.

#### Scenario: Deadline with no business event

- **GIVEN** an unpaid position has dueAt T and the last fully processed ledger closed at T−1
- **WHEN** the next fully processed ledger closes at T with no Lumend events
- **THEN** the read layer changes eligibility from repayment to claim, preserves the unpaid state and withdrawable USDC, and creates no receipt. The contract decides eligibility at execution.

#### Scenario: Partial outage

- **GIVEN** the database holds a previous snapshot while RPC is unreachable
- **WHEN** the user opens the market or activity
- **THEN** the response identifies stale data and its time. Without a usable snapshot the response reports unavailability, never an invented empty market. Missing historical evidence is independent of current-state freshness.

### Requirement: OPS-01 Recoverable read services

The web process SHALL access PostgreSQL with read privileges only. The worker SHALL have scoped write access and no authority over funds. Runtime configuration SHALL keep credentials private, expose health and lag per deployment, persist data across restarts and provide a tested backup and recovery procedure.

#### Scenario: Restart and restore

- **GIVEN** an off-host backup created before the latest repayment and the required ledgers still retained
- **WHEN** the backup is restored to an isolated database and the worker resumes from its recorded checkpoint
- **THEN** both deployments reconcile with their respective contracts, no payment repeats and readiness reflects actual progress. Health output contains no credentials.

#### Scenario: Provider switch

- **GIVEN** the primary RPC is unavailable
- **WHEN** the operator selects a replacement
- **THEN** the worker verifies the network, deployment and retained range before resuming from a fully covered boundary with deduplication. A lagging provider cannot regress the checkpoint and a retention gap triggers reconciliation.
