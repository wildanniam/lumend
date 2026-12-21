import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { type Deployment, type Position, TESTNET, toJson } from "@lumend/shared"
import { decodePositionChanged } from "@lumend/shared/events"
import { deployments } from "@lumend/shared/manifest"
import { Contract, StrKey, xdr } from "@stellar/stellar-sdk"
import { Client } from "pg"
import { syncOnce } from "../src/indexer.js"
import type { IndexedEvent, Source } from "../src/source.js"

function manifest(name: string): Deployment {
  return {
    deployment: name,
    contractId: StrKey.encodeContract(Buffer.alloc(32, 1)),
    network: TESTNET.passphrase,
    wasmHash: "e".repeat(64),
    deploymentLedger: 10,
    deploymentHash: "a".repeat(64),
    profile: "Standard",
    secondsPerUnit: 86400,
    usdcContractId: TESTNET.usdcContractId,
    usdcIssuer: TESTNET.usdcIssuer,
    xlmContractId: TESTNET.xlmContractId,
    eventVersion: "v1",
  }
}
const p: Position = {
  revision: 1n,
  kind: "Offer",
  maker: "maker",
  terms: {
    principal: 80000000n,
    interest: 2000000n,
    collateral: 1000000000n,
    term: 7,
    listingSeconds: 86400n,
  },
  postedAt: 100n,
  expiresAt: 86500n,
  borrower: null,
  lender: null,
  cancelled: false,
  refunded: false,
  paid: 0n,
  released: 0n,
  claimedXlm: 0n,
  withdrawn: 0n,
  acceptedAt: null,
  dueAt: null,
}
function event(rev: number, ledger = 10): IndexedEvent {
  return {
    eventId: `${String((BigInt(ledger) << 32n) + 1n).padStart(19, "0")}-${String(rev).padStart(10, "0")}`,
    ledger,
    txHash: "c".repeat(64),
    raw: { topic: [], value: "mock" },
    change: {
      actor: "maker",
      timestamp: 100n,
      topics: ["v1", "fund_offer", 1n],
      position: { ...p, revision: BigInt(rev) },
    },
  }
}
function source(head: number, events: IndexedEvent[] = [], oldest = 1): Source {
  return {
    verify: async () => ({ head, oldest }),
    scan: async (start, end) => ({
      events: events.filter((e) => e.ledger >= start && e.ledger <= end),
      cursor: `end-${end}`,
      closeTime: end * 10,
    }),
    lastId: async () => 1n,
    snapshots: async () => [],
  }
}
async function client() {
  assert(process.env.LUMEND_TEST_SOCKET?.startsWith("/tmp/lumend."))
  const c = new Client({ host: process.env.LUMEND_TEST_SOCKET })
  await c.connect()
  return c
}
test("manifest requires distinct deployment profiles, one Wasm and pinned Testnet assets", () => {
  const a = manifest("a")
  const b = {
    ...a,
    profile: "Accelerated",
    secondsPerUnit: 60,
    deployment: "b",
    contractId: StrKey.encodeContract(Buffer.alloc(32, 2)),
    deploymentHash: "f".repeat(64),
  }
  assert.deepEqual(deployments(JSON.stringify([{ ...a, extra: "omit" }, b])), [a, b])
  for (const override of [
    { profile: a.profile },
    { profile: ["Standard"], secondsPerUnit: 86400 },
    { profile: ["Accelerated"] },
    { wasmHash: "a".repeat(64) },
    { network: "other" },
    { secondsPerUnit: 86400 },
    { usdcIssuer: "" },
    { deployment: "a" },
    { contractId: a.contractId },
  ])
    assert.throws(() => deployments(JSON.stringify([a, { ...b, ...override }])))
})

