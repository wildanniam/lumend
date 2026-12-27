import assert from "node:assert/strict"
import { test } from "node:test"
import { type Position, type Terms, parseUnits as u } from "@lumend/shared"
import {
  amount,
  clock,
  duration,
  near,
  percentage,
  preview,
  share,
  side,
  state,
  story,
  task,
  timeLeft,
  typed,
  units,
  valueAt,
} from "../app/(desk)/numbers"
import { type PositionView, positionView } from "../app/data"

const terms: Terms = {
  principal: u("80"),
  collateral: u("1000"),
  interest: u("2"),
  term: 30,
  listingSeconds: 86400n,
}
const loan: Position = {
  terms,
  maker: "B",
  kind: "Offer",
  borrower: "A",
  lender: "B",
  paid: u("41"),
  released: u("500"),
  withdrawn: 0n,
  claimedXlm: 0n,
  postedAt: 1n,
  expiresAt: 86401n,
  acceptedAt: 2n,
  dueAt: 2592002n,
  revision: 3n,
  cancelled: false,
  refunded: false,
}

test("A partial payment unlocks the cumulative fraction. A second payment works on the balance.", () => {
  const first = preview(terms, "41")
  assert.deepEqual(first, {
    payment: u("41"),
    releasing: u("500"),
    remaining: u("41"),
    locked: u("500"),
  })
  assert.deepEqual(preview(terms, "20.50", first.payment, first.releasing), {
    payment: u("20.5"),
    releasing: u("250"),
    remaining: u("20.5"),
    locked: u("250"),
  })
  assert.equal(preview(terms, "41.0000001", first.payment, first.releasing), null)
  assert.equal(preview(terms, "41", first.payment, first.releasing)?.locked, 0n)
})

test("Reject invalid precision, overflows, overpayment and payments that release no XLM", () => {
  for (const value of ["", "1e2", "-1", "0", "0.00000001", "82.0000001", "922337203685.4775808"]) {
    assert.equal(preview(terms, value), null)
  }
  const tiny = { ...terms, principal: 3n, interest: 0n, collateral: 2n }
  assert.equal(preview(tiny, "0.0000001"), null)
  assert.equal(preview(tiny, "0.0000002")?.releasing, 1n)
  assert.equal(preview(tiny, "0.0000001", 2n, 1n)?.releasing, 1n)
  const max = amount("922337203685.4775807")
  assert(max)
  assert.equal(units(max), "922,337,203,685.4775807")
  assert.equal(
    preview({ ...terms, principal: max, interest: 0n, collateral: max }, "922337203685.4775807")
      ?.releasing,
    max,
  )
})

test("The illustration explicitly distinguishes one term and the value of the remaining collateral", () => {
  assert.equal(percentage(terms.interest, terms.principal), "2.5%")
  assert.equal(percentage(1n, 10001n), "<0.01%")
  assert.equal(percentage(0n, 10001n), "0%")
  assert.equal(duration("Standard", 30), "30 days")
  assert.equal(duration("Accelerated", 7), "7 minutes")
  assert.equal(duration("Standard", 1), "1 day")
  assert.equal(duration("Accelerated", 1), "1 minute")
  assert.equal(valueAt(terms.collateral, u("0.06")), u("60"))
  assert.equal((valueAt(terms.collateral - loan.released, u("0.06")) ?? 0n) + loan.paid, u("71"))
})

test("Only the ledger decides when a borrower stops repaying, while lender claims and withdrawals remain separate", () => {
  const id = "18446744073709551615"
  const before = positionView(id, loan, 101, 2592001)
  const at = positionView(id, loan, 102, 2592002)
  assert.equal(before.id, id)
  assert.equal(state(before), "Active")
  const title = (p: PositionView, account: string, now: number) =>
    task(p, account, now, "Standard").title
  assert.equal(title(before, "A", 2592001), "Repay 41 USDC")
  assert.equal(title(before, "B", 2592001), "Withdraw 41 USDC")
  assert.equal(timeLeft(at.dueAt ?? "", 2592002), "Ended")
  assert.equal(title(at, "A", 2592002), "500 XLM not returned")
  assert.equal(task(at, "A", 2592002, "Standard").turn, undefined)
  assert.equal(title(at, "B", 2592002), "Claim 500 XLM")
  assert.equal(at.rights.withdraw, true)
  const after = positionView(id, { ...loan, claimedXlm: u("500") }, 103, 2592003)
  assert.equal(title(after, "B", 2592003), "Withdraw 41 USDC")
  assert.equal(after.rights.claim, false)
  assert.equal(state(after), "Collateral claimed")
  const unresolved = positionView(id, loan, 103, 2592003, true)
  assert.equal(state(unresolved), "Unavailable")
  assert.equal(task(unresolved, "B", 2592003, "Standard").turn, undefined)
})

