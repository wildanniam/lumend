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
        "15:51",
        "Lender funds the offer",
        "8 USDC",
        "60ca8e3c3cecfc493fe75b8e9e68eebe3fa67b9901a1e6e9841f99223f049f4d",
      ],
      [
        "15:52",
        "Borrower accepts",
        "100 XLM",
        "98d7a57bd3ab9e867d4b10f63d8d398829a1b1aba45697594b101f02a2e9c849",
      ],
      [
        "15:52",
        "Borrower repays",
        "4.10 USDC",
        "2cb172b2a94ba68ff0bdfe4df018fbdc97aeca7f43339b0456fc65e8bbc479bf",
        [0, 10],
      ],
      [
        "15:52",
        "Borrower repays",
        "4.10 USDC",
        "42ff3bc742fb2425d13b7f587b4224b4602ecbb8ee08734b14914ded174bb2b3",
        [10, 20],
      ],
      [
        "15:52",
        "Lender withdraws",
        "8.20 USDC",
        "ff3d5bc83db4cdc647a32df8d635eebfb0395c7209f6a9b90aac1e7980a37a98",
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
        "15:53",
        "Borrower posts a request",
        "100 XLM",
        "14cd2121b6d73ea9c05baa33072432cb431cc333d56ccc3b13fc9efcee2732ef",
      ],
      [
        "15:53",
        "Lender accepts",
        "8 USDC",
        "29d439648bfc314e240d0fc8a129b5bb3634b215494e46a114d58044497e4851",
      ],
      [
        "15:53",
        "Borrower repays",
        "4.10 USDC",
        "a626337b2b9b6693cc9dd61ea31f2007b642a944ec91b550a04003ef97c0aef8",
        [0, 10],
      ],
      [
        "16:00",
        "Lender claims the rest",
        "50 XLM",
        "dbe40f8aa7d72a94c71e5eefa0989751ad832168db92df7e4d86eedbf21c70d9",
        [10, 20],
      ],
      [
        "16:01",
        "Lender withdraws",
        "4.10 USDC",
        "7243b0f8d861e550b945605bcdaa658df19b40db118791f3bbf54dedde001fd2",
      ],
    ],
  },
] as const

export function Proof() {
  return (
    <section className="section" id="proof" tabIndex={-1}>
      <Head name="Proof on Testnet" lines={["Two loans have already", "run this way."]}>
        <p className="lede">
          Both used test assets on Stellar on December 21, 2026. Open any line to see its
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
