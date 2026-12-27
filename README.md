# Lumend

Liquidation-free lending on Stellar

[Open Lumend on Stellar Testnet](https://lumend-tau.vercel.app) or [inspect two settled loans without a wallet](docs/testnet-rehearsal.md#verified-on-21-december-2026). A price drop cannot trigger liquidation. After the deadline the lender can claim the unreleased collateral.

From **/**, try the illustrative 30-day loan. Choose **Launch App** to browse offers on **Borrow** and requests on **Lend**. **My activity** lists what each loan needs from you, and has an example repayment to try first. A connected Varial wallet on Stellar Testnet can post or take listings, cancel, refund, repay, withdraw and claim on configured deployments. With no manifests, only examples and the wallet check are available. Examples never transfer funds.

## Run locally

Use Node.js 24.18.0 with Corepack, Rust 1.95.0 with rustup, PostgreSQL 16+ (including pg_config, initdb, pg_ctl and psql), and macOS or Linux (glibc) on arm64 or x86_64. From the repository root run the following commands.

```sh
nvm use
corepack enable
pnpm install --frozen-lockfile
rustup toolchain install 1.95.0 --profile minimal --component rustfmt,clippy --target wasm32v1-none
export RUSTUP_TOOLCHAIN=1.95.0
pnpm setup:stellar
pnpm check
pnpm dev
```

If you use another Node manager, select the version in `.nvmrc` in place of `nvm use`. The setup script verifies the Stellar CLI 30.0.1 archive and installs it in the ignored `.tools/bin` directory. `pnpm check` validates OpenSpec, lints, checks types, runs the TypeScript and Rust tests, and builds Wasm and Next.js. CI uses offline test fixtures and requires no wallet.

## Run the contract tests

`pnpm check:rust` exercises the contract with local Stellar Asset Contracts and simulated classic accounts. Then run `pnpm build:wasm && pnpm check:abi` to run the Wasm-only tests, generate temporary TypeScript bindings and compare the emitted events with position reads. The full `pnpm check` runs both stages.

The same Wasm supports Standard, which counts a loan in days, and Accelerated, which counts it in minutes. Both take any whole term from 1 to 3,650. Both require the Stellar Testnet network ID, native XLM and Circle Testnet USDC. Listing windows are in seconds. Asset amounts use integer base units with seven decimal places. Repayment must execute before the deadline. From the deadline onward the lender can claim any XLM still locked.

## Use the marketplace

Select loans in days (Standard) or demo loans in minutes (Accelerated) from the **Stellar Testnet** menu. The posting window defaults to 24 hours on both. Posting locks the maker's asset. A counterparty can start the loan while the maker is offline. Review the fixed interest, fee, release and deadline before signing. A price drop cannot trigger a sale. At maturity the lender can claim any remaining XLM and withdraw repayments separately. Loss is possible.

To sign, use localhost or HTTPS and a browser with Web Locks. After an interrupted submission reconnect the same wallet and profile to check the saved hash. Check the receipt before starting a new review. Never clear pending transaction data to force a retry.

## Check Testnet accounts

Open [the wallet check](http://localhost:3000/check). Paste two different public Stellar addresses beginning with G or use Varial on Testnet to fill an address. The browser reads public balances and trustlines from Stellar's Testnet providers. Never provide a secret key or recovery phrase.

The rehearsal allows for two concurrent 100 XLM loans of 8 USDC each. After account reserves and open liabilities, the borrower needs 200 XLM, 0.40 USDC for interest and room to receive 16 USDC. The lender needs 16 USDC and room for the interest and a 50 XLM claim. Both need a Circle USDC trustline and a separate fee allowance of 155 Testnet XLM each for the two journeys. Preflight budgets one acceptance (up to 75 XLM for extending storage) and four other calls (up to 20 XLM each). These limits apply only to Testnet. Review the simulated fee before signing each transaction.

For the CLI, run `pnpm preflight --network-only` to verify the network and assets. To include accounts, export `LUMEND_BORROWER` and `LUMEND_LENDER` as public addresses and run `pnpm preflight`. Alternatively, copy `.env.example` to `.env`, fill in the two addresses and run `node --env-file=.env --import tsx apps/worker/src/preflight.ts`.

The [specifications](openspec/specs) define the behavior. The [archived checklist](openspec/changes/archive/2026-12-21-build-lumend-marketplace/tasks.md) records verification. The [manifest example](packages/shared/test/manifest.example.ts) contains placeholders. No deployment is required for the wallet check.


## Index contract events

The ABI check projects fresh Wasm events into a disposable PostgreSQL cluster on a private Unix socket. Run as a non-root user. It never connects to a hosted database.

For [Testnet deployment](docs/deploy-testnet.md) and [hosting, verified TLS, backup and restore](docs/services.md), follow the operator guides. To run a separate local instance, apply `apps/worker/sql/001_index.sql` once to an empty database as its migration owner. Grant `lumend_writer` to a dedicated worker login and `lumend_reader` to a different web login. Set `WORKER_DATABASE_URL` to a direct or **session** connection. Remote databases require verified TLS. Supply the provider CA via the server-only WORKER_DATABASE_CA and READ_DATABASE_CA if needed. The worker uses a session advisory lock per deployment. Set `LUMEND_DEPLOYMENTS` to a JSON array of two [deployment manifests](packages/shared/test/manifest.example.ts), including each contract creation transaction hash. Run `pnpm --filter @lumend/worker start`. To change provider, restart with a trusted Testnet `STELLAR_RPC_URL`. Never put a signing key in either service.

## Read API

Set server-only `READ_DATABASE_URL` for the reader login and the same public `LUMEND_DEPLOYMENTS` as the worker. `GET /api/deployments` lists validated profiles. Use a returned `deployment` key on `/api/health`, `/api/positions/{id}`, `/api/market?kind=offers` (or `requests`) and `/api/activity?view=positions&address=G…` (or `events`). Use `term` on market or `positionId` on events to filter. Follow `nextCursor` as `cursor` with the same filters, even on an empty page. Amounts are decimal strings in base units. Check `meta.freshness` and `meta.historyCoverage` independently.

## Verify the loan journeys

For a local browser regression, run `pnpm --filter @lumend/web exec playwright install --only-shell chromium` once. After `pnpm build`, run `pnpm start`. In a second terminal run `pnpm exec tsx apps/web/e2e/wallet.ts 3000` from the repository root. This checks one partial payment across two tabs and a reload using synthetic ledgers, disposable in-memory keys and a simulated wallet. No RPC call leaves the browser.

Use the [Testnet rehearsal and receipt verifier](docs/testnet-rehearsal.md) for the two actual loans. The verifier requires confirmed public transaction hashes from both deployed profiles. Local examples and test fixtures are excluded from that evidence.
