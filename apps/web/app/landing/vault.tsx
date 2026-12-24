"use client"

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { Token } from "../(desk)/icons"
import core from "./cut/core.webp"
import north from "./cut/north.webp"
import back from "./cut/orbit-back.webp"
import front from "./cut/orbit-front.webp"
import south from "./cut/south.webp"
import "./vault.css"

const layers = { south, back, core, front, north }

export default function Vault() {
  const root = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    const vault = root.current
    if (!vault) return
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)")
    // Scroll opens the cut along its physical axis. Pointer movement only changes the viewing angle.
    const update = () => {
      const rect = vault.getBoundingClientRect()
      const travel = Math.min(1, Math.max(0, -rect.top / rect.height))
      vault.style.setProperty("--travel", String(travel))
    }
    const observe = new IntersectionObserver(([entry]) => {
      window.removeEventListener("scroll", update)
      vault.toggleAttribute("data-offscreen", !entry?.isIntersecting)
      if (entry?.isIntersecting && motion.matches) {
        update()
        window.addEventListener("scroll", update, { passive: true })
      }
    })
    observe.observe(vault)
    return () => {
      observe.disconnect()
      window.removeEventListener("scroll", update)
    }
  }, [])

  return (
    <button
      type="button"
      className="lm-vault"
      ref={root}
      aria-label="Example loan details"
      aria-pressed={expanded}
      aria-describedby={expanded ? "loan-preview" : undefined}
      onClick={() => setExpanded(!expanded)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setExpanded(false)
      }}
      onPointerMove={({ currentTarget, clientX, clientY, pointerType }) => {
        if (pointerType !== "mouse" || !window.matchMedia("(any-hover: hover)").matches) return
        const bounds = currentTarget.getBoundingClientRect()
        currentTarget.style.setProperty(
          "--turn",
          String((clientX - bounds.left) / bounds.width - 0.5),
        )
        currentTarget.style.setProperty(
          "--pitch",
          String((clientY - bounds.top) / bounds.height - 0.5),
        )
      }}
      onPointerLeave={({ currentTarget }) => {
        currentTarget.style.removeProperty("--turn")
        currentTarget.style.removeProperty("--pitch")
      }}
    >
      <span className="lm-orbits" aria-hidden="true">
        <svg aria-hidden="true" viewBox="0 0 600 500" fill="none">
          <g transform="rotate(-25 300 235)">
            <ellipse
              cx="300"
              cy="235"
              rx="270"
              ry="147"
              stroke="#6393fc"
              strokeOpacity=".46"
              strokeWidth=".8"
            />
            <ellipse
              cx="300"
              cy="235"
              rx="286"
              ry="165"
              stroke="#4184f7"
              strokeOpacity=".65"
              strokeDasharray="1 6"
            />
            <ellipse
              className="lm-current"
              cx="300"
              cy="235"
              rx="270"
              ry="147"
              pathLength="100"
              stroke="#2362ff"
              strokeLinecap="round"
              strokeDasharray="0.4 2 7 40.6"
              strokeWidth="2"
            />
            <circle cx="30" cy="235" r="4" fill="#1a64ff" stroke="white" strokeWidth="1.5" />
            <circle cx="570" cy="235" r="4" fill="#1a64ff" stroke="white" strokeWidth="1.5" />
          </g>
        </svg>
      </span>
      <span className="lm-orb">
        <span className="lm-spindle">
          {Object.entries(layers).map(([part, src]) => (
            <Image
              key={part}
              src={src}
              data-part={part}
              alt=""
              unoptimized
              loading="eager"
              draggable={false}
            />
          ))}
        </span>
      </span>
      <span className="lm-badges" id="loan-preview">
        <span className="lm-badge lm-deposit">
          <Token asset="XLM" />
          <span>
            <small>Lock</small>1,000 XLM
          </span>
        </span>
        <span className="lm-badge lm-payout">
          <Token asset="USDC" />
          <span>
            <small>Borrow</small>80 USDC
          </span>
        </span>
      </span>
    </button>
  )
}
