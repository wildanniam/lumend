"use client"
import { type ReactNode, useEffect, useRef } from "react"
import { useDesk } from "./context"
import { Strip, Transaction } from "./transaction"

export function Left({ children }: { children: ReactNode }) {
  const { sheet } = useDesk()
  return (
    <section className="left" id="desk-content" tabIndex={-1} inert={sheet}>
      <div className="outside">{!sheet && <Strip outside />}</div>
      {children}
    </section>
  )
}

/** One place to understand a choice and approve it. A sheet over the list on small screens. */
export function Panel({ name, children }: { name: string; children: ReactNode }) {
  const { sheet, close, watching, wallet } = useDesk()
  const box = useRef<HTMLElement>(null)
  const active = watching && ["ready", "signing", "pending", "confirmed"].includes(wallet.status)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Start at the top of every new content.
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0
  }, [name, active])
  // A finished step takes its button away. Keep the keyboard here instead of at the top of the page.
  const ran = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Every step of a transaction counts.
  useEffect(() => {
    if ((active || ran.current) && document.activeElement === document.body)
      box.current?.focus({ preventScroll: true })
    ran.current = active
  }, [active, wallet.status])
  const opened = useRef(false)
  useEffect(() => {
    if (sheet) box.current?.focus({ preventScroll: true })
    else if (opened.current)
      document.querySelector<HTMLElement>('.desk .row[aria-pressed="true"]')?.focus()
    opened.current = sheet
  }, [sheet])
  return (
    <aside
      className="panel"
      ref={box}
      tabIndex={-1}
      aria-label="Details"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return
        if (wallet.status === "ready") wallet.reset()
        else close()
      }}
    >
      <button type="button" className="shut" onClick={close}>
        Close
      </button>
      <Strip />
      <div className="item" hidden={active}>
        {children}
      </div>
      {active && <Transaction />}
    </aside>
  )
}
