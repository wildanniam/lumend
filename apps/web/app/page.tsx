import { Footer } from "./landing/footer"
import { Hero } from "./landing/hero"
import { Market } from "./landing/market"
import { Head } from "./landing/parts"
import { Proof } from "./landing/proof"
import { Header, Opening, Stage } from "./landing/stage"
import { Terms } from "./landing/terms"
import { Walk } from "./landing/walk"
import "./landing/landing.css"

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

export default function Home() {
  return (
    <Stage>
      <Opening />
      <Header />
      <main>
        <Hero />
        <Terms />
        <Market />
        <Walk />
        <Proof />
        <section className="section faq" id="faq" tabIndex={-1}>
          <Head name="Questions" lines={["Before you borrow or lend"]} />
          <div>
            {questions.map(([question, answer]) => (
              <details name="question" key={question}>
                <summary>
                  {question}
                  <i aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </Stage>
  )
}
