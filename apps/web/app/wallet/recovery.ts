import { type Deployment, positionId, roles, TESTNET } from "@lumend/shared"
import { decodePositionChanged } from "@lumend/shared/events"
import { Contract, StrKey, Transaction, xdr } from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"
import { hashOf, type Prepared, readPosition, server } from "./chain"
import type { Receipt } from "./types"

export type Pending = Receipt & {
  network: string
  account: string
  deployment: string
  contractId: string
  expiresAt: number
  fromLedger: number
  sequence: string
}

export function keyFor(d: Deployment, actor: string) {
  return ["lumend", "testnet", d.deployment, d.contractId, d.deploymentHash, actor].join(":")
}

export function pending(d: Deployment, actor: string, storage: Storage): Pending | null {
  const value = storage.getItem(keyFor(d, actor))
  if (value === null) return null
  const item: Pending = JSON.parse(value)
  if (
    !item ||
    item.network !== TESTNET.passphrase ||
    item.account !== actor ||
    item.contractId !== d.contractId ||
    item.deployment !== d.deployment ||
    !Object.hasOwn(roles, item.action) ||
    !/^[a-f0-9]{64}$/.test(item.hash) ||
    !Number.isSafeInteger(item.expiresAt) ||
    !Number.isSafeInteger(item.fromLedger) ||
    !/^[0-9]+$/.test(item.sequence) ||
    (item.id !== null && positionId(item.id) !== item.id)
  )
    throw Error(
      "The saved transaction record is invalid. Check your Stellar receipts before continuing.",
    )
  return item
}

export async function submit(
  d: Deployment,
  tx: Transaction,
  review: Prepared,
  storage: Storage,
  notify: (receipt: Pending) => void,
) {
  if (pending(d, tx.source, storage))
    throw Error("A transaction is already pending. Check its hash first.")
  const { intent, expiresAt } = review.preview
  const item: Pending = {
    account: tx.source,
    deployment: d.deployment,
    contractId: d.contractId,
    network: d.network,
    hash: hashOf(tx),
    id: "id" in intent ? intent.id : null,
    revision: null,
    ledger: null,
    fromLedger: review.ledger,
    expiresAt,
    action: intent.action,
    sequence: tx.sequence,
  }
  // No signed XDR or keys in storage. Do not send at all if persistence fails.
  storage.setItem(keyFor(d, tx.source), JSON.stringify(item))
  notify(item)
  // Even on a lost response or DUPLICATE there is one path forward: read by hash.
  await server.sendTransaction(tx).catch(() => null)
}

export type Resolution = {
  status: "pending" | "confirmed" | "error"
  receipt: Receipt
  error: string | null
}

function confirmed(
  d: Deployment,
  item: Pending,
  tx: Api.GetSuccessfulTransactionResponse,
): Receipt {
  const events = tx.events.contractEventsXdr.flat()
  if (!events.length && tx.resultMetaXdr.type === "v4")
    events.push(...tx.resultMetaXdr.value.operations.flatMap((operation) => operation.events))
  const event = events.find(
    (e) =>
      e.type.name === "contract" &&
      e.contractId &&
      StrKey.encodeContract(e.contractId.value) === d.contractId,
  )
  if (!event) throw Error("Waiting for the transaction event.")
  const change = decodePositionChanged(d.contractId, {
    contractId: new Contract(d.contractId),
    type: "contract",
    topic: event.body.value.topics,
    value: event.body.value.data,
  })
  if (
    !change ||
    change.actor !== item.account ||
    change.topics[1] !== item.action ||
    (item.id !== null && item.id !== String(change.topics[2]))
  )
    throw Error("Waiting for matching transaction evidence.")
  return {
    hash: item.hash,
    action: item.action,
    id: String(change.topics[2]),
    ledger: tx.ledger,
    revision: String(change.position.revision),
    updated: { position: change.position, ledger: tx.ledger, closeTime: Number(change.timestamp) },
  }
}

export async function resolve(d: Deployment, item: Pending): Promise<Resolution> {
  const tx = await server.getTransaction(item.hash)
  if (tx.status === "SUCCESS" || tx.status === "FAILED") {
    const result = new Transaction(tx.envelopeXdr.toXdr("base64"), TESTNET.passphrase)
    if (new xdr.Hash(result.hash()).toString() !== item.hash || result.source !== item.account)
      throw Error("Unexpected transaction envelope.")
  }
  if (tx.status === "SUCCESS")
    return { status: "confirmed", receipt: confirmed(d, item, tx), error: null }
  const receipt: Receipt = { ...item }
  // Inspect a known position independently. Observing a newer revision is not
  // evidence that *our* hash caused the change.
  if (item.id) receipt.updated = await readPosition(d, item.id).catch(() => undefined)
  if (tx.status === "FAILED")
    return {
      status: "error",
      receipt,
      error: "Stellar rejected the transaction. Refresh the position before a new review.",
    }
  if (Number(tx.latestLedgerCloseTime) > item.expiresAt && (!item.id || receipt.updated)) {
    const retained = tx.oldestLedger <= item.fromLedger
    const unspent =
      !retained && (await server.getAccountEntry(item.account)).seqNum < BigInt(item.sequence)
    if (retained || unspent)
      return {
        status: "error",
        receipt,
        error: "The transaction expired without confirmation. Check current terms before retrying.",
      }
    return {
      status: "pending",
      receipt,
      error: "Receipt outside RPC history. Verify activity in Stellar Lab before continuing.",
    }
  }
  return { status: "pending", receipt, error: null }
}
