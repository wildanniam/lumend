"use client"

import { useEffect, useRef } from "react"
import "./deadline.css"

function Calendar() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4M17 3v4M3 10h18m-13 5 3 3 5-5" />
    </svg>
  )
}

export function DueDate() {
  return (
    <span className="ls-due">
      <Calendar />
      Due day 30
    </span>
  )
}

const strands = Array.from({ length: 38 }, (_, i) => i).map((i) => (
  <path
    key={i}
    d={`M-40 ${264 - i * 2} C136 ${260 - i * 4} 145 ${-120 + i * 8} 402 133 S806 ${340 - i * 6} 1060 ${-84 + i * 5}`}
  />
))

function smooth(position: number) {
  const t = Math.max(0, Math.min(1, position))
  return t * t * (3 - 2 * t)
}

export function Deadline() {
  const stage = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const scene = stage.current
    const icon = scene?.querySelector<HTMLElement>(".ls-flight")
    const start = document.querySelector(".ls-ocean .ls-due svg")
    const end = document.querySelector(".ls-sheet .ls-due svg")
    if (!scene || !icon || !start || !end) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")

    // Measure the stationary anchors, never the animated icon. The same path works in reverse.
    const followCalendar = () => {
      const center = scene.getBoundingClientRect()
      const distance = center.top + center.height / 2 - innerHeight / 2
      const target = (distance > 0 ? start : end).getBoundingClientRect()
      const x = target.left + target.width / 2 - (center.left + center.width / 2)
      const y = target.top + target.height / 2 - (center.top + center.height / 2)
      const rest = Math.min(innerHeight * 0.11, 105)
      const travel = Math.abs(y) - rest - Math.min(138, innerHeight * 0.14)
      const t = (Math.abs(distance) - rest) / Math.max(1, travel)
      if (t >= 1) {
        icon.style.opacity = "0"
        return
      }

      // Shrink into the margin before passing text or chart controls, then dock in the badge.
      const rail =
        Math.sign(x) * (center.left + center.width / 2) * (innerWidth <= 680 ? 0.94 : 0.91)
      const out = smooth(t / 0.34)
      const dock = smooth((t - 0.83) / 0.17)
      const dx = rail * out + (x - rail) * dock
      const dy = y * smooth((t - 0.15) / 0.73)
      const size = 1 - out * (innerWidth <= 680 ? 0.71 : 0.64)
      icon.style.transform = `translate(${dx}px,${dy}px) scale(${size})`
      icon.style.opacity = String(1 - dock)
    }

    function syncMotion() {
      window.removeEventListener("scroll", followCalendar)
      window.removeEventListener("resize", followCalendar)
      if (reduced.matches) {
        icon?.removeAttribute("style")
        return
      }
      followCalendar()
      window.addEventListener("scroll", followCalendar, { passive: true })
      window.addEventListener("resize", followCalendar)
    }
    syncMotion()
    reduced.addEventListener("change", syncMotion)
    return () => {
      reduced.removeEventListener("change", syncMotion)
      window.removeEventListener("scroll", followCalendar)
      window.removeEventListener("resize", followCalendar)
    }
  }, [])

  return (
    <div className="ls-deadline">
      <div className="ls-ribbon">
        <svg aria-hidden="true" viewBox="0 0 1000 360" fill="none" preserveAspectRatio="none">
          <defs>
            <linearGradient id="ls-silk">
              <stop stopColor="#155aff" />
              <stop offset=".21" stopColor="#65bcff" />
              <stop offset=".42" stopColor="#fff" stopOpacity="0" />
              <stop offset=".58" stopColor="#fff" stopOpacity="0" />
              <stop offset=".8" stopColor="#70b7ff" />
              <stop offset="1" stopColor="#3261ff" />
            </linearGradient>
          </defs>
          <g stroke="url(#ls-silk)" strokeWidth=".8">
            {strands}
          </g>
        </svg>
      </div>
      <div className="ls-station" ref={stage}>
        <span className="ls-flight">
          <Calendar />
        </span>
      </div>
      <h2>
        Day <em>30</em>
      </h2>
      <p>Your repayment deadline stays the same.</p>
    </div>
  )
}
