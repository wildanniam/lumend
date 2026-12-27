"use client"
import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Pick } from "../controls"
import { count, ease, roll, still } from "../motion"
import { chase, clamp, mix, settle, smooth, span, useFrame } from "./motion"
import { Lock, pace } from "./parts"

const DAYS = 30
const LOCKED = 1000
const START = 0.1
// Small moves around the trend, in percent. The first and the last day have none.
const NOISE = [
  0, 1.5, 3.2, 3.9, 2.6, 0.4, -1.8, -2.4, -0.8, 1.9, 4.1, 5, 4, 1.6, -1.2, -3, -3.3, -1.7, 0.9, 2.9,
  3.4, 2.1, -0.2, -2.1, -2.7, -1.6, 0.3, 1.7, 1.9, 1, 0,
]
const drops = [
  [10, "−10%"],
  [30, "−30%"],
  [50, "−50%"],
] as const
type Drop = (typeof drops)[number][0]

/** An invented price that falls by a percentage over the loan, joined smoothly between days. */
function priceAt(day: number, drop: number) {
  const i = Math.min(DAYS - 1, Math.floor(day))
  const f = day - i
  const [a = 0, b = 0, c = 0, d = 0] = [-1, 0, 1, 2].map((n) => NOISE[clamp(i + n, 0, DAYS)])
  const noise = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
  const t = day / DAYS
  const trend = (drop / 100) * (0.35 * t + 0.65 * smooth(t))
  return START * (1 - trend + (noise / 100) * (0.55 + drop / 60))
}

const dollars = (value: number, digits: number) => `$${value.toFixed(digits)}`
// Space for the prices on the right and the days below.
const SIDE = 58
const BELOW = 24
const glow = "rgb(255 255 255 / 0.24)"

