"use client"
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react"
import { Slide } from "../controls"
import { AppLink } from "../splash"
import { clamp, smooth, span, uncovered, useFrame, useMouse } from "./motion"
import { SectionLink, Xlm } from "./parts"

export type Side = "borrow" | "lend"
const Sides = createContext<{ side: Side; setSide: (side: Side) => void } | null>(null)

/** The side of the example offers. The menu and the section both choose it. */
export function useSide() {
  const sides = useContext(Sides)
  if (!sides) throw new Error("Missing landing")
  return sides
}

// The opening plays once per visit, not again after coming back from the app.
let opened = false

/** The page inside its white frame. The frame lets go as soon as the visitor scrolls. */
export function Stage({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const [side, setSide] = useState<Side>("borrow")
  const [again] = useState(() => opened)
  const last = useRef({ y: 0, up: false, frame: "" })
  useMouse()
  useEffect(() => {
    opened = true
  }, [])
  useFrame(() => {
    const node = root.current
    if (!node) return
    const l = last.current
    if (Math.abs(scrollY - l.y) > 2) {
      l.up = scrollY < l.y
      l.y = scrollY
    }
    const top = 1 - smooth(clamp(scrollY / (innerHeight * 0.38)))
    const frame = Math.max(top, smooth(span(uncovered(), 0.45, 1))).toFixed(3)
    if (frame !== l.frame) {
      l.frame = frame
      node.style.setProperty("--frame", frame)
      node.dataset.away = String(Number(frame) < 0.35)
    }
    // Make room for the headline while it scrolls past the menu.
    node.dataset.tuck = String(scrollY > 48 && !l.up && scrollY < innerHeight * 0.66)
  })
  return (
    <Sides value={{ side, setSide }}>
      <div className="landing" ref={root} data-again={again}>
        <div className="frame" aria-hidden="true">
          <i />
        </div>
        {children}
      </div>
    </Sides>
  )
}

const box = <rect width="40" height="40" rx="11" fill="white" />
const left = <path d="M10 9h8v14l-8 8z" fill="var(--blue)" />
const right = <path d="M20 23h12v8H12z" fill="var(--blue)" />

/** The mark comes together on a blue page, then flies to its place in the header. */
export function Opening() {
  return (
    <div className="opening">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        {box}
        {left}
        {right}
      </svg>
    </div>
  )
}

const links = [
  ["#how", "How it works"],
  ["#market", "Borrow", "borrow"],
  ["#market", "Lend", "lend"],
  ["#faq", "FAQ"],
] as const

export function Header() {
  const { side, setSide } = useSide()
  const [here, setHere] = useState("")
  const enter = useEffectEvent((entries: IntersectionObserverEntry[]) => {
    for (const { target, isIntersecting } of entries)
      setHere((now) => (isIntersecting ? `#${target.id}` : now === `#${target.id}` ? "" : now))
  })
  useEffect(() => {
    // A section is current while it crosses one line, a bit above the middle of the window.
    const watch = new IntersectionObserver((entries) => enter(entries), {
      rootMargin: "-42% 0px -57% 0px",
    })
    for (const [href] of links) {
      const section = document.querySelector(href)
      if (section) watch.observe(section)
    }
    return () => watch.disconnect()
  }, [])
  return (
    <header>
      <SectionLink className="brand" href="#hero" aria-label="Lumend home">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          {box}
          {left}
          {right}
        </svg>
        Lumend
      </SectionLink>
      <nav aria-label="Main">
        <Slide className="glide" rest="[aria-current]" over="a:not(.app)" />
        {links.map(([href, name, of]) => (
          <SectionLink
            key={name}
            href={href}
            aria-current={here === href && (!of || of === side) ? "location" : undefined}
            onClick={() => of && setSide(of)}
          >
            {name}
          </SectionLink>
        ))}
        <AppLink className="app">Launch app</AppLink>
      </nav>
      <span className="net">
        <Xlm />
        Stellar Testnet
      </span>
    </header>
  )
}
