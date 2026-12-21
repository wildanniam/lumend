import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { type TestContext } from "node:test"
import { TESTNET } from "@lumend/shared"
import { Account, Address, rpc, scValToNative, type Transaction, xdr } from "@stellar/stellar-sdk"
import { deploy, inspect, steps } from "../src/ops/deploy.js"

const address = Address.account(new Uint8Array(32)).toString()
const plan = steps(new Uint8Array([1, 2, 3]), address)
const sc = xdr.ScVal

test("one upload, distinct deterministic salts and exact Lumend constructor terms", () => {
  const again = steps(new Uint8Array([1, 2, 3]), address)
  const salts = new Set<string>()
  for (const profile of ["Standard", "Accelerated"] as const) {
    const op = plan[profile]
    assert(op.equals(again[profile]))
    assert(op.body.type === "invokeHostFunction")
    const func = op.body.value.hostFunction
    assert(func.type === "hostFunctionTypeCreateContractV2")
    const { constructorArgs, contractIdPreimage, executable } = func.value
    assert(executable.type === "contractExecutableWasm")
    assert.equal(executable.wasmHash.toString(), plan.wasmHash)
    salts.add(contractIdPreimage.toXdr("hex"))
    assert.deepEqual(constructorArgs.map(scValToNative), [
      [profile],
      TESTNET.xlmContractId,
      TESTNET.usdcContractId,
    ])
  }
  assert.equal(salts.size, 2)
})

function setup(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "lumend-ops-"))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const server = new rpc.Server("https://fixture.invalid")
  const txs = new Map<string, Transaction>()
  let dropped = true
  const sign = t.mock.fn((tx: Transaction) => tx)
  t.mock.method(server, "getNetwork", async () => ({
    passphrase: TESTNET.passphrase,
    protocolVersion: 30,
  }))
  t.mock.method(server, "getAccount", async () => new Account(address, String(txs.size)))
  t.mock.method(server, "prepareTransaction", async (tx: Transaction) => tx)
  const send = t.mock.method(server, "sendTransaction", async (tx: Transaction) => {
    const hash = Buffer.from(tx.hash()).toString("hex")
    txs.set(hash, tx)
    if (dropped) {
      dropped = false
      throw Error("Lost response")
    }
    return { hash, status: "PENDING" }
  })
  const receipt = async (hash: string) => {
    const tx = txs.get(hash)
    assert(tx)
    const i = Array.from(txs.keys()).indexOf(hash)
    const returnValue =
      i === 0
        ? sc.scvBytes(Buffer.from(plan.wasmHash, "hex"))
        : Address.contract(new Uint8Array(32).fill(i)).toScVal()
    return { ledger: 10 + i, status: "SUCCESS", envelopeXdr: tx.toEnvelope(), returnValue }
  }
  t.mock.method(server, "pollTransaction", receipt)
  t.mock.method(server, "getTransaction", receipt)
  t.mock.method(server, "getHealth", async () => ({
    latestLedger: 20,
    oldestLedger: 9,
    status: "healthy",
  }))
  const run = () => deploy(server, { address, sign }, plan, directory)
  return { directory, sign, send, run, server }
}

test("response loss resumes from the persisted hash, and repeating deployment makes zero new submissions", async (t) => {
  const { run, sign, send, directory } = setup(t)
  await assert.rejects(run(), /Lost response/)
  assert.deepEqual(readdirSync(directory), ["upload.hash"])
  const result = await run()
  assert.deepEqual(
    result.map((d) => [d.profile, d.secondsPerUnit, d.wasmHash, d.deploymentLedger]),
    [
      ["Standard", 86400, plan.wasmHash, 11],
      ["Accelerated", 60, plan.wasmHash, 12],
    ],
  )
  for (const d of result) {
    assert.equal(
      readFileSync(join(directory, `${d.profile}.hash`), "utf8").trim(),
      d.deploymentHash,
    )
  }
  assert.deepEqual(await run(), result)
  assert.equal(send.mock.callCount(), 3)
  assert.equal(sign.mock.callCount(), 3)
})

test("wrong network stops before signing, preparing a different operation does too", async (t) => {
  const { run, server, sign, send } = setup(t)
  const net = t.mock.method(server, "getNetwork", async () => ({
    passphrase: "unknown",
    protocolVersion: 30,
  }))
  await assert.rejects(run(), /Expected Stellar Testnet/)
  net.mock.restore()
  t.mock.method(server, "prepareTransaction", async (tx: Transaction) => {
    tx.operations.splice(0)
    return tx
  })
  await assert.rejects(run(), /differs/)
  assert.equal(sign.mock.callCount(), 0)
  assert.equal(send.mock.callCount(), 0)
})

function field(name: string, val: xdr.ScVal) {
  return new xdr.ScMapEntry({ key: sc.scvSymbol(name), val })
}

test("verify both immutable properties and the lowest TTL across code, instance and paged position IDs", async (t) => {
  const { run, server } = setup(t)
  await assert.rejects(run(), /Lost response/)
  const [standard, fast] = await run()
  assert(standard && fast)
  const instance = sc.scvContractInstance(
    new xdr.ScContractInstance({
      executable: xdr.ContractExecutable.contractExecutableWasm(Buffer.from(plan.wasmHash, "hex")),
      storage: [
        field(
          "config",
          sc.scvMap([
            field("profile", sc.scvVec([sc.scvSymbol("Standard")])),
            field("seconds_per_unit", sc.scvU32(86400)),
            field("usdc", new Address(TESTNET.usdcContractId).toScVal()),
            field("version", sc.scvU32(1)),
            field("xlm", new Address(TESTNET.xlmContractId).toScVal()),
          ]),
        ),
        field("last_id", sc.scvU64(65n)),
      ],
    }),
  )
  let archived = false
  const sizes: number[] = []
  t.mock.method(server, "getLedgerEntries", async (...keys: xdr.LedgerKey[]) => {
    sizes.push(keys.length)
    const entries = keys.flatMap<{
      key: xdr.LedgerKey
      liveUntilLedgerSeq: number
      val?: xdr.LedgerEntryData
    }>((key) => {
      if (key.type === "contractCode") return [{ key, liveUntilLedgerSeq: 100000 }]
      assert(key.type === "contractData")
      if (key.value.key.type === "scvU64") {
        const last = key.value.key.value === 65n
        if (last && archived) return []
        return [{ key, liveUntilLedgerSeq: last ? 320 : 50000 }]
      }
      return [
        {
          key,
          liveUntilLedgerSeq: 200000,
          val: xdr.LedgerEntryData.contractData(
            new xdr.ContractDataEntry({
              ...key.value,
              ext: xdr.ExtensionPoint.v0(),
              val: instance,
            }),
          ),
        },
      ]
    })
    return { entries, latestLedger: 20 }
  })
  const report = await inspect(server, standard)
  assert.deepEqual(sizes, [1, 1, 2, 64, 1])
  assert.equal(report.earliest, "position 65")
  assert.equal(report.remainingLedgers, 300)
  assert.equal(report.creationReceipt, "verified")
  await assert.rejects(inspect(server, fast), /Accelerated/)
  archived = true
  await assert.rejects(inspect(server, standard), /archived Standard position 65/)
})
