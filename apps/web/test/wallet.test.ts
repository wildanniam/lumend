import assert from "node:assert/strict"
import { test } from "node:test"
import { TESTNET, parseUnits as units } from "@lumend/shared"
import { scValToNative, Transaction, xdr } from "@stellar/stellar-sdk"
import { positionView, toPosition } from "../app/data"
import {
  balances,
  checkedSignature,
  checkFunds,
  hashOf,
  prepare,
  readPosition,
  revalidate,
  server,
  simulationMessage,
} from "../app/wallet/chain"
import {
  argsFor,
  expectedInvocation,
  transfersFor,
  verifyEnvelope,
  verifySimulation,
} from "../app/wallet/intent"
import { keyFor, pending, resolve, submit } from "../app/wallet/recovery"
import type { Intent } from "../app/wallet/types"

import {
  actor,
  addr,
  deployment,
  entry,
  escrow,
  event,
  fast,
  fields,
  i128,
  id,
  listing,
  loan,
  now,
  other,
  partiallyPaid,
  post,
  preview,
  repay,
  signer,
  simulate,
  snapshot,
  symbol,
  terms,
  transaction,
  u64,
  wallet,
} from "./fixtures/wallet"

test("both listing directions, cancellation, refund, funding and self-match", () => {
  assert.deepEqual(preview(post).transfers, [
    { from: actor, to: escrow, asset: "XLM", amount: units("100") },
  ])
  assert.equal(preview({ action: "fund_offer", terms }).transfers[0]?.amount, terms.principal)
  assert.deepEqual(transfersFor({ id, position: listing, action: "accept" }, other, escrow, now), [
    { asset: "USDC", from: other, to: actor, amount: terms.principal },
  ])
  assert.deepEqual(
    preview({ id, position: { ...listing, maker: other, kind: "Offer" }, action: "accept" })
      .transfers,
    [
      { asset: "XLM", amount: terms.collateral, from: actor, to: escrow },
      { asset: "USDC", amount: terms.principal, from: escrow, to: actor },
    ],
  )
  assert.throws(() => preview({ id, position: listing, action: "accept" }))
  assert.deepEqual(preview({ id, position: listing, action: "cancel" }).transfers, [])
  assert.throws(() => preview({ id, position: listing, action: "refund" }))
  assert.equal(
    preview({ id, position: { ...listing, cancelled: true }, action: "refund" }).transfers[0]?.to,
    actor,
  )
  assert.deepEqual(toPosition(positionView(id, partiallyPaid, 80, now)), partiallyPaid)
})

test("exact ABI types, cumulative release, maturity, and separate lender entitlements", () => {
  const review = preview(repay)
  assert.equal(review.expiresAt, 399)
  assert.deepEqual(
    argsFor(repay, actor).map((arg) => scValToNative(arg)),
    [BigInt(id), units("4.1"), 0n],
  )
  assert.deepEqual(
    review.transfers.map((t) => t.amount),
    [units("4.1"), units("50")],
  )
  assert.throws(() => transfersFor(repay, actor, escrow, 400))
  assert.throws(() => preview({ ...repay, amount: units("8.3") }))
  assert.equal(preview({ ...repay, position: partiallyPaid }).transfers[1]?.amount, units("50"))
  const claim: Intent = { action: "claim_remaining", position: partiallyPaid, id }
  assert.throws(() => transfersFor(claim, other, escrow, 399))
  assert.equal(transfersFor(claim, other, escrow, 400)[0]?.amount, units("50"))
  const claimed = { ...partiallyPaid, claimedXlm: units("50") }
  assert.throws(() => transfersFor({ ...claim, position: claimed }, other, escrow, 401))
  assert.equal(
    transfersFor({ action: "withdraw_usdc", id, position: claimed }, other, escrow, 401)[0]?.amount,
    units("4.1"),
  )
})

test("insufficient reserve/fees, unauthorized, absent or full destination, unavailable balance", () => {
  assert.throws(
    () => checkFunds(preview(post), actor, { ...wallet, xlm: terms.collateral }),
    /reserve/,
  )
  assert.throws(
    () => checkFunds(preview(post), actor, { ...wallet, authorized: false }),
    /trustline/,
  )
  const accepting = preview({ id, position: { ...listing, maker: other }, action: "accept" })
  assert.throws(() => checkFunds(accepting, actor, wallet), /borrower/)
  assert.throws(() => checkFunds(accepting, actor, wallet, { ...wallet, usdcRoom: 0n }), /capacity/)
  assert.throws(
    () => checkFunds(preview(repay), actor, { ...wallet, usdc: 0n }),
    /Insufficient USDC/,
  )
  assert.throws(() => checkFunds(preview(repay), actor, { ...wallet, xlmRoom: 0n }), /capacity/)
})

