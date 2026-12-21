"use client"
import { useState } from "react"
import { Icon } from "../(desk)/icons"

const steps = {
  Borrower: [
    [
      "Choose your terms",
      "Take a funded offer or post a request. If you post, lock your XLM up front and choose how much USDC you need.",
      "Request",
      "80 USDC",
      "1,000 XLM pledged",
      "Listing open for 24 hours",
    ],
    [
      "Receive USDC",
      "When someone funds your request, the USDC goes to your wallet. Your 30 days start immediately, even if you’re offline.",
      "Funded",
      "+80 USDC",
      "Fixed interest · 2 USDC",
      "Due in 30 days · 82 USDC",
    ],
    [
      "Unlock as you repay",
      "Repay 41 of the 82 USDC due and half your XLM returns to your wallet. This works even after a price drop.",
      "Returned to you",
      "+500 XLM",
      "500 XLM still locked",
      "41 USDC left to repay",
    ],
    [
      "Finish by the deadline",
      "Pay the final 41 USDC before the deadline to get the rest of your XLM back. Otherwise the lender can claim what’s still locked.",
      "Full repayment",
      "1,000 XLM",
      "Total returned to your wallet",
      "Nothing left to claim",
    ],
  ],
  Lender: [
    [
      "Set your terms",
      "Fund a request or deposit USDC to post an offer. You choose the collateral required when you post. Its value can fall.",
      "Offer",
      "80 USDC",
      "1,000 XLM required",
      "Listing open for 24 hours",
    ],
    [
      "Fund a loan",
      "Once someone accepts your offer, the contract locks their XLM and sends them your USDC. The term starts even if you’re offline.",
      "Locked",
      "1,000 XLM",
      "30-day loan",
      "Due if paid in full · 82 USDC",
    ],
    [
      "Collect repayments",
      "Withdraw each payment as it arrives. When the borrower pays 41 USDC, they get 500 XLM back.",
      "Available to withdraw",
      "41 USDC",
      "500 XLM still locked",
      "41 USDC still due",
    ],
    [
      "Check what remains",
      "If nothing else is paid, you can claim the last 500 XLM at the deadline. At $0.07 per XLM, that’s worth 35 USDC.",
      "Value at maturity",
      "76 USDC",
      "41 USDC + 500 XLM",
      "Loss of 4 USDC before fees",
    ],
  ],
} as const

export function Steps() {
  const [side, choose] = useState<keyof typeof steps>("Borrower")
  const [step, select] = useState(0)
  const list = steps[side]
  const [, , label, value, first, second] = list[step] ?? list[0]
  return (
    <section id="how" className="band wrap">
      <span className="eyebrow">How it works</span>
      <div className="section-title inline">
        <h2>
          Two sides.
          <br />
          One agreement.
        </h2>
        <fieldset className="switch" aria-label="Loan perspective">
          {(["Borrower", "Lender"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={side === t}
              onClick={() => {
                choose(t)
                select(0)
              }}
            >
              {t}
            </button>
          ))}
        </fieldset>
      </div>
      <div className="tutorial">
        <div>
          {list.map(([name, copy], index) => (
            <div className="step" key={name}>
              <button
                type="button"
                aria-expanded={step === index}
                aria-controls={`explain-${index}`}
                onClick={() => select(index)}
              >
                <span>0{index + 1}</span> {name} <Icon name="arrow" />
              </button>
              <p id={`explain-${index}`} hidden={step !== index}>
                {copy}
              </p>
            </div>
          ))}
        </div>
        <div className="blueprint">
          <div className="ticket" aria-live="polite">
            <div className="inline">
              <span className="label">{side} · example</span>
              <Icon name="lock" />
            </div>
            <div key={label} className="arrive">
              <p>{label}</p>
              <strong>{value}</strong>
              <div className="stub">
                {first}
                <p>{second}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
