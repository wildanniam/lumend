import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { TESTNET, toJson } from "@lumend/shared"
import { deployments } from "@lumend/shared/manifest"
import { Contract, rpc, TransactionBuilder, xdr } from "@stellar/stellar-sdk"
import { createRpc } from "../rpc.js"
import { readReceipt } from "./receipt.js"
import { checkDuplicateClaim, checkStory, type Receipt, receiptHashes } from "./story.js"

async function verify() {
  const file = process.argv[2]
  assert(file, "Supply a receipts JSON file")
  const hashes: unknown = JSON.parse(readFileSync(file, "utf8"))
  receiptHashes(hashes)
  const manifest = deployments(process.env.LUMEND_DEPLOYMENTS)
  assert(manifest.length === 2, "Supply LUMEND_DEPLOYMENTS")
  const server = new rpc.Server(TESTNET.rpcUrl, { timeout: 15000 })
  const stories = []
  for (const deployment of manifest) {
    const { contractId, profile } = deployment
    const source = createRpc(TESTNET.rpcUrl, deployment)
    await source.verify()
    const rows: Receipt[] = []
    for (const hash of hashes[profile]) {
      console.error(`Checking ${profile} ${hash}`)
      rows.push(readReceipt(deployment, hash, await server.getTransaction(hash)))
    }
    const story = checkStory(profile, rows)
    const [snapshot] = await source.snapshots([story.id])
    assert.deepEqual(
      snapshot?.position,
      story.finalPosition,
      "Missing or inconsistent final position",
    )
    if (profile === "Accelerated") {
      const duplicate = new TransactionBuilder(await server.getAccount(story.lender), {
        fee: "100",
        networkPassphrase: TESTNET.passphrase,
      })
        .addOperation(new Contract(contractId).call("claim_remaining", xdr.ScVal.scvU64(story.id)))
        .setTimeout(60)
        .build()
      checkDuplicateClaim(await server.simulateTransaction(duplicate))
    }
    stories.push({
      deployment,
      ...story,
      transactions: rows.map((row) => ({
        ...row,
        link: `${TESTNET.horizonUrl}/transactions/${row.hash}`,
      })),
    })
  }
  const [a, b] = stories
  assert(
    a && b && a.borrower === b.borrower && a.lender === b.lender,
    "Different wallets between stories",
  )
  return {
    network: "Stellar Testnet",
    amountUnit: "0.0000001",
    timeUnit: "Unix seconds",
    authorization: "one actor signature and source authorization only",
    stories,
    duplicateClaim: "Accelerated simulation only, NothingDue, no transaction submitted",
  }
}

try {
  console.log(JSON.stringify(await verify(), toJson, 2))
} catch (error) {
  const detail =
    error instanceof assert.AssertionError
      ? error.message
      : "Check inputs, RPC retention and deployment identity"
  console.error("Incomplete Testnet evidence.", detail)
  process.exitCode = 1
}
