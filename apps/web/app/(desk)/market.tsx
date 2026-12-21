"use client"

import { type Term, type Terms, totalDue } from "@lumend/shared"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { useDesk } from "./context"
import { Icon, Token } from "./icons"
import { Positions } from "./lists"
import { amount, duration, percentage, units } from "./numbers"
import { Consequences, Downside, LoanTerms, WalletButton } from "./parts"
import { accelerated, standard } from "./repayment"

const terms = [7, 14, 30] as const
type Side = "borrow" | "lend"

function Field({
  title,
  unit,
  value,
  change,
}: {
  title: string
  unit: "XLM" | "USDC" | "hours"
  value: string
  change: (s: string) => void
}) {
  return (
    <label className="amount-field">
      {title}
      <span className="field-box">
        <input
          inputMode={unit === "hours" ? "numeric" : "decimal"}
          placeholder={unit === "hours" ? "24" : "0.00"}
          autoComplete="off"
          value={value}
          onChange={(e) => change(e.target.value)}
          maxLength={22}
        />
        <strong>
          {unit !== "hours" && <Token asset={unit} size={20} />}
          {unit}
        </strong>
      </span>
    </label>
  )
}

function validate(
  principal: string,
  collateral: string,
  interest: string,
  hours: string,
  term: Term,
): Terms | null {
  const p = amount(principal)
  const c = amount(collateral)
  const f = amount(interest)
  if (!p || !c || f === null || !/^[1-9][0-9]{0,5}$/.test(hours)) return null
  const result = {
    principal: p,
    collateral: c,
    interest: f,
    term,
    listingSeconds: BigInt(hours) * 3600n,
  }
  try {
    totalDue(result)
    return result
  } catch {
    return null
  }
}

function CreateListing({ side }: { side: Side }) {
  const { profile, wallet, deployment, busy } = useDesk()
  const params = useSearchParams()
  const borrow = side === "borrow"
  const [principal, setPrincipal] = useState(params.get("principal") ?? "")
  const [interest, setInterest] = useState("")
  const [pledge, setPledge] = useState("")
  const [hours, setHours] = useState("24")
  const [term, setTerm] = useState<Term>(profile === "Accelerated" ? 7 : 30)
  const value = validate(principal, pledge, interest, hours, term)
  const filled = principal && interest && pledge
  return (
    <form
      className="card pad create"
      id="create"
      onSubmit={(e) => {
        e.preventDefault()
        if (!value || !deployment || !wallet.address || busy) return
        void wallet.review({ action: borrow ? "post_request" : "fund_offer", terms: value })
      }}
    >
      <h2>{borrow ? "New request" : "New offer"}</h2>
      <fieldset disabled={busy}>
        <Field
          title={borrow ? "You request" : "You offer"}
          unit="USDC"
          value={principal}
          change={setPrincipal}
        />
        <Field
          title={borrow ? "You lock" : "Collateral required"}
          unit="XLM"
          value={pledge}
          change={setPledge}
        />
        <fieldset className="amount-field">
          <legend>Loan duration</legend>
          <div className="quick">
            {terms.map((t) => (
              <button key={t} type="button" aria-pressed={term === t} onClick={() => setTerm(t)}>
                {duration(profile, t)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="listing-cost">
          <Field title="Fixed interest" unit="USDC" value={interest} change={setInterest} />
          <Field title="Listing lifetime" unit="hours" value={hours} change={setHours} />
        </div>
      </fieldset>
      {!value && <p>Matching starts the term, even offline. A match is not guaranteed.</p>}
      {filled && !value && (
        <p role="alert">
          Enter positive asset amounts and whole hours. Interest can be zero. Check the total and
          use at most seven decimals.
        </p>
      )}
      {value && (
        <>
          <dl className="figures listing-quote">
            <div>
              <dt>Interest for {duration(profile, term)}</dt>
              <dd>{percentage(value.interest, value.principal)}</dd>
            </div>
            <div>
              <dt>Repayment</dt>
              <dd>{units(totalDue(value))} USDC</dd>
            </div>
            <div>
              <dt>Deposit into escrow</dt>
              <dd>
                {borrow ? `${units(value.collateral)} XLM` : `${units(value.principal)} USDC`}
              </dd>
            </div>
          </dl>
          <Consequences profile={profile} posting terms={value} />
          {!borrow && <Downside terms={value} />}
        </>
      )}
      {!deployment ? (
        <p className="warning">Preview only. Posting requires an active Testnet deployment.</p>
      ) : wallet.address ? (
        <button disabled={!value || busy} className="btn solid wide" type="submit">
          {wallet.status === "reviewing" ? "Checking…" : borrow ? "Review request" : "Review offer"}
          <Icon name="arrow" size={16} />
        </button>
      ) : (
        <WalletButton />
      )}
    </form>
  )
}

export function Market({ side }: { side: Side }) {
  const [term, set] = useState("")
  const { profile } = useDesk()
  const sample = profile === "Standard" ? standard : accelerated
  const borrow = side === "borrow"
  const kind = borrow ? "offers" : "requests"
  return (
    <>
      <div className="page-intro market-heading">
        <h1>{borrow ? "Borrow" : "Lend"} USDC</h1>
        <Link href="#create" prefetch={false} className="link jump">
          <Icon name="plus" size={16} />
          New {borrow ? "request" : "offer"}
        </Link>
      </div>
      {profile === "Accelerated" && (
        <p className="message warning">
          Accelerated Testnet demo. Borrowers have minutes to repay, even offline.
        </p>
      )}
      <div className="two-pane market">
        <div>
          <section className="card pad">
            <div className="section-heading">
              <h2>{borrow ? "Funded offers" : "Open requests"}</h2>
              <div className="term-filter">
                <select
                  aria-label="Filter by term"
                  value={term}
                  onChange={(e) => set(e.target.value)}
                >
                  <option value="">All terms</option>
                  {terms.map((t) => (
                    <option value={t} key={t}>
                      {duration(profile, t)}
                    </option>
                  ))}
                </select>
                <Icon name="down" size={15} />
              </div>
            </div>
            <Positions kind={kind} term={term} key={term} />
          </section>
          <details className="card sample">
            <summary>
              <Token asset={borrow ? "USDC" : "XLM"} size={22} />
              Example {borrow ? "offer" : "request"}
              <span>Preview only</span>
              <Icon name="down" size={16} />
            </summary>
            <LoanTerms terms={sample} profile={profile} />
            <Consequences terms={sample} profile={profile} />
            {!borrow && <Downside terms={sample} />}
          </details>
        </div>
        <CreateListing side={side} />
      </div>
    </>
  )
}
