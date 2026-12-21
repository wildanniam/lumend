"use client"
import { useState } from "react"
import { useDesk } from "../context"
import { Events, Positions } from "../lists"
import { WalletButton } from "../parts"
export default function Activity() {
  const { wallet } = useDesk()
  const [events, set] = useState(false)
  return (
    <>
      <div className="page-intro">
        <h1>My activity</h1>
        <p>Track your listings, loans and receipts in one place.</p>
      </div>
      <section className="card pad" key={wallet.address}>
        {wallet.address ? (
          <>
            <div className="tabs">
              <button type="button" aria-pressed={!events} onClick={() => set(false)}>
                Positions
              </button>
              <button type="button" aria-pressed={events} onClick={() => set(true)}>
                Event history
              </button>
            </div>
            {events ? <Events address={wallet.address} /> : <Positions />}
          </>
        ) : (
          <div className="empty">
            <h2>Connect to see your activity</h2>
            <p>Both borrower and lender positions appear here.</p>
            <WalletButton />
          </div>
        )}
      </section>
    </>
  )
}
