"use client"
import { type PointerEvent, type RefObject, useRef } from "react"
import { count, still, vars } from "../motion"
import { DAYS, LOW, priceAt } from "./loan"
import { chase, clamp, pulse, useFrame } from "./motion"
import { Card, Head } from "./parts"

const x = (day: number) => (day / DAYS) * 100
const y = (day: number) => ((0.138 - priceAt(day, 40)) / 0.084) * 100
/** The same price in both cards, as a line between two days. */
const line = (from: number, to: number) =>
  count((to - from) * 4 + 1)
    .map((i) => from + i / 4)
    .map((day, i) => `${i ? "L" : "M"}${x(day).toFixed(2)} ${y(day).toFixed(2)}`)
    .join("")
const place = (day: number) => vars({ "--x": `${x(day)}%`, "--y": `${y(day)}%` })

const loans = [
  {
    name: "Most crypto loans",
    text: "XLM drops too far? It can be sold.",
    low: "XLM sold",
    end: "The price recovers. The sold XLM doesn’t come back.",
    sold: true,
  },
  {
    name: "Lumend",
    text: "XLM drops? Nothing gets sold.",
    low: "Nothing sold",
    end: "Pay back the USDC and get all your XLM back.",
    sold: false,
  },
]

/** One price drop with two endings. The pointer moves both cards through the same days. */
export function Dip() {
  // How far through the loan the pointer is, from 0 to 1.
  const point = useRef<number>(null)
  function follow(e: PointerEvent) {
    const chart = (e.target as Element).closest(".fate")?.querySelector(".trace")
    if (!chart) return
    const { left, width } = chart.getBoundingClientRect()
    point.current = clamp((e.clientX - left) / width)
  }
  function leave() {
    point.current = null
  }
  return (
    <section className="section" id="why" tabIndex={-1}>
      <Head name="Why Lumend" lines={["The price drops.", "Your XLM stays."]} />
      {/* The text says everything that the moving charts show. */}
      <div className="loans" onPointerMove={follow} onPointerLeave={leave} onPointerCancel={leave}>
        {loans.map((loan, order) => (
          <Fate key={loan.name} loan={loan} order={order} point={point} />
        ))}
      </div>
    </section>
  )
}

function Fate({
  loan: { name, text, low, end, sold },
  order,
  point,
}: {
  loan: (typeof loans)[number]
  order: number
  point: RefObject<number | null>
}) {
  const chart = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLSpanElement>(null)
  const pieces = useRef<HTMLDivElement>(null)
  const view = useRef({ seen: false, told: false, at: 0 })

  useFrame((_, dt) => {
    const v = view.current
    const node = chart.current
    if (!node || !v.seen) return
    const held = point.current !== null
    node.dataset.held = String(held)
    // The first time the price runs at an even pace. After that it follows the pointer.
    if (held || v.at === 1) v.told = true
    const goal = point.current ?? 1
    const next = still() ? goal : v.told ? chase(v.at, goal, 13, dt) : Math.min(1, v.at + dt / 2.2)
    if (next === v.at) return
    const day = next * DAYS
    if (!sold && v.at * DAYS < LOW && day >= LOW && pieces.current) pulse(pieces.current)
    v.at = next
    node.style.setProperty("--at", next.toFixed(4))
    node.dataset.past = String(day >= LOW)
    head.current?.style.setProperty("--x", `${x(day)}%`)
    head.current?.style.setProperty("--y", `${y(day)}%`)
  })

  return (
    <Card
      className={sold ? "fate" : "fate deep"}
      order={order}
      seen={() => {
        view.current.seen = true
      }}
    >
      <h3>{name}</h3>
      <p>{text}</p>
      <div className="play" ref={chart} aria-hidden="true">
        <div className="trace">
          <span className="cap">XLM price</span>
          <svg
            className="ghost"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={line(0, DAYS)} />
          </svg>
          <svg
            className="drawn"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={line(0, sold ? LOW : DAYS)} />
            {sold && <path className="lost" d={line(LOW, DAYS)} />}
          </svg>
          <span className="spot" style={place(LOW)}>
            <b>{low}</b>
          </span>
          <span className="spot now" ref={head} style={place(DAYS)} />
        </div>
        <div className="twenty" ref={pieces}>
          {count(20).map((i) => (
            <i key={i} data-gone={sold && i > 9} style={vars({ "--i": i })} />
          ))}
        </div>
      </div>
      <p className="ends">{end}</p>
    </Card>
  )
}
