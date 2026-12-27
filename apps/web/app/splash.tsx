"use client"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react"
import { bright, segment } from "./(desk)/figures"
import { count, ease, still, vars } from "./motion"
import "./splash.css"

type Trip = { from: string; go: () => void; ready: Promise<void> }

const swing = "cubic-bezier(0.65, 0, 0.2, 1)"
// Past the edges of the window, so the corners stay round on the way there.
const full = "inset(-40px -40px -40px -40px round 40px)"
const pause = (time: number) => new Promise((done) => setTimeout(done, time))
const days = count(30)

// The landing starts a trip and the app ends it. Both are pages under the same splash.
let begin: ((button: HTMLElement, go: () => void) => void) | undefined
let end: (() => void) | undefined

/** The app has something to show, so the splash can make room for it. */
export const arrive = () => end?.()

/** The part of the window that a box takes, as a shape to cut the blue page to. */
function cut({ top, right, bottom, left }: DOMRect, radius: string) {
  const sides = [top, innerWidth - right, innerHeight - bottom, left].map((side) => `${side}px`)
  return `inset(${sides.join(" ")} round ${radius})`
}

/** A move that ends exactly on another box. */
function onto(node: Element, target: DOMRect) {
  const box = node.getBoundingClientRect()
  const [x, y] = [target.left - box.left, target.top - box.top]
  return `translate(${x}px, ${y}px) scale(${target.width / box.width})`
}

/** The blue page clears into the sky of the app and its arc lands on the panel. On a phone it sinks. */
async function open(splash: HTMLElement) {
  const find = (part: string, inside: ParentNode = splash) => inside.querySelector(part)
  const [page, arc, mark] = [".page", ".days", ".mark"].map((part) => find(part))
  const desk = document.querySelector(".desk")
  const logo = desk && find(".brand svg", desk)
  if (!page || !arc || !mark || !logo) return
  const wide = matchMedia("(min-width: 961px)").matches
  const spot = wide ? find(".panel .arc svg", desk) : null
  // Where they land, measured before anything moves.
  const home = onto(mark, logo.getBoundingClientRect())
  const seat = spot && onto(arc, spot.getBoundingClientRect())
  splash.dataset.away = "true"

  const enter = (parts: string, from: Keyframe, delay: number, gap = 0, pseudoElement?: string) => {
    for (const [i, part] of desk.querySelectorAll(parts).entries()) {
      const options = {
        duration: 700,
        delay: delay + i * gap,
        easing: ease,
        pseudoElement,
      } as const
      part.animate([from, {}], { ...options, fill: "backwards" })
    }
  }
  const low = { opacity: 0, translate: "0 48px" }
  enter(".notch", { translate: `0 ${wide ? -100 : 100}%` }, 300)
  enter(".acct", { opacity: 0 }, 300)
  // The sheet waits until the arc, as white as it is, has crossed its place.
  enter("main", low, 380, 0, "::before")
  enter(wide ? ".panel" : ".left", low, 380)
  enter("h1, .under, .cols, .row, .fresh", { opacity: 0, translate: "0 24px" }, 440, 32)
  enter(".tab", { scale: "0 1" }, 740)
  enter(".hover", { opacity: 0 }, 740)
  enter(".panel :is(.head, .lab, .big, .ends, .note, .rows, .go, .foot)", { opacity: 0 }, 620, 45)
  const move = (
    part: Element,
    to: PropertyIndexedKeyframes,
    duration: number,
    over?: Element | null,
  ) => {
    // What it lands on takes over from there.
    over?.animate([{ visibility: "hidden" }, { visibility: "hidden" }], duration)
    return part.animate(to, { duration, easing: swing, fill: "forwards" }).finished
  }
  page.animate({ opacity: 0 }, { duration: 420, fill: "forwards", pseudoElement: "::before" })
  await Promise.all([
    move(mark, { transform: home }, 620, logo),
    seat
      ? move(arc, { transform: seat }, 720, spot)
      : move(arc, { opacity: 0, transform: "translateY(20vh)" }, 460),
  ])
}

/** A blue page that grows out of the button, while the app loads behind it. */
export function Splash() {
  const path = usePathname()
  const box = useRef<HTMLDivElement>(null)
  const [trip, plan] = useState<Trip | null>(null)
  const start = useEffectEvent((button: HTMLElement, go: () => void) => {
    if (trip) return
    const from = cut(button.getBoundingClientRect(), getComputedStyle(button).borderRadius)
    const ready = new Promise<void>((done) => {
      end = done
    })
    plan({ from, go, ready })
  })
  useEffect(() => {
    begin = (button, go) => start(button, go)
    return () => {
      begin = undefined
    }
  }, [])
  // Going back before the app has opened.
  useEffect(() => {
    if (path === "/") plan(null)
  }, [path])
  useEffect(() => {
    const splash = box.current
    const page = splash?.querySelector(".page")
    if (!trip || !splash || !page) return
    const { from, go, ready } = trip
    let left = false
    async function play(splash: HTMLElement, page: Element) {
      page.animate({ opacity: [0, 1] }, 90)
      const time = { duration: 560, easing: swing, fill: "forwards" } as const
      await page.animate({ clipPath: [from, full] }, time).finished
      if (left) return
      go()
      await Promise.all([ready, pause(980)])
      if (left) return
      await open(splash)
      if (!left) plan(null)
    }
    // An animation that is taken away with its page never finishes.
    play(splash, page).catch(() => {})
    return () => {
      left = true
    }
  }, [trip])
  if (!trip) return null
  return (
    <div className="splash" ref={box}>
      <div className="page" style={{ clipPath: trip.from }}>
        <div className="days">
          <svg viewBox="-164 -164 328 164" aria-hidden="true">
            {days.map((i) => (
              <path
                key={i}
                d={segment(i, days.length)}
                style={vars({ "--i": i, "--light": bright(i, days.length) })}
              />
            ))}
          </svg>
        </div>
        <p role="status">Getting live offers from Stellar</p>
      </div>
      <svg className="mark" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="11" />
        <path d="M10 9h8v14l-8 8z" />
        <path d="M20 23h12v8H12z" />
      </svg>
    </div>
  )
}

/** Opens the app through the splash. A new tab, no script or reduced motion opens it directly. */
export function AppLink({ className, children }: { className: string; children: ReactNode }) {
  const router = useRouter()
  const link = useRef<HTMLAnchorElement>(null)
  const warm = () => router.prefetch("/borrow")
  return (
    <Link
      className={className}
      href="/borrow"
      prefetch={false}
      ref={link}
      onPointerEnter={warm}
      onFocus={warm}
      onNavigate={(e) => {
        if (!link.current || !begin || still()) return
        e.preventDefault()
        warm()
        begin(link.current, () => router.push("/borrow"))
      }}
    >
      {children}
    </Link>
  )
}
