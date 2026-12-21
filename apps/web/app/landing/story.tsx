"use client"

import Link from "next/link"
import { type CSSProperties, useState } from "react"
import { Icon, Token } from "../(desk)/icons"
import { Sculpture } from "./sculpture"

const prices = [
  100, 99, 100, 98, 96, 97, 95, 91, 90, 92, 90, 88, 90, 91, 87, 84, 82, 80, 81, 83, 81, 80, 77, 78,
  74, 72, 71, 70, 71, 70,
]
const line = prices.map((price, i) => `${i * 10},${7 + (100 - price) * 2}`).join(" ")

function Timeline({ released }: { released: number }) {
  const [day, setDay] = useState(28)
  const price = prices[day - 1] ?? 70
  const locked = 1000 - released
  const progress = (day - 1) / 29
  const unpaid = 82 - (released * 82) / 1000
  let moment = "Paid in full."
  let description = "You keep all 1,000 XLM. The lender receives 82 USDC."
  if (day === 1) {
    moment = "Borrow 80 USDC."
    description = "Lock 1,000 XLM. Repay 82 USDC including interest within 30 days."
  } else if (day === 28 && locked) {
    moment = "XLM drops 30%."
    description = `A price drop can’t liquidate your XLM. You have until day 30 to repay ${unpaid} USDC.`
  } else if (day === 30 && locked) {
    moment = "The lender can claim."
    description = `With ${unpaid} USDC unpaid, the lender can claim ${locked.toLocaleString("en-US")} XLM.`
  }
  return (
    <section className="loan-story" id="how">
      <div className="landing-width scene">
        <div>
          <fieldset className="day-tabs" aria-label="Example loan timeline">
            {[1, 28, 30].map((d) => (
              <button type="button" key={d} aria-pressed={day === d} onClick={() => setDay(d)}>
                Day {d}
              </button>
            ))}
          </fieldset>
          <div className="scene-text" aria-live="polite">
            <div key={day}>
              <h2>{moment}</h2>
              <p>{description}</p>
            </div>
          </div>
        </div>
        <div className="chart">
          <div className="chart-head">
            <Token asset="XLM" size={34} />
            <span>XLM price</span>
            <small>Illustration</small>
          </div>
          <div className="quote">
            ${(price / 1000).toFixed(2)} {day !== 1 && <span>−30%</span>}
          </div>
          <svg viewBox="-5 0 300 78" fill="none" aria-hidden="true">
            <path d="M0 7H290M0 37H290M0 67H290" stroke="#ffffff35" strokeDasharray="2 3" />
            <polyline points={line} stroke="#ffffff40" />
            <polyline
              points={line}
              stroke="#b6deff"
              strokeWidth="2"
              strokeLinejoin="round"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - progress}
            />
            <g
              style={{
                transform: `translate(${(day - 1) * 10}px,${7 + (100 - price) * 2}px)`,
              }}
            >
              <circle r="5" fill="#bddeff66" />
              <circle r="2.5" fill="#fff" />
            </g>
          </svg>
          <div className="chart-scale">
            <span>Day 1</span>
            <span>Deadline · Day 30</span>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function Story() {
  const [quarters, setQuarters] = useState(2)
  const repaid = quarters * 20.5
  const released = quarters * 250
  return (
    <>
      <section className="landing-width hero">
        <div className="intro">
          <h1>
            Liquidation-free <br />
            lending on <span>Stellar</span>
          </h1>
          <p>
            Borrow USDC against your XLM.
            <br />
            Get XLM back with every repayment.
          </p>
          <div className="hero-links">
            <Link href="/app" className="launch" prefetch={false}>
              Launch App <Icon name="arrow" size={21} />
            </Link>
            <Link href="#how" prefetch={false}>
              How it works <Icon name="down" size={17} />
            </Link>
          </div>
        </div>
        <div
          className="object"
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse") return
            const box = e.currentTarget.getBoundingClientRect()
            e.currentTarget.style.setProperty(
              "--tilt",
              `${((e.clientX - box.left) / box.width - 0.5) * 12}deg`,
            )
          }}
          onPointerLeave={(e) => e.currentTarget.style.removeProperty("--tilt")}
        >
          <div aria-hidden="true" className="orbits">
            <i />
            <i />
            <i />
          </div>
          <Sculpture released={quarters} />
          <div className="tag unlocked">
            <span>
              <Icon name="unlock" size={18} />
            </span>
            <div>
              Unlocked<strong>{released.toLocaleString("en-US")} XLM</strong>
            </div>
          </div>
          <div className="tag locked">
            <span>
              <Icon name="lock" size={18} />
            </span>
            <div>
              Locked<strong>{(1000 - released).toLocaleString("en-US")} XLM</strong>
            </div>
          </div>
        </div>
        <div className="demo-strip">
          <div className="loan-sample">
            <Token asset="USDC" size={40} />
            <div>
              <span>30-day example</span>
              <strong>80 USDC + 2 interest</strong>
            </div>
          </div>
          <div className="repay-range">
            <label htmlFor="repay">
              Repay <strong>{repaid} USDC</strong>
            </label>
            <input
              id="repay"
              type="range"
              min="0"
              max="4"
              step="1"
              value={quarters}
              style={{ "--paid": `${quarters * 25}%` } as CSSProperties}
              aria-valuetext={`${repaid} USDC. Unlocks ${released} XLM.`}
              onChange={(e) => setQuarters(Number(e.target.value))}
            />
          </div>
          <div className="released" aria-live="polite">
            <span>You unlock</span>
            <strong>{released.toLocaleString("en-US")} XLM</strong>
          </div>
        </div>
      </section>
      <Timeline released={released} />
    </>
  )
}
