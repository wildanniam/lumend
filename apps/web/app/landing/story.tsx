"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { Icon, Mark } from "../(desk)/icons"
import { Dial, Stack } from "./sculpture"

const timeline = [
  { label: "Overview", at: 0 },
  { label: "Day 1", at: 0.18 },
  { label: "Day 28", at: 0.54 },
  { label: "Repay", at: 0.75 },
  { label: "Day 30", at: 1 },
]
const quotes = [
  100, 99, 100, 98, 96, 97, 95, 91, 90, 92, 90, 88, 90, 91, 87, 84, 82, 80, 81, 83, 81, 80, 77, 78,
  74, 72, 71, 70,
]
const points = quotes.map((price, index) => `${index * 10},${5 + (100 - price) * 1.8}`)

function Price({ day }: { day: number }) {
  const price = quotes[day - 1] ?? 70
  return (
    <div className="deck price">
      <div>
        <span className="label">XLM price</span>
        <strong>
          ${(price / 1000).toFixed(price % 10 ? 3 : 2)}{" "}
          <small className="loss">{price - 100}%</small>
        </strong>
        <p>From $0.10 on day 1</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 270 65" preserveAspectRatio="none">
        <path d="M0 5H270 M0 32H270 M0 59H270" stroke="#bccfea" strokeDasharray="3 4" />
        <polyline
          points={points.slice(0, day).join(" ")}
          stroke="#e7542c"
          fill="none"
          strokeWidth="2.6"
          vectorEffect="non-scaling-stroke"
        />
        <circle
          cx={(day - 1) * 10}
          cy={5 + (100 - price) * 1.8}
          r="4"
          fill="#e7542c"
          stroke="#fff"
        />
      </svg>
      <div>
        <span className="label">Due on day 30</span>
        <strong>
          82 <small>USDC</small>
        </strong>
        <p>80 principal + 2 interest</p>
      </div>
    </div>
  )
}

function LoanExample({ percent, set }: { percent: number; set: (pct: number) => void }) {
  return (
    <div className="deck example">
      <div>
        <div className="inline">
          <h3>Repayment</h3>
          <span className="label">30-day example</span>
        </div>
        <fieldset className="options" aria-label="Example repayment">
          {[0, 25, 50, 75, 100].map((value) => (
            <button
              type="button"
              aria-pressed={value === percent}
              onClick={() => set(value)}
              key={value}
            >
              {value}%
            </button>
          ))}
        </fieldset>
      </div>
      <div aria-live="polite" className="exchange">
        <div className="inline">
          <div>
            <span className="label">You repay</span>
            <strong>
              {money(82 * percent)} <small>USDC</small>
            </strong>
          </div>
          <Icon name="arrow" size={26} />
          <div className="blue">
            <span className="label">You unlock</span>
            <strong>
              {count(percent * 10)} <small>XLM</small>
            </strong>
          </div>
        </div>
        <p>80 USDC loan · 2 USDC interest · 1,000 XLM pledged</p>
      </div>
    </div>
  )
}

function count(n: number) {
  return n.toLocaleString("en-US")
}
function money(cents: number) {
  return (cents / 100).toFixed(cents % 100 ? 2 : 0)
}

function Maturity({ percent }: { percent: number }) {
  const repaid = 82 * percent
  const left = 1000 - percent * 10
  const value = left * 7
  const delta = repaid + value - 8000
  return (
    <div className="deck outcome">
      <div>
        <span className="label">Repaid</span>
        <strong>
          {money(repaid)} <small>USDC</small>
        </strong>
        <p>Available to lender</p>
      </div>
      <div>
        <span className="label">Claimable</span>
        <strong>
          {count(left)} <small>XLM</small>
        </strong>
        <p>Worth {money(value)} USDC at $0.07</p>
      </div>
      <div>
        <span className="label">Total lender value</span>
        <strong className={delta < 0 ? "loss" : "gain"}>
          {money(value + repaid)} <small>USDC</small>
        </strong>
        <p>
          {money(Math.abs(delta))} USDC {delta < 0 ? "loss" : "gain"} on 80 before fees
        </p>
      </div>
    </div>
  )
}

// Native document scrolling controls a single sticky scene. Short screens
// can scroll beyond its minimum height to reach every control.
function useTimeline() {
  const track = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const [day, setDay] = useState(0)
  useEffect(() => {
    const region = track.current
    const scene = frame.current
    if (!region || !scene) return
    let ticking = 0
    let span = 1
    let overflow = 0
    const paint = () => {
      ticking = 0
      const p = Math.min(1, Math.max(0, (-region.getBoundingClientRect().top - overflow) / span))
      const mix = Math.min(1, Math.max(0, (p - 0.02) / 0.13))
      scene.style.setProperty("--blend", String(mix))
      scene.style.setProperty("--line", `${p * 100}%`)
      setDay(
        p < 0.09
          ? 0
          : p < 0.65
            ? 1 + Math.round(27 * Math.min(1, Math.max(0, (p - 0.19) / 0.29)))
            : p < 0.88
              ? 29
              : 30,
      )
    }
    const measure = () => {
      overflow = Math.max(scene.offsetHeight - window.innerHeight, 0)
      scene.style.top = `${-overflow}px`
      span = Math.max(1, region.offsetHeight - scene.offsetHeight)
      paint()
    }
    const queue = () => {
      if (!ticking) ticking = requestAnimationFrame(paint)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(scene)
    measure()
    window.addEventListener("scroll", queue, { passive: true })
    window.addEventListener("resize", measure)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(ticking)
      window.removeEventListener("scroll", queue)
      window.removeEventListener("resize", measure)
    }
  }, [])
  function jump(at: number) {
    if (!track.current || !frame.current) return
    const span = track.current.offsetHeight - frame.current.offsetHeight
    const extra = at ? Math.max(frame.current.offsetHeight - window.innerHeight, 0) : 0
    window.scrollTo({
      top: track.current.getBoundingClientRect().top + window.scrollY + extra + span * at,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    })
  }
  return { track, frame, day, jump }
}

