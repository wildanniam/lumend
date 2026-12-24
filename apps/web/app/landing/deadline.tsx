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

// Both strokes reference the live chart, including an in-progress price change.
// The expanding plate clips the white stroke exactly at its moving edge.
const trace = (
  <svg viewBox="80 0 835 300" preserveAspectRatio="none" fill="none" aria-hidden="true">
    <use href="#ls-price-curve" />
  </svg>
)

export function Deadline() {
  const section = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = section.current
    const price = root?.previousElementSibling
    const repayment = root?.nextElementSibling
    const chart = price?.querySelector(".ls-ocean")
    const slider = repayment?.querySelector("#ls-repaid")
    if (!root || !price || !repayment || !chart || !slider) return

    // Anchor both ends to the actual controls, including after font or viewport
    // changes. The scroll timeline handles every frame between these positions.
    const observer = new ResizeObserver(() => {
      const stage = root.getBoundingClientRect()
      const plot = chart.getBoundingClientRect()
      const track = slider.getBoundingClientRect()
      root.style.setProperty("--plot-top", `${plot.top - stage.top}px`)
      root.style.setProperty("--plot-height", `${plot.height}px`)
      root.style.setProperty("--plot-left", `${plot.left - stage.left}px`)
      root.style.setProperty("--track-offset", `${stage.bottom - track.top - track.height / 2}px`)
      root.style.setProperty("--track-left", `${track.left - stage.left}px`)
      root.style.setProperty("--track-right", `${stage.right - track.right}px`)
    })
    observer.observe(root)
    observer.observe(chart)
    observer.observe(slider)
    observer.observe(price)
    observer.observe(repayment)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="ls-deadline" ref={section}>
      <div className="ls-stage">
        <div className="ls-ink">{trace}</div>
        <div className="ls-plate">
          <span className="ls-calendar">
            <Calendar />
          </span>
          <div className="ls-date">
            <h2>Day 30</h2>
            <p>Your repayment deadline stays the same.</p>
          </div>
          <div className="ls-term">
            {trace}
            <div className="ls-marks">
              <span>
                Borrowed <b>80 USDC</b>
              </span>
              <span>
                Due <b>82 USDC</b>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
