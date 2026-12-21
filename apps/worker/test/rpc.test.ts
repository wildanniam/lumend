import assert from "node:assert/strict"
import { test } from "node:test"
import { type Deployment, TESTNET } from "@lumend/shared"
import { Contract, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"
import { createRpc } from "../src/rpc.js"

const deployment: Deployment = {
  deployment: "fixture",
  network: TESTNET.passphrase,
  profile: "Standard",
  secondsPerUnit: 86400,
  eventVersion: "v1",
  deploymentLedger: 4,
  contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
  wasmHash: "17".repeat(32),
  deploymentHash: "34".repeat(32),
  xlmContractId: TESTNET.xlmContractId,
  usdcContractId: TESTNET.usdcContractId,
  usdcIssuer: TESTNET.usdcIssuer,
}
const source = () => createRpc("https://fixture.invalid", deployment)
const emitter = new Contract(deployment.contractId)
const sc = xdr.ScVal
const timestamp = 1_800_000_000
const id = 2n ** 64n - 1n
const actor = new Contract(TESTNET.usdcContractId).address().toScVal()
const zero = nativeToScVal(0n, { type: "i128" })
function fields(values: Record<string, xdr.ScVal>) {
  return Object.entries(values)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, val]) => new xdr.ScMapEntry({ key: sc.scvSymbol(key), val }))
}

function position(cancelled = false) {
  return sc.scvMap(
    fields({
      kind: sc.scvVec([sc.scvSymbol("Offer")]),
      maker: actor,
      revision: sc.scvU64(cancelled ? 2n : 1n),
      terms: sc.scvMap(
        fields({
          principal: nativeToScVal(80000000n, { type: "i128" }),
          interest: nativeToScVal(2000000n, { type: "i128" }),
          collateral: nativeToScVal(1000000000n, { type: "i128" }),
          term: sc.scvU32(7),
          listing_seconds: sc.scvU64(86400n),
        }),
      ),
      posted_at: sc.scvU64(BigInt(timestamp)),
      expires_at: sc.scvU64(BigInt(timestamp + 86400)),
      cancelled: sc.scvBool(cancelled),
      refunded: sc.scvBool(false),
      borrower: sc.scvVoid(),
      lender: sc.scvVoid(),
      accepted_at: sc.scvVoid(),
      due_at: sc.scvVoid(),
      claimed_xlm: zero,
      paid: zero,
      withdrawn: zero,
      released: zero,
    }),
  )
}

function marker(ledger: number, index?: number) {
  const toid = (BigInt(ledger) << 32n) + (index === undefined ? 0xffffffffn : 4096n)
  return `${toid.toString().padStart(19, "0")}-${String(index ?? 0xffffffff).padStart(10, "0")}`
}

function event(index: number, ledger = 10): Api.EventResponse {
  return {
    type: "contract",
    contractId: emitter,
    txHash: "12".repeat(32),
    id: marker(ledger, index),
    ledger,
    ledgerClosedAt: new Date(timestamp * 1000).toISOString(),
    transactionIndex: 1,
    operationIndex: 0,
    topic: [sc.scvSymbol("v1"), sc.scvSymbol(index === 0 ? "fund_offer" : "cancel"), sc.scvU64(id)],
    value: sc.scvMap(
      fields({ position: position(index > 0), actor, timestamp: sc.scvU64(BigInt(timestamp)) }),
    ),
  }
}
function page(
  cursor: string,
  events: Api.EventResponse[] = [],
  latestLedger = 10,
): Api.GetEventsResponse {
  return {
    cursor,
    events,
    oldestLedger: 1,
    latestLedger,
    oldestLedgerCloseTime: String(timestamp - 45),
    latestLedgerCloseTime: String(timestamp),
  }
}

