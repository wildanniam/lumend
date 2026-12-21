import assert from "node:assert/strict"
import { type Deployment, TESTNET } from "@lumend/shared"
import { decodePositionChanged } from "@lumend/shared/events"
import {
  Address,
  Asset,
  Contract,
  Keypair,
  StrKey,
  Transaction,
  type xdr,
} from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"
import type { Receipt } from "./story.js"

const usdc = new Asset("USDC", TESTNET.usdcIssuer).toTrustLineXdrObject()

// Operation metadata excludes the fee charge and Soroban refund. Both demo
// wallets already exist and have a USDC trustline before the first transaction.
export function walletDeltas(changes: xdr.LedgerEntryChange[]) {
  const before = new Map<string, bigint>()
  const result: Record<string, bigint> = {}
  for (const change of changes) {
    if (change.type !== "ledgerEntryState" && change.type !== "ledgerEntryUpdated") continue
    const data = change.value.data
    if (data.type !== "account" && data.type !== "trustline") continue
    if (data.type === "trustline" && !data.value.asset.equals(usdc)) continue
    const key = `${data.type === "account" ? "XLM" : "USDC"}:${StrKey.encodeEd25519PublicKey(data.value.accountId.value.value)}`
    if (change.type === "ledgerEntryState") {
      assert(!before.has(key), "Repeated initial balance")
      before.set(key, data.value.balance)
    } else {
      const start = before.get(key)
      assert(start !== undefined, "Missing initial balance")
      before.delete(key)
      const delta = data.value.balance - start
      if (delta !== 0n) result[key] = (result[key] ?? 0n) + delta
    }
  }
  assert.equal(before.size, 0, "Missing closing balance")
  return result
}

export function oneEvent(contractId: string, events: xdr.ContractEvent[]) {
  const business = events.filter(
    (e) =>
      e.type.name === "contract" &&
      e.contractId &&
      StrKey.encodeContract(e.contractId.value) === contractId,
  )
  const event = business[0]
  assert(business.length === 1 && event, "Expected one Lumend business event")
  const { topics, data } = event.body.v0
  const change = decodePositionChanged(contractId, {
    type: "contract",
    contractId: new Contract(contractId),
    topic: topics,
    value: data,
  })
  assert(change)
  return change
}

export function signedEnvelope(envelope: xdr.TransactionEnvelope, hash: string, actor: string) {
  const tx = new Transaction(envelope, TESTNET.passphrase)
  const signature = tx.signatures[0]
  assert.equal(Buffer.from(tx.hash()).toString("hex"), hash, "Envelope hash mismatch")
  assert(
    tx.source === actor &&
      tx.signatures.length === 1 &&
      signature &&
      Keypair.fromPublicKey(tx.source).verify(tx.hash(), signature.signature),
    "Expected a single signature from the event actor",
  )
  return tx
}

export function readReceipt(
  deployment: Deployment,
  hash: string,
  r: Api.GetTransactionResponse,
): Receipt {
  assert(r.status === "SUCCESS", "Transaction failed or outside RPC retention")
  assert(
    r.resultXdr.result.type === "txSuccess" &&
      r.ledger >= deployment.deploymentLedger &&
      r.resultMetaXdr.type === "v4" &&
      r.feeBump === false,
    "Unsupported receipt",
  )
  const meta = r.resultMetaXdr.value.operations[0]
  assert(meta && r.resultMetaXdr.value.operations.length === 1, "Expected one operation")
  const change = oneEvent(deployment.contractId, meta.events)
  assert.equal(change.timestamp, BigInt(r.createdAt), "Ledger and event time disagree")
  const tx = signedEnvelope(r.envelopeXdr, hash, change.actor)
  const op = tx.operations[0]
  assert(
    tx.operations.length === 1 &&
      op?.type === "invokeHostFunction" &&
      !op.source &&
      op.func.type === "hostFunctionTypeInvokeContract",
    "Expected direct invocation",
  )
  assert.equal(
    Address.fromScAddress(op.func.value.contractAddress).toString(),
    deployment.contractId,
  )
  assert.equal(op.func.value.functionName.toString(), change.topics[1])
  assert(
    op.auth?.length &&
      op.auth.every((a) => a.credentials.type === "sorobanCredentialsSourceAccount"),
    "Expected source-account authorization only",
  )
  return {
    hash,
    ledger: r.ledger,
    order: r.applicationOrder,
    feeStroops: r.resultXdr.feeCharged,
    change,
    walletDeltas: walletDeltas(meta.changes),
  }
}
