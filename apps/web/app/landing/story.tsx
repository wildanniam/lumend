"use client"

import Link from "next/link"
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react"

// Keep fragment entries in the App Router history, and move Tab to the section the user chose.
export function SectionLink({
  href,
  ...props
}: ComponentProps<"a"> & { href: "#intro" | "#demo" | "#faq" | "#how" | "#receipt" }) {
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onNavigate={() => {
        // A focusable wrapper would take focus from the mobile menu before a WebKit tap lands.
        const target = href === "#intro" ? ".lm-nav .lm-logo" : href
        document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
      }}
    />
  )
}

export function Header({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const panel = menu.current
    if (!open || !panel) return
    const mobile = window.matchMedia("(max-width: 680px)")
    const close = () => setOpen(false)
    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !panel?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        close()
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close()
        trigger.current?.focus({ preventScroll: true })
      }
    }
    panel
      .querySelector<HTMLAnchorElement>(mobile.matches ? "a" : "a:not(.mobile)")
      ?.focus({ preventScroll: true })
    panel.addEventListener("click", close)
    mobile.addEventListener("change", close)
    document.addEventListener("pointerdown", outside)
    document.addEventListener("focusin", outside)
    document.addEventListener("keydown", onEscape)
    return () => {
      panel.removeEventListener("click", close)
      mobile.removeEventListener("change", close)
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("focusin", outside)
      document.removeEventListener("keydown", onEscape)
    }
  }, [open])

  const toggle = {
    "aria-expanded": open,
    "aria-controls": "markets",
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      trigger.current = event.currentTarget
      setOpen(!open)
    },
  }

  return (
    <header className="lm-nav">
      {children}
      <nav className="lm-navlinks" aria-label="Main">
        <SectionLink href="#how">How it works</SectionLink>
        <button type="button" {...toggle}>
          Markets
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="m5 8 5 5 5-5"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <SectionLink href="#faq">FAQ</SectionLink>
      </nav>
      <SectionLink className="lm-network" href="#receipt" aria-label="View Stellar Testnet loans">
        <svg viewBox="0 0 32 32" aria-hidden="true" fill="none">
          <path
            stroke="currentColor"
            strokeWidth="2.4"
            d="M7.4 18a8.8 8.8 0 0 1 14.3-8.6M24.6 14A8.8 8.8 0 0 1 10.3 22.6M4 19.7 27 8M5 24 28 12.3"
          />
        </svg>
        <div>
          <span>Stellar </span>Testnet
        </div>
      </SectionLink>
      <button type="button" className="lm-burger" aria-label="Menu" {...toggle}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <path
            d="M3 8H19M3 14H19"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.75"
          />
        </svg>
      </button>
      <nav ref={menu} className="lm-menu" aria-label="Markets" id="markets" hidden={!open}>
        <SectionLink className="mobile" href="#how">
          How it works
        </SectionLink>
        <Link href="/borrow" prefetch={false}>
          Borrow USDC <span aria-hidden="true">↗</span>
        </Link>
        <Link href="/lend" prefetch={false}>
          Lend USDC <span aria-hidden="true">↗</span>
        </Link>
        <SectionLink className="mobile" href="#faq">
          FAQ
        </SectionLink>
      </nav>
    </header>
  )
}

// Join the cut in the hero to the starting price marker, even when the layout stacks.
const strands = Array.from({ length: 17 }, (_, i) => i - 8)

export function LightBridge() {
  const bridge = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = bridge.current
    const hero = document.querySelector<HTMLElement>(".lm-page")
    const cut = hero?.querySelector<SVGPathElement>(".ls-light-tip")
    const ocean = svg?.parentElement?.querySelector<HTMLElement>(".ls-ocean")
    const spark = svg?.querySelector<SVGPathElement>(".ls-guidelight")
    if (!svg || !cut || !hero || !ocean || !spark) return

    const paths = svg.querySelectorAll("g path")
    const connect = () => {
      const frame = svg.getBoundingClientRect()
      const w = frame.width
      const matrix = cut.getScreenCTM()
      if (!w || !matrix) return
      const end = ocean.getBoundingClientRect()
      const ey = end.top - frame.top + 0.24 * end.height
      const point = cut
        .getPointAtLength(cut.getTotalLength() * (w > 680 ? 0.179 : 0.225))
        .matrixTransform(matrix)
      const x = point.x - frame.left,
        y = point.y - frame.top
      paths.forEach((path, index) => {
        const offset = (index - 8) * 0.0035 * w
        const d = `M${x} ${y} C${x - 0.16 * w} ${y + 0.116 * w + offset} ${0.067 * w + offset} ${0.062 * w} ${0.06 * w + offset * 0.41} ${0.14 * w} S${-0.09 * w + offset} ${ey} ${0.08 * w} ${ey}`
        path.setAttribute("d", d)
        if (!offset) spark.setAttribute("d", d)
      })
    }
    const size = new ResizeObserver(connect)
    size.observe(hero)
    size.observe(svg)
    size.observe(ocean)

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    // Keep offscreen content readable and let each illustration run its entrance only once.
    const scenes = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue
          target.setAttribute("data-arrived", "")
          scenes.unobserve(target)
        }
      },
      { threshold: 0.18 },
    )
    for (const scene of document.querySelectorAll(
      ".lightflow :is(.ls-stacks,.ls-dial,.ls-paper,.ls-finish)",
    )) {
      scenes.observe(scene)
    }
    const visible = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || reduced.matches) return
        for (const animation of spark.getAnimations()) animation.cancel()
        spark.animate(
          [
            { strokeDashoffset: "1.1", opacity: 0 },
            { strokeDashoffset: "1", opacity: 1, offset: 0.13 },
            { strokeDashoffset: ".05", opacity: 1, offset: 0.85 },
            { strokeDashoffset: "-.11", opacity: 0 },
          ],
          { duration: 1060, easing: "cubic-bezier(.44,.12,.32,.93)" },
        )
      },
      { threshold: 0.19 },
    )
    visible.observe(ocean)
    return () => {
      size.disconnect()
      scenes.disconnect()
      visible.disconnect()
    }
  }, [])
  return (
    <svg className="ls-bridge" fill="none" aria-hidden="true" ref={bridge}>
      <defs>
        <linearGradient id="ls-spark" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#bfdcff" stopOpacity=".08" />
          <stop offset=".42" stopColor="#6eacff" stopOpacity=".42" />
          <stop offset=".86" stopColor="#2771ff" stopOpacity=".21" />
          <stop offset="1" stopColor="#2571ff" stopOpacity=".76" />
        </linearGradient>
      </defs>
      <g stroke="url(#ls-spark)">
        {strands.map((index) => (
          <path
            key={index}
            strokeWidth={index === 0 ? 1.9 : 0.66}
            opacity={index === 0 ? 0.86 : 0.44}
          />
        ))}
      </g>
      <path
        className="ls-guidelight"
        pathLength="1"
        stroke="#488eff"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  )
}
