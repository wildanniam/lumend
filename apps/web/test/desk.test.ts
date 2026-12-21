import assert from "node:assert/strict"
import { test } from "node:test"
import { type Position, type Terms, parseUnits as u } from "@lumend/shared"
import {
  amount,
  duration,
  nextAction,
  percentage,
  preview,
  side,
  state,
  timeLeft,
  units,
  valueAt,
} from "../app/(desk)/numbers"
import { positionView } from "../app/data"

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
  assert.equal(valueAt(terms.collateral, u("0.06")), u("60"))
  assert.equal((valueAt(terms.collateral - loan.released, u("0.06")) ?? 0n) + loan.paid, u("71"))
})

test("Only the ledger decides when a borrower stops repaying, while lender claims and withdrawals remain separate", () => {
  const id = "18446744073709551615"
  const before = positionView(id, loan, 101, 2592001)
  const at = positionView(id, loan, 102, 2592002)
  assert.equal(before.id, id)
  assert.equal(state(before), "Active")
  assert.equal(nextAction(before, "A"), "Repay 41 USDC")
  assert.equal(nextAction(before, "B"), "Withdraw 41 USDC")
  assert.equal(timeLeft(at.dueAt ?? "", 2592002), "Ended")
  assert.equal(nextAction(at, "A"), "View details")
  assert.equal(nextAction(at, "B"), "Claim 500 XLM")
  assert.equal(at.rights.withdraw, true)
  const after = positionView(id, { ...loan, claimedXlm: u("500") }, 103, 2592003)
  assert.equal(nextAction(after, "B"), "Withdraw 41 USDC")
  assert.equal(after.rights.claim, false)
  assert.equal(state(after), "Collateral claimed")
  const unresolved = positionView(id, loan, 103, 2592003, true)
  assert.equal(state(unresolved), "Unavailable")
  assert.equal(nextAction(unresolved, "B"), "Recheck")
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
  assert.equal(nextAction(offer, "B"), "Manage listing")
  const expired = positionView("1", listing, 101, 86401)
  assert.equal(state(expired), "Expired")
  assert.equal(nextAction(expired, "B"), "Refund deposit")
  assert.equal(nextAction(expired, "A"), "View details")
})
