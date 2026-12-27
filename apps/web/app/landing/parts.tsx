"use client"
import Link from "next/link"
import type { ComponentProps, ReactNode } from "react"
import { Icon } from "../(desk)/icons"
import { roll, still } from "../motion"
import { AppLink } from "../splash"
import { useSeen } from "./motion"

/** Go to a section. Links stay in the router's history, and Tab continues from the section. */
export function SectionLink({ href, ...props }: ComponentProps<"a"> & { href: `#${string}` }) {
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onNavigate={() => {
        const section = document.querySelector<HTMLElement>(href)
        section?.focus({ preventScroll: true })
        // The router does not scroll for a second visit to the same section.
        if (location.hash === href) section?.scrollIntoView()
      }}
    />
  )
}

export function Launch() {
  return (
    <AppLink className="go">
      Launch app
      <Icon name="arrow" size={18} />
    </AppLink>
  )
}

/** A headline whose lines rise into view. */
export function Title({ lines }: { lines: string[] }) {
  return (
    <h2>
      {lines.map((line) => (
        <span key={line}>
          <b>{line} </b>
        </span>
      ))}
    </h2>
  )
}

export function Head({
  name,
  lines,
  children,
}: {
  name: string
  lines: string[]
  children?: ReactNode
}) {
  return (
    <div className="head" ref={useSeen<HTMLDivElement>()}>
      <span className="name">{name}</span>
      <Title lines={lines} />
      {children}
    </div>
  )
}

/** A card that rises into view. Cards in one row follow each other. */
export function Card({
  className = "",
  order = 0,
  seen,
  children,
}: {
  className?: string
  order?: number
  seen?: () => void
  children: ReactNode
}) {
  return (
    <article
      className={`card rise ${className}`}
      ref={useSeen<HTMLElement>(seen)}
      style={{ transitionDelay: `${order * 80}ms` }}
    >
      {children}
    </article>
  )
}

export const pace = { duration: 1100, stagger: 60 }

/** A number that rolls up from zero when it comes into view. */
export function Count({ text }: { text: string }) {
  const node = useSeen<HTMLSpanElement>((element) => {
    if (!still()) roll(element, text.replace(/\d/g, "0"), text, pace)
  })
  return (
    <span className="reel" ref={node}>
      {text}
    </span>
  )
}

export function Xlm() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        stroke="currentColor"
        strokeWidth="2.5"
        d="M7.4 18a8.8 8.8 0 0 1 14.3-8.6M24.6 14A8.8 8.8 0 0 1 10.3 22.6M4 19.7 27 8M5 24 28 12.3"
      />
    </svg>
  )
}

export function Lock() {
  return (
    <svg
      className="padlock"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="3" y="7" width="10" height="7" rx="2" />
      <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" />
    </svg>
  )
}
