<p align="center">
  <a href="https://lumend-tau.vercel.app"><img src="docs/images/cover.webp" alt="Lumend, liquidation-free lending on Stellar. The Borrow page lists USDC offers with the XLM to lock, the interest and the time."></a>
</p>

<h1 align="center">Lumend</h1>

<p align="center">
  <b>The price drops. Your XLM stays.</b><br>
  Borrow USDC without selling your XLM, and repay by a date you agreed to.<br>
  No price can liquidate you, and every payment brings XLM back.
</p>

<p align="center">
  <a href="https://lumend-tau.vercel.app"><b>Open the app</b></a> ·
  <a href="https://youtu.be/kd3jSUHgq-8"><b>Watch the video</b></a> ·
  <a href="#live-on-stellar-testnet">See it settle on-chain</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Stellar-Testnet-2448ED?style=for-the-badge&labelColor=34406F&logo=stellar&logoColor=white" alt="Stellar: Testnet">
  <img src="https://img.shields.io/badge/Soroban-Rust-2448ED?style=for-the-badge&labelColor=34406F&logo=rust&logoColor=white" alt="Soroban: Rust">
  <img src="https://img.shields.io/badge/Hackathon-Full_Orbit-2448ED?style=for-the-badge&labelColor=34406F" alt="Hackathon: Stellar Hacks Full Orbit">
  <img src="https://img.shields.io/badge/License-MIT-2448ED?style=for-the-badge&labelColor=34406F" alt="License: MIT">
</p>

<p align="center">
  <a href="#you-didnt-need-to-sell-you-needed-time">Why it matters</a> ·
  <a href="#pay-half-unlock-half">What Lumend does</a> ·
  <a href="#try-it">Try it</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#how-to-run">How to run</a>
</p>

## Right about XLM. Liquidated anyway.

You believe in your XLM. You just need USDC this month. So you borrow against it instead of selling.

