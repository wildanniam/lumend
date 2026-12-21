import assert from "node:assert/strict"
import { test } from "node:test"
import {
  type Deployment,
  type Position,
  TESTNET,
  type Terms,
  parseUnits as units,
} from "@lumend/shared"
import {
  Account,
  Address,
  Contract,
  Keypair,
  nativeToScVal,
  SorobanDataBuilder,
  StrKey,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk"
import { assembleTransaction } from "@stellar/stellar-sdk/rpc"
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
  validThrough,
  verifyEnvelope,
  verifySimulation,
} from "../app/wallet/intent"
import { keyFor, pending, resolve, submit } from "../app/wallet/recovery"
import type { Intent, Preview } from "../app/wallet/types"

// Ephemeral accounts used only for offline SDK serialization. No Testnet calls.
const signer = Keypair.random()
const actor = signer.publicKey()
const other = Keypair.random().publicKey()
const escrow = StrKey.encodeContract(new Uint8Array(32).fill(4))
const deployment: Deployment = {
  deployment: "test",
  profile: "Standard",
  secondsPerUnit: 86400,
  contractId: escrow,
  deploymentLedger: 10,
  deploymentHash: "2".repeat(64),
  network: TESTNET.passphrase,
  wasmHash: "a".repeat(64),
  eventVersion: "v1",
  usdcIssuer: TESTNET.usdcIssuer,
  xlmContractId: TESTNET.xlmContractId,
  usdcContractId: TESTNET.usdcContractId,
}
const terms: Terms = {
  principal: units("8"),
  interest: units("0.20"),
  collateral: units("100"),
  listingSeconds: 86400n,
  term: 30,
}
const listing: Position = {
  maker: actor,
  kind: "Request",
  terms,
  revision: 1n,
  postedAt: 100n,
  expiresAt: 86500n,
  cancelled: false,
  refunded: false,
  borrower: null,
  lender: null,
  acceptedAt: null,
  dueAt: null,
  paid: 0n,
  released: 0n,
  withdrawn: 0n,
  claimedXlm: 0n,
}
const loan: Position = {
  ...listing,
  revision: 2n,
  borrower: actor,
  lender: other,
  acceptedAt: 200n,
  dueAt: 400n,
}
const partiallyPaid = { ...loan, revision: 3n, paid: units("4.10"), released: units("50") }
const id = "18446744073709551615"
const now = 351
const repay: Intent = { id, action: "repay", position: loan, amount: units("4.10") }
const post: Intent = { action: "post_request", terms }
const contract = new Contract(escrow)
const wallet = {
  sequence: 5n,
  xlm: units("1000"),
  xlmRoom: units("1000"),
  usdc: units("20"),
  usdcRoom: units("20"),
  authorized: true,
  hasLine: true,
}
const preview = (intent: Intent): Preview => ({
  intent,
  transfers: transfersFor(intent, actor, escrow, now),
  expiresAt: validThrough(intent, now),
  fee: 1000n,
})
function simulate(
  review: Preview,
  auth = expectedInvocation(deployment, actor, review.intent, review.transfers),
) {
  return {
    id: "1",
    _parsed: true,
    latestLedger: 80,
    transactionData: new SorobanDataBuilder().setResourceFee(900n),
    minResourceFee: "900",
    events: [],
    result: {
      auth: [
        new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
          rootInvocation: auth,
        }),
      ],
      retval:
        review.intent.action === "repay"
          ? nativeToScVal(units("50"), { type: "i128" })
          : xdr.ScVal.scvU64(BigInt(id)),
    },
  }
}

function transaction(review: Preview, sim = simulate(review)) {
  const tx = new TransactionBuilder(new Account(actor, "5"), {
    fee: "100",
    networkPassphrase: TESTNET.passphrase,
  })
    .setTimebounds(0, review.expiresAt)
    .addOperation(contract.call(review.intent.action, ...argsFor(review.intent, actor)))
    .build()
  return assembleTransaction(tx, sim).build()
}

