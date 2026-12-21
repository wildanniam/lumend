# Rehearse and verify two Lumend loans

This is a procedure. A successful local Wasm run demonstrates contract behavior. Only confirmed Stellar Testnet transactions count as Testnet evidence.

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
