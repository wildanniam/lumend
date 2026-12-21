import { setTimeout as pause } from "node:timers/promises"
import { type Deployment, TESTNET } from "@lumend/shared"
import { databaseConfig } from "@lumend/shared/database"
import { deployments } from "@lumend/shared/manifest"
import { Pool } from "pg"
import { syncOnce } from "./indexer.js"
import { createRpc } from "./rpc.js"

const list = deployments(process.env.LUMEND_DEPLOYMENTS)
if (!list.length || !process.env.WORKER_DATABASE_URL)
  throw Error("Worker needs database and deployment configuration")
const db = new Pool({
  ...databaseConfig(process.env.WORKER_DATABASE_URL, process.env.WORKER_DATABASE_CA),
  max: 2,
  connectionTimeoutMillis: 10000,
})
db.on("error", () => console.error("Idle PostgreSQL connection lost"))
const controller = new AbortController()
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => controller.abort())
async function run(d: Deployment) {
  const rpc = createRpc(process.env.STELLAR_RPC_URL || TESTNET.rpcUrl, d)
  while (!controller.signal.aborted) {
    let delay = 5000
    try {
      const client = await db.connect()
      let discard = true
      try {
        const result = await syncOnce(client, d, rpc)
        discard = false
        if (result === "syncing") delay = 50
        if (result === "unresolved") console.warn(d.deployment, "Unresolved positions")
      } finally {
        client.release(discard)
      }
    } catch (error) {
      console.error(
        d.deployment,
        "Sync stopped at previous checkpoint",
        error instanceof Error ? error.name : "Error",
      )
    }
    await pause(delay, undefined, { signal: controller.signal }).catch(() => {})
  }
}
await Promise.all(list.map(run))
await db.end()
