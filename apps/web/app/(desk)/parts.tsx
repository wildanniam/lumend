import type { Profile, Terms } from "@lumend/shared"
import { totalDue } from "@lumend/shared"
import type { Meta } from "../data"
import { useDesk } from "./context"
import { Icon } from "./icons"
import { date, duration, percentage, units, valueAt } from "./numbers"

export function Address({ value }: { value: string }) {
  return (
    <code title={value} className="identifier">
      {value.slice(0, 6)}…{value.slice(-6)}
    </code>
  )
}

export function WalletButton() {
  const { wallet, busy } = useDesk()
  return (
    <button
      type="button"
      className="btn solid"
      disabled={busy}
      onClick={() => void wallet.connect()}
    >
      <Icon name="wallet" />
      {wallet.status === "connecting" ? "Connecting…" : "Connect wallet"}
    </button>
  )
}

export function Evidence({
  meta,
  error,
  retry,
}: {
  meta?: Meta
  error?: string
  retry: () => void
}) {
  const { deployment } = useDesk()
  if (!deployment) return null
  const current = meta?.freshness === "current" && !error
  return (
    <div className={`evidence ${current ? "" : "warning"}`}>
      <div>
        {error && <p role="alert">{error}</p>}
        {meta ? (
          <>
            <span>
              {current ? "Indexed" : "Last known data"} ·{" "}
              {meta.indexedThrough === null
                ? "Awaiting first ledger"
                : `ledger ${meta.indexedThrough}`}{" "}
              {meta.indexedCloseTime !== null && `· ${date(meta.indexedCloseTime)}`}
            </span>
            {!current && (
              <p>
                Sync delayed
                {meta.ageSeconds !== null ? ` · ${meta.ageSeconds}s since last check` : ""}
                {meta.checkedAt !== null && meta.ageSeconds === null
                  ? ` · last check ${date(meta.checkedAt)}`
                  : ""}
                . Deadlines continue on Stellar.
              </p>
            )}
            {meta.historyCoverage === "partial" && (
              <p>Partial history. Some earlier receipts are unavailable.</p>
            )}
          </>
        ) : (
          !error && "Checking the indexer…"
        )}
      </div>
      <button type="button" className="link" onClick={retry}>
        <Icon name="refresh" size={14} />
        Recheck
      </button>
    </div>
  )
}

export function LoanTerms({ terms, profile }: { terms: Terms; profile: Profile }) {
  return (
    <dl className="figures">
      <div>
        <dt>Principal</dt>
        <dd>{units(terms.principal)} USDC</dd>
      </div>
      <div>
        <dt>XLM collateral</dt>
        <dd>{units(terms.collateral)} XLM</dd>
      </div>
      <div>
        <dt>
          Fixed interest · {percentage(terms.interest, terms.principal)} for{" "}
          {duration(profile, terms.term)}
        </dt>
        <dd>{units(terms.interest)} USDC</dd>
      </div>
      <div className="total">
        <dt>Total repayment</dt>
        <dd>{units(totalDue(terms))} USDC</dd>
      </div>
    </dl>
  )
}

export function Consequences({
  terms,
  profile,
  posting = false,
}: {
  terms: Terms
  profile: Profile
  posting?: boolean
}) {
  return (
    <div className="notes">
      {profile === "Accelerated" && (
        <p className="warning">
          <strong>Accelerated Testnet demo.</strong> Borrowers have only {terms.term} minutes from
          funding, even if offline.
        </p>
      )}
      {posting && (
        <p>
          Your deposit stays in escrow. Matching starts the loan immediately, even offline, without
          a second signature. A match is not guaranteed. Cancel while open, then refund separately.
          Unmatched deposits are also refundable after expiry.
        </p>
      )}
      <p>
        A price drop won’t liquidate your XLM. At the deadline, the lender can claim any XLM still
        locked.
      </p>
    </div>
  )
}

export function Downside({ terms }: { terms: Terms }) {
  const due = totalDue(terms)
  const half = due / 2n
  const rest = terms.collateral - (terms.collateral * half) / due
  const scenario = (paid: bigint, locked: bigint) => {
    const worth = valueAt(locked, 600000n)
    if (worth === null) return "Unavailable"
    const result = worth + paid
    if (result > 9223372036854775807n) return "Outside display range"
    const delta = result - terms.principal
    return `${units(result)} USDC${delta === 0n ? "" : ` (${delta < 0n ? "−" : "+"}${units(delta < 0n ? -delta : delta)})`}`
  }
  return (
    <div className="scenario">
      <h3>Lender outcomes</h3>
      <p>
        Example price of 0.06 USDC per XLM at maturity. Values show the change vs. principal before
        fees. Repayment is never guaranteed.
      </p>
      <dl className="figures">
        <div>
          <dt>Full repayment</dt>
          <dd>{scenario(due, 0n)}</dd>
        </div>
        <div>
          <dt>No payment · {units(terms.collateral)} XLM</dt>
          <dd>{scenario(0n, terms.collateral)}</dd>
        </div>
        {rest < terms.collateral && (
          <div>
            <dt>
              Half paid · {units(half)} USDC + {units(rest)} XLM
            </dt>
            <dd>{scenario(half, rest)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
