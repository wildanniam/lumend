import assert from "node:assert/strict"
import test from "node:test"
import { TESTNET } from "@lumend/shared"
import { StrKey } from "@stellar/stellar-sdk"
import { Pool } from "pg"
import { read } from "../app/api/read"

const account = (byte: number) => StrKey.encodeEd25519PublicKey(Buffer.alloc(32, byte))
const maker = account(2),
  borrower = account(1)
const terms = {
  principal: "80000000",
  interest: "2000000",
  collateral: "1000000000",
  listingSeconds: "86400",
  term: 7,
}
const closeTime = Math.floor(Date.now() / 1000) - 3
const data = {
  terms,
  kind: "Offer",
  revision: "1",
  maker,
  postedAt: String(closeTime - 80),
  expiresAt: String(closeTime + 86320),
  cancelled: false,
  refunded: false,
  borrower: null,
  lender: null,
  acceptedAt: null,
  dueAt: null,
  paid: "0",
  withdrawn: "0",
  released: "0",
  claimedXlm: "0",
}
const manifest = ["a", "b"].map((deployment, i) => ({
  network: TESTNET.passphrase,
  deployment,
  deploymentLedger: 8,
  deploymentHash: String(i).repeat(64),
  contractId: StrKey.encodeContract(Buffer.alloc(32, i)),
  wasmHash: "a".repeat(64),
  eventVersion: "v1",
  xlmContractId: TESTNET.xlmContractId,
  usdcContractId: TESTNET.usdcContractId,
  usdcIssuer: TESTNET.usdcIssuer,
  profile: i ? "Accelerated" : "Standard",
  secondsPerUnit: i ? 60 : 86400,
}))
process.env.LUMEND_DEPLOYMENTS = JSON.stringify(manifest)
const large = "18446744073709551615"
const url = (s: string) => new Request(`http://localhost/api/${s}`)
const parts = (s: string) => s.split("?")[0]?.split("/") ?? []
test("invalid or repeated parameters never open a database connection", async () => {
  let called = false
  for (const s of [
    "market?deployment=c&kind=offers",
    "market?deployment=a&kind=offers&term=0",
    "market?deployment=a&kind=offers&term=3651",
    "activity?deployment=a&address=G&view=events",
    "positions/00?deployment=a",
    "positions/18446744073709551616?deployment=b",
    "market?deployment=a&kind=requests&limit=101",
    "health?deployment=a&deployment=b",
    "health?deployment=a&cursor=bad",
    `activity?view=events&deployment=a&address=${maker}&positionId=0`,
  ]) {
    const result = await read(url(s), parts(s), async () => {
      called = true
      throw Error()
    })
    assert.equal(result.status, 400, s)
  }
  assert.equal(called, false)
  const failed = await read(url("health?deployment=a"), ["health"], async () => {
    throw Error("private database host")
  })
  assert.equal(failed.status, 503)
  assert.doesNotMatch(await failed.text(), /private/)
})
test("read-only Postgres responses preserve ledger time, profile, pagination and roles", async (t) => {
  assert(process.env.LUMEND_TEST_SOCKET?.startsWith("/tmp/lumend."))
  const db = new Pool({ host: process.env.LUMEND_TEST_SOCKET })

  const get = async (s: string, status = 200) => {
    const response = await read(url(s), parts(s), async () => {
      const c = await db.connect()
      await c.query("SET ROLE lumend_reader")
      return c
    })
    assert.equal(response.status, status, s)
    assert.match(response.headers.get("Cache-Control") ?? "", /no-store/)
    return response.json()
  }
  const owner = await db.connect()
  t.after(async () => {
    owner.release()
    await db.end()
  })
  const run = owner.query.bind(owner)
  for (const d of manifest)
    await run(
      "insert into lumend.sync_state(deployment,manifest,status) values($1,$2,'starting')",
      [d.deployment, d],
    )
  const market = "market?deployment=a&kind=offers&limit=1"
  assert.equal((await get("health?deployment=a")).meta.freshness, "unavailable")
  await get(market, 503)
  await run(
    "update lumend.sync_state set through=10,head=10,close_time=$1,checked_at=floor(extract(epoch from now())),status='ready'",
    [closeTime],
  )
  for (const [key, id, value] of [
    ["a", large, { ...data, cancelled: true }],
    ["a", "3", data],
    ["a", "2", { ...data, maker: borrower, kind: "Request" }],
    [
      "a",
      "1",
      {
        ...data,
        borrower,
        lender: maker,
        revision: "2",
        acceptedAt: String(closeTime - 70),
        dueAt: String(closeTime + 1),
        paid: "41000000",
        released: "500000000",
      },
    ],
    ["b", "1", data],
  ])
    await run("insert into lumend.positions(deployment,id,ledger,data) values($1,$2,9,$3)", [
      key,
      id,
      value,
    ])
  const first = await get(market)
  assert.deepEqual(first.items, [])
  assert(first.nextCursor)
  const last = await get(`${market}&cursor=${first.nextCursor}`)
  assert.equal(last.items[0].id, "3")
  assert.equal(last.nextCursor, null)
  for (const s of [
    market.replace("offers", "requests"),
    market.replace("=a", "=b"),
    `${market}&term=14`,
    `activity?deployment=a&address=${maker}&view=positions`,
  ])
    await get(`${s}&cursor=${first.nextCursor}`, 400)
  const detail = "positions/1?deployment=a"
  const before = await get(detail)
  assert.equal(before.meta.freshness, "current")
  assert.equal(before.position.rights.repay, true)
  assert.equal(before.position.remainingDue, "41000000")
  assert.equal(before.position.availableUsdc, "41000000")
  assert.equal((await get("positions/1?deployment=b")).position.rights.accept, true)
  assert.equal((await get(`positions/${large}?deployment=a`)).position.rights.refund, true)
  await get("positions/42?deployment=a", 404)
  const activity = `activity?deployment=a&address=${borrower}&view=`
  const mine = await get(`${activity}positions`)
  assert.deepEqual(
    mine.items.map((v: { id: string }) => v.id),
    ["2", "1"],
  )
  for (const revision of [1, 2])
    await run(`insert into lumend.events values('a',$1,1,$2,9,50,$3,'accept',$4,'v1','{}',$5)`, [
      `0000000038654705665-000000000${revision}`,
      revision,
      "d".repeat(64),
      maker,
      { ...data, revision: String(revision), paid: String(revision * 100) },
    ])
  const events = await get(`${activity}events&limit=1&positionId=1`)
  assert.equal(events.items[0].revision, "2")
  assert.equal(events.items[0].position.paid, "200")
  assert.equal(events.items[0].previous.paid, "100")
  assert.equal(
    (await get(`${activity}events&positionId=1&limit=1&cursor=${events.nextCursor}`)).items[0]
      .revision,
    "1",
  )
  await get(`${activity}events&positionId=2&cursor=${events.nextCursor}`, 400)
  // A frozen RPC can report the same head on every successful worker poll.
  await run(
    "update lumend.sync_state set close_time=floor(extract(epoch from now()))-30,checked_at=floor(extract(epoch from now())) where deployment='a'",
  )
  const frozen = await get(detail)
  assert.equal(frozen.meta.freshness, "stale")
  assert.equal(frozen.meta.lag, 0)
  assert.equal(frozen.position.rights.claim, false)
  assert.equal((await get("health?deployment=b")).meta.freshness, "current")
  await run("update lumend.sync_state set close_time=$1,gaps='[[1,2]]',through=11,head=11", [
    closeTime + 1,
  ])
  const after = await get(detail)
  assert.equal(after.meta.historyCoverage, "partial")
  assert.equal(after.meta.freshness, "current")
  assert.equal(after.position.rights.claim, true)
  assert.equal(after.position.rights.repay, false)
  assert.equal(after.position.claimedXlm, "0")
  await run("update lumend.sync_state set checked_at=checked_at-30")
  assert.equal((await get(detail)).meta.freshness, "stale")
  await get("positions/42?deployment=a", 503)
  await run("insert into lumend.unresolved(deployment,id) values('a',1)")
  await run("update lumend.sync_state set status='unresolved'")
  const unresolved = await get(detail)
  assert.equal(unresolved.position.unresolved, true)
  assert.equal(unresolved.position.rights.claim, false)
  assert.equal(unresolved.position.lockedXlm, "500000000")
})
