import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import test from "node:test"
import { pathToFileURL } from "node:url"
import { errors, type Position, roles, TESTNET } from "@lumend/shared"
import { decodePositionChanged } from "@lumend/shared/events"
import { Contract, nativeToScVal, StrKey, xdr } from "@stellar/stellar-sdk"
import type { Client } from "@stellar/stellar-sdk/contract"

// scripts/check-abi.sh compiles this build's bindings and runs the local Soroban host.
const path = process.env.LUMEND_XDR_PATH
assert(path)
const rows: { contractId: string; event: string; position: string }[] = JSON.parse(
  readFileSync(path, "utf8"),
)
const first = rows[0]
assert(first)
const bindings = await import(pathToFileURL(join(dirname(path), "lumend/dist/index.js")).href)
const client: Client = new bindings.Client({
  contractId: first.contractId,
  networkPassphrase: TESTNET.passphrase,
  rpcUrl: "https://localhost",
})

function eventFromXdr(encoded: string) {
  const event = xdr.ContractEvent.fromXdr(encoded, "base64")
  assert(event.contractId && event.type.name === "contract")
  const { topics, data } = event.body.v0
  return {
    contractId: new Contract(StrKey.encodeContract(event.contractId.value)),
    type: event.type.name,
    topic: topics,
    value: data,
  }
}

function asBinding(p: Position) {
  const { acceptedAt, claimedXlm, dueAt, expiresAt, kind, postedAt, terms, ...rest } = p
  const { listingSeconds, ...amounts } = terms
  return {
    ...rest,
    kind: { tag: kind },
    terms: { ...amounts, listing_seconds: listingSeconds },
    accepted_at: acceptedAt,
    claimed_xlm: claimedXlm,
    due_at: dueAt,
    expires_at: expiresAt,
    posted_at: postedAt,
  }
}

test("generated client exports the expected entry points and stable error codes", () => {
  const names = ["__constructor", "get_config", "get_position", "last_id", "preview_repay"]
  const functions = client.spec.funcs().map((f) => f.name.toString())
  assert.deepEqual(functions.sort(), [...names, ...Object.keys(roles)].sort())
  for (const [name, code] of Object.entries(errors)) {
    assert.equal(bindings.Error[code].message, name)
  }
})

test("every decoded revision matches a separate get_position read on that deployment", () => {
  const heads = new Map<string, bigint>()
  const actions = new Set<string>()
  for (const row of rows) {
    const event = eventFromXdr(row.event)
    const change = decodePositionChanged(row.contractId, event)
    assert(change)
    const [, action, id] = change.topics
    const key = `${row.contractId}:${id}`
    const p = change.position
    assert.equal(p.revision, (heads.get(key) ?? 0n) + 1n)
    const actors = {
      Maker: p.maker,
      Taker: p.kind === "Offer" ? p.borrower : p.lender,
      Borrower: p.borrower,
      Lender: p.lender,
    }
    assert.equal(change.actor, actors[roles[action]])
    const parsed = client.spec.parseEvent(event.topic, event.value)
    assert.equal(parsed?.name, "PositionChanged")
    assert.equal(parsed.data.actor, change.actor)
    assert.equal(parsed.data.timestamp, change.timestamp)
    assert.equal(parsed.data.action, action)
    assert.equal(parsed.data.position_id, id)
    const read = client.spec.funcResToNative("get_position", row.position).unwrap()
    assert.deepEqual(parsed.data.position, read)
    assert.deepEqual(asBinding(p), read)
    actions.add(action)
    heads.set(key, p.revision)
  }
  assert.deepEqual(actions, new Set(Object.keys(roles)))
  assert.equal([...heads.keys()].filter((k) => k.endsWith(":1")).length, 2)
})

test("other emitters are ignored, malformed Lumend events halt decoding", () => {
  const { contractId, event } = first
  const raw = eventFromXdr(event)
  assert.equal(decodePositionChanged(TESTNET.usdcContractId, raw), undefined)
  assert.equal(decodePositionChanged(contractId, { ...raw, type: "system" }), undefined)
  for (const [index, replacement] of [
    [0, xdr.ScVal.scvSymbol("v2")],
    [1, xdr.ScVal.scvSymbol("unknown")],
    [2, xdr.ScVal.scvU64(0n)],
    [2, xdr.ScVal.scvU32(1)],
  ] as const) {
    const topic = [...raw.topic]
    topic[index] = replacement
    assert.throws(() => decodePositionChanged(contractId, { ...raw, topic }))
  }
  assert.throws(() => decodePositionChanged(contractId, { ...raw, value: xdr.ScVal.scvVoid() }))
})

test("a well-typed event cannot overstate paid USDC or distribute excess XLM", () => {
  const { contractId, event } = first
  const raw = eventFromXdr(event)
  function replace(map: xdr.ScVal, name: string, value: xdr.ScVal) {
    assert(map.type === "scvMap" && map.value)
    return xdr.ScVal.scvMap(
      map.value.map((entry) =>
        entry.key.type === "scvSymbol" && entry.key.value.toString() === name
          ? new xdr.ScMapEntry({ key: entry.key, val: value })
          : entry,
      ),
    )
  }
  const position = xdr.ScVal.fromXdr(first.position, "base64")
  const excess = nativeToScVal(1n << 63n, { type: "i128" })
  for (const field of ["paid", "withdrawn", "released", "claimed_xlm"]) {
    const value = replace(raw.value, "position", replace(position, field, excess))
    assert.throws(() => decodePositionChanged(contractId, { ...raw, value }), RangeError)
  }
})
