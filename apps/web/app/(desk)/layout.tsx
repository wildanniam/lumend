"use client"
import type { Deployment, Profile } from "@lumend/shared"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  type ReactNode,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Slide, useCut } from "../controls"
import { arrive } from "../splash"
import type { Preview } from "../wallet"
import { type Update, useWallet } from "../wallet"
import { Desk, useDesk, useRead } from "./context"
import { Icon, Mark } from "./icons"
import { MineProvider, useMine } from "./lists"
import { task, units } from "./numbers"
import { Intro, Left } from "./panel"
import { Address, Row, WalletButton } from "./parts"
import "./desk.css"

const pages = [
  ["Borrow", "/borrow"],
  ["Lend", "/lend"],
  ["My activity", "/activity"],
] as const
// A loan opens from any of these pages, so it lies after them.
function order(path: string) {
  const at = pages.findIndex(([, route]) => route === path)
  return at < 0 ? pages.length : at
}
const modes = [
  ["Standard", "Loans in days"],
  ["Accelerated", "Demo loans in minutes"],
] as const

function Brand() {
  return (
    <>
      <Mark size={28} />
      Lumend
    </>
  )
}

function Opening() {
  return (
    <div className="desk">
      <div className="frame">
        <header className="top">
          <span className="brand">
            <Brand />
          </span>
        </header>
        <main>
          <p className="intro opening" role="status">
            Opening Lumend…
          </p>
          <div className="panel" />
        </main>
      </div>
    </div>
  )
}

function Menu({
  className,
  label,
  children,
}: {
  className: string
  label: ReactNode
  children: (close: () => void) => ReactNode
}) {
  const [open, show] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function dismiss(e: Event) {
      if (!box.current?.contains(e.target as Node)) show(false)
    }
    function leaveOnEscape(e: KeyboardEvent) {
      if (e.key !== "Escape") return
      show(false)
      box.current?.querySelector("button")?.focus()
    }
    document.addEventListener("pointerdown", dismiss)
    document.addEventListener("focusin", dismiss)
    document.addEventListener("keydown", leaveOnEscape)
    return () => {
      document.removeEventListener("pointerdown", dismiss)
      document.removeEventListener("focusin", dismiss)
      document.removeEventListener("keydown", leaveOnEscape)
    }
  }, [open])
  return (
    <div className="holder" ref={box}>
      <button type="button" className={className} aria-expanded={open} onClick={() => show(!open)}>
        {label}
        <Icon name="down" size={15} />
      </button>
      {open && <div className="menu">{children(() => show(false))}</div>}
    </div>
  )
}

