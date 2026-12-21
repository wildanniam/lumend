import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { type Deployment, type Profile, secondsPerUnit, TESTNET } from "@lumend/shared"
import { readInstance, verifyDeployment } from "@lumend/shared/deployment"
import { deployments } from "@lumend/shared/manifest"
import {
  Address,
  Contract,
  Operation,
  type rpc,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk"

export class DeploymentError extends Error {}

type Step = "upload" | Profile
type Signer = { address: string; sign(tx: Transaction): Transaction }
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest()

export function steps(wasm: Uint8Array, address: string) {
  const wasmHash = sha256(wasm)
  function create(profile: Profile) {
    return Operation.createCustomContract({
      address: new Address(address),
      wasmHash,
      salt: sha256(`Lumend:${wasmHash.toString("hex")}:${profile}`),
      constructorArgs: [
        xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(profile)]),
        new Address(TESTNET.xlmContractId).toScVal(),
        new Address(TESTNET.usdcContractId).toScVal(),
      ],
    })
  }
  return {
    wasmHash: wasmHash.toString("hex"),
    upload: Operation.uploadContractWasm({ wasm }),
    Standard: create("Standard"),
    Accelerated: create("Accelerated"),
  }
}

function match(tx: Transaction, source: string, operation: xdr.Operation) {
  const op = tx.operations[0]
  if (
    tx.source !== source ||
    tx.networkPassphrase !== TESTNET.passphrase ||
    tx.operations.length !== 1 ||
    op?.type !== "invokeHostFunction" ||
    op.source ||
    operation.body.type !== "invokeHostFunction" ||
    !op.func.equals(operation.body.value.hostFunction)
  ) {
    throw new DeploymentError("Transaction differs from deployment plan")
  }
  return Buffer.from(tx.hash()).toString("hex")
}

// Persist the public hash with exclusive creation before sending. On an
// ambiguous response the next run polls this exact hash instead of resubmitting.
async function submit(
  server: rpc.Server,
  signer: Signer,
  directory: string,
  step: Step,
  operation: xdr.Operation,
) {
  const file = join(directory, `${step}.hash`)
  let hash: string
  if (existsSync(file)) {
    hash = readFileSync(file, "utf8").trim()
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new DeploymentError(`Invalid ${step} journal`)
  } else {
    const source = await server.getAccount(signer.address)
    const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: TESTNET.passphrase })
      .addOperation(operation)
      .setTimeout(120)
      .build()
    const prepared = await server.prepareTransaction(tx)
    hash = match(prepared, signer.address, operation)
    const signed = signer.sign(prepared)
    if (match(signed, signer.address, operation) !== hash)
      throw new DeploymentError("Signer changed transaction")
    writeFileSync(file, `${hash}\n`, { flag: "wx", mode: 0o600, flush: true })
    const result = await server.sendTransaction(signed)
    if (result.hash !== hash || result.status === "ERROR")
      throw new DeploymentError(`Check submitted ${step} transaction`)
  }
  const receipt = await server.pollTransaction(hash, { attempts: 30 })
  if (receipt.status !== "SUCCESS" || !receipt.returnValue)
    throw new DeploymentError(`${step} not confirmed. Check journal before retrying.`)
  const tx = new Transaction(receipt.envelopeXdr, TESTNET.passphrase)
  if (match(tx, signer.address, operation) !== hash)
    throw new DeploymentError("Receipt hash mismatch")
  return { hash, ledger: receipt.ledger, value: receipt.returnValue }
}

export async function deploy(
  server: rpc.Server,
  signer: Signer,
  plan: ReturnType<typeof steps>,
  directory: string,
) {
  const network = await server.getNetwork()
  if (
    network.passphrase !== TESTNET.passphrase ||
    Number(network.protocolVersion) !== TESTNET.protocolVersion
  ) {
    throw new DeploymentError("Expected Stellar Testnet")
  }
  const upload = await submit(server, signer, directory, "upload", plan.upload)
  if (
    upload.value.type !== "scvBytes" ||
    Buffer.from(upload.value.value.value).toString("hex") !== plan.wasmHash
  ) {
    throw new DeploymentError("Unexpected uploaded Wasm")
  }
  const result = []
  for (const profile of ["Standard", "Accelerated"] as const) {
    const { hash, ledger, value } = await submit(server, signer, directory, profile, plan[profile])
    if (value.type !== "scvAddress") throw new DeploymentError("Missing deployed contract ID")
    result.push({
      deployment: `${profile.toLowerCase()}-${hash}`,
      network: TESTNET.passphrase,
      profile,
      secondsPerUnit: secondsPerUnit[profile],
      contractId: scValToNative(value),
      deploymentLedger: ledger,
      deploymentHash: hash,
      wasmHash: plan.wasmHash,
      eventVersion: "v1",
      xlmContractId: TESTNET.xlmContractId,
      usdcContractId: TESTNET.usdcContractId,
      usdcIssuer: TESTNET.usdcIssuer,
    })
  }
  return deployments(JSON.stringify(result))
}

// Report the smallest remaining extension window, including currently idle loans.
// TTL is measured in ledgers and never substitutes for the contractual due time.
export async function inspect(server: rpc.Server, d: Deployment) {
  const health = await server.getHealth()
  await verifyDeployment(server, d, health).catch(() => {
    throw new DeploymentError(
      `Check ${d.profile} network, deployment receipt and contract configuration`,
    )
  })
  const last = await readInstance(server, d, health.latestLedger)
  const contract = new Contract(d.contractId)
  const code = xdr.LedgerKey.contractCode(
    new xdr.LedgerKeyContractCode({ hash: Buffer.from(d.wasmHash, "hex") }),
  )
  let minExpiry = Infinity
  let earliest = ""
  let head = health.latestLedger
  async function check(keys: Map<string, xdr.LedgerKey>) {
    const { entries, latestLedger } = await server.getLedgerEntries(...keys.values())
    if (!Number.isSafeInteger(latestLedger) || latestLedger < head)
      throw new DeploymentError("Stale TTL provider")
    head = latestLedger
    const expiries = new Map(entries.map((e) => [e.key.toXdr("base64"), e.liveUntilLedgerSeq]))
    for (const [name, key] of keys) {
      const expiry = expiries.get(key.toXdr("base64"))
      if (expiry === undefined || !Number.isSafeInteger(expiry))
        throw new DeploymentError(`Missing or archived ${d.profile} ${name}`)
      if (expiry < minExpiry) {
        minExpiry = expiry
        earliest = name
      }
    }
  }
  await check(
    new Map([
      ["instance", contract.getFootprint()],
      ["code", code],
    ]),
  )
  for (let i = 1n; i <= last; ) {
    const keys = new Map<string, xdr.LedgerKey>()
    for (; i <= last && keys.size < 64; i++) {
      keys.set(
        `position ${i}`,
        xdr.LedgerKey.contractData(
          new xdr.LedgerKeyContractData({
            key: xdr.ScVal.scvU64(i),
            contract: contract.address().toScAddress(),
            durability: xdr.ContractDataDurability.persistent,
          }),
        ),
      )
    }
    await check(keys)
  }
  return {
    profile: d.profile,
    contractId: d.contractId,
    creationReceipt: d.deploymentLedger >= health.oldestLedger ? "verified" : "outside retention",
    lastId: last.toString(),
    head,
    earliest,
    minExpiry,
    remainingLedgers: minExpiry - head,
  }
}
