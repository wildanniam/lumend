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
        // The router skips scrolling for a second visit to the current fragment.
        if (location.hash === href) document.querySelector(href)?.scrollIntoView()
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

// Entrance effects play once. Unobserved scenes are always readable without motion.
export function ScrollScenes() {
  useEffect(() => {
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
      ".lightflow :is(.ls-ocean,.ls-sheet,.ls-dial,.ls-paper,.ls-wordmark)",
    ))
      scenes.observe(scene)
    return () => scenes.disconnect()
  }, [])
  return null
}
