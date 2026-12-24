import { type CSSProperties, useEffect, useRef } from "react"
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
      stroke="#315ad1"
      strokeOpacity={0.28 + level * 0.26}
      strokeWidth={1 + level * 0.4}
    />
  )
})

// The marks start at the repayment bars and end around the outside of the dial.
const marks = Array.from({ length: 20 }, (_, i) => i - 9.5)

export function Outcome({ paid, locked, drop, setDrop, step, onStep }: OutcomeProps) {
  // The example starts at $0.10/XLM. Its three drops and quarter payments are exact in cents.
  const cents = (100 - drop) / 10
  const collateral = locked * cents
  const value = paid * 100 + collateral
  const difference = value - 8000
  const share = (paid * 100) / value
  const selected = { "--step": step, "--cash": share } as CSSProperties
  const dial = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const face = dial.current
    const bars = document.querySelector(".ls-bars")
    const seal = document.querySelector(".ls-seal")
    if (!face || !bars || !seal) return

    // Measure the stationary slots, never the artwork moving between them.
    const observer = new ResizeObserver(() => {
      const center = face.getBoundingClientRect()
      const row = bars.getBoundingClientRect()
      const stamp = seal.getBoundingClientRect()
      const x = center.left + center.width / 2
      const y = center.top + center.height / 2
      const style = face.style
      style.setProperty("--row-x", `${row.left + row.width / 2 - x}px`)
      style.setProperty("--row-y", `${row.top + row.height / 2 - y}px`)
      style.setProperty("--pitch", `${(row.width * 1.01) / 20}px`)
      style.setProperty("--seal-x", `${stamp.left + stamp.width / 2 - x}px`)
      style.setProperty("--seal-y", `${stamp.top + stamp.height / 2 - y}px`)
      style.setProperty("--seal-size", String(stamp.width / center.width))
    })
    for (const slot of [
      face,
      bars,
      seal,
      ...document.querySelectorAll(".ls-repay, .ls-outcome, .ls-records"),
    ]) {
      observer.observe(slot)
    }
    return () => observer.disconnect()
  }, [])

  return (
    <div className="ls-outcome" style={selected}>
      <div className="ls-terms">
        <h2>
          At the <em>deadline.</em>
        </h2>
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
        <div className="ls-spot">
          <button
            type="button"
            aria-label="Lower example XLM price"
            disabled={drop === 50}
            onClick={() => setDrop(drop + 20)}
          >
            <span aria-hidden="true">−</span>
          </button>
          <span aria-live="polite" aria-atomic="true">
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
      <div className="ls-result">
        <div className="ls-dial" ref={dial}>
          <div className="ls-housing" aria-hidden="true">
            <svg viewBox="-150 -150 300 300" fill="none" aria-hidden="true">
              <use href="#ls-seal-lines" transform="scale(1.9)" />
            </svg>
          </div>
          <div className="ls-meter">
            <svg viewBox="-200 -200 400 400" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="dial-usdc" x2=".8" y2=".9">
                  <stop stopColor="#68acff" />
                  <stop offset=".46" stopColor="#265dff" />
                  <stop offset="1" stopColor="#1539ed" />
                </linearGradient>
                <linearGradient id="dial-xlm" x2=".9" y2="1">
                  <stop stopColor="#a1c6ff" />
                  <stop offset="1" stopColor="#d7e7ff" />
                </linearGradient>
              </defs>
              <circle r="197" fill="#fff" stroke="#d5e4ff" />
              <g className="ls-face">
                <circle r="183" fill="#f8fbff" stroke="#d8e6ff" />
                {ticks}
                <g transform="rotate(-90)">
                  <circle r="139" stroke="url(#dial-xlm)" strokeWidth="19" />
                  <circle
                    className="ls-cash"
                    r="139"
                    pathLength="100"
                    stroke="url(#dial-usdc)"
                    strokeWidth="20"
                  />
                  <circle
                    r="139"
                    pathLength="180"
                    stroke="#fff"
                    strokeWidth="21"
                    strokeDasharray=".12 .88"
                  />
                </g>
                <circle r="123" fill="#fff" stroke="#d8e6ff" />
                <g className="ls-hand">
                  <circle cy="-139" r="10" stroke="white" strokeWidth="3" fill="#173eda" />
                  <circle cy="-139" r="3" fill="white" />
                  <path d="M-5 -196h10l-5 9z" fill="#204ffc" />
                </g>
              </g>
              <use className="ls-impression" href="#ls-seal-art" transform="scale(1.90476)" />
            </svg>
            <div className="ls-indices" aria-hidden="true">
              {marks.map((index) => (
                <i key={index} style={{ "--index": index } as CSSProperties} />
              ))}
            </div>
            <div className="ls-reading" aria-live="polite" aria-atomic="true">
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
        </div>
      </div>
    </div>
  )
}
