import { Dip } from "./landing/dip"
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
    "Yes, if the borrower doesn’t repay in full and the XLM left is worth less than what’s owed. Lenders choose how much XLM they want behind each loan.",
  ],
  [
    "Who sets the terms?",
    "You do. Post your own amount, fixed interest and length, or accept what someone else posted. A loan starts when the other side accepts.",
  ],
  [
    "Does Lumend use real funds?",
    "Not yet. This version runs on Stellar Testnet with test assets only.",
  ],
]

export default function Home() {
  return (
    <Stage>
      <Opening />
      <Header />
      <main>
        <Hero />
        <Dip />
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