test("one transaction per range with replay, concurrency, restart, role and numeric constraints", async (t) => {
  const db = await client(),
    other = await client()
  t.after(async () => {
    await Promise.all([db.end(), other.end()])
  })
  const d = manifest("atomic")
  await db.query("SET ROLE lumend_writer")
  await other.query("SET ROLE lumend_reader")
  await assert.rejects(() => other.query("DELETE FROM lumend.positions"), /permission denied/)
  await assert.rejects(() => db.query("DELETE FROM lumend.events"), /permission denied/)
  const page = source(10, [event(2), event(1), event(2)])
  const blocked = {
    ...page,
    verify: async () => {
      assert.equal(await syncOnce(other, d, page), "busy")
      return page.verify()
    },
  }
  await other.query("RESET ROLE")
  await other.query(`CREATE FUNCTION crash() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN IF NEW.through=10 THEN RAISE EXCEPTION 'crash before commit'; END IF; RETURN NEW; END $$;
 CREATE TRIGGER crash BEFORE UPDATE ON lumend.sync_state FOR EACH ROW EXECUTE FUNCTION crash()`)
  await assert.rejects(() => syncOnce(db, d, blocked), /crash before commit/)
  assert.equal(
    (await other.query("SELECT * FROM lumend.events WHERE deployment='atomic'")).rowCount,
    0,
  )
  assert.equal(
    (await other.query("SELECT * FROM lumend.positions WHERE deployment='atomic'")).rowCount,
    0,
  )
  await other.query("DROP TRIGGER crash ON lumend.sync_state")
  await other.query("SET ROLE lumend_writer")
  await syncOnce(other, d, page)
  await syncOnce(db, d, page)
  assert.equal(
    (await db.query("SELECT * FROM lumend.events WHERE deployment='atomic'")).rowCount,
    2,
  )
  const state = async () =>
    (await db.query("SELECT * FROM lumend.sync_state WHERE deployment='atomic'")).rows[0]
  await assert.rejects(() => syncOnce(db, d, source(11, [event(4, 11)])), /Revision gap/)
  assert.equal((await state()).through, "10")
  assert.equal((await state()).status, "error")
  await assert.rejects(
    () =>
      syncOnce(db, d, {
        ...source(11),
        scan: async () => ({ cursor: "x", closeTime: 0, events: [] }),
      }),
    /time/,
  )
  await syncOnce(db, d, source(11))
  assert.equal((await state()).close_time, "110")
  await assert.rejects(() => syncOnce(db, d, source(10)), /regressed/)
  await assert.rejects(
    () => syncOnce(db, { ...d, wasmHash: "b".repeat(64) }, source(12)),
    /identity/,
  )
  assert.equal((await state()).through, "11")
  const insert = (id: bigint, position: Position) =>
    db.query("INSERT INTO lumend.positions(deployment,id,data,ledger) VALUES ('atomic',$1,$2,11)", [
      id,
      JSON.stringify(position, toJson),
    ])
  const max = (1n << 64n) - 1n
  await insert(max, { ...p, terms: { ...p.terms, principal: (1n << 63n) - 1n, interest: 0n } })
  await assert.rejects(() => insert(max + 1n, p))
  for (const change of [
    { withdrawn: 1n },
    { claimedXlm: 1n, released: p.terms.collateral },
    { paid: -1n },
    { paid: 82000001n },
  ])
    await assert.rejects(() => insert(5n, { ...p, ...change }))
})

test("rebuild handles 65 IDs, archived records, old evidence and subsequent revisions", async (t) => {
  const db = await client()
  t.after(() => db.end())
  const d = manifest("gap")
  const stream = source(50, [event(4, 50), event(6, 50)], 40)
  stream.lastId = async () => 65n
  const snapshot = (id: bigint) => ({
    id,
    position: { ...p, revision: id === 1n ? 5n : 1n },
    ledger: 50,
  })
  stream.snapshots = async (ids) => ids.filter((id) => id !== 2n).map(snapshot)
  assert.equal(await syncOnce(db, d, stream), "syncing")
  assert.equal(await syncOnce(db, d, stream), "unresolved")
  assert.equal(
    (await db.query("SELECT * FROM lumend.unresolved WHERE deployment='gap'")).rowCount,
    1,
  )
  stream.snapshots = async (ids) => ids.map(snapshot)
  assert.equal(await syncOnce(db, d, stream), "ready")
  const { rows } = await db.query(
    "SELECT revision FROM lumend.positions WHERE deployment='gap' ORDER BY id",
  )
  assert.equal(rows.length, 65)
  assert.equal(rows[0].revision, "6")
  const {
    rows: [s],
  } = await db.query("SELECT * FROM lumend.sync_state WHERE deployment='gap'")
  assert.deepEqual(s.gaps, [[10, 49]])
  assert.equal(s.through, "50")
  assert.equal((await db.query("SELECT * FROM lumend.events WHERE deployment='gap'")).rowCount, 2)
})

test("actual Rust Wasm events replay to exact paid, withdrawn and claimed balances per profile", async (t) => {
  const db = await client()
  t.after(() => db.end())
  assert(process.env.LUMEND_XDR_PATH)
  const rows: { contractId: string; event: string }[] = JSON.parse(
    readFileSync(process.env.LUMEND_XDR_PATH, "utf8"),
  )
  const profiles = [...new Set(rows.map((r) => r.contractId))]
  assert.equal(profiles.length, 2)
  for (const [i, contractId] of profiles.entries()) {
    const d: Deployment = {
      ...manifest(`wasm${i}`),
      contractId,
      ...(i
        ? ({ profile: "Accelerated", secondsPerUnit: 60 } as const)
        : ({ profile: "Standard", secondsPerUnit: 86400 } as const)),
    }
    const events = rows
      .filter((r) => r.contractId === contractId)
      .map(({ event: encoded }, j) => {
        const { topics: topic, data: value } = xdr.ContractEvent.fromXdr(encoded, "base64").body.v0
        const change = decodePositionChanged(contractId, {
          topic,
          value,
          type: "contract",
          contractId: new Contract(contractId),
        })
        assert(change)
        return {
          ...event(j + 1, 10 + j),
          change,
          raw: { topic: topic.map((v) => v.toXdr("base64")), value: value.toXdr("base64") },
        }
      })
    const stream = source(40)
    stream.scan = async () => ({
      closeTime: Number(events.at(-1)?.change.timestamp),
      cursor: "end",
      events,
    })
    await syncOnce(db, d, stream)
    const {
      rows: [first],
    } = await db.query(
      "SELECT paid,withdrawn,claimed,released FROM lumend.positions WHERE deployment=$1 AND id=1",
      [d.deployment],
    )
    const paid = i ? "41000000" : "82000000"
    assert.deepEqual(first, {
      paid,
      withdrawn: paid,
      claimed: i ? "500000000" : "0",
      released: i ? "500000000" : "1000000000",
    })
  }
  assert.equal(
    (await db.query("SELECT * FROM lumend.events WHERE deployment IN ('wasm0','wasm1')")).rowCount,
    13,
  )
})
