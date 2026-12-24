"use client"

import { type CSSProperties, useState } from "react"
import { Token } from "../(desk)/icons"
import { Deadline, DueDate } from "./deadline"
import { Outcome } from "./outcome"
import PriceDrop, { priceCurve } from "./price"
import "./repayment.css"

const format = new Intl.NumberFormat("en-US")
const bars = Array.from({ length: 20 }, (_, i) => i + 1)

export default function LoanDemo() {
  const [drop, setDrop] = useState(30)
  const [role, setRole] = useState<"borrow" | "lend">("borrow")
  const [step, setStep] = useState(0)
  const lending = role === "lend"
  const paid = 20.5 * step
  const released = 250 * step

  return (
    <section
      className="ls-demo"
      aria-label="Example of a 30-day loan"
      onFocus={(event) => {
        // Tab can reach a control behind the sticky deadline while it's in view.
        const target = event.target
        if (target.matches(":is(a, button, input):focus-visible")) {
          target.closest("#demo, #how")?.scrollIntoView({ block: "nearest", behavior: "instant" })
        }
      }}
    >
      <PriceDrop drop={drop} setDrop={setDrop} />
      <Deadline curve={priceCurve(drop)} />
      <div className="ls-repay" id="how" tabIndex={-1}>
        <div className="ls-words" key={role}>
          <h2>
            {lending ? "Lend USDC." : "Pay back USDC."}
            <br />
            <em>{lending ? "Set your terms." : "Get XLM back."}</em>
          </h2>
          <p>
            {lending
              ? "Lend 80 USDC for 82 USDC at full repayment. After day 30, you can claim any XLM still locked. Its value may fall."
              : "You borrowed 80 USDC. Repay 82 USDC including interest to get all 1,000 XLM back."}
          </p>
        </div>
        <div className="ls-sheet">
          <div className="ls-sheet-head">
            <DueDate />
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
          </div>
          <label className="ls-label" htmlFor="ls-repaid">
            {lending ? "Simulated payment to you" : "Slide to simulate repayment"}
            <span>
              <Token asset="USDC" size={32} />
              <b>{paid}</b> USDC
            </span>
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
            onChange={(event) => setStep(event.currentTarget.valueAsNumber)}
            style={{ "--pct": `${step * 25}%` } as CSSProperties}
          />
          <div className="ls-limits" aria-hidden="true">
            <span>0</span>
            <span>82 USDC</span>
          </div>
          <div className="ls-bars" aria-hidden="true">
            {bars.map((n) => (
              <i key={n} data-returned={n <= step * 5} />
            ))}
          </div>
          <div className="ls-totals" aria-live="polite" aria-atomic="true">
            <div>
              <span>{lending ? "Back to borrower" : "Returned to you"}</span>
              <strong id="ls-free">{format.format(released)} XLM</strong>
            </div>
            <div>
              <span>Still locked</span>
              <strong id="ls-lock">{format.format(1000 - released)} XLM</strong>
            </div>
          </div>
          <div className="ls-balance" data-paid={step > 0}>
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {step ? (
                <path d="m4 10 4 4 8-8" />
              ) : (
                <path d="M6 9V7a4 4 0 018 0v2M5 9h10q2 0 2 2v5q0 2-2 2H5q-2 0-2-2v-5q0-2 2-2Z" />
              )}
            </svg>
            {step === 4 ? "Repaid in full" : `${82 - paid} USDC left to repay`}
          </div>
        </div>
        {step > 0 && (
          <div className="ls-returned" key={step} aria-hidden="true">
            <Token asset="XLM" size={28} />
            {format.format(released)} XLM returned
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 9V6a4 4 0 018 0M5 9h10q2 0 2 2v5q0 2-2 2H5q-2 0-2-2v-5q0-2 2-2ZM10 13v1" />
            </svg>
          </div>
        )}
      </div>
      <Outcome
        setDrop={setDrop}
        paid={paid}
        locked={1000 - released}
        step={step}
        drop={drop}
        onStep={setStep}
      />
    </section>
  )
}
