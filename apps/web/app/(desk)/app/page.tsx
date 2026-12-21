"use client"
import Link from "next/link"
import { useDesk } from "../context"
import { Icon } from "../icons"
import { Positions } from "../lists"
import { accelerated, Payment, standard } from "../repayment"

export default function Overview() {
  const { wallet, href, profile } = useDesk()
  const connected = !!wallet.address
  return (
    <>
      <div className="page-intro">
        <h1>Overview</h1>
        <p>Liquidation-free lending on Stellar</p>
      </div>
      {connected ? (
        <Positions overview key={wallet.address} />
      ) : (
        <div className="card">
          <Payment terms={profile === "Standard" ? standard : accelerated} />
        </div>
      )}
      <div className="paths">
        <Link href={href("/borrow")}>
          <Icon name="borrow" size={24} />
          <div>
            <h2>Borrow USDC</h2>
            <p>Lock XLM and choose a funded offer or set your own terms.</p>
          </div>
          <Icon name="arrow" />
        </Link>
        <Link href={href("/lend")}>
          <Icon name="lend" size={24} />
          <div>
            <h2>Lend USDC</h2>
            <p>Fund an XLM-backed request or post a public offer.</p>
          </div>
          <Icon name="arrow" />
        </Link>
      </div>
      <div className="footnote">
        <Icon name="lock" size={15} />
        <p>
          {profile === "Accelerated" ? "Accelerated terms last only minutes. " : ""}XLM price
          changes never trigger a sale. At the deadline, the lender can claim any remaining
          collateral.
        </p>
      </div>
    </>
  )
}
