"use client"

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { Outcome } from "./outcome"
import PriceDrop from "./price"
import "./repayment.css"

const coins = [0, 1, 2, 3, 4, 5, 6, 7]
const format = new Intl.NumberFormat("en-US")

function position(id: number, returned: number) {
  const right = id < returned
  const level = right ? id : coins.length - 1 - id
  return `translate(${right ? 375 : 125}px, ${267 - 20.5 * level}px)`
}

function Mint({ from, returned }: { from: number; returned: number }) {
  const stack = useRef<SVGGElement>(null)
  // SVG paints back to front. Draw the destination last so moving coins always stay on top.
  const locked = coins.slice(returned).reverse()
  const free = coins.slice(0, returned)
  const order = from <= returned ? [...locked, ...free] : [...free, ...locked]

  useLayoutEffect(() => {
    if (!stack.current || from === returned) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const right = from < returned
    const first = Math.min(from, returned)
    const end = Math.max(from, returned)
    for (const coin of stack.current.querySelectorAll("use")) {
      const id = Number(coin.dataset.coin)
      if (!reduce && (id < first || id >= end)) continue
      const running = coin.getAnimations()
      // If the slider reverses mid-flight, pick up at the visible point on the arc.
      const start = running.length ? getComputedStyle(coin).transform : position(id, from)
      for (const animation of running) animation.cancel()
      if (reduce) continue
      const distance = running.length
        ? Math.abs((right ? 375 : 125) - new DOMMatrix(start).m41) / 250
        : 1
      if (distance < 0.01) continue
      const index = right ? id - from : from - 1 - id
      const arc = `translate(250px, ${55 + 4 * index}px) rotate(${right ? 10 : -10}deg)`
      const frames: Keyframe[] = [{ transform: start }]
      if (distance > 0.55) frames.push({ transform: arc, offset: 0.48 })
      frames.push({ transform: position(id, returned) })
      coin.animate(frames, {
        fill: "backwards",
        duration: 610 * Math.sqrt(distance),
        easing: "cubic-bezier(.37,.07,.2,1)",
        delay: running.length ? 0 : index * 51,
      })
    }
  }, [from, returned])

  return (
    <svg className="ls-mint" viewBox="0 0 500 330" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ls-rim" x2="1" y2=".025">
          <stop stopColor="#5c85e8" />
          <stop offset=".065" stopColor="#b4dfff" />
          <stop offset=".165" stopColor="#fff" />
          <stop offset=".23" stopColor="#daebff" />
          <stop offset=".36" stopColor="#8ab9ff" />
          <stop offset=".48" stopColor="#5485e6" />
          <stop offset=".68" stopColor="#274eb1" />
          <stop offset=".84" stopColor="#74aeff" />
          <stop offset=".9" stopColor="#effcff" />
          <stop offset="1" stopColor="#3872d8" />
        </linearGradient>
        <linearGradient id="ls-face" x2=".78" y2="1">
          <stop stopColor="#94c3ff" />
          <stop offset=".5" stopColor="#fff" />
          <stop offset=".73" stopColor="#e5f4ff" />
          <stop offset="1" stopColor="#8ebcff" />
        </linearGradient>
        <linearGradient id="ls-steel" x2=".58" y2="1">
          <stop stopColor="#234ec4" />
          <stop offset=".47" stopColor="#8ecaff" />
          <stop offset=".5" stopColor="#dbf8ff" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient id="ls-inner" x1="0" x2=".82" y1=".3" y2=".8">
          <stop stopColor="#4485eb" />
          <stop offset=".68" stopColor="#a5cbff" />
          <stop offset="1" stopColor="#4582ff" />
        </linearGradient>
        <radialGradient id="ls-plinth">
          <stop stopColor="#0624a6" />
          <stop offset=".63" stopColor="#103cce" />
          <stop offset="1" stopColor="#4b8bfd" />
        </radialGradient>
        <radialGradient id="ls-flare">
          <stop stopColor="#b8faff" stopOpacity=".91" />
          <stop offset="1" stopColor="#4ed7ff" stopOpacity="0" />
        </radialGradient>
        <pattern id="ls-groove" width="3.3" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 .1V8.2" stroke="#192d83" strokeOpacity=".58" strokeWidth="1.4" />
          <path d="M1.8 0v8" stroke="white" strokeWidth=".9" strokeOpacity=".44" />
        </pattern>
        <g id="ls-pad">
          <ellipse rx="130" ry="61" fill="url(#ls-flare)" opacity=".38" />
          <ellipse rx="111" ry="47" stroke="#91d6ff" strokeWidth="1" opacity=".33" />
          <ellipse
            rx="101"
            ry="43"
            stroke="#e7fdff"
            strokeWidth="1.2"
            strokeDasharray="1 4"
            opacity=".74"
          />
          <ellipse rx="95" ry="39" fill="url(#ls-plinth)" stroke="#90ddff" strokeWidth="1.3" />
          <ellipse rx="88" ry="37" stroke="#fff" strokeOpacity=".54" />
          <path d="M-95 0a95 39 0 0 0 95 39" stroke="white" strokeWidth="2" />
        </g>
        <g id="ls-piece">
          <ellipse cy="5" rx="78" ry="34" fill="#031981" opacity=".29" />
          <path
            d="M-79 -19a79 32 0 1 1 158 0V-1a79 32 0 0 1-158 0Z"
            fill="url(#ls-rim)"
            stroke="#b1e0ff"
            strokeWidth="1.2"
          />
          <path d="M-79 -20a79 32 0 0 0 158 0v17a79 32 0 0 1-158 0Z" fill="url(#ls-groove)" />
          <path d="M-78.8 -5a78.8 31.8 0 0 0 157.6 0" stroke="#c7eeff" strokeWidth="1.5" />
          <ellipse cy="-21" rx="79" ry="33" fill="url(#ls-face)" stroke="#fff" strokeWidth="1.6" />
          <ellipse
            cy="-21"
            rx="73"
            ry="30"
            stroke="url(#ls-inner)"
            strokeWidth="2.1"
            strokeDasharray="1.2 1.6"
          />
          <ellipse cy="-21" rx="66" ry="27.3" stroke="#fff" strokeWidth="2.2" />
          <ellipse
            cy="-21.3"
            rx="65.7"
            ry="27"
            stroke="url(#ls-steel)"
            fill="url(#ls-face)"
            strokeWidth="2.2"
          />
          <g transform="translate(0 -21) scale(3.54 1.48) translate(-16 -16)">
            <path
              d="M7.4 18a8.8 8.8 0 0 1 14.3-8.6M24.6 14A8.8 8.8 0 0 1 10.3 22.6M4 19.7 27 8M5 24 28 12.3"
              stroke="#2350d9"
              strokeWidth="2.1"
            />
          </g>
        </g>
      </defs>
      <path
        d="M125 271C108 40 390 40 375 271"
        stroke="#bcddff"
        opacity=".48"
        strokeDasharray="3 6"
        strokeWidth="1.3"
      />
      <path
        d="M230 98H270M260 89l10 9-10 9"
        stroke="#e3f8ff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <use href="#ls-pad" x="125" y="269" />
      <use href="#ls-pad" x="375" y="269" />
      <g id="ls-discs" ref={stack}>
        {order.map((id) => (
          <use
            key={id}
            data-coin={id}
            href="#ls-piece"
            style={{ transform: position(id, returned) }}
          />
        ))}
      </g>
    </svg>
  )
}

