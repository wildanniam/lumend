import { type Deployment, TESTNET } from "@lumend/shared"

// Type-checked shape only. These placeholders cannot identify a deployment.
export const example = {
  deployment: "example-standard",
  network: TESTNET.passphrase,
  contractId: "<deployed Lumend contract ID>",
  deploymentLedger: 0,
  deploymentHash: "<deployment transaction hash>",
  wasmHash: "<Wasm hash shared by both profiles>",
  profile: "Standard",
  secondsPerUnit: 86400,
  eventVersion: "v1",
  usdcIssuer: TESTNET.usdcIssuer,
  xlmContractId: TESTNET.xlmContractId,
  usdcContractId: TESTNET.usdcContractId,
} satisfies Deployment
