# Lumend Testnet contracts

Run from the repository root on the operator's machine. The web and worker services never need a signing identity.

## Review the build

Use the [pinned toolchain](../README.md#run-locally). The following commands use local tests and read the compiled Wasm. They do not submit transactions.

```sh
pnpm setup:stellar
pnpm check
pnpm exec tsx apps/worker/src/ops/testnet.ts plan
```

Record the source revision and the reported SHA-256. Use that exact Wasm for both profiles. To check an archived build, pass `--wasm path/to/lumend.wasm` to both plan and deploy.

## Create both instances

Run this step only after deployment approval. Use a funded **Stellar Testnet** identity saved by Stellar CLI in the local OS keychain. Replace the alias and digest below. Keep the resulting public manifest with the build.

```sh
pnpm exec tsx apps/worker/src/ops/testnet.ts deploy \
  --deployer lumend-testnet-deployer --sha256 REVIEWED_DIGEST \
  > .tools/deployments.candidate.json
```

Only a successful exit and two verified instance reports qualify the candidate for use. The command submits one upload, then creates Standard and Accelerated instances with distinct salts and the same XLM and Circle USDC asset IDs. Each manifest records its creation transaction hash, ledger, immutable time unit, contract ID and shared Wasm hash.

If interrupted, inspect the public hashes in `.tools/testnet/<deployer-address>/<wasm-hash>/`. Repeating the same command on that machine polls each recorded hash and only submits missing steps. Preserve the journal. If a hash is unconfirmed, check it on Stellar Testnet before taking any action. Remove a failed step's hash only after confirming failure or expiry without inclusion. A missing response alone does not prove failure.

Then keep the shared code on the ledger for as long as Testnet allows, about 180 days. Otherwise the first people to post or accept a loan pay that rent. On 27 December 2026 a simulation put the cost near 34 Testnet XLM.

```sh
stellar contract extend --network testnet --source-account lumend-testnet-deployer \
  --wasm-hash REVIEWED_DIGEST --durability persistent --ledgers-to-extend 3110399
```

## Verify and monitor

```sh
export LUMEND_DEPLOYMENTS="$(cat .tools/deployments.candidate.json)"
pnpm exec tsx apps/worker/src/ops/testnet.ts verify
```

Use the same manifest for the API and worker. Start each stream at its own deployment ledger and verify both health responses before exposing live actions. Run the read-only verify command regularly and before the demo. It checks the Testnet identity, profiles, asset pair and Wasm, confirms creation receipts while retained by RPC, then checks code, instances and every allocated position in batches. An older receipt requires the original deployment evidence.

The reports on stderr identify each profile's earliest expiration and remaining ledgers. Exit 2 warns below 17,280 ledgers, approximately one day at five seconds per ledger. Exit 1 indicates a failed check, including unreadable or archived entries. Investigate the reported contract and extend or restore storage as needed before verifying again. The check never sends a maintenance transaction. Ledger TTL does not change loan deadlines. After a Testnet reset, keep old receipts separate and start fresh streams with newly verified manifests.
