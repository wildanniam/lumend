"use client"

import { type CSSProperties, useEffect, useRef, useState } from "react"
import { Token } from "../(desk)/icons"
import { DueDate } from "./deadline"
import { SectionLink } from "./story"
import "./price.css"

// Percentage of the selected drop at each point after the opening price.
const movement = [
  -16, -22, -10, -4, -11, -8, 9, 16, 11, 23, 27, 20, 12, 16, 14, 25, 33, 51, 48, 39, 45, 48, 40, 27,
  29, 34, 50, 68, 71, 64, 58, 71, 89, 84, 79, 81, 74, 84, 90, 105, 99, 92, 86, 98, 100,
]

function priceCurve(drop: number) {
  const step = 835 / movement.length
  let previous = "72"
  let path = "M80 72"
  for (const [index, percent] of movement.entries()) {
    const x = 80 + (index + 1) * step
    const mid = (x - step / 2).toFixed(1)
    const y = (72 + (percent * drop * 2.65) / 100).toFixed(1)
    path += `C${mid} ${previous} ${mid} ${y} ${x.toFixed(1)} ${y}`
    previous = y
  }
  return path
}

// The 45 cubic segments span 30 days. A whole day is always a knot or
// the exact midpoint of a symmetric segment, including while the curve moves.
const daily = Array.from({ length: 31 }, (_, day) => {
  const step = (day * movement.length) / 30
  return ((movement[Math.floor(step) - 1] ?? 0) + (movement[Math.ceil(step) - 1] ?? 0)) / 2
})

function PriceCursor({ shown }: { shown: number }) {
  const [day, setDay] = useState(15)
  const [active, setActive] = useState(false)
  const fall = (shown * (daily[day] ?? 0)) / 100
  const price = `$${((100 - fall) / 1000).toFixed(4)}`
  const label = day === 0 ? "Start" : `Day ${day}`
  const edge = day < 10 ? "start" : day > 20 ? "end" : undefined
  const point = {
    "--at": `${(100 * day) / 30}%`,
    "--level": `${(72 + fall * 2.65) / 3}%`,
  } as CSSProperties

  return (
    <div
      className="ls-probe"
      style={point}
      data-active={active}
      data-edge={active ? edge : undefined}
    >
      <input
        type="range"
        min={0}
        max={30}
        value={day}
        aria-label="Inspect simulated XLM price"
        aria-valuetext={`${label}, ${price} per XLM. Deadline fixed at 30 days.`}
        onChange={(event) => {
          setActive(true)
          setDay(event.currentTarget.valueAsNumber)
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse" || event.buttons) return
          // Touch WebKit can follow a tap with a mouse move at the previous touch position.
          if (!window.matchMedia("(any-hover: hover)").matches) return
          const { left, width } = event.currentTarget.getBoundingClientRect()
          setDay(Math.min(30, Math.max(0, Math.round(((event.clientX - left) * 30) / width))))
          setActive(true)
        }}
        onPointerDown={() => setActive(true)}
        onPointerCancel={() => setActive(false)}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setActive(false)
        }}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setActive(false)
        }}
      />
      <span className="ls-price-tip" aria-hidden="true">
        {label}
        <b>{price}</b>
      </span>
    </div>
  )
}

function Wave({ drop, price, summary }: { drop: number; price: string; summary: string }) {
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
      <svg
        viewBox="80 0 835 300"
        preserveAspectRatio="none"
        fill="none"
        role="img"
        color="var(--brand)"
        aria-label={summary}
      >
        <title>{summary}</title>
        <defs>
          <linearGradient id="ls-deep" x2="0%" y2="100%" gradientUnits="userSpaceOnUse">
            <stop stopColor="#3976ff" stopOpacity=".22" />
            <stop offset="1" stopColor="#579aff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M80 72H915M80 155H915M80 238H915"
          stroke="#bbd5ff"
          strokeDasharray="3 5"
          vectorEffect="non-scaling-stroke"
        />
        <path d={`${curve}V310H80Z`} fill="url(#ls-deep)" />
        <path
          id="ls-price-curve"
          d={curve}
          stroke="currentColor"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="ls-dot ls-start">
        <b>$0.10</b>
      </div>
      <div className="ls-dot ls-end" style={{ top: `${(72 + shown * 2.65) / 3}%` }}>
        <b key={price}>{price}</b>
      </div>
      <PriceCursor shown={shown} />
    </>
  )
}

interface PriceProps {
  drop: number
  setDrop: (percent: number) => void
}

export default function PriceDrop({ drop, setDrop }: PriceProps) {
  const price = `$${((100 - drop) / 1000).toFixed(2)}`
  const summary = `Simulated XLM price falls ${drop}% from $0.10 to ${price}. The term stays at 30 days.`
  return (
    <div className="ls-drop" id="demo" tabIndex={-1}>
      <h2>
        XLM falls {drop}%. <em>Same due date.</em>
      </h2>
      <p>Your XLM stays locked. A price drop alone can’t trigger a sale.</p>
      <div className="ls-options">
        <span>
          <Token asset="XLM" /> XLM price <small>Simulation</small>
        </span>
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
      <div className="ls-ocean">
        <DueDate />
        <Wave drop={drop} price={price} summary={summary} />
      </div>
      <div className="ls-scale">
        <span>Start</span>
        <span>Day 10</span>
        <span>Day 20</span>
        <span>Day 30</span>
      </div>
      <div className="ls-chart-foot">
        <span>1,000 XLM at loan start</span>
        <SectionLink href="#how">
          Try a payment <span aria-hidden="true">↓</span>
        </SectionLink>
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {summary}
      </span>
    </div>
  )
}