test("short pages continue by cursor alone, including a byte cut within one transaction", async (t) => {
  const first = event(0),
    second = event(1)
  const replies = [
    page(marker(9)),
    page(first.id, [first]),
    page(second.id, [second]),
    page(marker(10)),
  ]
  const calls: Api.GetEventsRequest[] = []
  t.mock.method(rpc.Server.prototype, "getEvents", async (request: Api.GetEventsRequest) => {
    calls.push(request)
    const response = replies.shift()
    assert(response)
    return response
  })
  const result = await source().scan(5, 10)
  const base = { filters: [{ type: "contract", contractIds: [deployment.contractId] }], limit: 100 }
  assert.deepEqual(calls, [
    { ...base, startLedger: 5, endLedger: 11 },
    ...[marker(9), first.id, second.id].map((cursor) => ({ ...base, cursor })),
  ])
  assert.deepEqual(
    result.events.map((e) => [e.eventId, e.txHash, e.change.position.revision, e.change.topics[2]]),
    [
      [first.id, first.txHash, 1n, id],
      [second.id, first.txHash, 2n, id],
    ],
  )
  assert.deepEqual(result.events[0]?.raw, {
    topic: first.topic.map((x) => x.toXdr("base64")),
    value: first.value.toXdr("base64"),
  })
  assert.equal(result.closeTime, timestamp)
  assert.equal(result.cursor, marker(10))
})

test("continuation can cross the bound, but never advances the covered time to the provider head", async (t) => {
  const first = event(0)
  const overflow = { ...event(1, 11), value: sc.scvVoid() }
  const replies = [page(first.id, [first]), page(overflow.id, [overflow], 12)]
  t.mock.method(rpc.Server.prototype, "getEvents", async () => replies.shift())
  t.mock.method(rpc.Server.prototype, "getLedgers", async (request: Api.GetLedgersRequest) => {
    assert.deepEqual(request, { startLedger: 10, pagination: { limit: 1 } })
    return { ledgers: [{ sequence: 10, ledgerCloseTime: String(timestamp) }] }
  })
  const result = await source().scan(8, 10)
  assert.deepEqual(
    result.events.map((e) => e.eventId),
    [first.id],
  )
  assert.equal(result.closeTime, timestamp)
})

test("empty historical coverage requires the exact covered ledger's close time", async (t) => {
  t.mock.method(rpc.Server.prototype, "getEvents", async () => page(marker(8), [], 10))
  const ledgers = [
    { sequence: 8, ledgerCloseTime: "1799999990" },
    { sequence: 9, ledgerCloseTime: "1799999995" },
    { sequence: 8, ledgerCloseTime: "NaN" },
  ]
  t.mock.method(rpc.Server.prototype, "getLedgers", async () => ({ ledgers: [ledgers.shift()] }))
  assert.deepEqual(await source().scan(6, 8), {
    events: [],
    cursor: marker(8),
    closeTime: timestamp - 10,
  })
  for (let i = 0; i < 3; i++) await assert.rejects(source().scan(6, 8), /close time/)
})

test("stuck, malformed, unsupported and out-of-order pages fail closed", async (t) => {
  const first = event(0)
  const other = event(1)
  const replies = [
    page(marker(9)),
    page(marker(9)),
    page("invalid"),
    page(first.id),
    page(marker(10), [other, first]),
    page(marker(10), [{ ...first, ledger: 8 }]),
    page(marker(10), [{ ...first, topic: [sc.scvSymbol("v2"), ...first.topic.slice(1)] }]),
    page(marker(10), [{ ...first, ledgerClosedAt: "2026-12-01T00:00:00Z" }]),
    { ...page(marker(10), [first]), latestLedgerCloseTime: String(timestamp + 5) },
    page(marker(9), [], 9),
    { ...page(marker(10)), oldestLedger: 6 },
  ]
  t.mock.method(rpc.Server.prototype, "getEvents", async () => replies.shift())
  for (const failure of [
    /stalled/,
    /Invalid event cursor/,
    /Unproven/,
    /order/,
    /order/,
    /Unsupported/,
    /evidence/,
    /covered ledger time/,
    /retained/,
    /retained/,
  ]) {
    await assert.rejects(source().scan(5, 10), failure)
  }
  assert.equal(replies.length, 0)
})

