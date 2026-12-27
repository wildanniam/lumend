"use client"
import { type ReactNode, useEffect, useRef, ViewTransition } from "react"
import { useDesk } from "./context"
import { Strip, Transaction, useRunning } from "./transaction"

/** A part of a page that fades out over the next page. Leaving the app needs no such thing. */
function Part({ exit = "leave", children }: { exit?: string; children: ReactNode }) {
  return (
    <ViewTransition default="none" exit={{ home: "none", default: exit }}>
      {children}
    </ViewTransition>
  )
}

/** The question or the headline of a page, over both of its columns. */
export function Intro({
  title,
  note,
  children,
}: {
  title: ReactNode
  note?: ReactNode
  // A switch for the list right below it.
  children?: ReactNode
}) {
  const { sheet } = useDesk()
  return (
    <Part>
      <section className="intro" id="desk-content" tabIndex={-1} inert={sheet}>
        <div className="outside">{!sheet && <Strip outside />}</div>
        <h1>{title}</h1>
        {(children || note) && (
          <div className="under">
            {children}
            {note && <p className="sub">{note}</p>}
          </div>
        )}
      </section>
    </Part>
  )
}

export function Left({ children }: { children: ReactNode }) {
  const { sheet } = useDesk()
  return (
    <Part>
      <section className="left" inert={sheet}>
        {children}
      </section>
    </Part>
  )
}

/** One place to understand a choice and approve it. A sheet over the list on small screens. */
export function Panel({
  name,
  title,
  children,
}: {
  name: string
  title?: ReactNode
  children: ReactNode
}) {
  const { sheet, close, wallet } = useDesk()
  const active = useRunning()
  const box = useRef<HTMLElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Start at the top of every new content.
  useEffect(() => {
    for (const part of box.current?.querySelectorAll(".body") ?? []) part.scrollTop = 0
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
    <Part exit="fade-out">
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
        <div className="head">
          {!active && title}
          <button type="button" className="shut" onClick={close}>
            Close
          </button>
        </div>
        <Strip />
        <div className="item" hidden={active}>
          {children}
        </div>
        {active && <Transaction />}
      </aside>
    </Part>
  )
}
