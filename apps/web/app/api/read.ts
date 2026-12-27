import { createHash } from "node:crypto"
import { type Deployment, isTerm, type Position, positionId } from "@lumend/shared"
import { databaseConfig } from "@lumend/shared/database"
import { deployments } from "@lumend/shared/manifest"
import { StrKey } from "@stellar/stellar-sdk"
import { Pool, type PoolClient } from "pg"
import { type Meta, positionView, toPosition, type Wire } from "../data"

let pool: Pool | undefined
function connection() {
  if (!process.env.READ_DATABASE_URL) throw Error("Missing database")
  if (!pool) {
    pool = new Pool({
      ...databaseConfig(process.env.READ_DATABASE_URL, process.env.READ_DATABASE_CA),
      max: 4,
      connectionTimeoutMillis: 4000,
      idleTimeoutMillis: 10000,
    })
    pool.on("error", () => console.error("Idle reader connection lost"))
  }
  return pool.connect()
}
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } })
class Invalid extends Error {}
function valid(condition: unknown): asserts condition {
  if (!condition) throw new Invalid()
}
function id(raw: string | undefined) {
  try {
    return positionId(raw)
  } catch {
    throw new Invalid()
  }
}

function parameters(segments: string[], params: URLSearchParams, d: Deployment) {
  const [endpoint, number] = segments
  const market = endpoint === "market",
    activity = endpoint === "activity"
  valid(market || activity || endpoint === "health" || endpoint === "positions")
  valid(segments.length === (endpoint === "positions" ? 2 : 1))
  const allowed = ["deployment"]
  if (market || activity) allowed.push("cursor", "limit")
  if (market) allowed.push("kind", "term")
  if (activity) allowed.push("address", "view", "positionId")
  for (const key of params.keys()) valid(allowed.includes(key) && params.getAll(key).length === 1)
  const kind = params.get("kind"),
    term = params.get("term"),
    address = params.get("address"),
    view = params.get("view")
  if (market) {
    valid(kind === "requests" || kind === "offers")
    valid(!params.has("term") || (/^[1-9][0-9]*$/.test(term ?? "") && isTerm(Number(term))))
  }
  if (activity) {
    valid(address && StrKey.isValidEd25519PublicKey(address))
    valid(view === "events" || view === "positions")
    if (params.has("positionId")) valid(view === "events")
  }
  const position =
    number !== undefined
      ? id(number)
      : params.has("positionId")
        ? id(params.get("positionId") ?? "")
        : null
  const limit = params.get("limit") ?? "20"
  valid(/^(?:[1-9][0-9]?|100)$/.test(limit))
  const scope = createHash("sha256")
    .update(
      JSON.stringify([d.deployment, d.contractId, endpoint, kind, term, address, view, position]),
    )
    .digest("base64url")
  const cursor = params.get("cursor")
  let after: string | null = null
  if (cursor !== null) {
    valid(cursor.length <= 80 && cursor.startsWith(`${scope}.`))
    after = cursor.slice(scope.length + 1)
    if (view === "events") valid(/^\d{19}-\d{10}$/.test(after))
    else id(after)
  }
  return { endpoint, address, kind, view, term, position, after, limit: Number(limit), scope }
}
type Query = ReturnType<typeof parameters>

async function metadata(db: PoolClient, d: Deployment): Promise<Meta> {
  const {
    rows: [s],
  } = await db.query(
    `SELECT through,close_time,head,checked_at,status,jsonb_array_length(gaps) AS gaps,
   floor(extract(epoch from now()))::bigint AS now FROM lumend.sync_state
   WHERE deployment=$1 AND manifest=$2::jsonb`,
    [d.deployment, JSON.stringify(d)],
  )
  const age = s?.checked_at ? Number(s.now) - Number(s.checked_at) : null
  // A successful poll is insufficient if the provider stopped advancing.
  const ledgerAge = s?.close_time ? Number(s.now) - Number(s.close_time) : null
  const recent = (seconds: number | null) => seconds !== null && seconds >= 0 && seconds < 30
  const current = s?.status === "ready" && s.through === s.head && recent(age) && recent(ledgerAge)
  return {
    network: d.network,
    deployment: d.deployment,
    contractId: d.contractId,
    profile: d.profile,
    source: "indexer",
    indexedThrough: s?.through ? Number(s.through) : null,
    indexedCloseTime: s?.close_time ? Number(s.close_time) : null,
    checkedAt: s?.checked_at ? Number(s.checked_at) : null,
    head: s?.head ? Number(s.head) : null,
    lag: s?.through ? Number(s.head) - Number(s.through) : null,
    ageSeconds: age,
    status: s?.status ?? "starting",
    freshness: !s?.through ? "unavailable" : current ? "current" : "stale",
    historyCoverage: !s?.through || s.gaps ? "partial" : "complete",
  }
}