test("legacy reverts, system entries and other emitters cannot credit a payment", async (t) => {
  t.mock.method(rpc.Server.prototype, "getEvents", async () =>
    page(marker(10), [
      { ...event(0), inSuccessfulContractCall: false },
      { ...event(1), type: "system" },
      { ...event(2), contractId: new Contract(TESTNET.xlmContractId) },
    ]),
  )
  assert.deepEqual((await source().scan(5, 10)).events, [])
})

function entry(key: xdr.LedgerKey, val: xdr.ScVal) {
  assert(key.type === "contractData")
  return {
    key,
    lastModifiedLedgerSeq: 7,
    liveUntilLedgerSeq: 20,
    val: xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({ ...key.value, ext: xdr.ExtensionPoint.v0(), val }),
    ),
  }
}

test("bounded snapshot reads preserve large keys and omit missing and archived values", async (t) => {
  const sizes: number[] = []
  t.mock.method(rpc.Server.prototype, "getLedgerEntries", async (...keys: xdr.LedgerKey[]) => {
    sizes.push(keys.length)
    const [first, second] = keys
    assert(first)
    const entries = [entry(first, position())]
    if (second) entries.unshift({ ...entry(second, position()), liveUntilLedgerSeq: 9 })
    return { latestLedger: 10, entries }
  })
  const ids = [...Array.from({ length: 64 }, (_, i) => BigInt(i + 1)), id]
  const rows = await source().snapshots(ids)
  assert.deepEqual(sizes, [64, 1])
  assert.deepEqual(
    rows.map((x) => [x.id, x.position.terms.principal, x.ledger]),
    [
      [1n, 80000000n, 7],
      [id, 80000000n, 7],
    ],
  )
})

test("duplicate and unrelated snapshot records cannot overwrite a different position", async (t) => {
  t.mock.method(rpc.Server.prototype, "getLedgerEntries", async (...keys: xdr.LedgerKey[]) => {
    const [first, second] = keys
    assert(first && second)
    return {
      latestLedger: 10,
      entries: [entry(first, position()), { ...entry(first, position()), key: second }],
    }
  })
  await assert.rejects(source().snapshots([1n, 2n]), /Invalid Lumend position entry/)
  await assert.rejects(source().snapshots([1n, 1n]), /Invalid Lumend position entry/)
})

test("reject a lagging backend after checking a deployment beyond receipt retention", async (t) => {
  const config = sc.scvMap(
    fields({
      profile: sc.scvVec([sc.scvSymbol("Standard")]),
      seconds_per_unit: sc.scvU32(86400),
      xlm: new Contract(TESTNET.xlmContractId).address().toScVal(),
      usdc: new Contract(TESTNET.usdcContractId).address().toScVal(),
      version: sc.scvU32(1),
    }),
  )
  const instance = sc.scvContractInstance(
    new xdr.ScContractInstance({
      executable: xdr.ContractExecutable.contractExecutableWasm(
        Buffer.from(deployment.wasmHash, "hex"),
      ),
      storage: fields({ config, last_id: sc.scvU64(id) }),
    }),
  )
  let head = 10
  t.mock.method(rpc.Server.prototype, "getHealth", async () => ({
    status: "healthy",
    latestLedger: head,
    oldestLedger: 5,
  }))
  t.mock.method(rpc.Server.prototype, "getNetwork", async () => ({
    protocolVersion: 30,
    passphrase: TESTNET.passphrase,
  }))
  t.mock.method(rpc.Server.prototype, "getLedgerEntries", async () => ({
    latestLedger: head,
    entries: [entry(emitter.getFootprint(), instance)],
  }))
  t.mock.method(rpc.Server.prototype, "getEvents", async () => page(marker(7), [], head))
  const stream = source()
  assert.deepEqual(await stream.verify(), { head: 10, oldest: 5 })
  assert.equal(await stream.lastId(), id)
  head = 9
  await assert.rejects(stream.lastId(), /archived/)
  await assert.rejects(stream.snapshots([1n]), /Stale/)
  await assert.rejects(stream.scan(5, 7), /retained/)
  await assert.rejects(stream.verify(), /regressed/)
})
