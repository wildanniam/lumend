"use client"

import { useRef, useState } from "react"
import { Icon, Mark } from "../(desk)/icons"
import "./receipts.css"

// Historical outcomes from docs/testnet-rehearsal.md. Link the actual repayment
// and claim, not the lender's subsequent USDC withdrawals.
const receipts = [
  {
    status: "Repaid in full",
    term: "30-day term",
    icon: "check",
    action: "Final repayment",
    amount: "4.10 USDC",
    repaid: "8.20 USDC",
    returned: "100 XLM",
    tx: "42ff3bc742fb2425d13b7f587b4224b4602ecbb8ee08734b14914ded174bb2b3",
  },
  {
    status: "Collateral claimed",
    term: "7-min demo",
    icon: "clock",
    action: "Claimed by lender",
    amount: "50 XLM",
    repaid: "4.10 USDC",
    returned: "50 XLM",
    tx: "dbe40f8aa7d72a94c71e5eefa0989751ad832168db92df7e4d86eedbf21c70d9",
  },
] as const

type Receipt = (typeof receipts)[number]
const petals = Array.from({ length: 32 }, (_, i) => i * (360 / 32))

export default function Receipts() {
  const [active, setActive] = useState<Receipt>(receipts[0])
  const paper = useRef<HTMLElement>(null)
  const seal = useRef<SVGSVGElement>(null)

  function showReceipt(receipt: Receipt) {
    if (receipt === active) return
    setActive(receipt)
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    paper.current?.animate(
      [
        { translate: "0 -14px", opacity: 0.56 },
        { translate: "0 0", opacity: 1 },
      ],
      { duration: 435, easing: "cubic-bezier(.2,.78,.24,1)" },
    )
    seal.current?.animate(
      [{ scale: 1.45, opacity: 0 }, { scale: 0.94, opacity: 1, offset: 0.74 }, { scale: 1 }],
      { duration: 445, easing: "ease-out" },
    )
  }

  return (
    <section
      className="ls-records"
      id="receipt"
      tabIndex={-1}
      aria-label="Two past loans on Stellar Testnet"
    >
      <div className="ls-proof">
        <h2>
          Two loans.
          <br />
          <em>Two outcomes.</em>
        </h2>
        <p>Recorded on Stellar Testnet, 21 Dec 2026.</p>
        <fieldset className="ls-records-list" aria-label="Show transaction">
          {receipts.map((receipt, index) => (
            <button
              key={receipt.tx}
              type="button"
              data-case={index}
              aria-pressed={active === receipt}
              onClick={() => showReceipt(receipt)}
            >
              <Icon name={receipt.icon} size={21} />
              {receipt.status}
              <span>{receipt.term}</span>
            </button>
          ))}
        </fieldset>
      </div>
      <div className="ls-paper" data-claimed={active === receipts[1]}>
        <div className="ls-paper-back" aria-hidden="true">
          <Mark />
          <svg viewBox="-105 -105 210 210" fill="none" aria-hidden="true">
            <use href="#ls-seal-lines" />
          </svg>
        </div>
        <article
          ref={paper}
          className="ls-print"
          aria-label="Transaction receipt"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="ls-press">
            <div className="ls-mark">
              <Mark />
              Lumend
            </div>
            <span>STELLAR TESTNET</span>
          </div>
          <div className="ls-confirm">
            <div className="ls-seal">
              <svg
                ref={seal}
                className="ls-stamp"
                viewBox="-105 -105 210 210"
                fill="none"
                aria-hidden="true"
              >
                <g id="ls-seal-art">
                  <g
                    id="ls-seal-lines"
                    stroke="currentColor"
                    strokeWidth="var(--engraving-weight, 1.65)"
                  >
                    {petals.map((angle) => (
                      <ellipse
                        key={angle}
                        cy="-61"
                        rx="24"
                        ry="40"
                        transform={`rotate(${angle})`}
                      />
                    ))}
                  </g>
                  <circle r="56" fill="#f4f9ff" stroke="currentColor" strokeWidth="1.5" />
                  <circle r="50" stroke="currentColor" strokeWidth="3.6" strokeDasharray="1 3.4" />
                  <path
                    transform="translate(-36,-36) scale(2.25)"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    d="M7.4 18a8.8 8.8 0 0 1 14.3-8.6M24.6 14A8.8 8.8 0 0 1 10.3 22.6M4 19.7 27 8M5 24 28 12.3"
                  />
                </g>
              </svg>
            </div>
            <div>
              <span>{active.action}</span>
              <strong>{active.amount}</strong>
            </div>
          </div>
          <div className="ls-lines">
            <div>
              Principal<b>8 USDC</b>
            </div>
            <div>
              Total repaid<b>{active.repaid}</b>
            </div>
            <div>
              Back to borrower<b>{active.returned}</b>
            </div>
          </div>
          <a
            className="ls-tx"
            href={`https://stellar.expert/explorer/testnet/tx/${active.tx}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {active.tx.slice(0, 8)}…{active.tx.slice(-8)}
            <span>View transaction ↗</span>
          </a>
        </article>
      </div>
    </section>
  )
}
