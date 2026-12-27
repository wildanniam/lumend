import {
  formatUnits,
  type Position,
  type Profile,
  parseUnits,
  type Terms,
  totalDue,
} from "@lumend/shared"
import type { ActivityEvent, PositionView } from "../data"

const scale = 10_000_000n

export function units(value: string | bigint) {
  const [whole, decimals] = formatUnits(BigInt(value)).split(".")
  return (
    BigInt(whole ?? "0").toLocaleString("en-US") + (decimals ? `.${decimals.padEnd(2, "0")}` : "")
  )
}

/** The same figure as a value to type over. */
export const field = (value: bigint) => units(value).replaceAll(",", "")

/** An exact time. The seconds only matter for loans in minutes. */
export function date(time: number | string, profile: Profile = "Accelerated") {
  const dt = new Date(Number(time) * 1000)
  if (!Number.isFinite(dt.valueOf())) return `Unix ${time} UTC`
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: profile === "Standard" ? undefined : "2-digit",
    timeZoneName: "short",
  })
}

export function duration(profile: Profile, term: number) {
  return `${term} ${profile === "Standard" ? "day" : "minute"}${term === 1 ? "" : "s"}`
}

const steps = [
  [86400, "day"],
  [3600, "hour"],
  [60, "minute"],
] as const

/** Whole units left on the ledger clock, or null once the time has passed. */
export function remaining(end: string | bigint, now: number) {
  const seconds = Number(BigInt(end) - BigInt(now))
  if (seconds <= 0) return null
  const [size, unit] = steps.find(([size]) => seconds >= size * (size === 60 ? 2 : 1)) ?? [
    1,
    "second",
  ]
  const n = Math.floor(seconds / size)
  return `${n} ${unit}${n === 1 ? "" : "s"}`
}

export function timeLeft(end: string, now: number | null) {
  if (now === null) return "Time unknown"
  const left = remaining(end, now)
  return left ? `${left} left` : "Ended"
}

/** How much of a loan is still to come, counted in its own days or minutes. */
export type Clock = { term: number; left: number; label: string }

/**
 * The full length of a loan, or what is left of it once there is a deadline. A loan under a week,
 * or under seven minutes, counts in parts of a day or a minute so that its time still shows.
 */
export function clock(
  profile: Profile,
  term: number,
  end?: string | bigint | null,
  now?: number | null,
): Clock {
  const parts = term < 7 ? Math.ceil(12 / term) : 1
  const all = term * parts
  if (!end) return { term: all, left: all, label: duration(profile, term) }
  if (now === null || now === undefined) return { term: all, left: 0, label: "Time unknown" }
  const time = remaining(end, now)
  if (!time) return { term: all, left: 0, label: "Ended" }
  const size = (profile === "Standard" ? 86400 : 60) / parts
  const left = Math.min(Math.max(Math.floor((Number(end) - now) / size), 1), all)
  return { term: all, left, label: `${time} left` }
}

