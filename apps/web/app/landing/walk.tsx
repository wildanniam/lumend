"use client"
import { useEffect, useRef, useState } from "react"
import { Pick, Slide } from "../controls"
import { count, still, vars } from "../motion"
import { chase, smooth, span, useFrame, useSeen } from "./motion"
import { Lock, Title } from "./parts"

type Ending = "paid" | "late"
const endings = [
  ["paid", "Paid back"],
  ["late", "Not paid"],
] as const
const last: Record<Ending, string> = {
  paid: "You pay the rest and all your XLM is back.",
  late: "You don’t pay the rest. The lender can claim what’s left.",
}
const steps = [
  ["Lock", "You lock XLM in a smart contract on Stellar."],
  ["Borrow", "A lender accepts. USDC reaches your wallet."],
  ["Repay", "Pay half early and half your XLM comes back."],
] as const
const [YOU, CONTRACT, LENDER] = [0, 1, 2]
const lanes = ["You", "Contract", "Lender"]
// Where each step begins on the way through the section.
const starts = [0.012, 0.25, 0.5, 0.76, 1] as const
const from = (step: number) => starts[step] ?? 1
// Where a click on a step goes: a bit further, so that it is clearly under way.
const stops = [0.05, 0.32, 0.57, 0.86] as const
/** Pieces leave one after the other. Payments move at most half of them. */
const delay = (step: number, i: number) => (step > 1 ? i % 10 : i) * 20

/** Who holds each of the twenty pieces of 50 XLM. Step -1 comes before the loan. */
function held(step: number, ending: Ending) {
  return count(20).map((i) => {
    if (step < 0) return YOU
    if (step < 2 || (step === 2 && i >= 10)) return CONTRACT
    return step === 3 && i >= 10 && ending === "late" ? LENDER : YOU
  })
}

/** Scroll through one loan. The XLM and the USDC move between the borrower, contract and lender. */
export function Walk() {
  const section = useRef<HTMLElement>(null)
  const flow = useSeen<HTMLDivElement>()
  const list = useRef<HTMLDivElement>(null)
  const lean = useRef(1)
  const [step, setStep] = useState(-1)
  const [ending, setEnding] = useState<Ending>("paid")
  // The holders whose pieces have landed. The amounts follow these, not the plan.
  const [landed, setLanded] = useState(() => held(-1, "paid"))
  const current = Math.max(0, step)

  useEffect(() => {
    const plan = held(step, ending)
    if (still()) return setLanded(plan)
    const timers = plan.map((holder, i) =>
      setTimeout(
        () => setLanded((now) => now.map((was, n) => (n === i ? holder : was))),
        delay(step, i) + 430,
      ),
    )
    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
  }, [step, ending])
  useEffect(() => {
    const node = flow.current
    if (!node) return
    const watch = new ResizeObserver(() =>
      section.current?.style.setProperty("--flow", `${node.offsetHeight}px`),
    )
    watch.observe(node)
    return () => watch.disconnect()
  }, [flow])

  /** The distance that the card stays in place, and where that begins. */
  function measure() {
    const card = flow.current
    const box = section.current?.getBoundingClientRect()
    if (!card || !box) return
    const top = Number.parseFloat(getComputedStyle(card).top)
    return { box, top, room: box.height - card.offsetHeight }
  }

  useFrame((_, dt) => {
    const place = measure()
    if (!place || !flow.current) return
    const { box, top, room } = place
    const at = (top - box.top) / room
    const now = starts.findLastIndex((start) => start < 1 && at >= start)
    setStep(now)
    const done = now < 0 ? 0 : span(at, from(now), from(now + 1))
    list.current?.style.setProperty("--done", done.toFixed(3))
    if (still()) return
    const gone = innerHeight - box.top
    lean.current = chase(
      lean.current,
      1 - smooth(span(gone, innerHeight * 0.05, innerHeight - top)),
      12,
      dt,
    )
    flow.current.style.setProperty("--lean", lean.current.toFixed(4))
  })

  function show(to: number) {
    const place = measure()
    if (!place) return
    const { box, top, room } = place
    window.scrollTo({
      top: scrollY + box.top - top + room * (stops[to] ?? 0),
      behavior: still() ? "auto" : "smooth",
    })
  }

  const amount = (holder: number) =>
    (landed.filter((now) => now === holder).length * 50).toLocaleString("en-US")
  return (
    <section className="walk" id="how" ref={section} tabIndex={-1} aria-label="How a loan works">
      <div className="flow" ref={flow}>
        <Title lines={["Follow 1,000 XLM", "from lock to Day 30."]} />
        <div className="ending" data-show={step === 3}>
          <Pick
            label="How the loan ends"
            options={endings}
            value={ending}
            change={setEnding}
            disabled={step !== 3}
          />
        </div>
        <div className="both">
          <div className="steps" ref={list}>
            <Slide className="mark" rest="[aria-current]" />
            <ol>
              {[...steps, ["Day 30", last[ending]] as const].map(([name, text], i) => (
                <li key={name} aria-current={i === current ? "step" : undefined}>
                  <button
                    type="button"
                    aria-label={`Step ${i + 1}, ${name}`}
                    onClick={() => show(i)}
                  >
                    {i + 1}
                  </button>
                  <div>
                    <h3>{name}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="lanes" aria-hidden="true">
            {lanes.map((name, holder) => (
              <div className="lane" key={name}>
                <p data-shut={landed.includes(CONTRACT)}>
                  <span>
                    {name}
                    {holder === CONTRACT && <Lock />}
                  </span>
                  <b>{amount(holder)} XLM</b>
                </p>
                <div className="slots">
                  {count(20).map((i) => (
                    <i key={i} />
                  ))}
                </div>
              </div>
            ))}
            <div className="slots moving">
              {held(step, ending).map((holder, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: A piece is its place in the row.
                <i key={i} style={vars({ "--lane": holder, "--wait": `${delay(step, i)}ms` })} />
              ))}
            </div>
            <div className="coins">
              <span style={vars({ "--lane": step > 0 ? YOU : LENDER })}>80 USDC</span>
              <span data-paid={step > 1} style={vars({ "--lane": step > 1 ? LENDER : YOU })}>
                {step === 3 && ending === "paid" ? "82 USDC" : "41 USDC"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
