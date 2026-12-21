# Lumend

Liquidation-free lending on Stellar

The web app and CLI run a **read-only Stellar Testnet wallet check**. The Soroban contract supports both listing directions, escrow, cancellation, refunds, partial repayment, collateral release, withdrawals and claims. Run it locally with the tests below. The app does not submit transactions and there is no deployed Lumend contract yet.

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

The same Wasm supports Standard (7, 14 or 30 days) and Accelerated (7, 14 or 30 minutes). Both require the Stellar Testnet network ID, native XLM and Circle Testnet USDC. Listing windows are in seconds. Asset amounts use integer base units with seven decimal places. Repayment must execute before the deadline. From the deadline onward the lender can claim any XLM still locked.

## Check Testnet accounts

Open [localhost:3000](http://localhost:3000). Paste two different public Stellar addresses beginning with G or use Varial on Testnet to fill an address. The browser reads public balances and trustlines from Stellar's Testnet providers. Never provide a secret key or recovery phrase.

The rehearsal allows for two concurrent 100 XLM loans of 8 USDC each. After account reserves and open liabilities, the borrower needs 200 XLM, 0.40 USDC for interest and room to receive 16 USDC. The lender needs 16 USDC and room for the interest and a 50 XLM claim. Both need a Circle USDC trustline and an estimated fee allowance of at least 1 XLM. Actual fees require simulation when transactions are implemented.

For the CLI, run `pnpm preflight --network-only` to verify the network and assets. To include accounts, export `LUMEND_BORROWER` and `LUMEND_LENDER` as public addresses and run `pnpm preflight`. Alternatively, copy `.env.example` to `.env`, fill in the two addresses and run `node --env-file=.env --import tsx apps/worker/src/preflight.ts`.

The [OpenSpec tasks](openspec/changes/build-lumend-marketplace/tasks.md) track implementation. The [manifest example](packages/shared/test/manifest.example.ts) contains placeholders. No deployment is required for the wallet check.


## Index contract events

The ABI check projects fresh Wasm events into a disposable PostgreSQL cluster on a private Unix socket. Run as a non-root user. It never connects to a hosted database.

For a separate deployment, apply `apps/worker/sql/001_index.sql` once to an empty database as its migration owner. Grant `lumend_writer` to a dedicated worker login and `lumend_reader` to a different web login. Set `WORKER_DATABASE_URL` to a direct or **session** connection with TLS verification. The worker uses a session advisory lock per deployment. Set `LUMEND_DEPLOYMENTS` to a JSON array of two [deployment manifests](packages/shared/test/manifest.example.ts), including each contract creation transaction hash. Run `pnpm --filter @lumend/worker start`. To change provider, restart with a trusted Testnet `STELLAR_RPC_URL`. Never put a signing key in either service.

## Read API

Set server-only `READ_DATABASE_URL` for the reader login and the same public `LUMEND_DEPLOYMENTS` as the worker. `GET /api/deployments` lists validated profiles. Use a returned `deployment` key on `/api/health`, `/api/positions/{id}`, `/api/market?kind=offers` (or `requests`) and `/api/activity?view=positions&address=G…` (or `events`). Use `term` on market or `positionId` on events to filter. Follow `nextCursor` as `cursor` with the same filters, even on an empty page. Amounts are decimal strings in base units. Check `meta.freshness` and `meta.historyCoverage` independently.
