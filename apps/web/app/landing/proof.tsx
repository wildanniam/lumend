"use client"
import { useState } from "react"
import { Icon } from "../(desk)/icons"
import { Slide } from "../controls"
import { count, vars } from "../motion"
import { Card, Count, Head } from "./parts"
import { CornerPlate } from "./plate"

// Two past loans from docs/testnet-rehearsal.md. Times are UTC. The last value of a transaction
// is the part of the twenty XLM pieces that it moved.
const loans = [
  {
    kind: "30-day loan, repaid early",
    amount: "8.20",
    unit: "USDC repaid",
    borrower: "100 XLM",
    lender: "",
    returned: 20,
    log: [
      [
        "08:01",
        "Lender funds the offer",
        "8 USDC",
        "fbdd48f379159d449bc991c4572ba2f632f213a57bfb70f21c7dae2dcd4dd722",
      ],
      [
        "08:01",
        "Borrower accepts",
        "100 XLM",
        "26457d86ba97516a08df9b99cc73fda6b99e6fb9f3774dccc3ea7d01315e22cb",
      ],
      [
        "08:01",
        "Borrower repays",
        "4.10 USDC",
        "bf15c165ea2bc6779b4cf24948f998e52415fb277debdae25fbed139ed7836ce",
        [0, 10],
      ],
      [
        "08:02",
        "Borrower repays",
        "4.10 USDC",
        "4876752b2779d96a06a0adacbb0342e6c571606ee02806d8f0ac34bd32239154",
        [10, 20],
      ],
      [
        "08:02",
        "Lender withdraws",
        "8.20 USDC",
        "a1ff401704b6835fe6a4343153cfe94b6071bf04e59c9a3b6164709d51372b32",
      ],
    ],
  },
  {
    kind: "7-minute demo, not fully repaid",
    amount: "50",
    unit: "XLM claimed",
    borrower: "50 XLM",
    lender: "50 XLM",
    returned: 10,
    log: [
      [
        "08:01",
        "Borrower posts a request",
        "100 XLM",
        "4cd6f18c8e4b3f3573ca9da1764683b1824f1b72ddbc0cb3c67339a3a4f530c6",
      ],
      [
        "08:01",
        "Lender accepts",
        "8 USDC",
        "8ab23b6648d35545bd038e22ca04b49f13c8d187092930b140c7caad56b7ad61",
      ],
      [
        "08:01",
        "Borrower repays",
        "4.10 USDC",
        "aa6884d07d423bf53665798b8725b91ea0fb1e814eed3301ed2c192bb3a0a7aa",
        [0, 10],
      ],
      [
        "08:09",
        "Lender claims the rest",
        "50 XLM",
        "bb880ed77fa278506442fa7c46918a1b9cfe22090d84fb963537cac16a6285f8",
        [10, 20],
      ],
      [
        "08:09",
        "Lender withdraws",
        "4.10 USDC",
        "5c33bb43cc9f94e4550fb3119a8125f59636f47f0992432d322695a6516747ee",
      ],
    ],
  },
] as const

export function Proof() {
  return (
    <section className="section" id="proof" tabIndex={-1}>
      <Head name="Proof on Testnet" lines={["Two loans have already", "run this way."]}>
        <p className="lede">
          Both used test assets on Stellar on December 27, 2026. Open any line to see its
          transaction.
        </p>
      </Head>
      <div className="loans">
        {loans.map((loan, i) => (
          <Past key={loan.kind} loan={loan} order={i} />
        ))}
      </div>
    </section>
  )
}

/** One finished loan. Pointing at a payment shows which part of the XLM it moved. */
function Past({ loan, order }: { loan: (typeof loans)[number]; order: number }) {
  const [part, setPart] = useState<readonly [number, number]>([0, 20])
  const all = () => setPart([0, 20])
  return (
    <Card className={order ? "loan" : "loan deep"} order={order}>
      {order === 0 && <CornerPlate x={40} y={0} time={31} />}
      <p className="cap">{loan.kind}</p>
      <p className="big">
        <Count text={loan.amount} />
        <small>{loan.unit}</small>
      </p>
      <div className="twenty" aria-hidden="true">
        {count(20).map((i) => (
          <i
            key={i}
            data-lender={i >= loan.returned}
            data-dim={i < part[0] || i >= part[1]}
            style={vars({ "--i": i })}
          />
        ))}
      </div>
      <p className="ends">
        <span>
          <b>{loan.borrower}</b> back to borrower
        </span>
        {loan.lender && (
          <span>
            <b>{loan.lender}</b> to lender
          </span>
        )}
      </p>
      <div className="log" onPointerLeave={all}>
        <Slide className="glide" over="a" />
        <ol>
          {loan.log.map(([time, action, value, hash, moved = [0, 20]]) => (
            <li key={hash}>
              <a
                href={`https://stellar.expert/explorer/testnet/tx/${hash}`}
                target="_blank"
                rel="noopener noreferrer"
                onPointerEnter={() => setPart(moved)}
                onFocus={() => setPart(moved)}
                onBlur={all}
              >
                <time>{time}</time>
                {action}
                <span className="hash" aria-hidden="true">
                  {hash.slice(0, 4)}…{hash.slice(-4)}
                </span>
                <b>{value}</b>
                <Icon name="out" size={17} />
              </a>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  )
}
