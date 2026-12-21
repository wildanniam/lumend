import assert from "node:assert/strict"
import { test } from "node:test"
import { TESTNET } from "@lumend/shared"
import { checkTestnet } from "@lumend/shared/preflight"
import { StrKey } from "@stellar/stellar-sdk/base"

const accounts = {
  borrower: StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1)),
  lender: StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 2)),
}

function fixture() {
  const network = {
    passphrase: TESTNET.passphrase as string,
    protocolVersion: TESTNET.protocolVersion,
  }
  const root = {
    network_passphrase: TESTNET.passphrase,
    current_protocol_version: TESTNET.protocolVersion,
  }
  const ledger = {
    protocol_version: TESTNET.protocolVersion,
    sequence: 99,
    base_reserve_in_stroops: 5_000_000,
    base_fee_in_stroops: 100,
  }
  const asset = {
    asset_type: "credit_alphanum4",
    asset_code: "USDC",
    asset_issuer: String(TESTNET.usdcIssuer),
    contract_id: String(TESTNET.usdcContractId),
  }
  const native = {
    asset_type: "native",
    balance: "357.5",
    buying_liabilities: "0",
    selling_liabilities: "1",
  }
  const usdc = {
    ...asset,
    balance: "0.4",
    limit: "17.4",
    is_authorized: true,
    buying_liabilities: "1",
    selling_liabilities: "0",
  }
  const borrower = {
    account_id: accounts.borrower,
    subentry_count: 2,
    num_sponsoring: 1,
    num_sponsored: 2,
    balances: [native, usdc],
  }
  const lenderXlm = { ...native, balance: "157.5" }
  const lenderUsdc = { ...usdc, balance: "16", buying_liabilities: "0", limit: "16.4" }
  const lender = {
    ...borrower,
    account_id: accounts.lender,
    balances: [lenderXlm, lenderUsdc],
  }
  const page = (row: unknown) => ({ _embedded: { records: [row] } })
  const reads: string[] = []
  const request: typeof fetch = async (input, init) => {
    const url = new URL(String(input))
    reads.push(url.pathname)
    assert.ok(init?.signal)
    if (String(input) === TESTNET.rpcUrl) {
      assert.equal(init.method, "POST")
      assert.equal(JSON.parse(String(init.body)).method, "getNetwork")
      return Response.json({ jsonrpc: "2.0", id: 1, result: network })
    }
    assert.equal(init.method ?? "GET", "GET")
    switch (url.pathname) {
      case "/":
        return Response.json(root)
      case "/ledgers":
        return Response.json(page(ledger))
      case "/assets":
        return Response.json(page(asset))
      case `/accounts/${accounts.borrower}`:
        return Response.json(borrower)
      case `/accounts/${accounts.lender}`:
        return Response.json(lender)
      default:
        return new Response(null, { status: 404 })
    }
  }
  return { request, reads, network, ledger, asset, borrower, native, usdc, lenderXlm, lenderUsdc }
}

test("two independent wallets at the exact thresholds, after sponsored reserves and liabilities", async () => {
  const { request } = fixture()
  const report = await checkTestnet(accounts, request)
  assert.deepEqual(report.wallets?.borrower, {
    spendable: "355",
    reserve: "1.5",
    available: "0.4",
    headroom: "16",
  })
  assert.equal(report.wallets?.lender.spendable, "155")
  assert.ok(
    !JSON.stringify(report).includes(accounts.borrower) &&
      !JSON.stringify(report).includes(accounts.lender),
  )
})

test("network-only mode reads no accounts and makes no wallet readiness claim", async () => {
  const { request, reads } = fixture()
  assert.equal((await checkTestnet(null, request)).wallets, null)
  assert.ok(!reads.some((path) => path.startsWith("/accounts")))
})

test("invalid or duplicate inputs stop before any requests", async () => {
  const { request, reads } = fixture()
  await assert.rejects(
    checkTestnet({ ...accounts, borrower: "not a public key" }, request),
    /public G addresses/,
  )
  await assert.rejects(
    checkTestnet({ ...accounts, lender: accounts.borrower }, request),
    /distinct/,
  )
  assert.deepEqual(reads, [])
})