function Nav() {
  const path = usePathname()
  const { href, wallet, profile } = useDesk()
  const { items, data } = useMine()
  const account = wallet.address
  const now = data?.meta.indexedCloseTime ?? null
  const turns = account ? items.filter((p) => task(p, account, now, profile).turn).length : 0
  const box = useCut<HTMLElement>('[aria-current="page"]')
  return (
    <nav aria-label="Main" ref={box}>
      <Slide className="near" over='a:not([aria-current="page"])' />
      {pages.map(([title, route]) => (
        <Link key={route} href={href(route)} aria-current={path === route ? "page" : undefined}>
          {title}
          {route === "/activity" && turns > 0 && (
            <sup>
              {turns}
              <span className="unseen"> to do</span>
            </sup>
          )}
        </Link>
      ))}
      <span
        className="here"
        aria-hidden="true"
        data-off={!pages.some(([, route]) => route === path)}
      >
        {pages.map(([title, route]) => (
          <span key={route} data-name={title}>
            {route === "/activity" && turns > 0 && <sup data-name={turns} />}
          </span>
        ))}
      </span>
    </nav>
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
  const { status, receipt, preview } = wallet
  const [confirmed, setConfirmed] = useState(new Map<string, Update>())
  const processed = useRef<string | null>(null)
  useEffect(() => {
    if (status !== "confirmed" || !d || !receipt?.id || !receipt.updated) return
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
  }, [receipt, status, d])

  const [reviewed, setReviewed] = useState<Preview | null>(null)
  const [watching, setWatching] = useState(true)
  const [sheet, setSheet] = useState(false)
  const last = useRef({})
  useEffect(() => {
    if (preview) setReviewed(preview)
  }, [preview])
  useEffect(() => {
    if (["idle", "reviewing", "ready"].includes(status)) setWatching(true)
  }, [status])
  // Looking at something else drops a finished review. A sent transaction keeps running.
  function leave() {
    if (status === "signing" || status === "pending") setWatching(false)
    else if (status !== "idle" && status !== "connecting") wallet.reset()
  }
  const open = () => setSheet(matchMedia("(max-width: 960px)").matches)
  const close = () => setSheet(false)
  const turn = useEffectEvent(() => {
    leave()
    close()
  })
  const place = useRef(path)
  useLayoutEffect(() => {
    const before = place.current
    place.current = path
    if (before === path) return
    turn()
    // The new page comes in from the side where it lies in the menu.
    const { dataset } = document.documentElement
    dataset.way = order(path) > order(before) ? "next" : "back"
    const timer = window.setTimeout(() => delete dataset.way, 900)
    return () => {
      window.clearTimeout(timer)
      delete dataset.way
    }
  }, [path])
  useEffect(() => {
    const small = matchMedia("(max-width: 960px)")
    const grow = () => setSheet(false)
    small.addEventListener("change", grow)
    return () => small.removeEventListener("change", grow)
  }, [])

  const busy = ["connecting", "reviewing", "signing", "pending"].includes(status)
  const locked = busy && status !== "pending"
  const href = (page: string) =>
    `${page}${page.includes("?") ? "&" : "?"}${d ? `deployment=${encodeURIComponent(d.deployment)}` : `profile=${profile}`}`
  function choose(next: Profile) {
    const other = deployments.find((item) => item.profile === next)
    const page = path.startsWith("/loans/") ? "/activity" : path
    router.push(
      `${page}?${other ? `deployment=${encodeURIComponent(other.deployment)}` : `profile=${next}`}`,
    )
  }
  const unknown = requested !== null && !d
  // Opened from the landing: do not wait for a market that cannot load, or for one that is slow.
  const stuck = !!error || unknown
  useEffect(() => {
    const timer = window.setTimeout(arrive, stuck ? 0 : 7000)
    return () => window.clearTimeout(timer)
  }, [stuck])
  if (!data && !error) return <Opening />
  return (
    <Desk
      value={{
        ...{ profile, deployment: d, href, wallet, busy, confirmed, reviewed, last },
        ...{ sheet, open, close, watching, leave },
        watch: () => {
          setWatching(true)
          open()
        },
      }}
    >
      <MineProvider key={d?.deployment}>
        <div className="desk" data-sheet={sheet}>
          <a className="skip" href="#desk-content">
            Skip to content
          </a>
          <div className="frame">
            <header className="top" inert={sheet}>
              <Link className="brand" href="/" transitionTypes={["home"]}>
                <Brand />
              </Link>
              <div className="acct">
                <Menu
                  className="net"
                  label={
                    <span>
                      <span>Stellar </span>Testnet{profile === "Accelerated" && " demo"}
                    </span>
                  }
                >
                  {(dismiss) => (
                    <>
                      {modes.map(([mode, title]) => (
                        <button
                          type="button"
                          key={mode}
                          aria-pressed={!unknown && mode === profile}
                          disabled={
                            locked ||
                            (deployments.length > 0 && !deployments.some((i) => i.profile === mode))
                          }
                          onClick={() => {
                            dismiss()
                            if (unknown || mode !== profile) choose(mode)
                          }}
                        >
                          {title}
                        </button>
                      ))}
                      <hr />
                      <Link href="/check">Wallet check</Link>
                      <a href="https://lab.stellar.org/" rel="noreferrer" target="_blank">
                        Stellar Lab
                      </a>
                    </>
                  )}
                </Menu>
                {wallet.address ? (
                  <Menu className="wallet" label={<Address value={wallet.address} />}>
                    {(dismiss) => (
                      <>
                        {wallet.balances ? (
                          <dl className="rows">
                            <Row name="XLM">{units(wallet.balances.xlm)}</Row>
                            <Row name="USDC">{units(wallet.balances.usdc)}</Row>
                          </dl>
                        ) : (
                          <p>
                            Balances unavailable. <Link href="/check">Check your wallet setup</Link>
                          </p>
                        )}
                        <code>{wallet.address}</code>
                        <hr />
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            wallet.disconnect()
                            dismiss()
                          }}
                        >
                          Disconnect
                        </button>
                      </>
                    )}
                  </Menu>
                ) : (
                  <WalletButton className="wallet" />
                )}
              </div>
            </header>
            <div className="notch" inert={sheet}>
              <Nav />
            </div>
            <main key={d?.deployment ?? profile}>
              {stuck ? (
                <>
                  <Intro
                    title={unknown && !error ? "This link has no market" : "Can’t reach the market"}
                    note={
                      unknown && !error
                        ? "Loan numbers only work together with the market they belong to."
                        : "Your loans are still on Stellar, and their deadlines still apply."
                    }
                  />
                  <Left>
                    {error ? (
                      <button type="button" className="again" onClick={retry}>
                        Try again
                      </button>
                    ) : (
                      <Link className="again" href="/borrow">
                        Go to Borrow
                      </Link>
                    )}
                  </Left>
                </>
              ) : (
                children
              )}
            </main>
            <button
              type="button"
              className="veil"
              aria-label="Close details"
              tabIndex={-1}
              onClick={close}
            />
          </div>
        </div>
      </MineProvider>
    </Desk>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Opening />}>
      <Dashboard>{children}</Dashboard>
    </Suspense>
  )
}