Then the market dips. If XLM drops too far, [your XLM can be auctioned](https://docs.blend.capital/users/lending-borrowing/liquidations) to pay the loan. Days later the price is back. The XLM they sold isn't.

<img src="docs/images/problem.webp" alt="The same XLM price in two cards. It falls and then recovers. With most crypto loans the XLM can be sold when it drops too far, and the sold XLM doesn't come back. With Lumend nothing is sold, and paying back the USDC returns all the XLM.">

<sub>Real XLM price from March 27 to April 26, 2025, by [DefiLlama](https://coins.llama.fi/chart/coingecko:stellar?start=1743073200&span=181&period=4h&searchWidth=2h). The marked day is when an example loan of 175 USDC against 1,000 XLM could be auctioned, with the limits of Blend's largest XLM pool on 27 December 2026 and interest left out.</sub>

A forced sale like that can cost [10–30% of what is sold](https://www.bankofcanada.ca/wp-content/uploads/2026/04/sap2026-13.pdf), by a Bank of Canada staff paper's estimate for Aave V3. The only defense is to watch the price day and night.

## You didn't need to sell. You needed time.

We checked every 30-day loan you could have started since January 2021. In 43 out of 100, XLM fell far enough that it could have been sold.

**In 42 of those 43, waiting was enough.** On the repayment date, the XLM was worth enough to pay the debt.

<sub>2,154 start dates with 4-hour prices from DefiLlama, borrowing 60% of the XLM's value at 2.5% interest, with the same Blend limits. For all 30-day loans the XLM covered the debt 99% of the time, for 60 days 95% and for 90 days 89%.</sub>

## So Lumend watches the date, not the price

A price can do anything in a night. A date can't. So every Lumend loan runs on one: agree on it up front, and until it comes, nobody can sell your XLM. Not at minus 30%. Not at minus 90%.

It is an open market, built for Stellar. Borrowers ask for the loan they want, lenders offer the loan they like, and the contract keeps both to the deal.

<img src="docs/images/outcomes.webp" alt="Two endings of an example loan. If the XLM is worth more than you owe on the due date, repay 82 USDC and take back all 1,000 XLM. If it is worth less, keep the 80 USDC, leave the XLM and owe nothing more.">

**Borrowers sleep through the dips.** No margin calls, no auctions, no price alerts. If XLM takes off, the upside is yours. If it doesn't come back, keep the USDC and walk away. You know your worst case before you sign.

**Lenders earn on their own terms.** Either you're paid back with interest, or you get XLM at the price you picked. Lend 80 USDC against 1,000 XLM, and you end up with 82 USDC or with XLM at $0.08, about 30% below its price on 27 December 2026.

## Pay half, unlock half

And you don't have to wait for the due date. Every payment sends XLM back to you, in the same transaction.

<img src="docs/images/solution.webp" alt="Day 0, lock 1,000 XLM and get 80 USDC. Day 15, pay 41 USDC and get 500 XLM back. Day 30, pay the rest and get the rest.">

- **What you unlock stays yours.** Once XLM is back in your wallet, nothing that happens to the loan can touch it.
- **Nothing to manipulate.** In February 2026 a manipulated price [drained over $10 million](https://blocksec.com/blog/yieldblox-dao-incident-on-stellar-oracle-misconfiguration-enabled-a-10m-drain) from a lending pool on Stellar. Lumend never reads a price, so there is nothing to feed it.
- **Nobody holds the keys.** The contract has no owner, no admin and no upgrade switch. Not even we can change your loan.
- **Your terms, locked in.** You see the USDC, the XLM, the interest and the due date before you sign. None of them can move afterwards.
- **Deals close while you're away.** Borrowers post requests and lenders post offers, already funded. The other side can take yours at any hour.

<img src="docs/images/cards.webp" alt="Three panels from the app. Take an offer of 80 USDC for 30 days, set your own terms for 45 days, and repay half of a loan to get 375 XLM back.">

<sub>Panels from the app, shown with sample loans.</sub>

## The market is already here

XLM in, USDC out. That is what fills Blend, the largest lending protocol on Stellar, and it is exactly the pair Lumend is built for.

<img src="docs/images/market.webp" alt="Blend V2 holds 92.5 million dollars in deposits, 87% of it XLM. 24.0 million dollars is borrowed, 99% of it USDC.">

<sub>[DefiLlama](https://defillama.com/protocol/blend-pools-v2), 27 December 2026.</sub>

- **For XLM holders** who need cash now and want their XLM back later.
- **For USDC lenders** who want a fixed return, or XLM at a price they picked.

| | Pooled lending | Lumend |
| --- | --- | --- |
| XLM drops 30% overnight | Your XLM can be sold | Nothing happens |
| Until you repay | Watch the price | Remember one date |
| Interest | Moves with demand | Fixed before you sign |
| Pay back half | You get back what the current price allows | Half your XLM comes back |
| Price feed | Required | None |
| Your worst case | Decided by the market | Known on day one |

## Try it

**Without a wallet.** Open [Lumend](https://lumend-tau.vercel.app), choose **Try a price drop** and watch the example loan. In [My activity](https://lumend-tau.vercel.app/activity) you can try an example repayment.

**With a wallet.** You need the [Varial](https://varialwallet.com) browser extension on Testnet. To play both sides, use two accounts.

1. Fund each account with Testnet XLM from [Stellar Lab](https://lab.stellar.org/account/fund). Then add the USDC trustline and get Testnet USDC from [Circle's faucet](https://faucet.circle.com). The [wallet check](https://lumend-tau.vercel.app/check) shows what is missing.
2. In the **Stellar Testnet** menu choose loans in days, or demo loans in minutes to see a due date pass.
3. Post an offer on **Lend**, switch account and take it on **Borrow**.
4. Repay part of it in **My activity** and see the XLM come back.
5. Switch account to withdraw the USDC. After the due date, claim any XLM still locked.

The first loan may pay a higher network fee, because it extends the contract's storage on Testnet. The app shows the estimate before you sign. If a submission is interrupted, reconnect the same wallet and Lumend checks the saved transaction before letting you send another.

## Live on Stellar Testnet

The same program runs twice. Only the unit of time is different.

| Market | Loan length | Contract |
| --- | --- | --- |
| Standard | 1 to 3,650 days | [`CBCH4ZLY…HTN4X`](https://stellar.expert/explorer/testnet/contract/CBCH4ZLYB2VOCEF5QNZ22G6LQGPQEUXUVJLZOKCWVLHXMTYWBDXHTN4X) |
| Demo | 1 to 3,650 minutes | [`CDME5S6X…N3HJK`](https://stellar.expert/explorer/testnet/contract/CDME5S6XAB52NLFTM2WMYK4PXQ3KOD4FKYQFJHYSV2VYLJLYKM5N3HJK) |

Two loans were settled from start to finish on these contracts on 27 December 2026.

| What happened | Transaction |
| --- | --- |
| Borrower repays half, 50 of 100 XLM returns | [`bf15c165…`](https://stellar.expert/explorer/testnet/tx/bf15c165ea2bc6779b4cf24948f998e52415fb277debdae25fbed139ed7836ce) |
| Borrower repays the rest, the other 50 XLM returns | [`4876752b…`](https://stellar.expert/explorer/testnet/tx/4876752b2779d96a06a0adacbb0342e6c571606ee02806d8f0ac34bd32239154) |
| On a second loan the date passes, the lender claims the last 50 XLM | [`bb880ed7…`](https://stellar.expert/explorer/testnet/tx/bb880ed77fa278506442fa7c46918a1b9cfe22090d84fb963537cac16a6285f8) |

[All ten transactions](docs/testnet-rehearsal.md#verified-on-27-december-2026) are listed with their amounts and fees. We ran these loans and posted the first listings with our own test accounts, so there is something to try.

## How it works

<img src="docs/images/system.webp" alt="The web app sends signed transactions to the Lumend contract. An indexer follows the contract's events into PostgreSQL. A read API serves them back to the web app.">

The contract is the only part that holds funds. It has no owner, no admin function and no upgrade function. If the website or indexer stops, loans and deadlines continue on Stellar.

| Function | Who | What it does |
| --- | --- | --- |
| `post_request` | Borrower | Locks XLM and asks for USDC |
| `fund_offer` | Lender | Locks USDC and offers a loan |
| `accept` | The other side | Pays the borrower and starts the clock |
| `cancel`, `refund` | Maker | Returns the funds of an open or expired listing |
| `repay` | Borrower | Takes USDC and returns the same share of XLM |
| `withdraw_usdc` | Lender | Collects what the borrower has paid |
| `claim_remaining` | Lender | After the due date, takes the XLM still locked |

- **Nothing is lost to rounding.** Each release is worked out from the total paid so far, so the final payment returns the exact remainder.
- **A payment can't be applied twice.** `repay` states how much had been paid when you reviewed it. If that changed, the contract refuses.
- **You sign what you saw.** The app simulates each transaction and checks its contract, amounts and recipients before it asks the wallet.
- **An outage is visible.** The indexer saves its place with every batch and the app says when its data is behind.

| Folder | Contents |
| --- | --- |
| [`contracts/lumend`](contracts/lumend) | Soroban contract in Rust, with its tests |
| [`apps/web`](apps/web) | Next.js app, wallet signing and the read API |
| [`apps/worker`](apps/worker) | Event indexer, deployment and verification tools |
| [`packages/shared`](packages/shared) | Types, event decoding and database access |
| [`openspec/specs`](openspec/specs) | What the product must do, as testable scenarios |

## How to run

The quickest way to try live loans is the [hosted app](https://lumend-tau.vercel.app). To run the web app yourself you only need Node.js 24.18.0 with Corepack.

```sh
git clone https://github.com/wildanniam/lumend.git
cd lumend
nvm install
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

If you use another Node manager, select the version in `.nvmrc`. Then open [localhost:3000](http://localhost:3000).

- **Works right away:** the landing page, the price drop example, the example repayment in **My activity** and the wallet check.
- **Needs a database and an indexer:** live offers and signing. Until you [connect them](#connect-to-testnet), **Borrow** and **Lend** say that the Testnet market is offline.

## Run the checks

The checks also need Rust with rustup, and PostgreSQL 16 or later with its server tools (`pg_config`, `initdb`, `pg_ctl`, `psql`). They run on macOS and glibc Linux, on arm64 or x86_64.

```sh
rustup toolchain install 1.95.0 --profile minimal --component rustfmt,clippy --target wasm32v1-none
export RUSTUP_TOOLCHAIN=1.95.0
pnpm setup:stellar
pnpm check
```

`pnpm setup:stellar` verifies Stellar CLI 30.0.1 and installs it in the ignored `.tools/bin` folder. `pnpm check` needs no wallet or funds and runs these in order.

| Command | What it covers |
| --- | --- |
| `pnpm spec` | The specifications are complete and valid |
| `pnpm lint`, `pnpm typecheck` | Formatting, lint rules and types |
| `pnpm test` | Web, worker and shared TypeScript tests |
| `pnpm check:rust` | Contract tests with local Stellar Asset Contracts |
| `pnpm build:wasm`, `pnpm check:abi` | Tests of the built Wasm. Its events must rebuild the same positions in a temporary PostgreSQL |
| `pnpm build` | Production build of the web app |

There is also a browser test that makes a partial payment across two tabs and a reload, with a simulated wallet and network. Install its browser once and start the built app.

```sh
pnpm --filter @lumend/web exec playwright install --only-shell chromium
pnpm build
pnpm start
```

Then, in a second terminal:

```sh
pnpm exec tsx apps/web/e2e/wallet.ts 3000
```

## Check Testnet accounts

Open [the wallet check](http://localhost:3000/check) and paste two public addresses beginning with G, or connect Varial on Testnet. It reads public balances and trustlines only. Never enter a secret key or recovery phrase.

From the command line, the first command checks the network and assets. The second also checks both accounts.

```sh
pnpm preflight --network-only
LUMEND_BORROWER=G... LUMEND_LENDER=G... pnpm preflight
```

<details>
<summary>Balances needed for the two-loan rehearsal</summary>

The [rehearsal](docs/testnet-rehearsal.md) opens two loans of 8 USDC against 100 XLM at the same time. After reserves and open liabilities:

- The borrower needs 200 XLM, 0.40 USDC for interest and room to receive 16 USDC.
- The lender needs 16 USDC, and room for the interest and a 50 XLM claim.
- Each needs a Circle USDC trustline and 155 Testnet XLM set aside for fees. That covers one acceptance (up to 75 XLM, for extending storage) and four other calls (up to 20 XLM each).

</details>

## Connect to Testnet

The web app reads offers and loans from PostgreSQL. The worker fills it from contract events.

1. Apply `apps/worker/sql/001_index.sql` once to an empty database.
2. Create two logins. Grant `lumend_writer` to the worker's and `lumend_reader` to the web app's.
3. Set the variables below, then run `pnpm --filter @lumend/worker start` and restart the web app.

| Variable | Used by | Value |
| --- | --- | --- |
| `LUMEND_DEPLOYMENTS` | Both | JSON array of the two [deployment manifests](packages/shared/test/manifest.example.ts). The live pair is at [`/api/deployments`](https://lumend-tau.vercel.app/api/deployments) |
| `WORKER_DATABASE_URL` | Worker | Direct or session connection with the writer login |
| `READ_DATABASE_URL` | Web | Connection with the reader login |
| `WORKER_DATABASE_CA`, `READ_DATABASE_CA` | Each | The provider's CA. Remote databases require verified TLS |
| `STELLAR_RPC_URL` | Worker | Optional, another trusted Testnet provider |

Neither service needs a signing key, so never give them one. To deploy your own contracts see [Testnet deployment](docs/deploy-testnet.md). For hosting, backup and restore see [operations](docs/services.md).

## Read API

All endpoints are public and read-only. Amounts are strings in base units, with seven decimal places.

| Endpoint | Returns |
| --- | --- |
| `GET /api/deployments` | Both markets and their `deployment` keys |
| `GET /api/health?deployment=KEY` | How far the indexer has read |
| `GET /api/market?deployment=KEY&kind=offers` | Open offers, or `kind=requests`. Filter with `term` |
| `GET /api/positions/ID?deployment=KEY` | One loan |
| `GET /api/activity?deployment=KEY&view=positions&address=G...` | An account's loans, or `view=events` for its history. Filter events with `positionId` |

Follow `nextCursor` as `cursor` with the same filters, even when a page is empty. `meta.freshness` says whether the data is current and `meta.historyCoverage` whether the history is complete.

## Good to know

Lumend was built for Stellar Hacks: Full Orbit. It runs on Testnet with test assets and has not been audited.

- **The due date is firm.** After it, the lender can claim the XLM still locked, whatever it is worth.
- **Lenders take the price risk, and set their terms for it.** If XLM ends below what is owed, the borrower can leave it with them instead of repaying.
- **The interest is fixed.** Repaying early unlocks XLM sooner but doesn't lower the total.
- **Very long loans need one more step.** Past about 166 days, stored data may have to be restored before settlement. The app warns you, but can't restore it yet.

## License

[MIT](LICENSE). The DM Sans font has its own [Open Font License](apps/web/app/fonts/OFL.txt).