test("Testnet fees are capped per action and cannot change after review", () => {
  const accept: Intent = {
    id,
    position: { ...listing, maker: other, kind: "Offer" },
    action: "accept",
  }
  function quote(intent: Intent, fee: bigint) {
    const review = { ...preview(intent), fee }
    const sim = simulate(review)
    sim.minResourceFee = String(fee - 100n)
    sim.transactionData.setResourceFee(fee - 100n)
    return { tx: transaction(review, sim), review }
  }
  for (const [intent, limit] of [
    [post, units("20")],
    [accept, units("75")],
  ] as const) {
    const { tx, review } = quote(intent, limit)
    verifyEnvelope(tx, deployment, actor, review)
    assert.throws(
      () => verifyEnvelope(tx, deployment, actor, { ...review, fee: limit - 1n }),
      /Unexpected/,
    )
    const over = quote(intent, limit + 1n)
    assert.throws(
      () => verifyEnvelope(over.tx, deployment, actor, over.review),
      /XLM Testnet limit/,
    )
    const wrong = new Transaction(tx.toXdr(), "other network")
    assert.throws(
      () =>
        verifyEnvelope(
          wrong,
          { ...deployment, network: "other network" as typeof TESTNET.passphrase },
          actor,
          review,
        ),
      /Unexpected/,
    )
    const spend = terms.collateral + limit
    checkFunds(review, actor, { ...wallet, xlm: spend })
    assert.throws(
      () => checkFunds(review, actor, { ...wallet, xlm: spend - 1n }),
      /reserve and fees/,
    )
  }
})

test("SDK assembles the exact source authorization and rejects a substituted transaction", () => {
  const review = preview(repay)
  const tx = transaction(review)
  verifyEnvelope(tx, deployment, actor, review)
  const signed = new Transaction(tx.toXdr(), TESTNET.passphrase)
  signed.sign(signer)
  assert.equal(checkedSignature(actor, tx, signed.toXdr()).source, actor)
  const mismatched = transaction(preview(post))
  mismatched.sign(signer)
  assert.throws(() => checkedSignature(actor, tx, mismatched.toXdr()), /Unexpected/)
  assert.throws(() => checkedSignature(actor, tx, tx.toXdr()), /Unexpected/)
  const changed = review.transfers.map((t) => ({ ...t, to: other }))
  const altered = transaction(
    review,
    simulate(review, expectedInvocation(deployment, actor, repay, changed)),
  )
  assert.throws(() => verifyEnvelope(altered, deployment, actor, review), /authorization/)
  assert.throws(() => verifyEnvelope(tx, deployment, actor, { ...review, fee: 50n }), /fee/)
  const simulation = simulate(review)
  assert.throws(
    () => verifySimulation({ ...simulation.result, retval: i128(1n) }, [], deployment, review),
    /payout/,
  )
  const moves = review.transfers.map(
    (t) =>
      new xdr.DiagnosticEvent({
        inSuccessfulContractCall: true,
        event: event(
          t.asset === "XLM" ? TESTNET.xlmContractId : TESTNET.usdcContractId,
          [symbol("transfer"), addr(t.from), addr(t.to)],
          i128(t.amount),
        ),
      }),
  )
  verifySimulation(simulation.result, moves, deployment, review)
  assert.throws(
    () => verifySimulation(simulation.result, moves.slice(1), deployment, review),
    /recipients/,
  )
})

test("ledger-backed review, receipt fallback, stale revision, sequence change and manifest mismatch", async (t) => {
  let record = loan
  let balance = units("1000")
  let sequence = 5n
  let simulation = simulate(preview(repay))
  t.mock.method(globalThis, "fetch", async () => Response.json({ deployments: [deployment, fast] }))
  t.mock.method(server, "getHealth", async () => ({
    status: "healthy",
    oldestLedger: 20,
    latestLedger: 80,
    ledgerRetentionWindow: 61,
  }))
  t.mock.method(server, "getNetwork", async () => ({
    passphrase: TESTNET.passphrase,
    protocolVersion: "30",
  }))
  t.mock.method(server, "getLedgers", async () => ({
    ledgers: [
      {
        sequence: 80,
        ledgerCloseTime: String(now),
        headerXdr: {
          header: { ledgerSeq: 80, ledgerVersion: 30, baseReserve: 5000000, baseFee: 100 },
        },
      },
    ],
  }))
  t.mock.method(server, "getLedgerEntries", async (...keys: xdr.LedgerKey[]) => ({
    latestLedger: 80,
    entries: keys.map((key) => ({ key, val: entry(key, record, sequence, balance) })),
  }))
  t.mock.method(server, "simulateTransaction", async () => simulation)
  assert.deepEqual(await balances(actor), { xlm: units("998.5"), usdc: units("20") })
  balance = units("1")
  assert.equal((await balances(actor)).xlm, 0n)
  balance = units("1000")
  assert.deepEqual(await readPosition(deployment, id), {
    ledger: 80,
    closeTime: now,
    position: loan,
  })
  const intent = { ...repay, position: toPosition(positionView(id, loan, 80, now)) }
  const prepared = await prepare(actor, deployment, intent)
  assert.equal(prepared.preview.fee, 1000n)
  assert.deepEqual(prepared.balances, { xlm: units("998.5"), usdc: units("20") })
  await revalidate(actor, deployment, prepared)
  sequence = 6n
  await assert.rejects(revalidate(actor, deployment, prepared), /account changed/)
  sequence = 5n
  record = partiallyPaid
  await assert.rejects(revalidate(actor, deployment, prepared), /Position changed/)
  await assert.rejects(prepare(actor, deployment, intent), /Position changed/)
  record = loan
  await assert.rejects(
    prepare(actor, { ...deployment, deploymentHash: "a".repeat(64) }, intent),
    /Deployment changed/,
  )
  simulation = simulate(preview(post))
  await assert.rejects(prepare(actor, deployment, intent), /payout|authorization/)
})

