"use client"
import { useLayoutEffect, useRef } from "react"
import { Pick } from "../controls"
import { count, ease, still, vars } from "../motion"
import { Card, Count, Head } from "./parts"
import { Plate } from "./plate"
import { type Side, useSide } from "./stage"

const offers = [
  { usdc: "25", xlm: "330", due: "25.20", days: 7 },
  { usdc: "150", xlm: "1,900", due: "152", days: 14 },
  { usdc: "80", xlm: "1,000", due: "82", days: 30 },
]
const words: Record<Side, { text: string; amount: string; xlm: string; due: string }> = {
  borrow: {
    text: "Get USDC without selling your XLM. Miss the date and the lender can claim what’s still locked.",
    amount: "You get",
    xlm: "You lock",
    due: "You repay",
  },
  lend: {
    text: "Earn fixed interest. If a borrower doesn’t repay, the XLM you claim could be worth less than the loan.",
    amount: "You lend",
    xlm: "Locked for you",
    due: "You receive",
  },
}
const sides = [
  ["borrow", "Borrow"],
  ["lend", "Lend"],
] as const

/** Words that change with the side. The old ones leave upward, the new ones come from below. */
function Swap({ text, delay }: { text: string; delay: number }) {
  const node = useRef<HTMLSpanElement>(null)
  const before = useRef(text)
  useLayoutEffect(() => {
    const box = node.current
    const old = before.current
    before.current = text
    if (!box || old === text || still()) return
    const gone = document.createElement("b")
    gone.className = "gone"
    gone.textContent = old
    box.append(gone)
    const enter = box.firstElementChild?.animate(
      [{ transform: "translateY(105%)" }, { transform: "none" }],
      { duration: 640, delay: delay + 130, easing: ease, fill: "backwards" },
    )
    const leave = gone.animate([{ transform: "none" }, { transform: "translateY(-105%)" }], {
      duration: 210,
      delay,
      easing: "cubic-bezier(0.5, 0, 0.9, 0.4)",
      fill: "both",
    })
    leave.onfinish = () => gone.remove()
    return () => {
      enter?.cancel()
      gone.remove()
    }
  }, [text, delay])
  return (
    <span className="swap" ref={node}>
      <b>{text}</b>
    </span>
  )
}

/** Three example offers, read by a borrower or by a lender. */
export function Market() {
  const { side, setSide } = useSide()
  const now = words[side]
  return (
    <section className="section" id="market" tabIndex={-1}>
      <Head name="Example offers" lines={["Take a loan,", "or fund one."]}>
        <div className="side">
          <Pick label="Your side" options={sides} value={side} change={setSide} />
          <p aria-live="polite">
            <span key={side}>{now.text}</span>
          </p>
        </div>
      </Head>
      <div className="offers">
        {offers.map((offer, i) => {
          const delay = 60 + i * 70
          return (
            <Card key={offer.days} className="offer" order={i}>
              <div className="face" data-pale={side === "lend"} style={vars({ "--i": i })}>
                <Plate
                  center={(width, height) => [width / 2, height / 2]}
                  band={() => [118, 190, 330, 520]}
                  scale={0.74}
                  time={9 + i * 13}
                  lit={side === "lend"}
                  delay={i * 70}
                />
                <Dial days={offer.days} />
              </div>
              <p className="cap">
                <Swap text={now.amount} delay={delay} />
              </p>
              <p className="big">
                <Count text={offer.usdc} />
                <small>USDC</small>
              </p>
              <dl>
                <div>
                  <dt>
                    <Swap text={now.xlm} delay={delay + 40} />
                  </dt>
                  <dd>{offer.xlm} XLM</dd>
                </div>
                <div>
                  <dt>
                    <Swap text={now.due} delay={delay + 80} />
                  </dt>
                  <dd>{offer.due} USDC</dd>
                </div>
              </dl>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

/** Thirty marks around the number of days. The days of this loan are bright. */
function Dial({ days }: { days: number }) {
  return (
    <svg
      className="dial"
      viewBox="-90 -90 180 180"
      style={vars({ "--days": days })}
      role="img"
      aria-label={`${days} days`}
    >
      <g className="marks">
        {count(30).map((i) => (
          <line
            key={i}
            y1="-67"
            y2="-77"
            transform={`rotate(${i * 12})`}
            data-on={i < days}
            style={vars({ "--i": i })}
          />
        ))}
      </g>
      <g className="number">
        <text y="13">{days}</text>
        <text y="34">days</text>
      </g>
    </svg>
  )
}