/** A calendar day for loans in days, a clock time for loans in minutes. A far day shows its year. */
export function day(time: string | number | bigint, profile: Profile, month: "long" | "short") {
  const at = new Date(Number(time) * 1000)
  const far = Math.abs(at.valueOf() - Date.now()) > 300 * 86400000
  return profile === "Standard"
    ? at.toLocaleDateString("en-US", {
        month: far ? "short" : month,
        day: "numeric",
        year: far ? "numeric" : undefined,
      })
    : at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

export function percentage(part: bigint, whole: bigint) {
  if (!part) return "0%"
  const percent = (part * 10000n) / whole
  if (!percent) return "<0.01%"
  return `${percent / 100n}${
    percent % 100n
      ? "." +
        String(percent % 100n)
          .padStart(2, "0")
          .replace(/0$/, "")
      : ""
  }%`
}

/** A part of the collateral, from 0 to 1. */
export const share = (part: string | bigint, terms: Terms) =>
  Number((BigInt(part) * 10000n) / terms.collateral) / 10000

export function valueAt(xlm: bigint, price: bigint) {
  const value = (xlm * price) / scale
  return value > 9223372036854775807n ? null : value
}

/** Two decimals for derived XLM. Rounds down, so it never promises more than the contract sends. */
export function near(value: string | bigint) {
  const exact = BigInt(value)
  const cent = scale / 100n
  return units(exact < cent ? exact : exact - (exact % cent))
}

/** Keep an amount valid while it is typed. Many phone keyboards only offer a comma. */
export function typed(next: string, previous: string) {
  const pasted = /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(next) && next.length - previous.length > 1
  const text = (pasted ? next.replaceAll(",", "") : next.replace(",", ".")).trim()
  if (text === ".") return "0."
  return /^\d{0,12}(\.\d{0,7})?$/.test(text) ? text : previous
}

export function amount(value: string) {
  try {
    return parseUnits(value.replace(/\.$/, ""))
  } catch {
    return null
  }
}

// Only the cumulative fraction is rounded. A series of small payments has the
// same effect as a single payment, including on the final base unit.
export function preview(terms: Terms, input: string, paid = 0n, released = 0n) {
  const due = totalDue(terms)
  const payment = amount(input)
  if (payment === null || payment <= 0n || payment > due - paid) return null
  const unlocked = (terms.collateral * (paid + payment)) / due
  if (unlocked <= released) return null
  return {
    payment,
    releasing: unlocked - released,
    remaining: due - paid - payment,
    locked: terms.collateral - unlocked,
  }
}

type Sides = Pick<PositionView, "kind" | "maker" | "borrower" | "lender" | "acceptedAt">

export function side(p: Sides, account: string | null) {
  if (!account) return null
  if (p.borrower === account || (!p.acceptedAt && p.kind === "Request" && p.maker === account))
    return "Borrower"
  if (p.lender === account || (!p.acceptedAt && p.kind === "Offer" && p.maker === account))
    return "Lender"
  return null
}

/** The side that takes an action, or null when that depends on a listing we don't know. */
export function actor(action: string, kind?: Position["kind"]) {
  if (action === "post_request" || action === "repay") return "Borrower"
  if (["fund_offer", "withdraw_usdc", "claim_remaining"].includes(action)) return "Lender"
  if (!kind) return null
  // Whoever accepts takes the other side of the listing. Its maker cancels and refunds it.
  return (action === "accept") === (kind === "Offer") ? "Borrower" : "Lender"
}

export function state(p: PositionView) {
  if (p.unresolved) return "Unavailable"
  if (p.refunded) return "Refunded"
  if (p.cancelled) return "Cancelled"
  if (!p.acceptedAt) return p.rights.accept ? "Open" : "Expired"
  if (p.claimedXlm !== "0") return "Collateral claimed"
  if (p.remainingDue === "0") return "Repaid"
  return p.rights.claim ? "Repayment period ended" : "Active"
}

export type Task = {
  title: string
  when: string
  note: string
  // Heading for the page when this is the most urgent item.
  head?: string
  turn?: boolean
  done?: boolean
}

const closed = { rank: 9, done: true, when: "Closed" }

/** What a position asks of one account, in the order that a person would act on it. */
export function task(
  p: PositionView,
  account: string,
  now: number | null,
  profile: Profile,
): Task & { rank: number } {
  const lender = side(p, account) === "Lender"
  const usdc = (value: string) => `${units(value)} USDC`
  const locked = `${near(p.lockedXlm)} XLM`
  if (p.unresolved)
    return { rank: 5, title: `Check #${p.id}`, when: "Unavailable", note: "Can’t confirm it now" }
  if (!p.acceptedAt) {
    const deposit = lender ? usdc(p.terms.principal) : `${units(p.terms.collateral)} XLM`
    if (p.refunded) return { ...closed, title: `Took back ${deposit}`, note: "Not matched" }
    if (p.rights.refund)
      return {
        rank: 3,
        turn: true,
        title: `Take back ${deposit}`,
        when: "Ready now",
        note: p.cancelled ? "You cancelled it" : "No one took it",
        head: `${deposit} ready to take back`,
      }
    return {
      rank: 6,
      title: `${lender ? "Lend" : "Borrow"} ${usdc(p.terms.principal)}`,
      when: timeLeft(p.expiresAt, now),
      note: `Waiting for a ${lender ? "borrower" : "lender"}`,
    }
  }
  const due = p.dueAt ?? "0"
  if (lender) {
    if (p.rights.claim)
      return {
        rank: 1,
        turn: true,
        title: `Claim ${locked}`,
        when: "Ready now",
        note: `Ended ${day(due, profile, "short")}`,
        head: `${locked} ready to claim`,
      }
    if (p.rights.withdraw)
      return {
        rank: 2,
        turn: true,
        title: `Withdraw ${usdc(p.availableUsdc)}`,
        when: "Ready now",
        note: p.lockedXlm === "0" ? "Loan ended" : `${locked} still locked`,
        head: `${usdc(p.availableUsdc)} ready to withdraw`,
      }
    if (p.lockedXlm === "0")
      return p.claimedXlm === "0"
        ? { ...closed, title: `Got back ${usdc(p.paid)}`, note: "Fully repaid" }
        : { ...closed, title: `Claimed ${near(p.claimedXlm)} XLM`, note: "Deadline passed" }
    return {
      rank: 5,
      title: `Get back ${usdc(p.remainingDue)}`,
      when: timeLeft(due, now),
      note: `${locked} locked`,
    }
  }
  if (p.rights.repay)
    return {
      rank: 0,
      turn: true,
      title: `Repay ${usdc(p.remainingDue)}`,
      when: timeLeft(due, now),
      note: `${locked} locked`,
      head: `${usdc(p.remainingDue)} due in ${(now !== null && remaining(due, now)) || "—"}`,
    }
  if (p.lockedXlm === "0")
    return p.claimedXlm === "0"
      ? { ...closed, title: `Repaid ${usdc(p.paid)}`, note: "All XLM is back" }
      : {
          ...closed,
          title: `${near(p.claimedXlm)} XLM not returned`,
          note: "The lender claimed it",
        }
  return {
    rank: 4,
    title: `${locked} not returned`,
    when: "Deadline passed",
    note: "The lender can claim it",
  }
}

/** Describe one receipt from its recorded amounts. Never infer an amount across a history gap. */
export function story(e: ActivityEvent, account: string | null): [title: string, note: string] {
  const p = e.position
  const usdc = `${units(p.terms.principal)} USDC`
  const xlm = `${units(p.terms.collateral)} XLM`
  const offer = p.kind === "Offer"
  const deposit = offer ? usdc : xlm
  const lender = !!account && p.lender === account
  const own = !account || p.maker === account
  const change = (key: "paid" | "released" | "withdrawn", unit: string) =>
    e.previous ? `${near(BigInt(p[key]) - BigInt(e.previous[key]))} ${unit}` : unit
  switch (e.action) {
    case "post_request":
      return [`${own ? "Asked" : "They asked"} for ${usdc}`, `${xlm} locked`]
    case "fund_offer":
      return [`${own ? "Offered" : "They offered"} ${usdc}`, `For ${xlm} locked`]
    case "accept":
      return lender ? [`Lent ${usdc}`, `${xlm} locked`] : [`Borrowed ${usdc}`, `${xlm} locked`]
    case "cancel":
      return [`Cancelled ${offer ? "an offer" : "a request"}`, `${deposit} to take back`]
    case "refund":
      return [`Took back ${deposit}`, "Not matched"]
    case "repay":
      return lender
        ? [`Received ${change("paid", "USDC")}`, `${change("released", "XLM")} returned`]
        : [`Repaid ${change("paid", "USDC")}`, `${change("released", "XLM")} came back`]
    case "withdraw_usdc":
      return [
        `${lender ? "Withdrew" : "Lender withdrew"} ${change("withdrawn", "USDC")}`,
        "From repayments",
      ]
    case "claim_remaining":
      return [`${lender ? "Claimed" : "Lender claimed"} ${near(p.claimedXlm)} XLM`, "Loan ended"]
    default:
      return [e.action.replaceAll("_", " "), ""]
  }
}
