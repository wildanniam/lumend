"use client"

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

// The same lines pass behind the calendar and through its expanding blue surface.
const strands = Array.from({ length: 36 }, (_, i) => i).map((i) => (
  <path
    key={i}
    d={`M-40 ${418 + i * 4} C160 ${20 + i * 9} 212 ${157 + i * 5} 487 304 S816 ${580 - i * 12} 1040 ${50 + i * 3}`}
  />
))

export function Deadline() {
  return (
    <div className="ls-deadline">
      <div className="ls-stage">
        <svg
          className="ls-current"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <g id="ls-strands">{strands}</g>
          </defs>
          <use href="#ls-strands" />
        </svg>
        <div className="ls-plate">
          <svg
            className="ls-current"
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
          >
            <use href="#ls-strands" />
          </svg>
          <span className="ls-calendar">
            <Calendar />
          </span>
          <div className="ls-date">
            <h2>Day 30</h2>
            <p>Your repayment deadline stays the same.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
