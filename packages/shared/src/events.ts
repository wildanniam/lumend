import { type Position, type PositionChanged, roles, totalDue } from "@lumend/shared"
import { scValToNative, type xdr } from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"

type Scalar = {
  scvAddress: string
  scvBool: boolean
  scvI128: bigint
  scvSymbol: string
  scvU32: number
  scvU64: bigint
}

function read<K extends keyof Scalar>(value: xdr.ScVal | undefined, type: K): Scalar[K] {
  if (value?.type !== type) throw new TypeError(`Expected ${type} in Lumend event`)
  return scValToNative(value)
}

function optional<K extends "scvAddress" | "scvU64">(value: xdr.ScVal, type: K): Scalar[K] | null {
  return value.type === "scvVoid" ? null : read(value, type)
}

// Decode named fields explicitly. A missing optional field is distinct from an encoded None.
function fields(value: xdr.ScVal, size: number) {
  if (value.type !== "scvMap" || value.value?.length !== size) {
    throw new TypeError("Invalid Lumend event structure")
  }
  const entries = new Map(value.value.map(({ key, val }) => [read(key, "scvSymbol"), val]))
  return (name: string) => {
    const item = entries.get(name)
    if (!item) throw new TypeError(`Missing Lumend event field ${name}`)
    return item
  }
}

export function decodePosition(value: xdr.ScVal): Position {
  const p = fields(value, 16)
  const t = fields(p("terms"), 5)
  const side = p("kind")
  if (side.type !== "scvVec" || side.value?.length !== 1) throw new TypeError("Invalid kind")
  const kind = read(side.value[0], "scvSymbol")
  if (kind !== "Request" && kind !== "Offer") throw new TypeError("Invalid listing side")
  const term = read(t("term"), "scvU32")
  if (term !== 7 && term !== 14 && term !== 30) throw new TypeError("Invalid loan term")

  const result: Position = {
    revision: read(p("revision"), "scvU64"),
    kind,
    maker: read(p("maker"), "scvAddress"),
    terms: {
      principal: read(t("principal"), "scvI128"),
      interest: read(t("interest"), "scvI128"),
      collateral: read(t("collateral"), "scvI128"),
      term,
      listingSeconds: read(t("listing_seconds"), "scvU64"),
    },
    postedAt: read(p("posted_at"), "scvU64"),
    expiresAt: read(p("expires_at"), "scvU64"),
    cancelled: read(p("cancelled"), "scvBool"),
    refunded: read(p("refunded"), "scvBool"),
    borrower: optional(p("borrower"), "scvAddress"),
    lender: optional(p("lender"), "scvAddress"),
    acceptedAt: optional(p("accepted_at"), "scvU64"),
    dueAt: optional(p("due_at"), "scvU64"),
    paid: read(p("paid"), "scvI128"),
    released: read(p("released"), "scvI128"),
    withdrawn: read(p("withdrawn"), "scvI128"),
    claimedXlm: read(p("claimed_xlm"), "scvI128"),
  }
  const { paid, withdrawn, released, claimedXlm, terms } = result
  if (
    !result.revision ||
    !terms.listingSeconds ||
    result.expiresAt !== result.postedAt + terms.listingSeconds ||
    withdrawn < 0n ||
    withdrawn > paid ||
    paid > totalDue(terms) ||
    released < 0n ||
    claimedXlm < 0n ||
    released + claimedXlm > terms.collateral
  ) {
    throw new RangeError("Invalid Lumend position")
  }
  return result
}

/** Ignore other emitters, but stop on unknown or malformed events from this deployment. */
export function decodePositionChanged(
  contractId: string,
  event: Pick<Api.EventResponse, "type" | "contractId" | "topic" | "value">,
): PositionChanged | undefined {
  if (event.type !== "contract" || event.contractId?.contractId() !== contractId) return
  const [version, action, id] = event.topic
  if (event.topic.length !== 3 || read(version, "scvSymbol") !== "v1") {
    throw new TypeError("Unsupported Lumend event version or topics")
  }
  const name = read(action, "scvSymbol")
  if (!Object.hasOwn(roles, name)) throw new TypeError("Unknown Lumend action")
  const positionId = read(id, "scvU64")
  if (!positionId) throw new RangeError("Invalid position ID")
  const data = fields(event.value, 3)
  return {
    topics: ["v1", name as keyof typeof roles, positionId],
    actor: read(data("actor"), "scvAddress"),
    timestamp: read(data("timestamp"), "scvU64"),
    position: decodePosition(data("position")),
  }
}