const symbol = (value: string) => xdr.ScVal.scvSymbol(value)
const u64 = (n: bigint) => xdr.ScVal.scvU64(n)
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" })
const addr = (a: string) => new Address(a).toScVal()
function fields(fields: Record<string, xdr.ScVal>) {
  return xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: symbol(k), val: fields[k] as xdr.ScVal })),
  )
}
function snapshot(p: Position) {
  return fields({
    accepted_at: p.acceptedAt ? u64(p.acceptedAt) : xdr.ScVal.scvVoid(),
    borrower: p.borrower ? addr(p.borrower) : xdr.ScVal.scvVoid(),
    cancelled: xdr.ScVal.scvBool(p.cancelled),
    claimed_xlm: i128(p.claimedXlm),
    due_at: p.dueAt ? u64(p.dueAt) : xdr.ScVal.scvVoid(),
    expires_at: u64(p.expiresAt),
    kind: xdr.ScVal.scvVec([symbol(p.kind)]),
    lender: p.lender ? addr(p.lender) : xdr.ScVal.scvVoid(),
    maker: addr(p.maker),
    paid: i128(p.paid),
    posted_at: u64(p.postedAt),
    refunded: xdr.ScVal.scvBool(p.refunded),
    released: i128(p.released),
    revision: u64(p.revision),
    terms: fields({
      collateral: i128(p.terms.collateral),
      principal: i128(p.terms.principal),
      interest: i128(p.terms.interest),
      term: xdr.ScVal.scvU32(p.terms.term),
      listing_seconds: u64(p.terms.listingSeconds),
    }),
    withdrawn: i128(p.withdrawn),
  })
}

function event(contractId: string, topics: xdr.ScVal[], data: xdr.ScVal) {
  return new xdr.ContractEvent({
    ext: xdr.ExtensionPoint.v0(),
    type: xdr.ContractEventType.contract,
    contractId: new xdr.ContractId(StrKey.decodeContract(contractId)),
    body: xdr.ContractEventBody.v0(new xdr.ContractEventV0({ topics, data })),
  })
}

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

const fast: Deployment = {
  ...deployment,
  profile: "Accelerated",
  secondsPerUnit: 60,
  deployment: "fast",
  contractId: StrKey.encodeContract(new Uint8Array(32).fill(5)),
  deploymentHash: "3".repeat(64),
}
const config = fields({
  profile: xdr.ScVal.scvVec([symbol("Standard")]),
  seconds_per_unit: xdr.ScVal.scvU32(86400),
  usdc: addr(TESTNET.usdcContractId),
  version: xdr.ScVal.scvU32(1),
  xlm: addr(TESTNET.xlmContractId),
})
const instance = xdr.ScVal.scvContractInstance(
  new xdr.ScContractInstance({
    executable: xdr.ContractExecutable.contractExecutableWasm(new Uint8Array(32).fill(170)),
    storage: [
      new xdr.ScMapEntry({ key: symbol("config"), val: config }),
      new xdr.ScMapEntry({ key: symbol("last_id"), val: u64(BigInt(id)) }),
    ],
  }),
)

function entry(key: xdr.LedgerKey, record = loan, sequence = 5n, balance = units("1000")) {
  switch (key.type) {
    case "account":
      return xdr.LedgerEntryData.account(
        new xdr.AccountEntry({
          accountId: key.value.accountId,
          balance,
          numSubEntries: 1,
          seqNum: sequence,
          inflationDest: null,
          flags: 0,
          homeDomain: "",
          thresholds: new Uint8Array(4),
          signers: [],
          ext: xdr.AccountEntryExt.v0(),
        }),
      )
    case "trustline":
      return xdr.LedgerEntryData.trustline(
        new xdr.TrustLineEntry({
          accountId: key.value.accountId,
          asset: key.value.asset,
          balance: units("20"),
          limit: units("100"),
          flags: 1,
          ext: xdr.TrustLineEntryExt.v0(),
        }),
      )
    case "contractData":
      return xdr.LedgerEntryData.contractData(
        new xdr.ContractDataEntry({
          contract: key.value.contract,
          key: key.value.key,
          durability: key.value.durability,
          ext: xdr.ExtensionPoint.v0(),
          val: key.value.key.type === "scvLedgerKeyContractInstance" ? instance : snapshot(record),
        }),
      )
    default:
      throw Error("Unexpected ledger key")
  }
}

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
