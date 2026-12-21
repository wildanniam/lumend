import Link from "next/link"
import { Icon } from "./(desk)/icons"
import { Stack } from "./landing/sculpture"
import { Steps } from "./landing/steps"
import Story from "./landing/story"
import "./landing/cobalt.css"

const questions = [
  [
    "What if XLM falls 30%?",
    "A price drop never triggers a sale of your collateral. You have until the agreed deadline to repay. Each payment releases a proportional share of your XLM.",
  ],
  [
    "What if I miss the deadline?",
    "At the deadline, the lender can claim any XLM still locked. Everything you’ve already unlocked stays in your wallet. Repay in full before the deadline and there’s nothing left to claim.",
  ],
  [
    "Can a lender lose money?",
    "Yes. If a borrower pays only 41 USDC and the remaining 500 XLM is worth 35 USDC, the lender recovers 76 USDC in value on an 80 USDC loan. That’s a loss of 4 USDC before fees.",
  ],
  [
    "Who sets the terms?",
    "The person posting the request or offer chooses the principal, XLM collateral, fixed interest and duration. Standard terms are 7, 14 or 30 days. The accelerated Testnet demo uses minutes instead.",
  ],
  [
    "Can I cancel a listing?",
    "Yes, while it’s open. Listings last 24 hours by default. Cancel or wait for expiry, then refund your deposit separately. If someone accepts first, the loan starts immediately. A match is never guaranteed.",
  ],
  [
    "Where are my funds held?",
    "A Stellar smart contract holds XLM for a request or USDC for an offer. Once matched, the borrower receives USDC and the XLM stays in escrow. Lumend runs on Stellar Testnet with test assets only.",
  ],
]

function Receipt() {
  return (
    <section className="proof" id="receipt">
      <div className="wrap band">
        <span className="eyebrow">Stellar · Sample receipt</span>
        <div className="inline section-title">
          <h2>
            Follow every
            <br />
            repayment.
          </h2>
          <p>Here’s what happens when the borrower pays half of an 82 USDC balance.</p>
        </div>
        <div className="receipt-grid">
          <div className="primary">
            <span className="label">Borrower repaid</span>
            <strong>
              41 <small>USDC</small>
            </strong>
            <Stack percent={50} />
          </div>
          <div>
            <span className="label">XLM released</span>
            <strong>
              +500 <small>XLM</small>
            </strong>
            <p>Locked &nbsp; 1,000 → 500</p>
          </div>
          <div>
            <span className="label">Lender can withdraw</span>
            <strong>
              +41 <small>USDC</small>
            </strong>
            <p>Available &nbsp; 0 → 41</p>
          </div>
        </div>
        <details>
          <summary>
            Illustration only · No on-chain transaction{" "}
            <span>
              View receipt <Icon name="plus" size={17} />
            </span>
          </summary>
          <dl>
            {[
              ["Original loan", "80 USDC · 30 days"],
              ["Fixed interest", "2 USDC"],
              ["Outstanding", "82 → 41 USDC"],
              ["Collateral in escrow", "1,000 → 500 XLM"],
              ["Available to lender", "0 → 41 USDC"],
            ].map(([dt, dd]) => (
              <div className="inline" key={dt}>
                <dt>{dt}</dt>
                <dd>{dd}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <div className="cobalt">
      <main>
        <Story />
        <Steps />
        <Receipt />
        <section id="faq" className="wrap band faq">
          <div>
            <span className="eyebrow">FAQ</span>
            <h2>Good to know.</h2>
          </div>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <Icon name="plus" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="sky">
        <div className="wrap">
          <div className="inline closing">
            <div>
              <h2>
                Borrow on
                <br />
                your terms.
              </h2>
              <Link href="/app" prefetch={false} className="launch">
                Launch App <Icon name="arrow" />
              </Link>
            </div>
            <Stack percent={100} />
          </div>
          <nav className="inline" aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#receipt">Sample receipt</a>
            <a href="#faq">FAQ</a>
            <a href="#intro">Back to top ↑</a>
          </nav>
          <svg viewBox="0 0 1050 192" className="wordmark" role="img" aria-label="Lumend">
            <title>Lumend</title>
            <text textLength="1022" lengthAdjust="spacingAndGlyphs" x="0" y="171">
              LUMEND
            </text>
          </svg>
          <div className="inline fine">
            <span>© Lumend</span>
            <span>Stellar Testnet · Test assets only</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
