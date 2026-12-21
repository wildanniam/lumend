"use client"
import type { Deployment, Profile } from "@lumend/shared"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { type ReactNode, Suspense, useEffect, useRef, useState } from "react"
import { type Update, useWallet } from "../wallet"
import { Desk, useDesk, useRead } from "./context"
import { Icon, Mark } from "./icons"
import { units } from "./numbers"
import { Address, WalletButton } from "./parts"
import { Transaction } from "./transaction"
import "./desk.css"
import "./shell.css"

const nav = [
  ["Overview", "overview", "/app"],
  ["Borrow USDC", "borrow", "/borrow"],
  ["Lend USDC", "lend", "/lend"],
  ["My activity", "activity", "/activity"],
] as const

function Loading() {
  return (
    <div role="status" className="desk-loading">
      <Mark />
      Opening Lumend…
    </div>
  )
}
function Dashboard({ children }: { children: ReactNode }) {
  const router = useRouter()
  const path = usePathname()
  const query = useSearchParams()
  const { data, error, retry } = useRead<{ deployments: Deployment[] }>("/api/deployments")
  const requested = query.get("deployment")
  const deployments = data?.deployments ?? []
  const example = query.get("profile") === "Accelerated" ? "Accelerated" : "Standard"
  const d =
    (requested !== null
      ? deployments.find((item) => item.deployment === requested)
      : (deployments.find((item) => item.profile === example) ?? deployments[0])) ?? null
  const profile = d?.profile ?? example
  const wallet = useWallet(d)
  const [confirmed, setConfirmed] = useState(new Map<string, Update>())
  const receipt = wallet.receipt
  const processed = useRef<string | null>(null)
  useEffect(() => {
    if (wallet.status !== "confirmed" || !d || !receipt?.id || !receipt.updated) return
    // The hook resets on profile change. Never copy the outgoing receipt into the new profile.
    if (processed.current === receipt.hash) return
    processed.current = receipt.hash
    const key = `${d.deployment}/${receipt.id}`
    const next = receipt.updated
    setConfirmed((current) => {
      const previous = current.get(key)
      if (previous && previous.position.revision >= next.position.revision) return current
      return new Map(current).set(key, next)
    })
  }, [receipt, wallet.status, d])
  const [showWallet, show] = useState(false)
  const [collapsed, collapse] = useState(false)
  const account = useRef<HTMLDivElement>(null)
  useEffect(() => {
    try {
      collapse(localStorage.getItem("lumend:sidebar") === "closed")
    } catch {
      // Navigation is still usable when browser storage is disabled.
    }
  }, [])
  function toggleSidebar() {
    collapse(!collapsed)
    try {
      localStorage.setItem("lumend:sidebar", collapsed ? "open" : "closed")
    } catch {
      // Keep this session's layout.
    }
  }
  useEffect(() => {
    if (!showWallet) return
    function dismiss(e: Event) {
      if (!account.current?.contains(e.target as Node)) show(false)
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show(false)
        account.current?.querySelector("button")?.focus()
      }
    }
    document.addEventListener("pointerdown", dismiss)
    document.addEventListener("focusin", dismiss)
    document.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("pointerdown", dismiss)
      document.removeEventListener("focusin", dismiss)
      document.removeEventListener("keydown", handleEscape)
    }
  }, [showWallet])
  const busy = ["connecting", "reviewing", "signing", "pending"].includes(wallet.status)
  const choose = (next: Profile) => {
    const deployment = deployments.find((item) => item.profile === next)
    const suffix = deployment
      ? `deployment=${encodeURIComponent(deployment.deployment)}`
      : `profile=${next}`
    return suffix
  }
  const href = (page: string) =>
    `${page}${page.includes("?") ? "&" : "?"}${d ? `deployment=${encodeURIComponent(d.deployment)}` : `profile=${profile}`}`
  const unknown = requested !== null && !d
  if (!data && !error) return <Loading />
  return (
    <Desk value={{ profile, deployment: d, href, wallet, busy, confirmed }}>
      <div className="desk" data-collapsed={collapsed}>
        <a className="skip-actions" href="#desk-content">
          Skip to content
        </a>
        <aside id="sidebar" className="rail">
          <Link className="wordmark" href="/">
            <Mark />
            Lumend
          </Link>
          <nav aria-label="Dashboard">
            {nav.map(([title, icon, route]) => (
              <Link
                href={href(route)}
                key={route}
                aria-current={path === route ? "page" : undefined}
              >
                <Icon name={icon} />
                <span>{title}</span>
              </Link>
            ))}
          </nav>
          <div className="rail-bottom">
            <Link href="/check">
              <Icon name="wallet" size={17} />
              Wallet check
            </Link>
            <a href="https://lab.stellar.org/" rel="noreferrer" target="_blank">
              <Icon name="lab" size={17} />
              Stellar Lab
              <Icon name="lend" size={14} />
            </a>
          </div>
        </aside>
        <section className="stage">
          <header className="deskbar">
            <button
              type="button"
              className="rail-toggle"
              aria-expanded={!collapsed}
              aria-controls="sidebar"
              aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
              title={collapsed ? "Show sidebar" : "Hide sidebar"}
              onClick={toggleSidebar}
            >
              <Icon name="panel" size={20} />
            </button>
            <Link className="wordmark compact-brand" href="/">
              <Mark />
              Lumend
            </Link>
            <div className="network-name">
              <span className={d ? "status-dot" : "status-dot offline"} />
              {d ? "Stellar Testnet" : "Testnet preview"}
            </div>
            <div className="select-profile">
              <select
                aria-label="Loan profile"
                value={unknown ? "" : profile}
                disabled={busy && wallet.status !== "pending"}
                onChange={(e) => {
                  const next = e.target.value as Profile
                  router.push(`${path.startsWith("/loans/") ? "/activity" : path}?${choose(next)}`)
                }}
              >
                {unknown && (
                  <option value="" disabled>
                    Choose profile
                  </option>
                )}
                {(["Standard", "Accelerated"] as const).map((p) => (
                  <option
                    value={p}
                    key={p}
                    disabled={deployments.length > 0 && !deployments.some((i) => i.profile === p)}
                  >
                    {p} · {p === "Standard" ? "days" : "minutes"}
                  </option>
                ))}
              </select>
              <Icon name="down" size={15} />
            </div>
            {!wallet.address ? (
              <WalletButton />
            ) : (
              <div className="account" ref={account}>
                <button
                  type="button"
                  className="btn"
                  aria-expanded={showWallet}
                  onClick={() => show(!showWallet)}
                >
                  <Address value={wallet.address} />
                  <Icon name="down" size={14} />
                </button>
                {showWallet && (
                  <div className="account-menu card">
                    <strong>Wallet balances</strong>
                    <p className="mono">{wallet.address}</p>
                    <Balances />
                    <button
                      className="link"
                      type="button"
                      disabled={busy && wallet.status !== "pending"}
                      onClick={() => {
                        wallet.disconnect()
                        show(false)
                      }}
                    >
                      Disconnect
                    </button>
                  </div>
                )}
              </div>
            )}
          </header>
          <main id="desk-content" tabIndex={-1} className="content" key={d?.deployment ?? profile}>
            {error && (
              <div className="message warning">
                Could not load Testnet deployments.{" "}
                <button type="button" className="link" onClick={retry}>
                  Retry
                </button>
              </div>
            )}
            <Transaction />
            {unknown ? (
              <div className="card pad">
                <h1>Deployment unavailable</h1>
                <p>
                  Choose a verified profile to continue. Position IDs are unique to their
                  deployment.
                </p>
                <Link href="/app" className="link">
                  Return to overview
                </Link>
              </div>
            ) : (
              children
            )}
          </main>
          <nav className="mobile-tools" aria-label="Testnet tools">
            <Link href="/check">
              <Icon name="wallet" size={16} />
              Wallet check
            </Link>
            <a href="https://lab.stellar.org/" rel="noreferrer" target="_blank">
              Stellar Lab <Icon name="lend" size={15} />
            </a>
          </nav>
        </section>
      </div>
    </Desk>
  )
}

function Balances() {
  const { wallet } = useDesk()
  return wallet.balances ? (
    <dl className="figures">
      <div>
        <dt>Spendable</dt>
        <dd>{units(wallet.balances.xlm)} XLM</dd>
      </div>
      <div>
        <dt>Available</dt>
        <dd>{units(wallet.balances.usdc)} USDC</dd>
      </div>
    </dl>
  ) : (
    <p>Balances unavailable</p>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <Dashboard>{children}</Dashboard>
    </Suspense>
  )
}
