import assert from "node:assert/strict"
import { durationSeconds, errors, type PositionChanged, type Profile } from "@lumend/shared"

export type Receipt = {
  hash: string
  ledger: number
  order: number
  feeStroops: bigint
  change: PositionChanged
  walletDeltas: Record<string, bigint>
}

export function receiptHashes(input: unknown): asserts input is Record<Profile, string[]> {
  assert(
    input && typeof input === "object" && "Standard" in input && "Accelerated" in input,
    "Supply both profiles",
  )
  const seen = new Set<string>()
  for (const list of [input.Standard, input.Accelerated]) {
    assert(
      Array.isArray(list) && list.length === 5,
      "Each profile needs five ordered transaction hashes",
    )
    for (const hash of list) {
      assert(
        typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash) && !seen.has(hash),
        "Missing, invalid or repeated hash",
      )
      seen.add(hash)
    }
  }
}

export function checkDuplicateClaim(result: object) {
  assert(
    "error" in result &&
      typeof result.error === "string" &&
      result.error.split("\n", 1)[0]?.includes(`Error(Contract, #${errors.NothingDue})`),
    "Duplicate claim simulation did not return NothingDue",
  )
}

// The judge stories deliberately have fixed amounts. All balance deltas here
// are operation changes, in 10^-7 units. Transaction fees are checked separately.
export function checkStory(profile: Profile, rows: Receipt[]) {
  const [first, funded, , , final] = rows
  assert(first && funded && final && rows.length === 5, "Incomplete loan")
  const { borrower, lender } = funded.change.position
  assert(borrower && lender && borrower !== lender, "Two independent accounts required")
  const id = first.change.topics[2]
  const standard = profile === "Standard"
  const maker = standard ? lender : borrower
  const postedAt = first.change.timestamp
  const acceptedAt = funded.change.timestamp
  const { listingSeconds } = first.change.position.terms
  const expiresAt = postedAt + listingSeconds
  const term = standard ? 30 : 7
  const dueAt = acceptedAt + BigInt(durationSeconds(profile, term))
  assert(acceptedAt < expiresAt, "Funding after expiry")
  const payoff = standard ? 82_000_000n : 41_000_000n
  const repayment = { [`USDC:${borrower}`]: -41_000_000n, [`XLM:${borrower}`]: 500_000_000n }
  const cash = { [`USDC:${lender}`]: -80_000_000n }
  const pledge = { [`XLM:${borrower}`]: -1_000_000_000n }
  const steps: [string, string, Receipt["walletDeltas"]][] = [
    standard ? ["fund_offer", maker, cash] : ["post_request", maker, pledge],
    [
      "accept",
      standard ? borrower : lender,
      { ...(standard ? pledge : cash), [`USDC:${borrower}`]: 80_000_000n },
    ],
    ["repay", borrower, repayment],
    standard
      ? ["repay", borrower, repayment]
      : ["claim_remaining", lender, { [`XLM:${lender}`]: 500_000_000n }],
    ["withdraw_usdc", lender, { [`USDC:${lender}`]: payoff }],
  ]
  rows.forEach(({ change, ledger, order, feeStroops, walletDeltas }, i) => {
    const step = steps[i]
    assert(step)
    const [action, actor, expected] = step
    const prev = rows[i - 1]
    const at = change.timestamp
    assert(
      Number.isSafeInteger(ledger) &&
        ledger > 0 &&
        Number.isSafeInteger(order) &&
        order >= 0 &&
        feeStroops > 0n,
      "Missing ledger, order or fee",
    )
    if (prev)
      assert(
        ledger === prev.ledger
          ? order > prev.order && at === prev.change.timestamp
          : ledger > prev.ledger && at > prev.change.timestamp,
        "Receipts out of order",
      )
    assert.deepEqual(change.topics, ["v1", action, id], "Wrong position or action")
    assert.equal(change.actor, actor, "Wrong participant")
    assert.deepEqual(walletDeltas, expected, "Unexpected XLM or USDC balance change")
    if (action === "repay") assert(at < dueAt, "Late repayment")
    if (action === "claim_remaining") assert(at >= dueAt, "Premature claim")
    const halves = i < 2 ? 0n : standard && i >= 3 ? 2n : 1n
    assert.deepEqual(
      change.position,
      {
        revision: BigInt(i + 1),
        kind: standard ? "Offer" : "Request",
        maker,
        terms: {
          principal: 80_000_000n,
          interest: 2_000_000n,
          collateral: 1_000_000_000n,
          term,
          listingSeconds,
        },
        postedAt,
        expiresAt,
        cancelled: false,
        refunded: false,
        borrower: i ? borrower : null,
        lender: i ? lender : null,
        acceptedAt: i ? acceptedAt : null,
        dueAt: i ? dueAt : null,
        paid: halves * 41_000_000n,
        released: halves * 500_000_000n,
        claimedXlm: !standard && i >= 3 ? 500_000_000n : 0n,
        withdrawn: i === 4 ? payoff : 0n,
      },
      "Position does not match the expected loan",
    )
  })
  return { id, borrower, lender, acceptedAt, dueAt, finalPosition: final.change.position }
}