function memory() {
  const cache = new Map<string, string>()
  return {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => cache.set(key, value),
  } as unknown as Storage
}

test("lost response and reload keep one hash, prevent duplicate sends, and require matching evidence", async (t) => {
  const store = memory()
  const review = preview(repay)
  const tx = transaction(review)
  tx.sign(signer)
  const prepared = { tx, preview: review, ledger: 80 }
  let sent = 0
  let notified = false
  t.mock.method(server, "sendTransaction", async () => {
    assert.ok(notified)
    assert.equal(pending(deployment, actor, store)?.hash, hashOf(tx))
    sent++
    throw Error("RPC response lost")
  })
  await submit(deployment, tx, prepared, store, () => {
    notified = true
  })
  const record = pending(deployment, actor, store)
  assert.ok(record)
  assert.equal(pending(fast, actor, store), null)
  assert.equal(pending(deployment, other, store), null)
  assert.ok(!JSON.stringify(record).includes(tx.toXdr()))
  await assert.rejects(
    submit(deployment, tx, prepared, store, () => {}),
    /already pending/,
  )
  assert.equal(sent, 1)
  let status = "NOT_FOUND"
  let sender = other
  const rpc = t.mock.method(server, "getTransaction", async (hash: string) => {
    assert.equal(hash, record.hash)
    return {
      status,
      latestLedgerCloseTime: 380,
      ledger: 81,
      envelopeXdr: tx.toEnvelope(),
      events: {
        contractEventsXdr: [
          [
            event(
              escrow,
              [symbol("v1"), symbol("repay"), u64(BigInt(id))],
              fields({
                actor: addr(sender),
                position: snapshot(partiallyPaid),
                timestamp: u64(355n),
              }),
            ),
          ],
        ],
      },
    }
  })
  t.mock.method(server, "getHealth", async () => {
    throw Error("Read unavailable")
  })
  assert.equal((await resolve(deployment, record)).status, "pending")
  status = "FAILED"
  assert.equal((await resolve(deployment, record)).status, "error")
  status = "SUCCESS"
  await assert.rejects(resolve(deployment, record), /evidence/)
  sender = actor
  const confirmed = await resolve(deployment, record)
  assert.equal(confirmed.status, "confirmed")
  assert.deepEqual(confirmed.receipt.updated, {
    ledger: 81,
    closeTime: 355,
    position: partiallyPaid,
  })
  assert.equal(rpc.mock.callCount(), 4)
  assert.equal(sent, 1)
  store.setItem(keyFor(deployment, actor), JSON.stringify({ ...record, hash: "bad" }))
  assert.throws(() => pending(deployment, actor, store), /invalid/)
})

test("expired transactions only unblock when history or account sequence rules out submission", async (t) => {
  const store = memory()
  const review = preview(post)
  const tx = transaction(review)
  t.mock.method(server, "sendTransaction", async () => ({ status: "DUPLICATE" }))
  await submit(deployment, tx, { tx, preview: review, ledger: 80 }, store, () => {})
  const record = pending(deployment, actor, store)
  assert.ok(record)
  let oldestLedger = 81
  let seqNum = 6n
  t.mock.method(server, "getTransaction", async () => ({
    status: "NOT_FOUND",
    oldestLedger,
    latestLedgerCloseTime: review.expiresAt + 1,
  }))
  t.mock.method(server, "getAccountEntry", async () => ({ seqNum }))
  assert.equal((await resolve(deployment, record)).status, "pending")
  seqNum = 5n
  assert.equal((await resolve(deployment, record)).status, "error")
  seqNum = 6n
  oldestLedger = 80
  assert.equal((await resolve(deployment, record)).status, "error")
})

test("ABI rejection mapping separates stale reviews, transfers, and provider failures", () => {
  assert.match(simulationMessage("HostError: Error(Contract, #5)"), /Balance changed/)
  assert.match(simulationMessage("HostError: Error(Contract, #11)"), /trustline/)
  assert.match(simulationMessage("HostError: Error(Auth, #5)"), /Simulation failed/)
})
