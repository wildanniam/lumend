import Link from "next/link"
import { Icon, Mark } from "./(desk)/icons"
import Story from "./landing/story"
import "./landing/cobalt.css"

const questions = [
  [
    "What happens if I miss the deadline?",
    "The lender can claim the XLM still locked at the deadline. You keep any XLM you’ve already unlocked.",
  ],
  [
    "Can a lender lose money?",
    "Yes. Say you lend 80 USDC. If you receive 41 USDC and claim 500 XLM worth $35, you recover about $76 before fees.",
  ],
  [
    "Who sets the terms?",
    "Borrowers can request a loan and lenders can post an offer. Whoever posts chooses the amount, collateral, fixed interest and term. Matching is never guaranteed.",
  ],
  [
    "Can I cancel?",
    "Cancel an open listing or let it expire, then collect your refund. Once someone accepts, the loan starts immediately.",
  ],
  [
    "Where are my funds held?",
    "A Stellar smart contract holds the deposit. When a loan starts, the borrower gets USDC and the contract holds the XLM. Lumend uses Testnet assets only.",
  ],
]

// Historical transactions from the two loans in docs/testnet-rehearsal.md.
const receipts = [
  {
    term: "30 days",
    status: "Repaid in full",
    icon: "check",
    amount: "8.2 USDC",
    tx: "ff3d5bc83db4cdc647a32df8d635eebfb0395c7209f6a9b90aac1e7980a37a98",
  },
  {
    term: "7 min demo",
    status: "Collateral claimed",
    icon: "clock",
    amount: "50 XLM",
    tx: "dbe40f8aa7d72a94c71e5eefa0989751ad832168db92df7e4d86eedbf21c70d9",
  },
] as const

function Brand() {
  return (
    <Link prefetch={false} href="#intro" className="brand">
      <Mark />
      Lumend
    </Link>
  )
}

export default function Home() {
  return (
    <div className="cobalt" id="intro">
      <header className="landing-width mast">
        <Brand />
        <nav aria-label="Main">
          <Link prefetch={false} href="#how">
            How it works
          </Link>
          <Link prefetch={false} href="#receipt">
            Testnet loans
          </Link>
          <Link prefetch={false} href="#faq">
            FAQ
          </Link>
        </nav>
        <div className="mast-actions">
          <span>
            <span className="network-prefix">Stellar</span> Testnet
          </span>
          <Link href="/app" className="launch" prefetch={false}>
            Launch App <Icon name="lend" size={17} />
          </Link>
        </div>
      </header>
      <main>
        <Story />
        <section id="receipt" className="landing-width split">
          <h2>Testnet loans</h2>
          <div>
            {receipts.map(({ term, status, amount, tx, icon }) => (
              <a
                key={tx}
                href={`https://stellar.expert/explorer/testnet/tx/${tx}`}
                className="tx"
                target="_blank"
                rel="noreferrer"
              >
                <span className="tx-icon">
                  <Icon name={icon} />
                </span>
                <div>
                  <strong>{status}</strong>
                  <span>{term} · 8 USDC loan</span>
                </div>
                <b>{amount}</b>
                <Icon name="lend" />
              </a>
            ))}
          </div>
        </section>
        <section id="faq" className="landing-width split">
          <h2>FAQ</h2>
          <div>
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Icon name="plus" />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="landing-width">
        <Brand />
        <span className="test-network">Stellar Testnet · Test assets only</span>
        <Link href="/app" prefetch={false} className="launch">
          Launch App <Icon name="lend" size={17} />
        </Link>
      </footer>
    </div>
  )
}
