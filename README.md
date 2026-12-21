# Lumend

Liquidation-free lending on Stellar

The current workspace runs a **read-only Stellar Testnet wallet check** for a two-account lending rehearsal. The Soroban crate defines the interface and numeric rules. Its Wasm has no callable lending functions yet.

## Run locally

Use Node.js 24.18.0 with Corepack, Rust 1.95.0 with rustup, and macOS or Linux (glibc) on arm64 or x86_64. From the repository root run the following commands.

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

## Check Testnet accounts

Open [localhost:3000](http://localhost:3000). Paste two different public Stellar addresses beginning with G or use Varial on Testnet to fill an address. The browser reads public balances and trustlines from Stellar's Testnet providers. Never provide a secret key or recovery phrase.

The rehearsal allows for two concurrent 100 XLM loans of 8 USDC each. After account reserves and open liabilities, the borrower needs 200 XLM, 0.40 USDC for interest and room to receive 16 USDC. The lender needs 16 USDC and room for the interest and a 50 XLM claim. Both need a Circle USDC trustline and an estimated fee allowance of at least 1 XLM. Actual fees require simulation when transactions are implemented.

For the CLI, run `pnpm preflight --network-only` to verify the network and assets. To include accounts, export `LUMEND_BORROWER` and `LUMEND_LENDER` as public addresses and run `pnpm preflight`. Alternatively, copy `.env.example` to `.env`, fill in the two addresses and run `node --env-file=.env --import tsx apps/worker/src/preflight.ts`.

The [OpenSpec tasks](openspec/changes/build-lumend-marketplace/tasks.md) track implementation. The [manifest example](packages/shared/test/manifest.example.ts) contains placeholders. No deployment is required for the wallet check.