// The repayment controls are a second view of day 28, before maturity.
function explain(day: number, percent: number) {
  if (day === 1)
    return [
      "You borrow 80 USDC.",
      "You lock 1,000 XLM. You have 30 days to repay 82 USDC, including 2 USDC in fixed interest.",
    ]
  if (day < 28)
    return [
      "The price moves. Your deadline stays.",
      "A price drop cannot trigger a sale. The full 1,000 XLM stays in the contract until you repay or reach the deadline.",
    ]
  if (day === 28)
    return [
      "XLM falls 30%. No liquidation.",
      "All 1,000 XLM is still locked. You have two days left to repay, even after the price drop.",
    ]
  const locked = count(1000 - percent * 10)
  if (day === 29) {
    if (percent === 0)
      return [
        "Nothing repaid yet.",
        "Choose a percentage below to see how much XLM you could unlock.",
      ]
    if (percent === 100)
      return [
        "Fully repaid. All XLM returned.",
        "The lender can withdraw 82 USDC. All 1,000 XLM is back in your wallet.",
      ]
    const paid = money(82 * percent)
    return [
      percent === 50 ? "Repay half. Unlock half." : `Release ${count(percent * 10)} XLM.`,
      `Pay ${paid} of 82 USDC. The lender can withdraw ${paid} USDC and ${locked} XLM stays locked.`,
    ]
  }
  if (percent === 100)
    return [
      "Nothing left to claim.",
      "All 1,000 XLM is back in your wallet. The lender can withdraw the principal plus 2 USDC in interest.",
    ]
  return [
    "The deadline arrives.",
    `If the price stays at $0.07 and you make no further payments, the lender can claim the remaining ${locked} XLM.`,
  ]
}

export default function Story() {
  const { track, frame, day, jump } = useTimeline()
  const [percent, set] = useState(50)
  const intro = day === 0
  const paying = day === 29
  const settled = day === 30
  const graph = !intro && !paying && !settled
  const phase = intro ? 0 : day < 28 ? 1 : day - 26
  const locked = 1000 - percent * 10
  const released = count(percent * 10)
  const displayedDay = paying ? 28 : day
  const [title, detail] = explain(day, percent)

  return (
    <div id="intro" ref={track} className="track">
      <section
        className={intro ? "scene sky" : "scene sky light"}
        ref={frame}
        aria-label="A 30-day loan on Stellar"
      >
        <div className="ice" />
        <div className="wrap">
          <header className="inline">
            <a className="brand" href="#intro">
              <Mark />
              Lumend
            </a>
            <nav aria-label="Learn about Lumend">
              <a href="#how">How it works</a>
              <a href="#receipt">Sample receipt</a>
              <a href="#faq">FAQ</a>
            </nav>
            <Link className="outline-link" href="/app" prefetch={false}>
              Launch App <Icon name="lend" size={17} />
            </Link>
          </header>
          <div className="feature">
            <div className="words">
              {intro ? (
                <div className="arrive">
                  <span className="eyebrow">Stellar Testnet</span>
                  <h1>
                    Liquidation-free <br />
                    lending on Stellar
                  </h1>
                  <p>
                    Borrow USDC against XLM. Even if the price falls, you have the full term to
                    repay.
                  </p>
                  <div className="actions">
                    <Link className="launch" href="/app" prefetch={false}>
                      Launch App <Icon name="arrow" />
                    </Link>
                    <button type="button" onClick={() => jump(0.54)}>
                      See day 28 <Icon name="down" size={17} />
                    </button>
                  </div>
                </div>
              ) : (
                <div key={phase} className="arrive">
                  <span className="eyebrow">30-day example · Stellar Testnet</span>
                  <h2>
                    Day {displayedDay}
                    <small>/ 30</small>
                  </h2>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </div>
              )}
            </div>
            <div className="visual">
              <Dial day={displayedDay} />
              <Stack percent={graph ? 0 : percent} />
              {!intro && (
                <span className="tag">
                  {graph
                    ? "1,000 XLM locked"
                    : paying
                      ? `${released} XLM released`
                      : `${count(locked)} XLM claimable`}
                </span>
              )}
            </div>
          </div>
          {graph ? (
            <Price day={day} />
          ) : settled ? (
            <Maturity percent={percent} />
          ) : (
            <LoanExample percent={percent} set={set} />
          )}
          <nav className="timeline" aria-label="Loan timeline">
            <span>Scroll to explore</span>
            <div className="line" />
            {timeline.map(({ label, at }, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={phase === index}
                onClick={() => jump(at)}
              >
                {label}
              </button>
            ))}
            <a href="#how" aria-label="Continue to How it works">
              <Icon name="down" size={18} />
            </a>
          </nav>
        </div>
      </section>
    </div>
  )
}
