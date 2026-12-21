import { type Deployment, secondsPerUnit, TESTNET } from "@lumend/shared"
import { Asset, Contract, scValToNative, TransactionBuilder, xdr } from "@stellar/stellar-sdk"
import type { Api, Server } from "@stellar/stellar-sdk/rpc"

/** Check immutable identity even on a provider whose transaction history has rolled over. */
export async function readInstance(
  server: Pick<Server, "getLedgerEntries">,
  deployment: Deployment,
  minLedger = deployment.deploymentLedger,
) {
  const contract = new Contract(deployment.contractId)
  const key = contract.getFootprint()
  const { entries, latestLedger } = await server.getLedgerEntries(key)
  const entry = entries[0]
  if (
    entries.length !== 1 ||
    !entry ||
    !entry.key.equals(key) ||
    entry.val.type !== "contractData" ||
    !entry.val.value.contract.equals(contract.address().toScAddress()) ||
    entry.val.value.key.type !== "scvLedgerKeyContractInstance" ||
    entry.val.value.val.type !== "scvContractInstance" ||
    !Number.isSafeInteger(latestLedger) ||
    latestLedger < Math.max(minLedger, deployment.deploymentLedger) ||
    (entry.liveUntilLedgerSeq !== undefined && entry.liveUntilLedgerSeq < latestLedger)
  ) {
    throw new Error(
      "Lumend instance missing or archived. Verify deployment and restore before retrying.",
    )
  }
  const { executable, storage } = entry.val.value.val.value
  if (
    executable.type !== "contractExecutableWasm" ||
    executable.wasmHash.toString() !== deployment.wasmHash
  )
    throw new Error("Unexpected Lumend Wasm hash.")
  const { config, last_id } = scValToNative(xdr.ScVal.scvMap(storage))
  if (
    typeof last_id !== "bigint" ||
    last_id < 0n ||
    config?.version !== 1 ||
    !Array.isArray(config.profile) ||
    config.profile.length !== 1 ||
    config.profile[0] !== deployment.profile ||
    config.seconds_per_unit !== deployment.secondsPerUnit ||
    config.seconds_per_unit !== secondsPerUnit[deployment.profile] ||
    config.xlm !== TESTNET.xlmContractId ||
    config.usdc !== TESTNET.usdcContractId
  ) {
    throw new Error("Lumend profile or assets do not match the deployment.")
  }
  return last_id as bigint
}

export async function verifyDeployment(
  server: Pick<Server, "getNetwork" | "getTransaction" | "getLedgerEntries">,
  deployment: Deployment,
  health: Api.GetHealthResponse,
) {
  const network = await server.getNetwork()
  if (
    health.status !== "healthy" ||
    !Number.isSafeInteger(health.oldestLedger) ||
    !Number.isSafeInteger(health.latestLedger) ||
    health.oldestLedger < 1 ||
    health.oldestLedger > health.latestLedger ||
    health.latestLedger < deployment.deploymentLedger ||
    network.passphrase !== TESTNET.passphrase ||
    Number(network.protocolVersion) !== TESTNET.protocolVersion ||
    deployment.network !== TESTNET.passphrase ||
    deployment.eventVersion !== "v1" ||
    deployment.usdcIssuer !== TESTNET.usdcIssuer ||
    deployment.xlmContractId !== TESTNET.xlmContractId ||
    deployment.usdcContractId !== TESTNET.usdcContractId ||
    Asset.native().contractId(network.passphrase) !== deployment.xlmContractId ||
    new Asset("USDC", TESTNET.usdcIssuer).contractId(network.passphrase) !==
      deployment.usdcContractId
  ) {
    throw new Error("Check Stellar Testnet, assets and deployment ledger.")
  }
  if (deployment.deploymentLedger >= health.oldestLedger) {
    const receipt = await server.getTransaction(deployment.deploymentHash)
    if (
      receipt.status !== "SUCCESS" ||
      receipt.ledger !== deployment.deploymentLedger ||
      receipt.returnValue?.type !== "scvAddress" ||
      scValToNative(receipt.returnValue) !== deployment.contractId
    )
      throw new Error("Deployment receipt missing or mismatched.")
    // The SDK echoes the requested hash even on an inconsistent RPC response.
    const tx = TransactionBuilder.fromXDR(receipt.envelopeXdr.toXdr("base64"), network.passphrase)
    const op = tx.operations[0]
    if (
      new xdr.Hash(tx.hash()).toString() !== deployment.deploymentHash ||
      op?.type !== "invokeHostFunction" ||
      op.func.type !== "hostFunctionTypeCreateContractV2"
    ) {
      throw new Error("Expected the contract creation transaction hash.")
    }
  }
  await readInstance(server, deployment, health.latestLedger)
}
