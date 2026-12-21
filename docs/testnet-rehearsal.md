# Rehearse and verify two Lumend loans

## Verified on 21 December 2026

Open either position below without connecting a wallet. Each shows a past Stellar Testnet loan. Two dedicated CLI signers ran the transactions. Each row links to a confirmed transaction. Amounts are wallet changes, with the network fee charged separately to the signer. Times are UTC.

Borrower `GCUU3E2X4ABW7WE2GCCTRI22PDT5VLTK5FYHMSVOYIJQ24I6ZUWSMPCI`

Lender `GDXDSDGVLRVFN4EIZP4TXYMLKHCBN7FWATJZUYVRPUTMXLYQZY72TXGO`

### [Standard · 30 days · position #1](https://lumend-tau.vercel.app/loans/1?deployment=standard-1768910b71459a72a0252ca063ab1553ce8a5cde13aaf121d2a9e6b4a1980d55)

[Contract creation](https://stellar.expert/explorer/testnet/tx/1768910b71459a72a0252ca063ab1553ce8a5cde13aaf121d2a9e6b4a1980d55) · `CCNU624RBZLAHYY4E62MVTP3W2POGZHHS7TAMCTLI5SSXGJ3XZMLO4YD`

Repaid early. The original deadline was 20 January 2027 at 15:52:22 UTC.

| Time | Ledger | Signer | Transaction | Wallet change | Fee in XLM |
| --- | ---: | --- | --- | --- | ---: |
| 15:51:17 | 6368924 | Lender | [fund_offer](https://stellar.expert/explorer/testnet/tx/60ca8e3c3cecfc493fe75b8e9e68eebe3fa67b9901a1e6e9841f99223f049f4d) | -8 USDC | 14.7822737 |
| 15:52:22 | 6368937 | Borrower | [accept](https://stellar.expert/explorer/testnet/tx/98d7a57bd3ab9e867d4b10f63d8d398829a1b1aba45697594b101f02a2e9c849) | +8 USDC, -100 XLM | 53.1519635 |
| 15:52:32 | 6368939 | Borrower | [repay](https://stellar.expert/explorer/testnet/tx/2cb172b2a94ba68ff0bdfe4df018fbdc97aeca7f43339b0456fc65e8bbc479bf) | -4.1 USDC, +50 XLM | 0.0015728 |
| 15:52:47 | 6368942 | Borrower | [repay](https://stellar.expert/explorer/testnet/tx/42ff3bc742fb2425d13b7f587b4224b4602ecbb8ee08734b14914ded174bb2b3) | -4.1 USDC, +50 XLM | 0.0015728 |
| 15:52:57 | 6368944 | Lender | [withdraw_usdc](https://stellar.expert/explorer/testnet/tx/ff3d5bc83db4cdc647a32df8d635eebfb0395c7209f6a9b90aac1e7980a37a98) | +8.2 USDC | 0.0010822 |

### [Accelerated demo · 7 minutes · position #1](https://lumend-tau.vercel.app/loans/1?deployment=accelerated-cfa41305aa249b3adf5ec940e8076eaec1324e54825be6b3714b912a79fdabd4)

[Contract creation](https://stellar.expert/explorer/testnet/tx/cfa41305aa249b3adf5ec940e8076eaec1324e54825be6b3714b912a79fdabd4) · `CDMMRD4XYCN2KZAXZ3RDKY2WPQL7UBYJULNX6KPEXQBVZKVA6QBHEXHS`

Funded at 15:53:27, due at 16:00:27 and claimed at 16:00:47. The 420-second term elapsed on Testnet. The borrower’s signing process exited after posting. Only the lender signed the funding call.

| Time | Ledger | Signer | Transaction | Wallet change | Fee in XLM |
| --- | ---: | --- | --- | --- | ---: |
| 15:53:12 | 6368947 | Borrower | [post_request](https://stellar.expert/explorer/testnet/tx/14cd2121b6d73ea9c05baa33072432cb431cc333d56ccc3b13fc9efcee2732ef) | -100 XLM | 0.2579375 |
| 15:53:27 | 6368950 | Lender | [accept](https://stellar.expert/explorer/testnet/tx/29d439648bfc314e240d0fc8a129b5bb3634b215494e46a114d58044497e4851) | -8 USDC, borrower +8 USDC | 0.0187378 |
| 15:53:42 | 6368953 | Borrower | [repay](https://stellar.expert/explorer/testnet/tx/a626337b2b9b6693cc9dd61ea31f2007b642a944ec91b550a04003ef97c0aef8) | -4.1 USDC, +50 XLM | 0.0836436 |
| 16:00:47 | 6369038 | Lender | [claim_remaining](https://stellar.expert/explorer/testnet/tx/dbe40f8aa7d72a94c71e5eefa0989751ad832168db92df7e4d86eedbf21c70d9) | +50 XLM | 0.0010598 |
| 16:01:02 | 6369041 | Lender | [withdraw_usdc](https://stellar.expert/explorer/testnet/tx/7243b0f8d861e550b945605bcdaa658df19b40db118791f3bbf54dedde001fd2) | +4.1 USDC | 0.0010822 |

### Recheck the evidence

The [contract source](https://github.com/wildanniam/lumend/tree/3438bad8c666ca158a9725e4a04e8512962d9c6a/contracts/lumend) produced both instances. The [manifest](testnet-deployments.json) identifies their shared Wasm, immutable time units, XLM and Circle Testnet USDC. From the [local setup](../README.md#run-locally), check the ten [transaction hashes](testnet-receipts.json) while the RPC still retains the receipts.

```sh
export LUMEND_DEPLOYMENTS="$(cat docs/testnet-deployments.json)"
pnpm exec tsx apps/worker/src/ops/testnet.ts verify
pnpm exec tsx apps/worker/src/proof/verify.ts docs/testnet-receipts.json
```

At ledger 6368919 the borrower had 9,997.5811843 spendable XLM and 2 USDC. The lender had 9,989.312022 spendable XLM and 20 USDC. Both had authorized trustlines and 1.5 XLM reserved. The borrower's fees totaled 53.4966902 XLM and the lender's 14.8042357 XLM. Final balances including reserves matched Horizon at 9,895.5844941 XLM and 5.70 USDC for the borrower and 10,026.0077863 XLM and 16.30 USDC for the lender.

**Test boundaries.** A controlled refusal before the first signature left the sequence unchanged. A fresh review then succeeded. Each transaction used a separate CLI signing process. Real browser extension signing was not tested. Two unsigned Testnet simulations rejected an early claim (`TooEarly`) and a duplicate claim (`NothingDue`). Neither submitted a transaction. The price drop on the landing page is illustrative. No real funds or customers were involved.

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
