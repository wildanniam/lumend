# Rehearse and verify two Lumend loans

## Verified on 27 December 2026

Open either position below without connecting a wallet. Each shows a past Stellar Testnet loan on the contracts the app uses today. Two test accounts of ours signed the transactions from the command line. Each row links to a confirmed transaction. Amounts are wallet changes, with the network fee charged separately to the signer. Times are UTC.

Borrower `GCUU3E2X4ABW7WE2GCCTRI22PDT5VLTK5FYHMSVOYIJQ24I6ZUWSMPCI`

Lender `GDXDSDGVLRVFN4EIZP4TXYMLKHCBN7FWATJZUYVRPUTMXLYQZY72TXGO`

### [Standard · 30 days · position #1](https://lumend-tau.vercel.app/loans/1?deployment=standard-60a516185a05c23af8c33f9b4cb4c7dcff32e9767fbcc03000ff913e3f804ba6)

[Contract creation](https://stellar.expert/explorer/testnet/tx/60a516185a05c23af8c33f9b4cb4c7dcff32e9767fbcc03000ff913e3f804ba6) · `CBCH4ZLYB2VOCEF5QNZ22G6LQGPQEUXUVJLZOKCWVLHXMTYWBDXHTN4X`

Repaid early. The original deadline was 26 January 2027 at 08:01:35 UTC.

| Time | Ledger | Signer | Transaction | Wallet change | Fee in XLM |
| --- | ---: | --- | --- | --- | ---: |
| 08:01:25 | 6466965 | Lender | [fund_offer](https://stellar.expert/explorer/testnet/tx/fbdd48f379159d449bc991c4572ba2f632f213a57bfb70f21c7dae2dcd4dd722) | -8 USDC | 0.0310661 |
| 08:01:35 | 6466967 | Borrower | [accept](https://stellar.expert/explorer/testnet/tx/26457d86ba97516a08df9b99cc73fda6b99e6fb9f3774dccc3ea7d01315e22cb) | +8 USDC, -100 XLM | 0.0624197 |
| 08:01:50 | 6466970 | Borrower | [repay](https://stellar.expert/explorer/testnet/tx/bf15c165ea2bc6779b4cf24948f998e52415fb277debdae25fbed139ed7836ce) | -4.1 USDC, +50 XLM | 0.0015691 |
| 08:02:00 | 6466972 | Borrower | [repay](https://stellar.expert/explorer/testnet/tx/4876752b2779d96a06a0adacbb0342e6c571606ee02806d8f0ac34bd32239154) | -4.1 USDC, +50 XLM | 0.0015691 |
| 08:02:05 | 6466973 | Lender | [withdraw_usdc](https://stellar.expert/explorer/testnet/tx/a1ff401704b6835fe6a4343153cfe94b6071bf04e59c9a3b6164709d51372b32) | +8.2 USDC | 0.0010785 |

### [Accelerated demo · 7 minutes · position #1](https://lumend-tau.vercel.app/loans/1?deployment=accelerated-132d1754c0730590c9191b57f8fbcb695155bf54a7c71b4eba89c4140f26ac4a)

[Contract creation](https://stellar.expert/explorer/testnet/tx/132d1754c0730590c9191b57f8fbcb695155bf54a7c71b4eba89c4140f26ac4a) · `CDME5S6XAB52NLFTM2WMYK4PXQ3KOD4FKYQFJHYSV2VYLJLYKM5N3HJK`

Funded at 08:01:40, due at 08:08:40 and claimed at 08:09:10. The 420-second term elapsed on Testnet. Only the lender signed the funding call.

| Time | Ledger | Signer | Transaction | Wallet change | Fee in XLM |
| --- | ---: | --- | --- | --- | ---: |
| 08:01:30 | 6466966 | Borrower | [post_request](https://stellar.expert/explorer/testnet/tx/4cd6f18c8e4b3f3573ca9da1764683b1824f1b72ddbc0cb3c67339a3a4f530c6) | -100 XLM | 0.0309988 |
| 08:01:40 | 6466968 | Lender | [accept](https://stellar.expert/explorer/testnet/tx/8ab23b6648d35545bd038e22ca04b49f13c8d187092930b140c7caad56b7ad61) | -8 USDC, borrower +8 USDC | 0.0031944 |
| 08:01:55 | 6466971 | Borrower | [repay](https://stellar.expert/explorer/testnet/tx/aa6884d07d423bf53665798b8725b91ea0fb1e814eed3301ed2c192bb3a0a7aa) | -4.1 USDC, +50 XLM | 0.0111200 |
| 08:09:10 | 6467058 | Lender | [claim_remaining](https://stellar.expert/explorer/testnet/tx/bb880ed77fa278506442fa7c46918a1b9cfe22090d84fb963537cac16a6285f8) | +50 XLM | 0.0010563 |
| 08:09:15 | 6467059 | Lender | [withdraw_usdc](https://stellar.expert/explorer/testnet/tx/5c33bb43cc9f94e4550fb3119a8125f59636f47f0992432d322695a6516747ee) | +4.1 USDC | 0.0010787 |

### Recheck the evidence

The [contract source](https://github.com/wildanniam/lumend/tree/556b171c7360b3be9a70f1753ce117c5b7e603a2/contracts/lumend) produced both instances. The [manifest](testnet-deployments.json) identifies their shared Wasm, immutable time units, XLM and Circle Testnet USDC. With the [local setup](../README.md#run-locally), check the ten [transaction hashes](testnet-receipts.json). Public RPC keeps receipts for a limited time, about a week. After that the explorer links above still show them.

```sh
export LUMEND_DEPLOYMENTS="$(cat docs/testnet-deployments.json)"
pnpm exec tsx apps/worker/src/ops/testnet.ts verify
pnpm exec tsx apps/worker/src/proof/verify.ts docs/testnet-receipts.json
```

Both commands passed on 28 December 2026. The second also simulated a duplicate claim without submitting it, and the contract refused it with `NothingDue`.

**Test boundaries.** These loans were signed from the command line, not with a browser extension. The price drop on the landing page is illustrative. No real funds or customers were involved.

## Collect public receipts

Use the [verified deployment manifest](deploy-testnet.md) and record the tested source revision. Run [wallet preflight](../README.md#check-testnet-accounts) with the same two dedicated, single-signature Testnet accounts for both loans. Keep private keys in their wallets. Use native XLM and the Circle USDC trustline identified by the manifest.

Both loans use 100 XLM collateral, 8 USDC principal and 0.20 USDC fixed interest. Wait for confirmation after each action. Keep the ten public transaction hashes in this order.

| Step | Standard, 30 days | Accelerated demo, 7 minutes |
| --- | --- | --- |
| 1 | Lender funds an offer | Borrower posts a request, then disconnects |
| 2 | Borrower accepts | Lender accepts alone |
| 3 | Borrower repays 4.10 USDC and recovers 50 XLM | Borrower reconnects and does the same |
| 4 | Borrower repays another 4.10 USDC and recovers 50 XLM before maturity | Lender claims 50 XLM at or after the deadline |
| 5 | Lender withdraws 8.20 USDC | Lender withdraws 4.10 USDC |

Use the confirmed funding time for step 2. The Accelerated deadline is 420 seconds later. Keep funding, deadline and claim times visible even when the video skips the wait. For a recoverable failure, reject a wallet prompt before signing, confirm no transaction was submitted, then retry. Record the rejection separately. A receipt alone cannot demonstrate disconnection or prompt behavior.

## Verify without a wallet

From a [clean checkout](../README.md#run-locally), save a JSON file at `.tools/receipts.json`. Replace every placeholder with the corresponding 64-character lowercase transaction hash.

```json
{
  "Standard": ["A1", "A2", "A3", "A4", "A5"],
  "Accelerated": ["B1", "B2", "B3", "B4", "B5"]
}
```

```sh
export LUMEND_DEPLOYMENTS="$(cat .tools/deployments.candidate.json)"
pnpm exec tsx apps/worker/src/proof/verify.ts .tools/receipts.json > .tools/rehearsal.json
```

The verifier reads public Testnet RPC and simulates one unsigned duplicate claim. It never signs or submits. A zero exit produces a report with Testnet links, both deployments, position IDs, participants, ledger order, timestamps in Unix seconds and all five position revisions per loan. It requires one actor signature and source-account authorization for each invocation, including the lender funding the request alone. It checks the live final positions and requires the simulated duplicate claim to return `NothingDue`.

`walletDeltas` comes from operation metadata for existing accounts and USDC trustlines. Divide by 10,000,000 for XLM or USDC. Deduct `feeStroops` separately from the actor's XLM change using the same scale. These changes exclude unrelated account activity. The verifier expects direct invocations without fee bumps.

Save the report promptly with the manifest, inputs and revision. Missing or expired receipts, an archived position, a Testnet reset or an inconclusive simulation leave the proof incomplete. Keep prior reports labelled as historical. Attribute any price chart to its source or label it illustrative. Self-funded tests do not establish borrower or lender demand.

## Compare terms with no wallet

On a local build without a deployment, open both **Borrow USDC** and **Lend USDC**. Enter 80 USDC principal, 1,000 XLM collateral and 2 USDC fixed interest. Select Standard, 30 days, and leave the listing window at 24 hours. Both sides should show 2.5% for the term and 82 USDC due. Only the escrowed asset differs. Neither preview can be submitted.

For a comprehension check, ask each participant what happens if XLM falls, if the borrower pays 41 USDC and if the deadline passes. A price move does not sell the collateral. Half repayment returns 500 XLM. At maturity the lender can claim the remaining 500 XLM and can withdraw the 41 USDC separately. At an illustrative 0.06 USDC per XLM this is 71 USDC in total before fees, a 9 USDC loss against principal. Ask whether they would accept that cost or lock their funds, and record objections only with consent.

**Market validation remains open.** No borrower or lender interviews have been conducted. The example verifies what the app displays. It gives no evidence about comprehension, willingness to pay or available liquidity.
