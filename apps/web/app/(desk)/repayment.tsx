"use client"
import { type Profile, type Terms, totalDue } from "@lumend/shared"
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react"
import { Pick } from "../controls"
import { useDesk } from "./context"
import { Arc, Bars, Big } from "./figures"
import { Icon } from "./icons"
import { amount, type Clock, field, near, preview, units } from "./numbers"
import { BigInput, Foot, Label, Note, Row, Sheet } from "./parts"

const cent = 100000n
const parts = [
  [25, "25%"],
  [50, "50%"],
  [75, "75%"],
  [100, "All"],
] as const

type Loan = {
  terms: Terms
  paid?: bigint
  released?: bigint
  action: (payment: bigint | undefined, blocked: string | null) => ReactNode
  children: ReactNode
}

/** A running loan of a borrower: what is left and for how long. Then choose what to pay. */
export function Owed({ time, ends, ...loan }: Loan & { time: Clock; ends: [string, string] }) {
  const [paying, pay] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const returned = useRef(false)
  // The keyboard goes back to where it left.
  useEffect(() => {
    if (!paying && returned.current) button.current?.focus({ preventScroll: true })
    returned.current = paying
  }, [paying])
  if (paying) return <Repay {...loan} back={() => pay(false)} />
  const { terms, paid = 0n, released = 0n } = loan
  return (
    <Sheet
      end={
        <>
          <Note>
            Pay all or part. Every payment frees the same share of your{" "}
            <b>{near(terms.collateral - released)} XLM</b>.
          </Note>
          <button type="button" className="go" ref={button} onClick={() => pay(true)}>
            Repay
            <Icon name="arrow" size={17} />
          </button>
        </>
      }
    >
      <Label>Left to repay</Label>
      <Arc
        {...time}
        value={units(totalDue(terms) - paid)}
        unit={`USDC, ${time.label.toLowerCase()}`}
        ends={ends}
      />
    </Sheet>
  )
}

/** Choose a payment by typing, by share or by dragging across the bars. */
function Repay({
  terms,
  paid = 0n,
  released = 0n,
  title = "Pay any part of",
  back,
  action,
  children,
}: Loan & { title?: string; back?: () => void }) {
  const { busy } = useDesk()
  const total = totalDue(terms)
  const due = total - paid
  const [text, set] = useState(() => field(due))
  const payment = amount(text)
  const result = preview(terms, text, paid, released)
  const releasing = result?.releasing ?? 0n
  const locked = result?.locked ?? terms.collateral - released
  const share = (part: bigint) => Number((part * 10000n) / terms.collateral) / 10000
  const part = (percent: number) => (due * BigInt(percent)) / 100n
  // Whole cents while dragging. The last cent settles the exact balance.
  const choose = (value: bigint) => {
    const next = value - (value % cent)
    set(field(value >= due ? due : next > 0n ? next : 0n))
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const at = Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1)
    choose((total * BigInt(Math.round(at * 10000))) / 10000n - paid)
  }
  const slider = useRef<HTMLDivElement>(null)
  const inside = !!back
  useEffect(() => {
    if (inside) slider.current?.focus({ preventScroll: true })
  }, [inside])
  // A finger that only scrolls past the bars never changes the amount.
  const held = useRef<{ x: number; text: string; live: boolean } | null>(null)
  const blocked = !payment
    ? "Enter an amount"
    : payment > due
      ? `You only owe ${units(due)} USDC`
      : !result
        ? "Enter a little more"
        : null
  return (
    <Sheet
      end={
        <>
          <div className="pair">
            {back && (
              <button type="button" className="go quiet" disabled={busy} onClick={back}>
                Back
              </button>
            )}
            {action(result?.payment, blocked)}
          </div>
          <Foot>{children}</Foot>
        </>
      }
    >
      <div>
        <Label>
          {title} {units(due)} USDC
        </Label>
        <BigInput id="payment" value={text} change={set} label="Payment in USDC" disabled={busy} />
        <Pick
          label="Share of what is left"
          options={parts}
          value={parts.find(([percent]) => payment && payment === part(percent))?.[0]}
          change={(percent) => set(field(part(percent)))}
          disabled={busy}
        />
      </div>
      <div>
        <Label side={locked > 0n ? `${near(locked)} XLM stays locked` : "Nothing left locked"}>
          You get back <b role="status">{near(releasing)} XLM</b>
        </Label>
        <div
          className="drag"
          ref={slider}
          role="slider"
          tabIndex={busy ? -1 : 0}
          aria-label="Payment"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((Number(payment ?? 0n) / Number(due)) * 100)}
          aria-valuetext={`${units(payment ?? 0n)} USDC, ${near(releasing)} XLM back`}
          onPointerDown={(e) => {
            if (busy) return
            const live = e.pointerType === "mouse"
            held.current = { x: e.clientX, text, live }
            e.currentTarget.setPointerCapture(e.pointerId)
            if (live) drag(e)
          }}
          onPointerMove={(e) => {
            const hold = held.current
            if (!hold || (!hold.live && Math.abs(e.clientX - hold.x) < 7)) return
            hold.live = true
            drag(e)
          }}
          onPointerUp={(e) => {
            if (held.current && !held.current.live) drag(e)
            held.current = null
          }}
          onPointerCancel={() => {
            if (held.current) set(held.current.text)
            held.current = null
          }}
          onKeyDown={(e) => {
            const step = { ArrowRight: 1n, ArrowUp: 1n, ArrowLeft: -1n, ArrowDown: -1n }[e.key]
            if (!step || busy) return
            e.preventDefault()
            choose((payment ?? 0n) + (step * total) / 20n)
          }}
        >
          <Bars up={share(released + releasing)} faint={[0, share(released)]}>
            <span className="grip">
              <Icon name="slide" size={18} />
            </span>
          </Bars>
        </div>
      </div>
    </Sheet>
  )
}

const example: Record<Profile, Terms> = {
  Standard: {
    principal: 800000000n,
    collateral: 10000000000n,
    interest: 20000000n,
    term: 30,
    listingSeconds: 86400n,
  },
  Accelerated: {
    principal: 80000000n,
    collateral: 1000000000n,
    interest: 2000000n,
    term: 7,
    listingSeconds: 86400n,
  },
}

/** A loan to play with before there is a real one. It never touches a wallet or the network. */
export function Example() {
  const { profile } = useDesk()
  const terms = example[profile]
  const total = totalDue(terms)
  const [paid, pay] = useState(0n)
  if (paid === total)
    return (
      <Sheet
        end={
          <>
            <button type="button" className="go" onClick={() => pay(0n)}>
              Try again
            </button>
            <Foot>This was an example. Nothing was sent.</Foot>
          </>
        }
      >
        <div>
          <Label done>Example paid off</Label>
          <Big value={units(terms.collateral)} unit="XLM back" />
        </div>
        <Bars up={1} />
        <dl className="rows">
          <Row name="You repaid">{units(total)} USDC</Row>
          <Row name="Still locked">Nothing</Row>
        </dl>
      </Sheet>
    )
  return (
    <Repay
      key={String(paid)}
      terms={terms}
      paid={paid}
      released={(terms.collateral * paid) / total}
      title="Try paying any part of"
      action={(payment, blocked) => (
        <button
          type="button"
          className="go"
          disabled={!payment}
          onClick={() => payment && pay(paid + payment)}
        >
          {blocked ?? `Try paying ${units(payment ?? 0n)} USDC`}
          {!blocked && <Icon name="arrow" size={17} />}
        </button>
      )}
    >
      This is an example. Nothing is sent.
    </Repay>
  )
}
