"use client"
import { type Terms, totalDue } from "@lumend/shared"
import { type ReactNode, type SyntheticEvent, useEffect, useRef, useState } from "react"
import { Slide } from "../controls"
import type { Meta } from "../data"
import { ease, still, vars } from "../motion"
import { useDesk } from "./context"
import { Icon } from "./icons"
import { date, typed, units, valueAt } from "./numbers"

export function Address({ value }: { value: string }) {
  return (
    <code title={value}>
      {value.slice(0, 4)}…{value.slice(-4)}
    </code>
  )
}

export function explorer(hash: string) {
  return `https://stellar.expert/explorer/testnet/tx/${encodeURIComponent(hash)}`
}

/** Everything in the panel has the same order: the amount, what it means, then the next step. */
export function Sheet({ end, children }: { end?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="body">{children}</div>
      {end && <div className="end">{end}</div>}
    </>
  )
}

export function Label({
  children,
  side,
  done,
}: {
  children: ReactNode
  side?: ReactNode
  done?: boolean
}) {
  return (
    <p className="lab">
      <span>
        {done && <Icon name="check" size={16} />}
        {children}
      </span>
      {side && <span>{side}</span>}
    </p>
  )
}

export function Row({
  name,
  note,
  children,
}: {
  name: ReactNode
  note?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <dt>
        {name}
        {note && <small>{note}</small>}
      </dt>
      <dd>{children}</dd>
    </div>
  )
}

type AmountProps = {
  id: string
  value: string
  change: (value: string) => void
  label: string
  disabled?: boolean
}

/** An input exactly as wide as its digits. The hidden copy in the label sets the width. */
export function AmountInput({ id, value, change, label, disabled }: AmountProps) {
  return (
    <span className="sized" data-value={value || "0"}>
      <input
        id={id}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={value}
        disabled={disabled}
        onChange={(e) => change(typed(e.target.value, value))}
      />
    </span>
  )
}

export function BigInput(props: AmountProps) {
  return (
    <p className="big" style={vars({ "--n": props.value.length || 1 })}>
      <label htmlFor={props.id}>
        <AmountInput {...props} />
      </label>
      <small>USDC</small>
    </p>
  )
}

/** What a choice means, in one or two sentences right above its button. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>
}

export function Foot({ children }: { children?: ReactNode }) {
  return children ? <p className="foot">{children}</p> : null
}

export function WalletButton({ className = "go" }: { className?: string }) {
  const { wallet, busy } = useDesk()
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={() => void wallet.connect()}
    >
      {wallet.status === "connecting" ? "Connecting…" : "Connect wallet"}
    </button>
  )
}

/** Opens a review. A missing wallet, a short balance or unverified data comes first. */
export function Act({
  children,
  run,
  blocked,
  allowed = true,
  quiet,
}: {
  children: ReactNode
  run?: () => void
  blocked?: string | false | null
  allowed?: boolean
  quiet?: boolean
}) {
  const { wallet, busy } = useDesk()
  const [asked, ask] = useState(false)
  const checking = asked && wallet.status === "reviewing"
  if (!wallet.address) return quiet ? null : <WalletButton />
  const text =
    checking || !allowed
      ? "Checking on Stellar"
      : wallet.status === "pending" && !quiet
        ? "Waiting for your last transaction"
        : blocked
  return (
    <button
      type={run ? "button" : "submit"}
      className={quiet ? "go quiet" : "go"}
      disabled={busy || !allowed || !!blocked}
      onClick={() => {
        ask(true)
        run?.()
      }}
    >
      {(checking || !allowed) && <span className="spin" />}
      {text || children}
      {!text && !quiet && <Icon name="arrow" size={17} />}
    </button>
  )
}

const current = (meta?: Meta, error?: string) => meta?.freshness === "current" && !error

/** One line under a list: which ledger the figures come from. */
export function Freshness({ meta, error }: { meta?: Meta; error?: string }) {
  if (!meta) return null
  return (
    <p className="fresh">
      {current(meta, error) && `Up to date · ledger ${meta.indexedThrough}`}
      {meta.historyCoverage === "partial" && " Some earlier receipts are missing."}
    </p>
  )
}

/** A warning above a list while its figures lag behind Stellar. */
export function Delay({ meta, error, retry }: { meta?: Meta; error?: string; retry: () => void }) {
  if ((!meta && !error) || current(meta, error)) return null
  return (
    <div className="late" role="status">
      <p>
        {meta?.indexedCloseTime
          ? `Live data is delayed. Last update ${date(meta.indexedCloseTime)}. Deadlines still run on Stellar.`
          : (error ?? "Waiting for the first update from Stellar.")}
      </p>
      <button type="button" onClick={retry}>
        Check again
      </button>
    </div>
  )
}

/** Rows glide to their new places. The picked one becomes part of the panel next to it. */
export function List({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const places = useRef(new Map<string, number>())
  useEffect(() => {
    const next = new Map<string, number>()
    for (const row of box.current?.querySelectorAll<HTMLElement>("[data-key]") ?? []) {
      const key = row.dataset.key ?? ""
      const top = row.offsetTop
      const moved = (places.current.get(key) ?? top) - top
      if (moved && !still())
        row.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], {
          duration: 520,
          easing: ease,
        })
      next.set(key, top)
    }
    places.current = next
  })
  // The picked row joins the panel, so it is never cut off by the end of the sheet.
  const picked = useRef<Element | null>(null)
  useEffect(() => {
    const row = box.current?.querySelector('.row[aria-pressed="true"]') ?? null
    if (row && row !== picked.current)
      row.scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" })
    picked.current = row
  })
  return (
    <div className="list" ref={box}>
      <Slide className="hover" over='.row:not([aria-pressed="true"])' />
      <Slide className="tab" rest='.row[aria-pressed="true"]' />
      {children}
    </div>
  )
}

/** More detail on request. What opens is brought into view, since the panel has its own scroll. */
export function More({ title, children }: { title: string; children: ReactNode }) {
  function show({ currentTarget: node }: SyntheticEvent<HTMLElement>) {
    if (node.matches("[open]"))
      node.scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" })
  }
  return (
    <details onToggle={show} onTransitionEnd={show}>
      <summary>{title}</summary>
      {children}
    </details>
  )
}

export function Outcomes({ terms }: { terms: Terms }) {
  const due = totalDue(terms)
  const half = due / 2n
  const rest = terms.collateral - (terms.collateral * half) / due
  // An illustration for the lender, never a price feed or a liquidation trigger.
  const worth = (paid: bigint, xlm: bigint) => {
    const value = valueAt(xlm, 600000n)
    return value === null || value + paid > 9223372036854775807n
      ? "Unavailable"
      : `${units(value + paid)} USDC`
  }
  return (
    <More title="What if they don’t repay?">
      <p>
        An example with XLM at 0.06 USDC on the last day. The price can be higher or lower, and
        repayment isn’t guaranteed.
      </p>
      <dl>
        <Row name="They repay everything">{units(due)} USDC</Row>
        <Row name={`They repay nothing, you claim ${units(terms.collateral)} XLM`}>
          {worth(0n, terms.collateral)}
        </Row>
        {rest < terms.collateral && (
          <Row name={`They repay ${units(half)} USDC, you claim ${units(rest)} XLM`}>
            {worth(half, rest)}
          </Row>
        )}
      </dl>
    </More>
  )
}
