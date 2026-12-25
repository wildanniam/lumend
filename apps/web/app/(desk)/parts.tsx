"use client"
import type { Terms } from "@lumend/shared"
import { totalDue } from "@lumend/shared"
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import type { Meta } from "../data"
import { useDesk } from "./context"
import { date, typed, units, valueAt } from "./numbers"

const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties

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

export function Label({ children, side }: { children: ReactNode; side?: ReactNode }) {
  return (
    <p className="lab">
      <span>{children}</span>
      {side && <span>{side}</span>}
    </p>
  )
}

/** Count from the previous large amount to this one. The text always ends on the exact value. */
function Roll({ text }: { text: string }) {
  const node = useRef<HTMLSpanElement>(null)
  const { rolled } = useDesk()
  useLayoutEffect(() => {
    const to = Number(text.replaceAll(",", ""))
    const from = rolled.current
    rolled.current = to
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min((now - start) / 420, 1)
      const value = Math.round(from + (to - from) * (1 - (1 - progress) ** 4))
      if (node.current) node.current.textContent = progress < 1 ? value.toLocaleString() : text
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [text, rolled])
  return <span ref={node}>{text}</span>
}

export function Big({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="big" style={vars({ "--n": value.length })}>
      <Roll text={value} />
      <small>{unit}</small>
    </p>
  )
}

export function Mid({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="mid">
      {value}
      <small>{unit}</small>
    </p>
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

const cells = Array.from({ length: 20 }, (_, i) => i)
// In your hand, about to return, locked, or gone to the other side.
export type Block = "yours" | "back" | "locked" | "gone"

/** Twenty blocks stand for all the XLM in a loan. */
export function Blocks({
  fill,
  motion,
}: {
  fill: (position: number) => Block
  motion?: "lock" | "land"
}) {
  return (
    <div className="blocks" data-motion={motion} aria-hidden="true">
      {cells.map((i) => (
        <i key={i} data-is={fill((i + 0.5) / cells.length)} style={vars({ "--i": i })} />
      ))}
    </div>
  )
}

export function Timeline({ from, to, past = 0 }: { from: string; to: string; past?: number }) {
  return (
    <div>
      <div className="line" aria-hidden="true">
        <i style={{ width: `${past * 100}%` }} />
      </div>
      <p className="ends">
        <span>{from}</span>
        <span>{to}</span>
      </p>
    </div>
  )
}

export function Foot({ children }: { children?: ReactNode }) {
  return <p className="foot">{children}</p>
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
      {checking || !allowed
        ? "Checking on Stellar"
        : wallet.status === "pending" && !quiet
          ? "Waiting for your last transaction"
          : blocked || children}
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

/** The picked row slides to meet the panel and becomes part of it. */
export function List({ children }: { children: ReactNode }) {
  const tab = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = tab.current
    const list = node?.parentElement
    if (!node || !list) return
    function stick() {
      const row = list?.querySelector<HTMLElement>('.row[aria-pressed="true"]')
      if (!node) return
      if (!row) {
        node.hidden = true
        return
      }
      // Appear in place the first time, then slide between rows.
      if (node.hidden) node.style.transition = "none"
      node.hidden = false
      node.style.height = `${row.offsetHeight}px`
      node.style.transform = `translateY(${row.offsetTop}px)`
      void node.offsetWidth
      node.style.transition = ""
    }
    stick()
    const watch = new ResizeObserver(stick)
    watch.observe(list)
    return () => watch.disconnect()
  })
  return (
    <div className="list">
      <div className="tab" ref={tab} hidden aria-hidden="true" />
      {children}
    </div>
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
    <details>
      <summary>What if they don’t repay?</summary>
      <p>
        An example with XLM at 0.06 USDC on the last day. The price can be higher or lower, and
        repayment isn’t guaranteed.
      </p>
      <dl>
        <div>
          <dt>They repay everything</dt>
          <dd>{units(due)} USDC</dd>
        </div>
        <div>
          <dt>They repay nothing, you claim {units(terms.collateral)} XLM</dt>
          <dd>{worth(0n, terms.collateral)}</dd>
        </div>
        {rest < terms.collateral && (
          <div>
            <dt>
              They repay {units(half)} USDC, you claim {units(rest)} XLM
            </dt>
            <dd>{worth(half, rest)}</dd>
          </div>
        )}
      </dl>
    </details>
  )
}
