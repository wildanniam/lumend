import type { Deployment } from "@lumend/shared"
import { readInstance, verifyDeployment } from "@lumend/shared/deployment"
import { decodePosition, decodePositionChanged } from "@lumend/shared/events"
import { Contract, rpc, xdr } from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"
import type { IndexedEvent, Snapshot, Source } from "./source.js"

// Stellar RPC 30 getEvents uses a zero-padded TOID and event index. A full
// page returns the final event's ID. A completed scan sets both indexes to max.
// https://github.com/stellar/stellar-rpc/blob/6b6ec60c8bde5a93984b6290065d3882d384b25d/cmd/stellar-rpc/internal/methods/get_events.go#L251-L269
function parseCursor(value: string) {
  if (!/^\d{19}-\d{10}$/.test(value)) throw new Error("Invalid event cursor")
  const toid = BigInt(value.slice(0, 19))
  const offset = Number(value.slice(20))
  if (offset > 0xffffffff) throw new Error("Invalid event offset")
  return {
    ledger: Number(toid >> 32n),
    complete: (toid & 0xffffffffn) === 0xffffffffn && offset === 0xffffffff,
  }
}

function eventFor(deployment: Deployment, e: Api.EventResponse): IndexedEvent | undefined {
  if (e.inSuccessfulContractCall === false) return
  const change = decodePositionChanged(deployment.contractId, e)
  if (!change) return
  if (
    !/^[a-f0-9]{64}$/.test(e.txHash) ||
    Date.parse(e.ledgerClosedAt) / 1000 !== Number(change.timestamp)
  ) {
    throw new Error("Inconsistent Lumend transaction evidence")
  }
  return {
    eventId: e.id,
    ledger: e.ledger,
    txHash: e.txHash,
    change,
    raw: {
      topic: e.topic.map((value) => value.toXdr("base64")),
      value: e.value.toXdr("base64"),
    },
  }
}

async function closeTime(server: rpc.Server, end: number, page: Api.GetEventsResponse) {
  const headTime = Number(page.latestLedgerCloseTime)
  if (end === page.latestLedger && Number.isSafeInteger(headTime) && headTime > 0) return headTime
  const { ledgers } = await server.getLedgers({ startLedger: end, pagination: { limit: 1 } })
  const ledger = ledgers[0]
  const time = Number(ledger?.ledgerCloseTime)
  if (ledger?.sequence !== end || !Number.isSafeInteger(time) || time <= 0) {
    throw new Error("Missing covered ledger close time")
  }
  return time
}

async function scan(
  server: rpc.Server,
  deployment: Deployment,
  start: number,
  end: number,
  minHead: number,
) {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < deployment.deploymentLedger ||
    end < start
  ) {
    throw new RangeError("Invalid ledger range")
  }
  const events: IndexedEvent[] = []
  const filters: Api.EventFilter[] = [{ type: "contract", contractIds: [deployment.contractId] }]
  let cursor = ""
  for (;;) {
    const page = await server.getEvents(
      cursor
        ? { filters, cursor, limit: 100 }
        : { filters, startLedger: start, endLedger: end + 1, limit: 100 },
    )
    const boundary = parseCursor(page.cursor)
    if (
      !Number.isSafeInteger(page.latestLedger) ||
      !Number.isSafeInteger(page.oldestLedger) ||
      page.oldestLedger < 1 ||
      page.cursor <= cursor ||
      boundary.ledger < start ||
      boundary.ledger > page.latestLedger ||
      page.latestLedger < Math.max(end, minHead) ||
      page.oldestLedger > start
    ) {
      throw new Error("RPC cursor stalled or outside retained range")
    }
    let previous = cursor
    for (const event of page.events) {
      const id = parseCursor(event.id)
      if (
        id.complete ||
        id.ledger !== event.ledger ||
        event.ledger < start ||
        event.id <= previous ||
        event.id > page.cursor
      ) {
        throw new Error("Out-of-order Stellar event")
      }
      previous = event.id
      // Continuation requests cannot include endLedger. The following batch
      // re-reads any overflow from end + 1, never from this page's cursor.
      if (event.ledger > end) continue
      const item = eventFor(deployment, event)
      if (item) events.push(item)
    }
    if (!boundary.complete && previous !== page.cursor) {
      throw new Error("Unproven RPC coverage")
    }
    cursor = page.cursor
    if (boundary.ledger > end || (boundary.complete && boundary.ledger === end)) {
      const time = await closeTime(server, end, page)
      if (events.some((e) => e.ledger === end && e.change.timestamp !== BigInt(time))) {
        throw new Error("Inconsistent covered ledger time")
      }
      return { events, cursor, closeTime: time }
    }
  }
}

function positionKey(contract: Contract, id: bigint) {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: contract.address().toScAddress(),
      durability: xdr.ContractDataDurability.persistent,
      key: xdr.ScVal.scvU64(id),
    }),
  )
}

export function createRpc(url: string, deployment: Deployment): Source {
  const server = new rpc.Server(url, { timeout: 12000 })
  const contract = new Contract(deployment.contractId)
  let verifiedHead = deployment.deploymentLedger
  return {
    async verify() {
      const health = await server.getHealth()
      const { latestLedger: head, oldestLedger: oldest } = health
      if (head < verifiedHead) throw new Error("RPC head regressed")
      await verifyDeployment(server, deployment, health)
      verifiedHead = head
      return { head, oldest }
    },
    scan: (start, end) => scan(server, deployment, start, end, verifiedHead),
    lastId: () => readInstance(server, deployment, verifiedHead),
    async snapshots(ids) {
      const rows: Snapshot[] = []
      for (let offset = 0; offset < ids.length; offset += 64) {
        const keys = ids.slice(offset, offset + 64).map((id) => positionKey(contract, id))
        const pending = new Set(keys.map((key) => key.toXdr("base64")))
        const { entries, latestLedger } = await server.getLedgerEntries(...keys)
        if (!Number.isSafeInteger(latestLedger) || latestLedger < verifiedHead) {
          throw new Error("Stale snapshot provider")
        }
        for (const { key, val, lastModifiedLedgerSeq: ledger, liveUntilLedgerSeq } of entries) {
          if (
            !pending.delete(key.toXdr("base64")) ||
            val.type !== "contractData" ||
            val.value.key.type !== "scvU64" ||
            !xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData(val.value)).equals(key) ||
            ledger === undefined ||
            !Number.isSafeInteger(ledger) ||
            ledger < deployment.deploymentLedger ||
            ledger > latestLedger
          ) {
            throw new Error("Invalid Lumend position entry")
          }
          // Unreturned or archived keys stay unresolved in the projection.
          if (liveUntilLedgerSeq !== undefined && liveUntilLedgerSeq < latestLedger) continue
          rows.push({ id: val.value.key.value, ledger, position: decodePosition(val.value.val) })
        }
      }
      return rows
    },
  }
}
