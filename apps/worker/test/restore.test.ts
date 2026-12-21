import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import test from "node:test"
import { type Deployment, TESTNET } from "@lumend/shared"
import { decodePositionChanged } from "@lumend/shared/events"
import { Contract, xdr } from "@stellar/stellar-sdk"
import { Client } from "pg"
import { syncOnce } from "../src/indexer.js"
import type { Source } from "../src/source.js"

test("an off-host dump before settlement recovers both streams without replaying credit", async (t) => {
  const socket = process.env.LUMEND_TEST_SOCKET
  const path = process.env.LUMEND_XDR_PATH
  assert(socket?.startsWith("/tmp/lumend.") && path)
  const db = new Client({ host: socket })
  await db.connect()
  const recovered = new Client({ host: socket, database: "restored" })
  t.after(async () => {
    await db.end()
    await recovered.end()
  })
  const fixtures: { event: string; contractId: string }[] = JSON.parse(readFileSync(path, "utf8"))
  const streams = [...new Set(fixtures.map((f) => f.contractId))].map((contractId, i) => {
    const d: Deployment = {
      deployment: `restore-${i}`,
      network: TESTNET.passphrase,
      contractId,
      wasmHash: "f".repeat(64),
      deploymentLedger: 11,
      deploymentHash: String(i).repeat(64),
      eventVersion: "v1",
      usdcIssuer: TESTNET.usdcIssuer,
      usdcContractId: TESTNET.usdcContractId,
      xlmContractId: TESTNET.xlmContractId,
      ...(i
        ? ({ profile: "Accelerated", secondsPerUnit: 60 } as const)
        : ({ profile: "Standard", secondsPerUnit: 86400 } as const)),
    }
    const events = fixtures
      .filter((f) => f.contractId === contractId)
      .map(({ event }, j) => {
        const { topics: topic, data: value } = xdr.ContractEvent.fromXdr(event, "base64").body.v0
        const change = decodePositionChanged(contractId, {
          contractId: new Contract(contractId),
          type: "contract",
          topic,
          value,
        })
        assert(change)
        const ledger = 11 + j
        return {
          change,
          ledger,
          eventId: `${String(BigInt(ledger) << 32n).padStart(19, "0")}-0000000001`,
          txHash: "d".repeat(64),
          raw: { topic: topic.map((x) => x.toXdr("base64")), value: value.toXdr("base64") },
        }
      })
    function provider(head: number): Source {
      return {
        verify: async () => ({ head, oldest: 1 }),
        scan: async (start, end) => {
          const batch = events.filter((e) => e.ledger >= start && e.ledger <= end)
          return {
            events: batch,
            cursor: String(end),
            closeTime: Number(batch.at(-1)?.change.timestamp),
          }
        },
        lastId: async () => 1n,
        snapshots: async () => [],
      }
    }
    return { d, provider }
  })
  for (const { d, provider } of streams) await syncOnce(db, d, provider(12))
  execFileSync("bash", ["ops/backup.sh", `${socket}/backup`])
  await db.query("CREATE DATABASE restored")
  execFileSync("pg_restore", [
    "--exit-on-error",
    "--no-owner",
    "-d",
    "restored",
    `${socket}/backup/lumend.dump`,
  ])
  await recovered.connect()
  assert.equal((await recovered.query("select count(*) from lumend.events")).rows[0].count, "4")
  await recovered.query("SET ROLE lumend_writer")
  for (const { d, provider } of streams) {
    await syncOnce(db, d, provider(25))
    await assert.rejects(() => syncOnce(recovered, d, provider(11)), /regressed/)
    await syncOnce(recovered, d, provider(25))
    await syncOnce(recovered, d, provider(25))
  }
  const compare = "select deployment,id,revision,data from lumend.positions order by deployment,id"
  assert.deepEqual((await db.query(compare)).rows, (await recovered.query(compare)).rows)
  assert.equal((await recovered.query("select count(*) from lumend.events")).rows[0].count, "13")
})
