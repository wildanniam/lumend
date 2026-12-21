"use client"
import { useState } from "react"
import { useDesk } from "../context"
import { Events, Positions } from "../lists"
import { ReceiptArt, WalletButton } from "../parts"
export default function Activity() {
  const { wallet } = useDesk()
  const [events, set] = useState(false)
  return (
    <>
      <div className="page-intro">
        <h1>My activity</h1>
      </div>
      <section className="card pad personal-history" key={wallet.address}>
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
          <div className="empty activity-invite">
            <ReceiptArt asset="XLM" />
            <h2>Connect to see your activity</h2>
            <p>View your loans, listings and receipts.</p>
            <WalletButton />
          </div>
        )}
      </section>
    </>
  )
}
