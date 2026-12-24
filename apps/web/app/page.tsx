import Link from "next/link"
import { Mark } from "./(desk)/icons"
import Receipts from "./landing/receipts"
import LoanDemo from "./landing/repayment"
import { Header, ScrollScenes, SectionLink } from "./landing/story"
import Vault from "./landing/vault"
import "./landing/cobalt.css"

const questions = [
  [
    "Can a price drop liquidate my XLM?",
    "No. The contract uses the repayment deadline. A lower XLM price alone can’t trigger a sale or a collateral claim.",
  ],
  [
    "What happens if I miss the deadline?",
    "The lender can claim the XLM still locked when time runs out. You keep the XLM already returned to you.",
  ],
  [
    "Can a lender lose money?",
    "Yes. If the borrower doesn’t repay in full, the remaining XLM could be worth less than the unpaid amount.",
  ],
  [
    "Who sets the terms?",
    "Borrowers can post a request and lenders can make an offer. Whoever posts sets the amounts, fixed interest and term. You can cancel an open listing. A loan starts when someone accepts.",
  ],
  [
    "Does Lumend use real funds?",
    "This version runs on Stellar Testnet. A smart contract holds the collateral. Only test assets are used.",
  ],
]

function Brand() {
  return (
    <SectionLink href="#intro" className="lm-logo" aria-label="Lumend home">
      <Mark />
      Lumend
    </SectionLink>
  )
}

function Launch() {
  return (
    <Link href="/app" prefetch={false} className="lm-open">
      <span className="lm-rolling">
        <span>Launch app</span>
        <span aria-hidden="true">Launch app</span>
      </span>
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="m4.5 15.5 11-11m-10 0h10v10"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  )
}

export default function Home() {
  return (
    <div className="lightflow" id="intro">
      <div className="lm-page">
        <Header>
          <Brand />
        </Header>
        <div className="lm-body">
          <div className="lm-copy">
            <h1>
              <span>
                <b>Liquidation-free</b>
              </span>{" "}
              <span>
                <b>
                  lending on <em>Stellar.</em>
                </b>
              </span>
            </h1>
            <p>
              Borrow USDC against your XLM.
              <br />
              Price drops can’t force an early sale.
            </p>
            <div className="lm-actions">
              <Launch />
              <SectionLink href="#demo" className="lm-demo">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="10.1" stroke="currentColor" strokeWidth="1.5" />
                  <path
                    d="M10 8.7a.52.52 0 0 1 .8-.45l5 3.3q.65.45 0 .9l-5 3.3a.52.52 0 0 1-.8-.45z"
                    fill="currentColor"
                  />
                </svg>
                Try demo
              </SectionLink>
            </div>
          </div>
          <svg
            className="lm-thread"
            viewBox="0 0 300 160"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
          >
            <path
              id="lm-wire"
              d="M300 0 V35 C300 112 0 68 0 160"
              vectorEffect="non-scaling-stroke"
              pathLength="1"
            />
            <use href="#lm-wire" strokeDasharray=".15 .85" />
          </svg>
          <div className="lm-art">
            <Vault />
          </div>
          <SectionLink className="lm-down" href="#demo">
            <span aria-hidden="true">↓</span> How it works
          </SectionLink>
        </div>
      </div>
      <main>
        <ScrollScenes />
        <LoanDemo />
        <Receipts />
        <section className="ls-faq" id="faq" tabIndex={-1}>
          <h2>FAQ</h2>
          <div>
            {questions.map(([q, a]) => (
              <details name="loan-terms" key={q}>
                <summary>
                  {q}
                  <i aria-hidden="true" />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <div className="ls-finish">
          <h2>
            Borrow or lend
            <br />
            <em>on Stellar.</em>
          </h2>
          <Launch />
        </div>
      </main>
      <footer className="ls-last">
        <span>Stellar Testnet</span>
        <SectionLink href="#intro">
          Back to top <span aria-hidden="true">↑</span>
        </SectionLink>
        <div className="ls-wordmark" aria-hidden="true">
          <svg
            className="ls-engraving"
            aria-hidden="true"
            viewBox="0 0 1200 340"
            preserveAspectRatio="none"
            fill="none"
          >
            <use href="#ls-seal-lines" transform="translate(0 305) scale(3.3)" />
            <use href="#ls-seal-lines" transform="translate(1200 45) scale(3.3)" />
          </svg>
          {Array.from("Lumend", (letter) => (
            <span key={letter}>{letter}</span>
          ))}
        </div>
      </footer>
    </div>
  )
}
