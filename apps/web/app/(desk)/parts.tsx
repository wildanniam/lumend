import type { Profile, Terms } from "@lumend/shared"
import { totalDue } from "@lumend/shared"
import { useId } from "react"
import type { Meta } from "../data"
import { useDesk } from "./context"
import { Icon, Token } from "./icons"
import { date, duration, percentage, units, valueAt } from "./numbers"

export function ReceiptArt({ asset }: { asset: "USDC" | "XLM" }) {
  const id = useId()
  return (
    <svg
      className="receipt-art"
      aria-hidden="true"
      width="160"
      height="110"
      viewBox="0 0 160 110"
      fill="none"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#89b2ff" />
          <stop offset=".58" stopColor="#3768ff" />
          <stop offset="1" stopColor="#1d3ec3" />
        </linearGradient>
      </defs>
      <ellipse
        cx="80"
        cy="60"
        rx="77"
        ry="27"
        transform="rotate(-14 80 60)"
        stroke="#d5e1ff"
        strokeDasharray="3 4"
      />
      <g className="slip-back">
        <rect
          x="40"
          y="20"
          width="60"
          height="76"
          rx="9"
          fill={`url(#${id})`}
          transform="rotate(-17 70 58)"
        />
      </g>
      <g transform="rotate(10 83 54)">
        <path
          d="M63 12h32l15 15v60q0 8-8 8H63q-8 0-8-8V20q0-8 8-8Z"
          fill="#f7faff"
          stroke="#bdcefa"
        />
        <path d="M95 12v10q0 6 6 6h9" fill="#d7e4ff" stroke="#bdcefa" />
        <path d="M65 24h5v10l-5 5zm6 10h9v5H66Z" fill="#2555f5" />
        <path
          d="M66 50h33m-33 8h24m-24 23h15"
          stroke="#bacffa"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path d="M55 70h55" stroke="#aec6f8" strokeDasharray="4 3" />
      </g>
      <g transform="translate(93 61)">
        <g className="slip-token">
          <circle cx="20" cy="20" r="22" fill="white" />
          <Token asset={asset} size={40} />
        </g>
      </g>
    </svg>
  )
}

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
    <div className={`evidence ${current ? "indexed" : "warning"}`}>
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
            {!current && <p>Sync delayed. Deadlines continue on Stellar.</p>}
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
          A match starts the loan immediately, even offline, without another signature. Matching
          isn’t guaranteed. Funds stay in escrow until matched or refunded. Cancel while open or
          wait for expiry, then request a refund.
        </p>
      )}
      <p>
        A price drop won’t trigger liquidation. At the deadline, the lender can claim the XLM still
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
    return (
      <>
        {units(result)} USDC
        {delta !== 0n && (
          <span className={delta < 0n ? "potential-loss" : "positive"}>
            {" "}
            ({delta < 0n ? "−" : "+"}
            {units(delta < 0n ? -delta : delta)})
          </span>
        )}
      </>
    )
  }
  return (
    <div className="scenario">
      <h3>Lender outcomes</h3>
      <p>
        At an example price of 0.06 USDC per XLM at maturity, changes are relative to principal
        before fees. Repayment is not guaranteed.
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