test("mismatched network, protocol or asset identity cannot trigger wallet reads", async () => {
  const wrongNetwork = fixture()
  wrongNetwork.network.passphrase = "other"
  await assert.rejects(checkTestnet(accounts, wrongNetwork.request), /Wrong network/)
  assert.ok(!wrongNetwork.reads.some((path) => path.startsWith("/accounts")))
  const wrongProtocol = fixture()
  wrongProtocol.ledger.protocol_version++
  await assert.rejects(checkTestnet(accounts, wrongProtocol.request), /protocol/)
  const wrongAsset = fixture()
  wrongAsset.asset.contract_id = TESTNET.xlmContractId
  await assert.rejects(checkTestnet(accounts, wrongAsset.request), /Asset mismatch/)
})

test("one stroop below the minimum fails and an excessive base fee blocks the rehearsal", async () => {
  const { request, native, ledger } = fixture()
  native.balance = "357.4999999"
  await assert.rejects(checkTestnet(accounts, request), /spendable XLM/)
  native.balance = "357.5"
  ledger.base_fee_in_stroops = 200_000_001
  await assert.rejects(checkTestnet(accounts, request), /Testnet fee limit/)
})

test("wrong issuer, frozen, empty, encumbered and full trustlines give distinct guidance", async () => {
  const { request, usdc } = fixture()
  usdc.is_authorized = false
  await assert.rejects(checkTestnet(accounts, request), /not authorized/)
  usdc.is_authorized = true
  usdc.balance = "0"
  await assert.rejects(checkTestnet(accounts, request), /available USDC/)
  usdc.balance = "0.4"
  usdc.selling_liabilities = "0.0000001"
  await assert.rejects(checkTestnet(accounts, request), /available USDC/)
  usdc.selling_liabilities = "0"
  usdc.buying_liabilities = "1.0000001"
  await assert.rejects(checkTestnet(accounts, request), /trustline limit/)
  usdc.asset_issuer = accounts.lender
  await assert.rejects(checkTestnet(accounts, request), /add the Circle USDC trustline/)
})

test("lender needs funds and room for interest and the 50 XLM claim", async () => {
  const { request, lenderUsdc, lenderXlm } = fixture()
  lenderUsdc.balance = "15.9999999"
  await assert.rejects(checkTestnet(accounts, request), /lender: need 16 available USDC/)
  lenderUsdc.balance = "16"
  lenderUsdc.limit = "16.3999999"
  await assert.rejects(checkTestnet(accounts, request), /lender: need room for 0.4/)
  lenderUsdc.limit = "16.4"
  lenderXlm.buying_liabilities = "922337203477.9775808"
  await assert.rejects(checkTestnet(accounts, request), /lender: insufficient XLM receiving/)
})

test("missing accounts and provider errors give redacted failures", async () => {
  const { request } = fixture()
  const missing = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 3))
  await assert.rejects(
    checkTestnet({ ...accounts, lender: missing }, request),
    /lender: account not found/,
  )
  await assert.rejects(
    checkTestnet(accounts, async () => Response.json({ error: { message: accounts.borrower } })),
    /network check failed/,
  )
  await assert.rejects(
    checkTestnet(accounts, async () => new Response("bad json")),
    /invalid provider response/,
  )
})

test("bad responses never pass as a zero balance or print an account", async () => {
  const { request, native, borrower } = fixture()
  native.balance = "2.1e3"
  await assert.rejects(checkTestnet(accounts, request), RangeError)
  borrower.account_id = accounts.lender
  await assert.rejects(checkTestnet(accounts, request), /account mismatch/)
  await assert.rejects(
    checkTestnet(accounts, async () => {
      throw new Error(accounts.lender)
    }),
    /unreachable/,
  )
  await assert.rejects(
    checkTestnet(accounts, async () => new Response("", { status: 503 })),
    /HTTP 503/,
  )
})
