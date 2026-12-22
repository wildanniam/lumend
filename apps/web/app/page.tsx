import Image from "next/image"
import Link from "next/link"
import { Mark } from "./(desk)/icons"
import PriceDrop from "./landing/price"
import Receipts from "./landing/receipts"
import Repayment from "./landing/repayment"
import sphere from "./landing/stellar-cut.webp"
import { Header, LightBridge, SectionLink } from "./landing/story"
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
      Launch app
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

const cut = "M200 1140 Q466 738 944 512 T1692 -160"

// The hero and footer curves are static. Only the connecting strand needs viewport measurements.
function StellarCut() {
  return (
    <div className="lm-art" aria-hidden="true">
      <div className="lm-floor" />
      <svg
        aria-hidden="true"
        className="lm-light"
        viewBox="0 0 1800 1083"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="lmRefraction">
            <stop stopColor="#99cdff" stopOpacity="0" />
            <stop offset=".3" stopColor="#599fff" stopOpacity=".28" />
            <stop offset=".61" stopColor="#fff" />
            <stop offset=".84" stopColor="#407dfd" stopOpacity=".48" />
            <stop offset="1" stopColor="#bbe4ff" stopOpacity=".2" />
          </linearGradient>
          <linearGradient id="lmSpine">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".4" stopColor="#fff" />
            <stop offset=".72" stopColor="#fff" stopOpacity=".85" />
            <stop offset="1" stopColor="#a0c7ff" stopOpacity="0" />
          </linearGradient>
          <filter id="lmGlow" x="-20%" y="-30%" width="150%" height="160%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>
        <g stroke="url(#lmRefraction)">
          {Array.from({ length: 42 }, (_, i) => {
            const t = (i - 20.5) / 20.5
            const curl = Math.sin(t * 5.1) * 16 + t * 28
            return (
              <path
                key={t}
                d={`M${(200 + 150 * t).toFixed(2)} 1140 Q${(466 + curl * 2).toFixed(2)} ${(738 + curl * 0.75).toFixed(2)} 944 ${(512 + curl * 0.22).toFixed(2)} T${(1692 + 210 * t).toFixed(2)} -160`}
                strokeWidth={i % 13 === 0 ? 2.6 : 0.92}
                opacity={(0.77 - 0.58 * Math.abs(t)).toFixed(2)}
              />
            )
          })}
        </g>
        <path d={cut} stroke="url(#lmSpine)" strokeWidth="16" filter="url(#lmGlow)" />
        <path d={cut} stroke="url(#lmSpine)" strokeWidth="3" />
        <path d={cut} className="ls-light-tip" pathLength="1" />
      </svg>
      <div className="lm-shadow" />
      <div className="lm-orb">
        <Image src={sphere} alt="" unoptimized preload draggable={false} />
      </div>
    </div>
  )
}

function Tide() {
  return (
    <svg aria-hidden="true" fill="none" preserveAspectRatio="none" viewBox="0 0 1000 355">
      <defs>
        <linearGradient id="ls-silk" x1="0" x2=".85" y1=".2" y2=".65">
          <stop stopColor="#699cff" />
          <stop offset=".4" stopColor="#9cefff" />
          <stop offset=".63" stopColor="#ecfaff" />
          <stop offset="1" stopColor="#84b2ff" />
        </linearGradient>
      </defs>
      <path d="M-30 109 C197 98 222 386 497 342 S810 42 1040 105V390H-30Z" fill="#1644e0" />
      <g stroke="url(#ls-silk)">
        {Array.from({ length: 69 }, (_, i) => {
          const f = i / 68
          const at = (base: number, delta: number) => (base + f * delta).toFixed(2)
          return (
            <path
              key={f}
              d={`M-30 ${at(109, 235)} C197 ${at(98, 433)} 222 ${at(386, -120)} 497 ${at(342, -43)} S810 ${at(42, 450)} 1040 ${at(105, 184)}`}
              strokeWidth={i % 13 === 0 ? 2.4 : 1.1}
              opacity={(0.26 + Math.sin(f * Math.PI) * 0.57).toFixed(3)}
            />
          )
        })}
      </g>
    </svg>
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
              <span>Liquidation-free</span>{" "}
              <span>
                lending on <em>Stellar.</em>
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
          <StellarCut />
        </div>
      </div>
      <main>
        <section className="ls-demo" aria-label="Example of a 30-day loan">
          <PriceDrop>
            <LightBridge />
          </PriceDrop>
          <Repayment />
        </section>
        <Receipts />
        <section className="ls-faq" id="faq" tabIndex={-1}>
          <h2>FAQ</h2>
          <div>
            {questions.map(([q, a]) => (
              <details name="loan-terms" key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <div className="ls-finish">
          <Tide />
          <div>
            <h2>
              Borrow or lend
              <br />
              on Stellar.
            </h2>
            <Launch />
          </div>
        </div>
      </main>
      <footer className="ls-last">
        <Brand />
        <span>Stellar Testnet</span>
        <SectionLink href="#intro">
          Back to top <span aria-hidden="true">↑</span>
        </SectionLink>
      </footer>
    </div>
  )
}
