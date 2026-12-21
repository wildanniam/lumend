import assert from "node:assert/strict"
import test from "node:test"
import { type Deployment, TESTNET } from "@lumend/shared"
import { readInstance, verifyDeployment } from "@lumend/shared/deployment"
import {
  Account,
  Address,
  Contract,
  Operation,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"

const address = Address.account(new Uint8Array(32))
const contract = new Contract(StrKey.encodeContract(new Uint8Array(32).fill(3)))
const wasmHash = new Uint8Array(32).fill(4)
const tx = new TransactionBuilder(new Account(address.toString(), "1"), {
  fee: "100",
  networkPassphrase: TESTNET.passphrase,
})
  .addOperation(Operation.createCustomContract({ address, wasmHash, salt: new Uint8Array(32) }))
  .setTimeout(0)
  .build()
const deployment: Deployment = {
  deployment: "test",
  deploymentHash: new xdr.Hash(tx.hash()).toString(),
  deploymentLedger: 20,
  profile: "Standard",
  secondsPerUnit: 86400,
  contractId: contract.contractId(),
  network: TESTNET.passphrase,
  eventVersion: "v1",
  wasmHash: new xdr.Hash(wasmHash).toString(),
  xlmContractId: TESTNET.xlmContractId,
  usdcContractId: TESTNET.usdcContractId,
  usdcIssuer: TESTNET.usdcIssuer,
}
const health = {
  status: "healthy",
  latestLedger: 26,
  oldestLedger: 12,
  ledgerRetentionWindow: 15,
} as const
const val = xdr.ScVal
function pair(name: string, value: xdr.ScVal) {
  return new xdr.ScMapEntry({ key: val.scvSymbol(name), val: value })
}
const config = val.scvMap([
  pair("profile", val.scvVec([val.scvSymbol("Standard")])),
  pair("seconds_per_unit", val.scvU32(86400)),
  pair("usdc", new Address(TESTNET.usdcContractId).toScVal()),
  pair("version", val.scvU32(1)),
  pair("xlm", new Address(TESTNET.xlmContractId).toScVal()),
])
const instance = new xdr.ScContractInstance({
  executable: xdr.ContractExecutable.contractExecutableWasm(wasmHash),
  storage: [pair("config", config), pair("last_id", val.scvU64(1n << 60n))],
})
const data = xdr.LedgerEntryData.contractData(
  new xdr.ContractDataEntry({
    ext: xdr.ExtensionPoint.v0(),
    contract: contract.address().toScAddress(),
    key: val.scvLedgerKeyContractInstance(),
    durability: xdr.ContractDataDurability.persistent,
    val: val.scvContractInstance(instance),
  }),
)
const rpc = {
  getNetwork: async () => ({ passphrase: TESTNET.passphrase, protocolVersion: "30" }),
  getTransaction: async () =>
    ({
      status: "SUCCESS",
      ledger: 20,
      returnValue: contract.address().toScVal(),
      envelopeXdr: tx.toEnvelope(),
    }) as Api.GetTransactionResponse,
  getLedgerEntries: async () => ({
    latestLedger: 26,
    entries: [{ key: contract.getFootprint(), val: data }],
  }),
}
test("the instance binds the exact creation envelope, network, Wasm, profile and asset pair", async () => {
  await verifyDeployment(rpc, deployment, health)
  assert.equal(await readInstance(rpc, deployment), 1n << 60n)
  for (const change of [
    { deploymentHash: "a".repeat(64) },
    { wasmHash: "a".repeat(64) },
    { deploymentLedger: 25 },
    { profile: "Accelerated", secondsPerUnit: 60 },
    { usdcContractId: TESTNET.xlmContractId },
  ]) {
    await assert.rejects(verifyDeployment(rpc, { ...deployment, ...change } as Deployment, health))
  }
  await assert.rejects(
    verifyDeployment(
      { ...rpc, getNetwork: async () => ({ passphrase: "Other", protocolVersion: "30" }) },
      deployment,
      health,
    ),
  )
})
test("history outside retention still requires a readable, matching instance", async () => {
  const server = {
    ...rpc,
    getTransaction: async () => {
      throw new Error("receipt not retained")
    },
  }
  const older = { ...health, oldestLedger: 21 }
  await verifyDeployment(server, deployment, older)
  await assert.rejects(
    verifyDeployment(
      { ...server, getLedgerEntries: async () => ({ latestLedger: 26, entries: [] }) },
      deployment,
      older,
    ),
    /archived/,
  )
  await assert.rejects(verifyDeployment(server, deployment, { ...health, latestLedger: 19 }))
})
