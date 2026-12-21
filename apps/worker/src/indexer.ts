import { type Deployment, toJson } from "@lumend/shared"
import type { ClientBase } from "pg"
import type { IndexedEvent, Snapshot, Source } from "./source.js"

type Db = Pick<ClientBase, "query">
type State = {
  through: string | null
  close_time: string | null
  head: string | null
  rebuild_from: string | null
  next_id: string | null
  last_id: string | null
}
const wire = (v: unknown) => JSON.stringify(v, toJson)

async function transaction(db: Db, write: () => Promise<void>) {
  await db.query("BEGIN")
  try {
    await write()
    await db.query("COMMIT")
  } catch (error) {
    await db.query("ROLLBACK")
    throw error
  }
}

async function project(db: Db, key: string, s: Snapshot, fromEvent: boolean) {
  const { id, position, ledger } = s
  const {
    rows: [prev],
  } = await db.query<{ revision: string; ledger: string; same: boolean }>(
    "SELECT revision,ledger,data=$3::jsonb AS same FROM lumend.positions WHERE deployment=$1 AND id=$2",
    [key, id, wire(position)],
  )
  const revision = BigInt(prev?.revision ?? 0)
  if (position.revision === revision) {
    if (!prev?.same) throw Error("Conflicting revision")
    return
  }
  if (position.revision < revision) {
    if (!fromEvent || ledger > Number(prev?.ledger)) throw Error("Regressed snapshot")
    return
  }
  if ((fromEvent && position.revision !== revision + 1n) || ledger < Number(prev?.ledger ?? 0))
    throw Error("Revision gap")
  await db.query(
    `INSERT INTO lumend.positions(deployment,id,data,ledger) VALUES ($1,$2,$3,$4)
 ON CONFLICT (deployment,id) DO UPDATE SET data=excluded.data, ledger=excluded.ledger`,
    [key, id, wire(position), ledger],
  )
}

async function apply(db: Db, key: string, event: IndexedEvent) {
  const {
    change: {
      topics: [version, action, id],
      actor,
      position,
      timestamp,
    },
    ledger,
    txHash,
    eventId,
    raw,
  } = event
  const values = [
    key,
    eventId,
    id,
    position.revision,
    ledger,
    timestamp,
    txHash,
    action,
    actor,
    version,
    wire(raw),
    wire(position),
  ]
  const result = await db.query(
    `INSERT INTO lumend.events
 (deployment,event_id,position_id,revision,ledger,close_time,tx_hash,action,actor,version,raw,data)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (deployment,event_id) DO NOTHING`,
    values,
  )
  if (!result.rowCount) {
    const same = await db.query(
      `SELECT 1 FROM lumend.events WHERE deployment=$1 AND event_id=$2 AND
   position_id=$3 AND revision=$4 AND ledger=$5 AND close_time=$6 AND tx_hash=$7 AND action=$8 AND
   actor=$9 AND version=$10 AND raw=$11 AND data=$12`,
      values,
    )
    if (!same.rowCount) throw Error("Conflicting event")
    return
  }
  const missing = await db.query("SELECT 1 FROM lumend.unresolved WHERE deployment=$1 AND id=$2", [
    key,
    id,
  ])
  // Keep receipts for an archived ID, but do not infer the missing balance from a partial stream.
  if (!missing.rowCount) await project(db, key, { id, position, ledger }, true)
}

async function recover(db: Db, key: string, source: Source, ids: bigint[], advance?: bigint) {
  if (!ids.length) return
  const snapshots = new Map((await source.snapshots(ids)).map((s) => [s.id, s]))
  await transaction(db, async () => {
    for (const id of ids) {
      const snapshot = snapshots.get(id)
      if (snapshot) {
        const {
          rows: [latest],
        } = await db.query(
          "SELECT max(revision) AS revision FROM lumend.events WHERE deployment=$1 AND position_id=$2",
          [key, id],
        )
        if (BigInt(latest?.revision ?? 0) > snapshot.position.revision)
          throw Error("Provider behind receipts")
        await project(db, key, snapshot, false)
        await db.query("DELETE FROM lumend.unresolved WHERE deployment=$1 AND id=$2", [key, id])
      } else {
        await db.query(
          "INSERT INTO lumend.unresolved(deployment,id) VALUES ($1,$2) ON CONFLICT (deployment,id) DO UPDATE SET attempted=clock_timestamp()",
          [key, id],
        )
      }
    }
    if (advance)
      await db.query("UPDATE lumend.sync_state SET next_id=$2 WHERE deployment=$1", [key, advance])
  })
}

