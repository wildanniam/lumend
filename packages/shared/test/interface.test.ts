import assert from "node:assert/strict"
import test from "node:test"
import {
  durationSeconds,
  errors,
  formatUnits,
  MAX_TERM,
  type PositionChanged,
  type Profile,
  parseUnits,
  positionId,
  roles,
  type Terms,
  toJson,
  totalDue,
} from "@lumend/shared"
import mapping from "../../../fixtures/interface.json" with { type: "json" }
import fixtures from "../../../fixtures/terms.json" with { type: "json" }

test("Rust and TypeScript share term fixtures and exact transfer units", () => {
  for (const f of fixtures) {
    const terms: Terms = {
      principal: parseUnits(f.principal),
      interest: parseUnits(f.interest),
      collateral: parseUnits(f.collateral),
      term: Number(f.term),
      listingSeconds: 86400n,
    }
    assert.equal(terms.principal.toString(), f.principalUnits)
    assert.equal(terms.interest.toString(), f.interestUnits)
    assert.equal(terms.collateral.toString(), f.collateralUnits)
    assert.equal(totalDue(terms).toString(), f.totalUnits)
    assert.equal(durationSeconds(f.profile as Profile, terms.term).toString(), f.durationSeconds)
  }
})

test("one unit, i64 maximum and rejected imprecise or overflowing inputs", () => {
  const max = (1n << 63n) - 1n
  for (const value of [0n, 1n, 10_000_000n, 9007199254740993n, max]) {
    assert.equal(parseUnits(formatUnits(value)), value)
  }
  for (const bad of [
    "",
    "-1",
    "1e2",
    "0.00000001",
    "1.0 ",
    "922337203685.4775808",
    "NaN",
    ".2",
    "1,23",
  ]) {
    assert.throws(() => parseUnits(bad), RangeError)
  }
  const terms: Terms = {
    principal: max,
    interest: 0n,
    collateral: max,
    term: 7,
    listingSeconds: 86400n,
  }
  assert.equal(totalDue(terms), max)
  for (const edit of [
    { principal: 0n },
    { interest: 1n },
    { interest: -1n },
    { collateral: 0n },
    { collateral: max + 1n },
  ]) {
    assert.throws(() => totalDue({ ...terms, ...edit }), RangeError)
  }
})

test("wire readers reject numeric inputs before conversion can hide rounding", () => {
  const rounded: unknown = JSON.parse("9007199254740993")
  assert.throws(() => positionId(rounded), TypeError)
  assert.throws(() => parseUnits(1.5), TypeError)
  assert.throws(() => parseUnits(["1"]), TypeError)
})

test("only the term scales, with no fallback to a different profile", () => {
  for (const term of [1, 7, 20, 45, 90, MAX_TERM]) {
    assert.equal(durationSeconds("Standard", term), term * 86400)
    assert.equal(durationSeconds("Accelerated", term), term * 60)
  }
  for (const term of [0, -1, 1.5, MAX_TERM + 1, Number.NaN])
    assert.throws(() => durationSeconds("Standard", term), RangeError)
  assert.throws(() => durationSeconds("Other" as Profile, 7), RangeError)
})

test("business event topics and JSON preserve full-width position IDs and amounts", () => {
  const id = positionId("18446744073709551615")
  const topics: PositionChanged["topics"] = ["v1", "repay", BigInt(id)]
  const json = JSON.parse(JSON.stringify({ topics, paid: 9007199254740993n }, toJson))
  assert.deepEqual(json, { topics: ["v1", "repay", id], paid: "9007199254740993" })
  for (const bad of ["0", "-1", "01", "12.5", "18446744073709551616"])
    assert.throws(() => positionId(bad), RangeError)
})

test("all authorization roles and error codes match the Rust interface", () => {
  assert.equal(MAX_TERM, mapping.maxTerm)
  assert.deepEqual(errors, mapping.errors)
  assert.deepEqual(Object.keys(roles), mapping.actions)
  assert.deepEqual(roles, mapping.roles)
})
