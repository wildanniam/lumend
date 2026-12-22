"use client"

import { type ReactNode, useEffect, useRef, useState } from "react"
import "./price.css"

// Percentage of the selected drop at each point after the opening price.
const movement = [
  -16, -22, -10, -4, -11, -8, 9, 16, 11, 23, 27, 20, 12, 16, 14, 25, 33, 51, 48, 39, 45, 48, 40, 27,
  29, 34, 50, 68, 71, 64, 58, 71, 89, 84, 79, 81, 74, 84, 90, 105, 99, 92, 86, 98, 100,
]

function priceCurve(drop: number) {
  const step = 835 / movement.length
  let previous = "72"
  let path = "M-8 72L80 72"
  for (const [index, percent] of movement.entries()) {
    const x = 80 + (index + 1) * step
    const mid = (x - step / 2).toFixed(1)
    const y = (72 + (percent * drop * 2.65) / 100).toFixed(1)
    path += `C${mid} ${previous} ${mid} ${y} ${x.toFixed(1)} ${y}`
    previous = y
  }
  return `${path}H1008`
}

const seams = Array.from({ length: 19 }, (_, index) => {
  const depth = (index + 1) / 20
  return (
    <use
      key={depth}
      href="#ls-cord"
      opacity={0.5 - index * 0.024}
      transform={`translate(0 ${depth * 241}) scale(1 ${1 - depth * 0.68})`}
    />
  )
})

function Wave({ drop, price }: { drop: number; price: string }) {
  const [shown, setShown] = useState(drop)
  const current = useRef(drop)

  useEffect(() => {
    // Reversing halfway starts at the visible curve, even on fast consecutive taps.
    const from = current.current
    if (from === drop) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    const start = performance.now()
    let frame: number
    function draw(now: number) {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - start) / 595))
      current.current = drop + (from - drop) * (1 - t) ** 3
      setShown(current.current)
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [drop])

  const curve = priceCurve(shown)
  return (
    <>
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="ls-deep" x2="0%" y2="100%" gradientUnits="userSpaceOnUse">
            <stop stopColor="#9cdcff" />
            <stop offset=".31" stopColor="#4d9cff" />
            <stop offset=".67" stopColor="#2c63fb" />
            <stop offset="1" stopColor="#1846ed" />
          </linearGradient>
          <linearGradient id="ls-mist" x2="0%" y2="100%" gradientUnits="userSpaceOnUse">
            <stop stopColor="white" stopOpacity=".06" />
            <stop offset=".5" stopColor="white" stopOpacity=".55" />
            <stop offset="1" stopColor="white" stopOpacity=".03" />
          </linearGradient>
          <pattern id="ls-weft" width="4.5" height="4.5" patternUnits="userSpaceOnUse">
            <path d="M1 0v4.5" stroke="#fff" opacity=".13" strokeWidth=".9" />
          </pattern>
        </defs>
        <path d={`${curve}V310H-8Z`} fill="url(#ls-deep)" />
        <path className="ls-wires" d={`${curve}V310H-8Z`} fill="url(#ls-weft)" />
        <g className="ls-seams" stroke="url(#ls-mist)">
          {seams}
        </g>
        <path d={curve} stroke="#2b6fff" strokeWidth="4" vectorEffect="non-scaling-stroke" />
        <path
          id="ls-cord"
          d={curve}
          stroke="#e1fbff"
          strokeWidth="1.7"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="ls-dot ls-start">
        <b>$0.10</b>
      </div>
      <div className="ls-dot ls-end" style={{ top: `${(72 + shown * 2.65) / 3}%` }}>
        <b>{price}</b>
      </div>
    </>
  )
}

export default function PriceDrop({ children }: { children: ReactNode }) {
  const [drop, setDrop] = useState(30)
  const price = `$${((100 - drop) / 1000).toFixed(2)}`
  const summary = `Simulated XLM price falls ${drop}% from $0.10 to ${price}. The term stays at 30 days.`
  return (
    <div className="ls-drop" id="demo" tabIndex={-1}>
      {children}
      <h2>
        Prices move.
        <br />
        <em>Your deadline doesn’t.</em>
      </h2>
      <div className="ls-options">
        <span>Simulate an XLM drop</span>
        <fieldset className="ls-picks" aria-label="XLM price change in this example">
          {[10, 30, 50].map((percent) => (
            <button
              key={percent}
              type="button"
              data-fall={percent}
              aria-pressed={drop === percent}
              onClick={() => setDrop(percent)}
            >
              −{percent}%
            </button>
          ))}
        </fieldset>
      </div>
      <div className="ls-ocean" role="img" aria-label={summary}>
        <Wave drop={drop} price={price} />
        <div className="ls-scale">
          <span>Loan starts</span>
          <i />
          <span>
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="3" y="7" width="10" height="8" rx="2" />
              <path d="M5 7V5a3 3 0 0 1 6 0v2" />
            </svg>
            30 days, fixed
          </span>
        </div>
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {summary}
      </span>
    </div>
  )
}
