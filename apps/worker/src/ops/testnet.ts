import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { type Deployment, roles, secondsPerUnit, TESTNET } from "@lumend/shared"
import { deployments } from "@lumend/shared/manifest"
import { Address, contract, Keypair, rpc, Transaction } from "@stellar/stellar-sdk"
import { DeploymentError, deploy, inspect, steps } from "./deploy.js"

function stellar(args: string[], input?: string) {
  // Force explicit Testnet flags even if a developer has a mainnet CLI default.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("STELLAR_")),
  )
  const response = spawnSync(".tools/bin/stellar", args, {
    env,
    input,
    encoding: "utf8",
    timeout: 60000,
  })
  if (response.status !== 0)
    throw new DeploymentError(
      "Check pnpm setup:stellar and the Testnet identity in your OS keychain",
    )
  return response.stdout.trim()
}

function cliSigner(alias: string) {
  if (!/^[a-zA-Z][\w-]{0,47}$/.test(alias)) throw new DeploymentError("Supply a CLI alias only")
  const address = stellar(["keys", "public-key", alias])
  const account = Keypair.fromPublicKey(address)
  return {
    address,
    sign(tx: Transaction) {
      const encoded = stellar(
        [
          "tx",
          "sign",
          "--sign-with-key",
          alias,
          "--rpc-url",
          TESTNET.rpcUrl,
          "--network-passphrase",
          TESTNET.passphrase,
          "--no-cache",
        ],
        tx.toXdr(),
      )
      const signed = new Transaction(encoded, TESTNET.passphrase)
      const signature = signed.signatures[0]
      if (
        !signature ||
        signed.signatures.length !== 1 ||
        !account.verify(tx.hash(), signature.signature)
      ) {
        throw new DeploymentError("Bad Testnet signature")
      }
      return signed
    },
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      wasm: { type: "string" },
      deployer: { type: "string" },
      sha256: { type: "string" },
    },
  })
  const [mode = "plan"] = positionals
  if (positionals.length > 1 || !["plan", "deploy", "verify"].includes(mode))
    throw new DeploymentError("Choose plan, deploy or verify")
  const server = new rpc.Server(TESTNET.rpcUrl, { timeout: 15000 })
  let manifests: Deployment[]
  if (mode === "verify") {
    if (Object.keys(values).length)
      throw new DeploymentError("verify takes LUMEND_DEPLOYMENTS only")
    manifests = deployments(process.env.LUMEND_DEPLOYMENTS)
    if (!manifests.length) throw new DeploymentError("Missing LUMEND_DEPLOYMENTS")
  } else {
    const wasm = readFileSync(values.wasm ?? "target/wasm32v1-none/release/lumend.wasm")
    const spec = contract.Spec.fromWasm(wasm)
    const functions = spec.funcs().map((f) => f.name.toString())
    for (const name of [
      "__constructor",
      "get_config",
      "last_id",
      "get_position",
      "preview_repay",
      ...Object.keys(roles),
    ]) {
      if (!functions.includes(name)) throw new DeploymentError("Missing Lumend ABI")
    }
    const { wasmHash } = steps(wasm, Address.account(new Uint8Array(32)).toString())
    if (mode === "plan") {
      console.log(
        JSON.stringify(
          {
            network: TESTNET.passphrase,
            wasmHash,
            secondsPerUnit,
            xlm: TESTNET.xlmContractId,
            usdc: TESTNET.usdcContractId,
          },
          null,
          2,
        ),
      )
      return
    }
    if (values.sha256 !== wasmHash || !values.deployer)
      throw new DeploymentError("Deploy requires --deployer and the reviewed --sha256")
    const signer = cliSigner(values.deployer)
    const dir = join(".tools", "testnet", signer.address, wasmHash)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    manifests = await deploy(server, signer, steps(wasm, signer.address), dir)
  }
  for (const d of manifests) {
    const report = await inspect(server, d)
    console.error(JSON.stringify(report))
    if (report.remainingLedgers < 17280) process.exitCode = 2
  }
  if (mode === "deploy") console.log(JSON.stringify(manifests))
}

main().catch((error) => {
  // No raw SDK responses, signed envelopes, subprocess input or environment dumps.
  console.error(
    error instanceof DeploymentError
      ? error.message
      : "Check build, manifest, Testnet RPC and deployment journal.",
  )
  process.exitCode = 1
})
