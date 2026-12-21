"use client"

import { type Term, type Terms, totalDue } from "@lumend/shared"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { useDesk } from "./context"
import { Icon } from "./icons"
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
  unit: string
  value: string
  change: (s: string) => void
}) {
  return (
    <label className="amount-field">
      {title}
      <span className="field-box">
        <input
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => change(e.target.value)}
          maxLength={22}
        />
        <strong>{unit}</strong>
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
      <p>Set your own terms. A match is not guaranteed.</p>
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
        <div className="amount-field">Loan duration</div>
        <div className="quick">
          {terms.map((t) => (
            <button key={t} type="button" aria-pressed={term === t} onClick={() => setTerm(t)}>
              {duration(profile, t)}
            </button>
          ))}
        </div>
        <Field
          title="Fixed interest for this term"
          unit="USDC"
          value={interest}
          change={setInterest}
        />
        <Field title="Listing lifetime" unit="hours" value={hours} change={setHours} />
      </fieldset>
      <p>Term starts at funding, even if you’re offline.</p>
      {filled && !value && (
        <p role="alert">
          Enter positive asset amounts and whole hours. Interest can be zero. Check the total and
          use at most seven decimals.
        </p>
      )}
      {value && (
        <>
          <dl className="figures">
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
      <div className="page-intro">
        <h1>{borrow ? "Borrow" : "Lend"} USDC</h1>
        <p>
          {borrow
            ? "Take a funded offer or post your own request."
            : "Choose an XLM-backed request or set your own lending terms."}
        </p>
      </div>
      {profile === "Accelerated" && (
        <p className="message warning">
          Accelerated Testnet demo. Loan terms last only minutes, even when the borrower is offline.
        </p>
      )}
      <a href="#create" className="link jump">
        <Icon name="plus" />
        New {borrow ? "request" : "offer"}
      </a>
      <div className="two-pane">
        <div>
          <section className="card pad">
            <div className="section-heading">
              <h2>{borrow ? "Funded offers" : "Open requests"}</h2>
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
            </div>
            <Positions kind={kind} term={term} key={term} />
          </section>
          <details className="card sample" open>
            <summary>
              Example {borrow ? "offer" : "request"} <span>Preview only</span>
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