async function sync(db: Db, d: Deployment, source: Source) {
  const key = d.deployment
  const {
    rows: [s],
  } = await db.query<State>(
    `INSERT INTO lumend.sync_state AS x (deployment,manifest,status) VALUES ($1,$2,'starting')
 ON CONFLICT(deployment) DO UPDATE SET manifest=x.manifest WHERE x.manifest=excluded.manifest
 RETURNING through,close_time,head,rebuild_from,next_id,last_id`,
    [key, wire(d)],
  )
  if (!s) throw Error("Deployment identity changed")
  const { head, oldest } = await source.verify()
  if (head < Math.max(d.deploymentLedger, Number(s.head)) || oldest > head)
    throw Error("Provider regressed")
  const checked = Math.floor(Date.now() / 1000)
  const next = s.through ? Number(s.through) + 1 : d.deploymentLedger
  let start = s.rebuild_from ? Number(s.rebuild_from) : next
  if (start < oldest) {
    // Scan from the captured head after reading snapshots. This covers races with new positions.
    const last = await source.lastId()
    const {
      rows: [known],
    } = await db.query("SELECT max(id) AS id FROM lumend.positions WHERE deployment=$1", [key])
    if (last < BigInt(known?.id ?? 0)) throw Error("Regressed contract counter")
    await db.query(
      `UPDATE lumend.sync_state SET rebuild_from=$2, next_id=1, last_id=$3, head=$2,
    status='rebuilding',gaps=gaps||jsonb_build_array(jsonb_build_array($4::bigint,$2::bigint-1))
    WHERE deployment=$1`,
      [key, head, last, start],
    )
    s.next_id = "1"
    s.last_id = String(last)
    start = head
  }
  if (s.next_id && s.last_id) {
    const ids: bigint[] = []
    for (let i = BigInt(s.next_id); i <= BigInt(s.last_id) && ids.length < 64; i++) ids.push(i)
    const last = ids.at(-1)
    if (last !== undefined) {
      // The final batch is safe to replay if the range below fails.
      const more = last < BigInt(s.last_id)
      await recover(db, key, source, ids, more ? last + 1n : undefined)
      if (more) return "syncing"
    }
  } else {
    const { rows } = await db.query(
      "SELECT id FROM lumend.unresolved WHERE deployment=$1 ORDER BY attempted,id LIMIT 64",
      [key],
    )
    await recover(
      db,
      key,
      source,
      rows.map((r) => BigInt(r.id)),
    )
  }
  const end = Math.min(head, start + 255)
  const batch = start <= end ? await source.scan(start, end) : null
  const closeTime = batch?.closeTime ?? Number(s.close_time)
  if (!Number.isSafeInteger(closeTime) || closeTime <= 0 || closeTime < Number(s.close_time))
    throw Error("Invalid ledger time")
  const { rowCount } = await db.query(
    "SELECT 1 FROM lumend.unresolved WHERE deployment=$1 LIMIT 1",
    [key],
  )
  // An instance read can be ahead of the head captured before reconstruction.
  const ahead = await db.query(
    "SELECT 1 FROM lumend.positions WHERE deployment=$1 AND ledger>$2 LIMIT 1",
    [key, end],
  )
  const status = end < head || ahead.rowCount ? "syncing" : rowCount ? "unresolved" : "ready"
  await transaction(db, async () => {
    for (const event of (batch?.events ?? []).sort((a, b) =>
      a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0,
    )) {
      if (event.ledger < start || event.ledger > end || event.change.timestamp > BigInt(closeTime))
        throw Error("Event outside range")
      await apply(db, key, event)
    }
    await db.query(
      `UPDATE lumend.sync_state SET through=$2, close_time=$3, head=$4,
  checked_at=$5,status=$6,fault=NULL,rpc_cursor=coalesce($7,rpc_cursor),rebuild_from=NULL,next_id=NULL,last_id=NULL
  WHERE deployment=$1`,
      [key, end, closeTime, head, checked, status, batch?.cursor ?? null],
    )
  })
  return status
}

// A session connection (not transaction pooling) owns this lock through verification and commit.
export async function syncOnce(db: Db, d: Deployment, source: Source) {
  const args = [d.deployment]
  const lock = await db.query(
    "SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired",
    args,
  )
  if (!lock.rows[0].acquired) return "busy"
  try {
    return await sync(db, d, source)
  } catch (error) {
    // Keep provider URLs, raw SQL errors and addresses out of public health responses.
    const detail = error instanceof Error ? error.message : ""
    const fault =
      /^(Revision gap|Conflicting (event|revision)|Provider regressed|Invalid ledger time|Unsupported Lumend event version or topics|Regressed snapshot|RPC cursor stalled or outside retained range)$/.test(
        detail,
      )
        ? detail
        : "Sync unavailable"
    await db.query(
      "UPDATE lumend.sync_state SET status='error',fault=$2 WHERE deployment=$1 AND manifest=$3::jsonb",
      [d.deployment, fault, wire(d)],
    )
    throw error
  } finally {
    await db.query("SELECT pg_advisory_unlock(hashtextextended($1,0))", args)
  }
}
