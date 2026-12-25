"use client"
import { type Profile, type Terms, totalDue } from "@lumend/shared"
import { type PointerEvent, type ReactNode, useState } from "react"
import { useDesk } from "./context"
import { amount, day, duration, field, near, preview, units } from "./numbers"
import { BigInput, Blocks, Foot, Label, Mid, Timeline } from "./parts"

const cent = 100000n

/** Choose a payment by typing, by share or by dragging across the blocks. */
export function Repay({
  terms,
  paid = 0n,
  released = 0n,
  title = "You pay",
  time,
  action,
  children,
}: {
  terms: Terms
  paid?: bigint
  released?: bigint
  title?: string
  time: ReactNode
  action: (payment: bigint | undefined, blocked: string | null) => ReactNode
  children: ReactNode
}) {
  const { busy } = useDesk()
  const total = totalDue(terms)
  const due = total - paid
  const [text, set] = useState(() => field(due))
  const payment = amount(text)
  const result = preview(terms, text, paid, released)
  const releasing = result?.releasing ?? 0n
  const locked = result?.locked ?? terms.collateral - released
  const share = (part: bigint) => Number((part * 10000n) / terms.collateral) / 10000
  const back = share(released)
  const next = share(released + releasing)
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
  const blocked = !payment
    ? "Enter an amount"
    : payment > due
      ? `You only owe ${units(due)} USDC`
      : !result
        ? "Enter a little more"
        : null
  return (
    <>
      <div>
        <Label side={`${units(due)} USDC left`}>{title}</Label>
        <BigInput id="payment" value={text} change={set} label="Payment in USDC" disabled={busy} />
        <div className="chips">
          {[25n, 50n, 75n, 100n].map((percent) => {
            const part = (due * percent) / 100n
            return (
              <button
                type="button"
                key={String(percent)}
                disabled={busy || part === 0n}
                aria-pressed={payment === part}
                onClick={() => set(field(part))}
              >
                {percent === 100n ? "All" : `${percent}%`}
              </button>
            )
          })}
        </div>
      </div>
      <div>
        <Label>You get back</Label>
        <div role="status">
          <Mid value={near(releasing)} unit="XLM" />
        </div>
        <div
          className="drag"
          role="slider"
          tabIndex={busy ? -1 : 0}
          aria-label="Payment"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((Number(payment ?? 0n) / Number(due)) * 100)}
          aria-valuetext={`${units(payment ?? 0n)} USDC, ${near(releasing)} XLM back`}
          onPointerDown={(e) => {
            if (busy) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag(e)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e)
          }}
          onKeyDown={(e) => {
            const step = { ArrowRight: 1n, ArrowUp: 1n, ArrowLeft: -1n, ArrowDown: -1n }[e.key]
            if (!step || busy) return
            e.preventDefault()
            choose((payment ?? 0n) + (step * total) / 20n)
          }}
        >
          <Blocks fill={(x) => (x < back ? "yours" : x < next ? "back" : "locked")} />
        </div>
        <p className="key">
          {locked > 0n ? `${near(locked)} XLM still locked after this` : "Nothing left locked"}
        </p>
      </div>
      {time}
      <div>
        {action(result?.payment, blocked)}
        <Foot>{children}</Foot>
      </div>
    </>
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
  const released = (terms.collateral * paid) / total
  const done = paid === total
  const time = (
    <div>
      <Label>{duration(profile, terms.term)} left</Label>
      <Timeline
        from={profile === "Standard" ? "Today" : "Now"}
        to={
          profile === "Standard"
            ? day(Date.now() / 1000 + terms.term * 86400, profile, "long")
            : `In ${terms.term} minutes`
        }
      />
    </div>
  )
  if (done)
    return (
      <>
        <div>
          <Label>Example paid off</Label>
          <Mid value={units(terms.collateral)} unit="XLM back" />
        </div>
        <div>
          <Label>Nothing left locked</Label>
          <Blocks fill={() => "yours"} motion="land" />
        </div>
        <div>
          <button type="button" className="go" onClick={() => pay(0n)}>
            Try again
          </button>
          <Foot>This was an example. Nothing was sent.</Foot>
        </div>
      </>
    )
  return (
    <Repay
      key={String(paid)}
      terms={terms}
      paid={paid}
      released={released}
      title="Try a payment"
      time={time}
      action={(payment, blocked) => (
        <button
          type="button"
          className="go"
          disabled={!payment}
          onClick={() => payment && pay(paid + payment)}
        >
          {blocked ?? `Try paying ${units(payment ?? 0n)} USDC`}
        </button>
      )}
    >
      This is an example. Nothing is sent.
    </Repay>
  )
}
