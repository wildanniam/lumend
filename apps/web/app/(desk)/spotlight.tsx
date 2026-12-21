import { formatUnits, type Terms, totalDue } from "@lumend/shared"
import Link from "next/link"
import { useState } from "react"
import type { PositionView } from "../data"
import { Coin } from "../landing/sculpture"
import { useDesk } from "./context"
import { Icon, Token } from "./icons"
import { date, duration, nextAction, percentage, side, state, units } from "./numbers"

// Each bar represents two percentage points of the same example, never a price feed.
const stops = Array.from({ length: 51 }, (_, i) => i * 2)
const guides = [0, 25, 50, 75, 100]

export function ReleasePlot({
  terms,
  payment,
  returned,
  onChange,
}: {
  terms: Terms
  payment?: bigint
  returned?: bigint
  onChange: (value: string) => void
}) {
  const { profile } = useDesk()
  const [hover, setHover] = useState<number | null>(null)
  const due = totalDue(terms)
  const percent = Number(((payment ?? 0n) * 10000n) / due) / 100
  const cursor = hover ?? percent
  return (
    <div className="instrument">
      <div className="plot-intro">
        <div>
          <Icon name="unlock" size={17} /> XLM to unlock
        </div>
        <span>Example · {duration(profile, terms.term)}</span>
      </div>
      <div
        className="headline-value"
        data-long={returned !== undefined && units(returned).length > 6}
        aria-live="polite"
      >
        {returned === undefined ? "—" : units(returned)} <small>XLM</small>
      </div>
      <div
        className="plot-coin"
        style={{
          transform: `translateY(${(50 - percent) * 0.14}px) rotate(${(percent - 50) * 0.26}deg)`,
        }}
      >
        <Coin />
      </div>
      <div className="release-plot">
        <div className="plot-bars" aria-hidden="true">
          {stops.map((stop) => (
            <i
              key={stop}
              style={{ height: `${6 + 0.8 * stop}%` }}
              data-on={stop <= percent && percent > 0}
              data-hover={hover !== null && Math.abs(hover - stop) <= 1}
            />
          ))}
        </div>
        {(payment !== undefined || hover !== null) && (
          <div
            aria-hidden="true"
            className="plot-marker"
            style={{ left: `${cursor}%`, bottom: `${6 + 0.8 * cursor}%` }}
          >
            <span className={cursor > 85 ? "align-end" : cursor < 15 ? "align-start" : ""}>
              {hover === null
                ? `${percentage(payment ?? 0n, due)} repaid`
                : `${units((due * BigInt(hover)) / 100n)} USDC`}
            </span>
          </div>
        )}
        <input
          type="range"
          aria-label="Example repayment percentage"
          aria-valuetext={
            payment === undefined ? "Select a percentage" : `${percentage(payment, due)} repaid`
          }
          min={0}
          max={100}
          step={1}
          value={Math.round(percent)}
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse" || e.buttons !== 0) {
              setHover(null)
              return
            }
            const rect = e.currentTarget.getBoundingClientRect()
            setHover(
              Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) * 100) / rect.width))),
            )
          }}
          onPointerLeave={() => setHover(null)}
          onPointerDown={() => setHover(null)}
          onKeyDown={() => setHover(null)}
          onChange={(e) => onChange(formatUnits((due * BigInt(e.target.value)) / 100n))}
        />
      </div>
      <div className="plot-axis" aria-hidden="true">
        {guides.map((n) => (
          <span key={n}>{n}%</span>
        ))}
      </div>
    </div>
  )
}

function focusAmount(p: PositionView, borrowing: boolean) {
  if (p.unresolved) return { label: "Recheck position", value: undefined, asset: "" }
  if (!p.acceptedAt) {
    const request = p.kind === "Request"
    return {
      label: p.refunded ? "Returned" : "In escrow",
      value: request ? p.terms.collateral : p.terms.principal,
      asset: request ? "XLM" : "USDC",
    }
  }
  if (borrowing) {
    if (p.remainingDue === "0") return { label: "Returned to you", value: p.released, asset: "XLM" }
    return { label: "Outstanding", value: p.remainingDue, asset: "USDC" }
  }
  if (p.rights.claim) return { label: "Ready to claim", value: p.lockedXlm, asset: "XLM" }
  return { label: "Available to withdraw", value: p.availableUsdc, asset: "USDC" }
}

export function Spotlight({
  positions,
  account,
  current,
}: {
  positions: PositionView[]
  account: string
  current: boolean
}) {
  const { href, wallet } = useDesk()
  const p = positions[0]
  const role = p && side(p, account)
  const funded = p?.acceptedAt && !p.unresolved
  const borrowing = role === "Borrower"
  const amount = p && focusAmount(p, borrowing)
  return (
    <div className="balance-spot">
      {p && (
        <Link className="instrument focus-loan" href={href(`/loans/${p.id}`)}>
          <div className="plot-intro">
            <div>
              <Icon name={borrowing ? "borrow" : "lend"} />
              {role} · #{p.id}
            </div>
            <span>{current ? state(p) : "Last known data"}</span>
          </div>
          <div className="focus-body">
            <div>
              <div>{amount?.label}</div>
              <div className="headline-value">
                {amount?.value === undefined ? "—" : units(amount.value)}{" "}
                <small>{amount?.asset}</small>
              </div>
            </div>
            {funded && (
              <div className="progress-ring">
                <svg viewBox="0 0 100 100" fill="none" strokeWidth="6" aria-hidden="true">
                  <circle cx="50" cy="50" r="46" stroke="#ffffff36" />
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    stroke="currentColor"
                    strokeDasharray={`${Number((BigInt(p.released) * 10000n) / BigInt(p.terms.collateral)) / 100} 100`}
                    pathLength="100"
                    transform="rotate(-90 50 50)"
                  />
                </svg>
                <span>
                  <b>{percentage(BigInt(p.released), BigInt(p.terms.collateral))}</b>Released
                </span>
              </div>
            )}
          </div>
          <div className="focus-foot">
            <strong>
              {current ? nextAction(p, account) : "Check position"}
              <Icon name="arrow" size={17} />
            </strong>
            {funded && p.dueAt && p.rights.repay && <span>Due {date(p.dueAt)}</span>}
          </div>
        </Link>
      )}
      <div className={p ? "card pad balances" : "instrument balances"}>
        <h2>Wallet balances</h2>
        {!p && <Coin />}
        {(["XLM", "USDC"] as const).map((asset) => {
          const balance = asset === "XLM" ? wallet.balances?.xlm : wallet.balances?.usdc
          return (
            <div key={asset}>
              <Token asset={asset} size={32} />
              <span>
                {asset === "XLM" ? "Spendable" : "Available"}
                <strong>{asset}</strong>
              </span>
              <b>{balance === undefined ? "—" : units(balance)}</b>
            </div>
          )
        })}
      </div>
    </div>
  )
}
