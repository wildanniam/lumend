import { TESTNET, parseUnits as units } from "@lumend/shared"
import { xdr } from "@stellar/stellar-sdk"
import { hashOf } from "../app/wallet/chain"
import {
  actor,
  addr,
  entry,
  escrow,
  event,
  fields,
  id,
  now,
  partiallyPaid,
  preview,
  repay,
  signer,
  simulate,
  snapshot,
  symbol,
  transaction,
  u64,
} from "../test/fixtures/wallet"

// The SDK decodes both header and close metadata. No captured RPC responses.
function ledger(sequence: number, close: number) {
  const hash = new Uint8Array(32)
  const ledgerHeader = new xdr.LedgerHeaderHistoryEntry({
    hash,
    ext: xdr.LedgerHeaderHistoryEntryExt.v0(),
    header: new xdr.LedgerHeader({
      ledgerVersion: TESTNET.protocolVersion,
      ledgerSeq: sequence,
      baseFee: 100,
      baseReserve: 5000000,
      previousLedgerHash: hash,
      txSetResultHash: hash,
      bucketListHash: hash,
      skipList: Array(4).fill(hash),
      totalCoins: 0n,
      feePool: 0n,
      inflationSeq: 0,
      idPool: 0n,
      maxTxSetSize: 100,
      ext: xdr.LedgerHeaderExt.v0(),
      scpValue: new xdr.StellarValue({
        txSetHash: hash,
        closeTime: BigInt(close),
        upgrades: [],
        ext: xdr.StellarValueExt.stellarValueBasic(),
      }),
    }),
  })
  const metadata = xdr.LedgerCloseMeta.v0(
    new xdr.LedgerCloseMetaV0({
      ledgerHeader,
      txSet: new xdr.TransactionSet({ previousLedgerHash: hash, txs: [] }),
      txProcessing: [],
      upgradesProcessing: [],
      scpInfo: [],
    }),
  )
  return {
    sequence,
    ledgerCloseTime: String(close),
    headerXdr: ledgerHeader.toXdr("base64"),
    metadataXdr: metadata.toXdr("base64"),
  }
}

const sim = simulate(preview(repay))
const signed = transaction(preview(repay))
export const expected = signed.toXdr()
signed.sign(signer)
export const envelope = signed.toXdr()
export const txHash = hashOf(signed)

export function rpc(
  method: string,
  params: { keys: string[]; transaction: string; hash: string },
  confirmed: boolean,
) {
  const latestLedger = confirmed ? 81 : 80
  const close = confirmed ? now + 1 : now
  const health = {
    status: "healthy",
    oldestLedger: 20,
    latestLedger,
    latestLedgerCloseTime: String(close),
    ledgerRetentionWindow: latestLedger - 19,
  }
  switch (method) {
    case "getHealth":
      return health
    case "getNetwork":
      return { passphrase: TESTNET.passphrase, protocolVersion: String(TESTNET.protocolVersion) }
    case "getLedgers":
      return { ...health, ledgers: [ledger(latestLedger, close)] }
    case "getLedgerEntries":
      return {
        latestLedger,
        entries: params.keys.map((key) => {
          const parsed = xdr.LedgerKey.fromXdr(key, "base64")
          const val = confirmed
            ? entry(
                parsed,
                partiallyPaid,
                6n,
                units("1000") + partiallyPaid.released - BigInt(signed.fee),
                units("20") - partiallyPaid.paid,
              )
            : entry(parsed)
          return { key, xdr: val.toXdr("base64"), lastModifiedLedgerSeq: latestLedger }
        }),
      }
    case "simulateTransaction":
      return {
        latestLedger,
        minResourceFee: sim.minResourceFee,
        transactionData: sim.transactionData.build().toXdr("base64"),
        results: [
          {
            auth: sim.result.auth.map((auth) => auth.toXdr("base64")),
            xdr: sim.result.retval.toXdr("base64"),
          },
        ],
        events: [],
      }
    case "sendTransaction":
      if (params.transaction !== envelope) throw Error("Unexpected signed transaction")
      return { ...health, status: "PENDING", hash: txHash }
    case "getTransaction": {
      if (params.hash !== txHash) throw Error("Unexpected transaction hash")
      if (!confirmed) return { ...health, status: "NOT_FOUND" }
      const change = event(
        escrow,
        [symbol("v1"), symbol("repay"), u64(BigInt(id))],
        fields({
          actor: addr(actor),
          position: snapshot(partiallyPaid),
          timestamp: u64(BigInt(close)),
        }),
      )
      return {
        ...health,
        status: "SUCCESS",
        txHash,
        ledger: latestLedger,
        applicationOrder: 1,
        feeBump: false,
        envelopeXdr: envelope,
        createdAt: String(close),
        events: { contractEventsXdr: [[change.toXdr("base64")]], transactionEventsXdr: [] },
        resultXdr: new xdr.TransactionResult({
          feeCharged: 1000n,
          result: xdr.TransactionResultResult.txSuccess([]),
          ext: xdr.TransactionResultExt.v0(),
        }).toXdr("base64"),
        resultMetaXdr: xdr.TransactionMeta.operations([]).toXdr("base64"),
      }
    }
    default:
      throw Error(`Unexpected RPC method ${method}`)
  }
}
