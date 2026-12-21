"use client"
import Link from "next/link"
import { useDesk } from "../context"
import { Icon, Token } from "../icons"
import { Positions } from "../lists"
import { accelerated, Payment, standard } from "../repayment"
import "./overview.css"

export default function Overview() {
  const { wallet, href, profile } = useDesk()
  return (
    <>
      <div className="page-intro overview-intro">
        <h1>Overview</h1>
      </div>
      {wallet.address ? (
        <Positions overview key={wallet.address} />
      ) : (
        <Payment terms={profile === "Standard" ? standard : accelerated} />
      )}
      <nav className="desk-paths" aria-label="Loan markets">
        {(["borrow", "lend"] as const).map((action) => {
          const borrow = action === "borrow"
          return (
            <Link href={href(`/${action}`)} key={action} className="card">
              <span className="market-pair">
                <Token asset={borrow ? "XLM" : "USDC"} size={36} />
                <Token asset={borrow ? "USDC" : "XLM"} size={36} />
              </span>
              <div>
                <h2>{borrow ? "Borrow" : "Lend"} USDC</h2>
                <p>{borrow ? "Use XLM as collateral" : "Fund an XLM-backed loan"}</p>
              </div>
              <span className="path-direction">
                <Icon name={action} size={21} />
              </span>
            </Link>
          )
        })}
      </nav>
      <p className="footnote">
        <Icon name="clock" size={16} />
        {profile === "Accelerated" ? "Demo terms run in minutes. " : ""}At the deadline, the lender
        can claim any XLM still locked.
      </p>
    </>
  )
}
