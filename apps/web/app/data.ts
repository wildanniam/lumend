import type { Deployment, Position } from "@lumend/shared"
import { toJson, totalDue } from "@lumend/shared"

export type Wire<T> = T extends bigint
  ? string
  : T extends object
    ? { [K in keyof T]: Wire<T[K]> }
    : T
export type PositionView = Wire<Position> & {
  id: string
  unresolved: boolean
  lastLedger: number
  rights: Record<"accept" | "cancel" | "refund" | "repay" | "withdraw" | "claim", boolean>
  remainingDue: string
  lockedXlm: string
  availableUsdc: string
}
export type ActivityEvent = {
  id: string
  action: string
  actor: string
  positionId: string
  revision: string
  timestamp: number
  txHash: string
  ledger: number
  // The recorded state after this event, and before it unless history has a gap.
  position: Wire<Position>
  previous: Wire<Position> | null
}
export type Meta = {
  deployment: string
  network: string
  contractId: string
  profile: Deployment["profile"]
  source: "indexer"
  indexedThrough: number | null
  indexedCloseTime: number | null
  checkedAt: number | null
  freshness: "current" | "stale" | "unavailable"
  historyCoverage: "complete" | "partial"
  head: number | null
  lag: number | null
  ageSeconds: number | null
  status: string
}
export type Page<T> = { meta: Meta; items: T[]; nextCursor: string | null }
export function positionView(
  id: string,
  p: Position,
  ledger: number,
  closeTime: number,
  unresolved = false,
): PositionView {
  const active = p.acceptedAt !== null
  const pending = !active && !p.cancelled && !p.refunded && !unresolved
  const open = pending && p.expiresAt > BigInt(closeTime)
  const balance = totalDue(p.terms) - p.paid
  const locked =
    active || (p.kind === "Request" && !p.refunded)
      ? p.terms.collateral - p.released - p.claimedXlm
      : 0n
  const before = p.dueAt !== null && BigInt(closeTime) < p.dueAt
  const canSettle = active && !unresolved
  return {
    ...JSON.parse(JSON.stringify(p, toJson)),
    id,
    unresolved,
    lastLedger: ledger,
    remainingDue: String(active && p.claimedXlm === 0n ? balance : 0n),
    lockedXlm: String(locked),
    availableUsdc: String(p.paid - p.withdrawn),
    rights: {
      accept: open,
      cancel: open,
      refund: !unresolved && !active && !p.refunded && (p.cancelled || !open),
      repay: canSettle && balance > 0n && before,
      withdraw: canSettle && p.paid > p.withdrawn,
      claim: canSettle && !before && locked > 0n,
    },
  }
}

export function toPosition(view: Wire<Position>): Position {
  const { terms: t } = view
  return {
    revision: BigInt(view.revision),
    kind: view.kind,
    maker: view.maker,
    terms: {
      principal: BigInt(t.principal),
      interest: BigInt(t.interest),
      collateral: BigInt(t.collateral),
      term: t.term,
      listingSeconds: BigInt(t.listingSeconds),
    },
    postedAt: BigInt(view.postedAt),
    expiresAt: BigInt(view.expiresAt),
    cancelled: view.cancelled,
    refunded: view.refunded,
    borrower: view.borrower,
    lender: view.lender,
    acceptedAt: view.acceptedAt === null ? null : BigInt(view.acceptedAt),
    dueAt: view.dueAt === null ? null : BigInt(view.dueAt),
    paid: BigInt(view.paid),
    released: BigInt(view.released),
    withdrawn: BigInt(view.withdrawn),
    claimedXlm: BigInt(view.claimedXlm),
  }
}