type Row = { id: string; data: Wire<Position>; ledger: string; unresolved: boolean }
function hydrate(item: Row, meta: Meta) {
  // JSONB preserves base-unit strings. Hydrate integer fields only for exact arithmetic.
  return positionView(
    item.id,
    toPosition(item.data),
    Number(item.ledger),
    Number(meta.indexedCloseTime),
    item.unresolved,
  )
}
function page<T extends { id: string }>(rows: T[], q: Query) {
  const items = rows.slice(0, q.limit)
  return { items, nextCursor: rows.length > q.limit ? `${q.scope}.${items.at(-1)?.id}` : null }
}
const fields = "p.id,p.data,p.ledger,u.id IS NOT NULL AS unresolved"
const positions = "lumend.positions p LEFT JOIN lumend.unresolved u USING(deployment,id)"
async function response(db: PoolClient, d: Deployment, q: Query) {
  const meta = await metadata(db, d)
  if (q.endpoint === "health") return json({ meta })
  if (!meta.indexedThrough) return json({ meta, error: "Waiting for a verified snapshot." }, 503)
  const key = d.deployment
  if (q.endpoint === "positions") {
    const {
      rows: [row],
    } = await db.query<Row>(
      `SELECT ${fields} FROM ${positions} WHERE p.deployment=$1 AND p.id=$2`,
      [key, q.position],
    )
    if (row) return json({ meta, position: hydrate(row, meta) })
    if (meta.freshness !== "current")
      return json({ meta, error: "Position cannot be verified." }, 503)
    return json({ meta, error: "Position not found." }, 404)
  }
  if (q.view === "events") {
    const { rows } = await db.query(
      `SELECT e.event_id AS id,e.tx_hash AS "txHash",e.actor,e.action,e.position_id AS "positionId",
     e.revision,e.ledger::int,e.close_time::float8 AS timestamp,e.data AS position,b.data AS previous
     FROM lumend.events e
     JOIN lumend.positions p ON p.deployment=e.deployment AND p.id=e.position_id
     LEFT JOIN lumend.events b
     ON b.deployment=e.deployment AND b.position_id=e.position_id AND b.revision=e.revision-1
     WHERE e.deployment=$1 AND $2 IN (p.maker,p.borrower,p.lender)
     AND ($3::numeric IS NULL OR e.position_id=$3) AND ($4::text IS NULL OR e.event_id<$4)
     ORDER BY e.event_id DESC LIMIT $5`,
      [key, q.address, q.position, q.after, q.limit + 1],
    )
    return json({ meta, ...page(rows, q) })
  }
  const { rows } = await db.query<Row>(
    `SELECT ${fields} FROM ${positions}
 WHERE p.deployment=$1 AND ($2::numeric IS NULL OR p.id<$2)
 AND ($3::text IS NULL OR $3 IN (p.maker,p.borrower,p.lender))
 AND ($4::text IS NULL OR (p.kind=$4 AND NOT p.accepted))
 ORDER BY p.id DESC LIMIT $5`,
    [
      key,
      q.after,
      q.address,
      q.kind ? (q.kind === "requests" ? "Request" : "Offer") : null,
      q.limit + 1,
    ],
  )
  // Advance past every inspected position, including expired or filtered listings.
  const scanned = page(rows, q)
  const items = scanned.items
    .map((r) => hydrate(r, meta))
    .filter((p) => !q.kind || (p.rights.accept && (!q.term || String(p.terms.term) === q.term)))
  return json({ meta, items, nextCursor: scanned.nextCursor })
}
export async function read(
  request: Request,
  segments: string[],
  connect: () => Promise<PoolClient> = connection,
) {
  try {
    const list = deployments(process.env.LUMEND_DEPLOYMENTS)
    const params = new URL(request.url).searchParams
    if (segments.length === 1 && segments[0] === "deployments") {
      valid(!params.size)
      return json({ deployments: list })
    }
    const d = list.find((v) => v.deployment === params.get("deployment"))
    valid(d)
    const q = parameters(segments, params, d)
    const db = await connect()
    let discard = true
    try {
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
      await db.query("SET LOCAL statement_timeout = '4s'")
      const result = await response(db, d, q)
      await db.query("COMMIT")
      discard = false
      return result
    } finally {
      db.release(discard)
    }
  } catch (error) {
    return error instanceof Invalid
      ? json({ error: "Invalid query." }, 400)
      : json({ error: "Index unavailable. Retry shortly." }, 503)
  }
}