export default function LoanDemo({ children }: { children: ReactNode }) {
  const [drop, setDrop] = useState(30)
  const [role, setRole] = useState<"borrow" | "lend">("borrow")
  const [{ previous, step }, setPayment] = useState({ previous: 2, step: 2 })
  const lending = role === "lend"
  const paid = 20.5 * step
  const released = 250 * step
  const changePayment = (next: number) =>
    setPayment((current) =>
      current.step === next ? current : { previous: current.step, step: next },
    )

  return (
    <section className="ls-demo" aria-label="Example of a 30-day loan">
      <PriceDrop drop={drop} setDrop={setDrop}>
        {children}
      </PriceDrop>
      <div className="ls-repay" id="how" tabIndex={-1}>
        <div className="ls-text">
          <fieldset className="ls-side" aria-label="Loan perspective">
            <button
              type="button"
              data-role="borrow"
              aria-pressed={!lending}
              onClick={() => setRole("borrow")}
            >
              Borrow
            </button>
            <button
              type="button"
              data-role="lend"
              aria-pressed={lending}
              onClick={() => setRole("lend")}
            >
              Lend
            </button>
          </fieldset>
          <div className="ls-words" key={role}>
            <h2>
              {lending ? "Lend USDC." : "Unlock XLM"}
              <br />
              {lending ? "Set your terms." : "as you repay."}
            </h2>
            <p>
              {lending
                ? "Lend 80\u00a0USDC for 82\u00a0USDC at full repayment. Claim any remaining XLM after 30\u00a0days. Its value may fall."
                : "Lock 1,000\u00a0XLM to borrow 80\u00a0USDC. Repay 82\u00a0USDC including interest within 30\u00a0days."}
            </p>
          </div>
          <label className="ls-label" htmlFor="ls-repaid">
            <span>{lending ? "Repaid to you" : "Repaid"}</span>
            <b>
              {paid} <span>/ 82 USDC</span>
            </b>
          </label>
          <input
            id="ls-repaid"
            type="range"
            aria-label="Example repayment"
            aria-valuetext={`${paid} of 82 USDC repaid, ${format.format(released)} XLM returned`}
            min={0}
            max={4}
            step={1}
            value={step}
            onChange={(event) => changePayment(event.currentTarget.valueAsNumber)}
            style={{ "--pct": `${step * 25}%` } as CSSProperties}
          />
        </div>
        <div className="ls-stacks">
          <Mint from={previous * 2} returned={step * 2} />
          <div className="ls-totals" aria-live="polite" aria-atomic="true">
            <div>
              <span>Still locked</span>
              <strong key={released} id="ls-lock">
                {format.format(1000 - released)} XLM
              </strong>
            </div>
            <div>
              <span>{lending ? "Back to borrower" : "Returned to you"}</span>
              <strong key={released} id="ls-free">
                {format.format(released)} XLM
              </strong>
            </div>
          </div>
        </div>
      </div>
      <Outcome
        setDrop={setDrop}
        paid={paid}
        locked={1000 - released}
        step={step}
        drop={drop}
        onStep={changePayment}
      />
    </section>
  )
}
