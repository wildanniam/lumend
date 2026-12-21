import { type Deployment, secondsPerUnit, TESTNET } from "@lumend/shared"
import { StrKey } from "@stellar/stellar-sdk"

const hash = /^[a-f0-9]{64}$/

// The public response is built from known fields only, never arbitrary environment keys.
export function deployments(raw: string | undefined): Deployment[] {
  if (!raw) return []
  const entries = JSON.parse(raw)
  if (!Array.isArray(entries) || entries.length !== 2)
    throw Error("Expected both deployment profiles")
  const result = entries.map((v: Deployment): Deployment => {
    if (
      !v ||
      typeof v.deployment !== "string" ||
      !/^[a-zA-Z0-9_-]{1,96}$/.test(v.deployment) ||
      v.network !== TESTNET.passphrase ||
      typeof v.profile !== "string" ||
      !Object.hasOwn(secondsPerUnit, v.profile) ||
      secondsPerUnit[v.profile] !== v.secondsPerUnit ||
      v.eventVersion !== "v1" ||
      typeof v.contractId !== "string" ||
      !StrKey.isValidContract(v.contractId) ||
      !Number.isSafeInteger(v.deploymentLedger) ||
      v.deploymentLedger < 1 ||
      ![v.wasmHash, v.deploymentHash].every((x) => typeof x === "string" && hash.test(x)) ||
      v.xlmContractId !== TESTNET.xlmContractId ||
      v.usdcContractId !== TESTNET.usdcContractId ||
      v.usdcIssuer !== TESTNET.usdcIssuer
    )
      throw Error("Invalid Testnet deployment")
    const {
      deployment,
      network,
      contractId,
      wasmHash,
      deploymentHash,
      deploymentLedger,
      eventVersion,
      xlmContractId,
      usdcContractId,
      usdcIssuer,
    } = v
    const unit =
      v.profile === "Standard"
        ? ({ profile: "Standard", secondsPerUnit: 86400 } as const)
        : ({ profile: "Accelerated", secondsPerUnit: 60 } as const)
    return {
      deployment,
      network,
      contractId,
      wasmHash,
      deploymentHash,
      deploymentLedger,
      eventVersion,
      xlmContractId,
      usdcContractId,
      usdcIssuer,
      ...unit,
    }
  })
  const [a, b] = result
  if (
    !a ||
    !b ||
    a.wasmHash !== b.wasmHash ||
    a.contractId === b.contractId ||
    a.profile === b.profile ||
    a.deployment === b.deployment
  )
    throw Error("Expected distinct profiles of the same Wasm")
  return result
}
