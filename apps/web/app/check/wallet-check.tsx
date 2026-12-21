"use client"

import { TESTNET } from "@lumend/shared"
import type { checkTestnet } from "@lumend/shared/preflight"
import { useState } from "react"

type Side = "borrower" | "lender"
type Report = Awaited<ReturnType<typeof checkTestnet>>

async function requestAddress() {
  const { isConnected, requestAccess, getNetwork } = await import("@stellar/varial-sdk")
  if (!(await isConnected()).isConnected) {
    throw new Error("Open the Varial extension in a desktop browser or paste a public address.")
  }
  const account = await requestAccess()
  if (account.error || !account.address)
    throw new Error("Wallet access declined. Try again or paste a public address.")
  const network = await getNetwork()
  if (network.error || network.networkPassphrase !== TESTNET.passphrase) {
    throw new Error("Switch Varial to Stellar Testnet and retry.")
  }
  return account.address
}

async function readVarial() {
  let timer: number | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(
      () => reject(new Error("Varial timed out. Retry or paste a public address.")),
      30_000,
    )
  })
  try {
    return await Promise.race([requestAddress(), timeout])
  } finally {
    window.clearTimeout(timer)
  }
}

export default function WalletCheck() {
  const [addresses, setAddresses] = useState({ borrower: "", lender: "" })
  const [pending, setPending] = useState<Side | "checking" | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState("")

  function update(side: Side, value: string) {
    setReport(null)
    setError("")
    setAddresses((prev) => ({ ...prev, [side]: value.trim() }))
  }

  async function run(action: Side | "checking") {
    if (pending) return
    setError("")
    setReport(null)
    setPending(action)
    try {
      if (action !== "checking") {
        update(action, await readVarial())
      } else {
        const { checkTestnet } = await import("@lumend/shared/preflight")
        setReport(await checkTestnet(addresses))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The check failed. Try again.")
    } finally {
      setPending(null)
    }
  }

  return (
    <section className="check">
      <h1>Wallet check</h1>
      <p className="intro">
        Check balances and USDC trustlines for both sides of the lending demo.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void run("checking")
        }}
      >
        <fieldset disabled={pending !== null} className="grid gap-6">
          {(["borrower", "lender"] as const).map((side) => (
            <div key={side}>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor={side}>{side === "borrower" ? "Borrower" : "Lender"}</label>
                <button
                  type="button"
                  onClick={() => run(side)}
                  className="wallet flex items-center gap-1.5"
                  aria-label={`Use Varial for ${side}`}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                  >
                    <path d="M16 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h12v9H5a2 2 0 0 1-2-2V6" />
                    <path d="M17 11h-3a1.5 1.5 0 0 0 0 3h3" />
                  </svg>
                  {pending === side ? "Reading…" : "Use Varial"}
                </button>
              </div>
              <input
                id={side}
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder="G… public address"
                value={addresses[side]}
                onChange={(event) => update(side, event.target.value)}
              />
              {report?.wallets && (
                <p className="balance">
                  {report.wallets[side].spendable} XLM spendable · {report.wallets[side].available}{" "}
                  USDC available
                </p>
              )}
            </div>
          ))}
          <button className="primary flex items-center justify-center gap-2.5" type="submit">
            {pending === "checking"
              ? "Checking Testnet…"
              : report
                ? "Check again"
                : "Check wallets"}
            {!pending && (
              <svg
                width="19"
                height="19"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <path d="M2 10h15m-6-6 6 6-6 6" />
              </svg>
            )}
          </button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <p role="status" className={report ? "success" : "hint"}>
          {report
            ? `Both accounts meet the demo requirements. Testnet ledger ${report.ledger}. Fee allowance is estimated.`
            : "Read-only. Never paste a secret key or seed phrase."}
        </p>
      </form>
    </section>
  )
}