test("Maker rights follow the listing, never the wallet's global role", () => {
  const listing = {
    ...loan,
    borrower: null,
    lender: null,
    paid: 0n,
    released: 0n,
    acceptedAt: null,
    dueAt: null,
  }
  const offer = positionView("1", listing, 100, 86400)
  const request = positionView("2", { ...listing, kind: "Request" }, 100, 86400)
  assert.equal(side(request, "A"), null)
  assert.equal(side(request, "B"), "Borrower")
  assert.equal(side(offer, "B"), "Lender")
  assert.equal(task(offer, "B", 86400, "Standard").title, "Lend 80 USDC")
  assert.equal(task(offer, "B", 86400, "Standard").when, "1 second left")
  const expired = positionView("1", listing, 101, 86401)
  assert.equal(state(expired), "Expired")
  assert.equal(task(expired, "B", 86401, "Standard").title, "Take back 80 USDC")
  assert.equal(task(expired, "B", 86401, "Standard").note, "No one took it")
})

test("Typing keeps a decimal comma, drops pasted separators and refuses anything else", () => {
  assert.equal(typed("20,", "20"), "20.")
  assert.equal(typed("20.5", "20."), "20.5")
  assert.equal(typed("1,000.50", ""), "1000.50")
  assert.equal(typed(".", ""), "0.")
  for (const value of ["1.2.", "1e", "-1", "0.12345678"]) assert.equal(typed(value, "1"), "1")
  assert.equal(amount("20."), u("20"))
})

test("Derived XLM never rounds up", () => {
  assert.equal(near(u("253.0199999")), "253.01")
  assert.equal(near(3n), "0.0000003")
})

test("A receipt shows recorded amounts and leaves them out across a history gap", () => {
  const view = positionView("1", loan, 101, 2592001)
  const event = {
    ...{ id: "1", actor: "A", positionId: "1", revision: "3", timestamp: 3, txHash: "", ledger: 1 },
    action: "repay",
    position: view,
    previous: { ...view, paid: String(u("20.5")), released: String(u("250")) },
  }
  assert.deepEqual(story(event, "A"), ["Repaid 20.50 USDC", "250 XLM came back"])
  assert.deepEqual(story(event, "B"), ["Received 20.50 USDC", "250 XLM returned"])
  assert.deepEqual(story({ ...event, previous: null }, "A"), ["Repaid USDC", "XLM came back"])
})

test("The ruler counts the whole term before a loan starts and only the time left after that", () => {
  assert.deepEqual(clock("Standard", 14), { term: 14, left: 14, label: "14 days" })
  const due = 30n * 86400n
  const left = (seconds: number) => clock("Standard", 30, due, Number(due) - seconds)
  assert.deepEqual(left(18 * 86400), { term: 30, left: 18, label: "18 days left" })
  // The last hours keep one day on the ruler. Nothing is left once the deadline has passed.
  assert.deepEqual(left(7200), { term: 30, left: 1, label: "2 hours left" })
  assert.deepEqual(left(0), { term: 30, left: 0, label: "Ended" })
  assert.equal(clock("Standard", 30, due, null).label, "Time unknown")
  assert.deepEqual(clock("Accelerated", 7, 420n, 0), { term: 7, left: 7, label: "7 minutes left" })
  // A short loan counts in smaller parts. One minute has twelve, a ledger each.
  assert.deepEqual(clock("Accelerated", 1), { term: 12, left: 12, label: "1 minute" })
  assert.deepEqual(clock("Accelerated", 1, 60n, 30), {
    term: 12,
    left: 6,
    label: "30 seconds left",
  })
  assert.deepEqual(clock("Standard", 45, 45n * 86400n, 0), {
    term: 45,
    left: 45,
    label: "45 days left",
  })
  assert.equal(share(u("250"), terms), 0.25)
})