/** One loan of 80 USDC. The price of XLM moves, the terms and the locked XLM do not. */
export function Loan({
  tilt,
  shown,
  falling,
  fallen,
}: {
  tilt: RefObject<number>
  shown: boolean
  falling: boolean
  fallen: () => void
}) {
  const [drop, setDrop] = useState<Drop>(30)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const plot = useRef<HTMLDivElement>(null)
  const line = useRef<SVGPathElement>(null)
  const area = useRef<SVGPathElement>(null)
  const drawn = useRef<SVGRectElement>(null)
  const head = useRef<SVGGElement>(null)
  const stem = useRef<SVGLineElement>(null)
  const tip = useRef<HTMLParagraphElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const worth = useRef<HTMLElement>(null)
  const sum = useRef<HTMLSpanElement>(null)
  const pieces = useRef<HTMLDivElement>(null)
  const facts = useRef<HTMLParagraphElement>(null)
  const view = useRef({
    drop: 30,
    day: DAYS,
    // How much of the line is drawn. The rest follows as the panel stands up.
    reveal: 0,
    start: 0,
    // The visitor moved the point, so the line stops drawing itself.
    held: false,
    morph: null as { from: number; to: number; start: number } | null,
    tip: { x: 0, y: Number.NaN, to: 0 },
  })

  const x = (day: number) => (day / DAYS) * (size.width - SIDE)
  const y = (price: number) => 12 + ((0.11 - price) / 0.07) * (size.height - 48)

  function paintLine() {
    let path = ""
    for (let i = 0; i <= 120; i++) {
      const day = i / 4
      path += `${i ? "L" : "M"}${x(day).toFixed(1)} ${y(priceAt(day, view.current.drop)).toFixed(1)}`
    }
    line.current?.setAttribute("d", path)
    const floor = size.height - BELOW
    area.current?.setAttribute("d", `${path}L${x(DAYS)} ${floor}L0 ${floor}Z`)
  }

  function paintPoint() {
    const label = tip.current
    if (!label || !size.width) return
    const v = view.current
    const day = v.day * v.reveal
    const price = priceAt(day, v.drop)
    const at = { x: x(day), y: y(price) }
    drawn.current?.setAttribute("width", String(x(DAYS * v.reveal) + 2))
    head.current?.setAttribute("transform", `translate(${at.x} ${at.y})`)
    stem.current?.setAttribute("y2", String(Math.max(0, size.height - BELOW - at.y)))
    const [when, much] = label.children
    if (when) when.textContent = `Day ${Math.round(day)}`
    if (much) much.textContent = `${dollars(price, 3)} per XLM`
    if (worth.current) worth.current.textContent = dollars(price * LOCKED, 2)
    if (range.current) {
      range.current.value = String(Math.round(day))
      range.current.ariaValueText = `Day ${Math.round(day)}, ${dollars(price, 3)} per XLM, 1,000 XLM still locked`
    }

    // Keep the label beside the point and off the line: below it if there is room, else above.
    const { offsetWidth: w, offsetHeight: h } = label
    const before = at.x > size.width * 0.46
    const side = clamp(before ? at.x - w - 14 : at.x + 16, 0, size.width - w)
    const under = count(9)
      .map((i) => ((side + (w * i) / 8) / (size.width - SIDE)) * DAYS)
      .map((d) => y(priceAt(clamp(d, 0, before ? day : DAYS), v.drop)))
    const near = v.reveal === 1 || before ? [at.y, ...under] : [at.y]
    const low = Math.max(...near) + 13
    const high = Math.min(...near) - h - 13
    const fits = before ? low + h < size.height - 26 : high <= -10
    v.tip.x = side
    v.tip.to = fits ? low : high
    if (still() || Number.isNaN(v.tip.y)) v.tip.y = v.tip.to
    placeTip()
  }

  function placeTip() {
    const { tip: at, reveal } = view.current
    if (!tip.current) return
    tip.current.style.transform = `translate(${at.x}px, ${at.y}px)`
    tip.current.style.opacity = String(span(reveal, 0, 0.04))
  }

  function move(day: number) {
    Object.assign(view.current, { held: true, reveal: 1, day })
    paintPoint()
  }

  function follow(e: PointerEvent) {
    const node = plot.current
    // Lying flat, the panel is too distorted to point at a day.
    if (!node || tilt.current > 0.6) return
    const box = node.getBoundingClientRect()
    const at = ((e.clientX - box.left) / box.width) * size.width
    move(clamp(at / (size.width - SIDE)) * DAYS)
  }

  function choose(next: Drop) {
    const v = view.current
    setDrop(next)
    const day = v.day * v.reveal
    v.morph = { from: v.drop, to: next, start: performance.now() }
    move(day > 1 ? day : DAYS)
    if (still()) return
    // The price moves and every piece of the collateral answers that it is still there.
    for (const [i, piece] of [...(pieces.current?.children ?? [])].entries())
      piece.animate(
        [{ transform: "none" }, { transform: "scaleY(2.2)", offset: 0.35 }, { transform: "none" }],
        { duration: 620, delay: i * 16, easing: ease },
      )
  }

  useLayoutEffect(() => {
    const node = plot.current
    if (!node) return
    const watch = new ResizeObserver(() =>
      setSize({ width: node.offsetWidth, height: node.offsetHeight }),
    )
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: Only a new size needs a new drawing.
  useLayoutEffect(() => {
    if (!size.width) return
    if (still()) view.current.reveal = 1
    paintLine()
    paintPoint()
  }, [size])
  useEffect(() => {
    if (shown && sum.current && !still()) return roll(sum.current, "00", "80", pace)
  }, [shown])

  useFrame((now, dt) => {
    const v = view.current
    if (!size.width || !shown) return
    if (v.morph) {
      const t = still() ? 1 : clamp((now - v.morph.start) / 750)
      v.drop = mix(v.morph.from, v.morph.to, settle(t))
      if (t === 1) {
        v.morph = null
        if (!still())
          for (const fact of facts.current?.children ?? [])
            fact.animate([{ background: glow, boxShadow: `0 0 0 6px ${glow}` }, {}], {
              duration: 1300,
              easing: "ease-out",
            })
      }
      paintLine()
      paintPoint()
    }
    if (!v.held && v.reveal < 1) {
      v.start ||= now + 210
      const drawing = smooth(clamp((now - v.start) / 1500))
      const next = drawing * mix(0.4, 1, smooth(span(1 - tilt.current, 0.12, 0.96)))
      if (next > v.reveal) {
        v.reveal = next > 0.998 ? 1 : next
        paintPoint()
      }
    }
    if (Math.abs(v.tip.to - v.tip.y) > 0.1) {
      v.tip.y = chase(v.tip.y, v.tip.to, 22, dt)
      placeTip()
    }
    // "Try a price drop" waits until the panel stands in front of the visitor.
    if (falling && tilt.current < 0.06 && v.reveal === 1) {
      fallen()
      v.day = DAYS
      choose(50)
    }
  })

  const days =
    size.width < 420 ? [0, 10, 30] : size.width < 640 ? [0, 10, 20, 30] : [0, 5, 10, 15, 20, 25, 30]
  const floor = size.height - BELOW
  return (
    // biome-ignore lint/a11y/useSemanticElements: These are results with one control, not a form.
    <div className="panel" role="group" aria-label="Example loan">
      <div>
        <div className="top">
          <p className="cap">Example XLM price</p>
          <Pick label="Price drop" options={drops} value={drop} change={choose} />
        </div>
        <div className="plot" ref={plot}>
          {size.width > 0 && (
            <svg viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
              <defs>
                <linearGradient id="fall" x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="white" stopOpacity="0.36" />
                  <stop offset="1" stopColor="white" stopOpacity="0.03" />
                </linearGradient>
                <clipPath id="drawn">
                  <rect ref={drawn} y="-20" width="0" height="600" />
                </clipPath>
              </defs>
              {[0.1, 0.08, 0.06, 0.04].map((price) => (
                <g key={price} transform={`translate(0 ${y(price)})`}>
                  <line className="level" x2={size.width - SIDE} />
                  <text x={size.width} y="4" textAnchor="end">
                    {dollars(price, 2)}
                  </text>
                </g>
              ))}
              {days.map((day) => (
                <text
                  key={day}
                  x={x(day)}
                  y={size.height - 2}
                  textAnchor={day === 0 ? "start" : day === DAYS ? "end" : "middle"}
                >
                  {day === DAYS ? "Due day 30" : `Day ${day}`}
                </text>
              ))}
              <g clipPath="url(#drawn)">
                <path ref={area} fill="url(#fall)" />
                <path ref={line} className="line" />
              </g>
              <line className="due-line" x1={x(DAYS)} x2={x(DAYS)} y2={floor} />
              <g ref={head}>
                <line className="stem" ref={stem} />
                <circle className="halo" r="11" />
                <circle r="5" fill="white" />
              </g>
            </svg>
          )}
          <p className="tip" ref={tip} aria-hidden="true">
            <span />
            <b />
          </p>
          <input
            ref={range}
            type="range"
            max={DAYS}
            defaultValue={DAYS}
            aria-label="Day of the loan"
            onPointerDown={follow}
            onPointerMove={follow}
            onChange={(e) => {
              // The mouse already moved the point, more precisely than whole days.
              if (!e.currentTarget.matches(":active")) move(Number(e.currentTarget.value))
            }}
          />
        </div>
        <div className="pieces" ref={pieces} aria-hidden="true">
          {count(20).map((i) => (
            <i key={i} />
          ))}
        </div>
        <p className="ends" ref={facts}>
          <span>
            <b>1,000 XLM</b> still locked
          </span>
          <span>
            <b>0 XLM</b> sold
          </span>
        </p>
      </div>
      <div className="terms">
        <p className="cap">You borrow</p>
        <p className="big">
          <span className="reel" ref={sum}>
            80
          </span>
          <small>USDC</small>
        </p>
        <p className="chip">
          <Lock />
          1,000 XLM locked
        </p>
        <dl>
          <div>
            <dt>Your XLM is worth</dt>
            <dd ref={worth}>$100.00</dd>
          </div>
          <div>
            <dt>You repay</dt>
            <dd>82 USDC</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>Day 30</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
