import { formatUnits, type Profile, parseUnits, type Terms, totalDue } from "@lumend/shared"
import type { PositionView } from "../data"

const scale = 10_000_000n

export function units(value: string | bigint) {
  const [whole, decimals] = formatUnits(BigInt(value)).split(".")
  return (
    BigInt(whole ?? "0").toLocaleString("en-US") + (decimals ? `.${decimals.padEnd(2, "0")}` : "")
  )
}

export function date(time: number | string) {
  const dt = new Date(Number(time) * 1000)
  if (!Number.isFinite(dt.valueOf())) return `Unix ${time} UTC`
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  })
}

export function duration(profile: Profile, term: number) {
  return `${term} ${profile === "Standard" ? "days" : "minutes"}`
}

export function timeLeft(end: string, now: number | null) {
  if (now === null) return "Time unknown"
  const seconds = BigInt(end) - BigInt(now)
  if (seconds <= 0n) return "Ended"
  if (seconds >= 86400n) return `${seconds / 86400n}d ${(seconds / 3600n) % 24n}h left`
  if (seconds >= 3600n) return `${seconds / 3600n}h ${(seconds / 60n) % 60n}m left`
  return `${seconds / 60n}m ${seconds % 60n}s left`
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

export function valueAt(xlm: bigint, price: bigint) {
  const value = (xlm * price) / scale
  return value > 9223372036854775807n ? null : value
}

export function amount(value: string) {
  try {
    return parseUnits(value)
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

export function side(p: PositionView, account: string | null) {
  if (!account) return null
  if (p.borrower === account || (!p.acceptedAt && p.kind === "Request" && p.maker === account))
    return "Borrower"
  if (p.lender === account || (!p.acceptedAt && p.kind === "Offer" && p.maker === account))
    return "Lender"
  return null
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

export function nextAction(p: PositionView, account: string) {
  const role = side(p, account)
  if (p.unresolved) return "Recheck"
  if (role === "Borrower" && p.rights.repay) return `Repay ${units(p.remainingDue)} USDC`
  if (role === "Lender" && p.rights.claim) return `Claim ${units(p.lockedXlm)} XLM`
  if (role === "Lender" && p.rights.withdraw) return `Withdraw ${units(p.availableUsdc)} USDC`
  if (p.maker === account && p.rights.refund) return "Refund deposit"
  if (p.maker === account && p.rights.cancel) return "Manage listing"
  return "View details"
}
