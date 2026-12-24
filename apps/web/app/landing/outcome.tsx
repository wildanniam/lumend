import type { CSSProperties } from "react"
import { Token } from "../(desk)/icons"
import "./outcome.css"

type OutcomeProps = {
  paid: number
  locked: number
  step: number
  drop: number
  setDrop: (drop: number) => void
  onStep: (step: number) => void
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
const xlm = new Intl.NumberFormat("en-US")

// Long and short ticks are separate paths, so changing the split needs no redraw of the scale.
const ticks = [10, 15, 22].map((size, level) => {
  const lines = []
  for (let i = 0; i < 180; i++) {
    if ((i % 15 === 0 ? 2 : i % 3 === 0 ? 1 : 0) !== level) continue
    const a = (2 * Math.PI * i) / 180
    const at = (r: number) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`
    lines.push(`M${at(178 - size)}L${at(178)}`)
  }
  return (
    <path
      key={size}
      d={lines.join("")}
      stroke="#ddedff"
      strokeOpacity={0.38 + level * 0.26}
      strokeWidth={1 + level * 0.4}
    />
  )
})

export function Outcome({ paid, locked, drop, setDrop, step, onStep }: OutcomeProps) {
  // The example starts at $0.10/XLM. Its three drops and quarter payments are exact in cents.
  const cents = (100 - drop) / 10
  const collateral = locked * cents
  const value = paid * 100 + collateral
  const difference = value - 8000
  const share = (paid * 100) / value
  const selected = { "--step": step, "--cash": share } as CSSProperties
  return (
    <div className="ls-outcome" style={selected}>
      <div className="ls-terms">
        <h2>At the deadline.</h2>
        <p>
          {locked === 0
            ? "Fully repaid. All 1,000 XLM return to the borrower. The lender earns 2 USDC in interest."
            : "If payments stop here, the lender can claim the remaining XLM. Its value can fall below the unpaid balance."}
        </p>
        <fieldset className="ls-paid">
          <legend>Repaid by day 30</legend>
          <div>
            {[0, 1, 2, 3, 4].map((n) => (
              <button type="button" key={n} aria-pressed={step === n} onClick={() => onStep(n)}>
                {n * 25}%
              </button>
            ))}
          </div>
        </fieldset>
        <div className="ls-breakdown">
          <div>
            <Token asset="USDC" size={30} />
            <div>
              <span>Repaid · {money.format(paid)}</span>
              <strong>{paid} USDC</strong>
            </div>
          </div>
          <div>
            <Token asset="XLM" size={30} />
            <div>
              <span>Claimable · {money.format(collateral / 100)}</span>
              <strong>{xlm.format(locked)} XLM</strong>
            </div>
          </div>
        </div>
      </div>
      <div className="ls-result">
        <div className="ls-dial">
          <svg viewBox="-200 -200 400 400" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="dial-silver" x2=".8" y2=".9">
                <stop stopColor="#ffffff" />
                <stop offset=".46" stopColor="#99eeff" />
                <stop offset="1" stopColor="#699eff" />
              </linearGradient>
              <linearGradient id="dial-gold" x2=".9" y2="1">
                <stop stopColor="#fff9dd" />
                <stop offset=".57" stopColor="#ffd17b" />
                <stop offset="1" stopColor="#fff3ce" />
              </linearGradient>
            </defs>
            <circle r="188" stroke="#bad4ff" opacity=".27" />
            {ticks}
            <g transform="rotate(-90)">
              <circle r="139" stroke="url(#dial-gold)" strokeWidth="19" />
              <circle
                className="ls-cash"
                r="139"
                pathLength="100"
                stroke="url(#dial-silver)"
                strokeWidth="20"
              />
              <circle
                r="139"
                pathLength="180"
                stroke="#062aa4"
                strokeWidth="21"
                strokeDasharray=".10 .9"
              />
            </g>
            <circle r="123" stroke="#b6dcff" strokeOpacity=".46" />
            <g className="ls-hand">
              <circle cy="-139" r="8.5" stroke="white" strokeWidth="3" fill="#193cd6" />
              <path d="M-4 -196h8l-4 7z" fill="white" />
            </g>
          </svg>
          <div aria-live="polite" aria-atomic="true">
            <span>Value to lender</span>
            <strong key={value}>{money.format(value / 100)}</strong>
            <span>
              {difference === 0
                ? "Break-even"
                : (difference > 0 ? "+" : "−") +
                  money.format(Math.abs(difference) / 100) +
                  " vs. $80 lent"}
            </span>
          </div>
        </div>
        <div className="ls-spot">
          <button
            type="button"
            aria-label="Lower example XLM price"
            disabled={drop === 50}
            onClick={() => setDrop(drop + 20)}
          >
            <span aria-hidden="true">−</span>
          </button>
          <span>
            <strong>{money.format(cents / 100)} per XLM</strong> · $1 per USDC
          </span>
          <button
            type="button"
            aria-label="Raise example XLM price"
            disabled={drop === 10}
            onClick={() => setDrop(drop - 20)}
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </div>
    </div>
  )
}
