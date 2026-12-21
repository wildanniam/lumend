const paths = {
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  borrow: "M19 5 5 19M5 8v11h11",
  lend: "M5 19 19 5M19 16V5H8",
  activity: "M3 10a9 9 0 1 1 1 6M3 4v6h6m3-3v6l3 2",
  wallet: "M20 7H6a2 2 0 0 1 0-4h12v4M4 5v13a2 2 0 0 0 2 2h15V7m0 4h-5v5h5",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  check: "M4 12l5 5L20 6",
  plus: "M12 4v16M4 12h16",
  refresh: "M4 11a8 8 0 1 1 2 7M4 4v7h7",
  back: "M20 12H4m6-6-6 6 6 6",
  lock: "M7 10V7a5 5 0 0 1 10 0v3m-13 0h16v11H4zM12 14v3",
  close: "M5 5l14 14M5 19 19 5",
  down: "M6 9l6 6 6-6",
}

export function Icon({ name, size = 19 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function Mark() {
  return (
    <svg viewBox="0 0 40 40" width="33" height="33" fill="none" aria-hidden="true">
      <rect width="40" height="40" fill="var(--blue)" rx="11" />
      <path d="M10 9h8v14l-8 8zM20 23h12v8H12z" fill="white" />
    </svg>
  )
}

// Four equal segments give the example a physical scale. All exact amounts
// appear in text, including partial segments and base-unit rounding.
export function Collateral({ fraction }: { fraction: number }) {
  return (
    <svg viewBox="0 0 238 218" aria-hidden="true" className="plates">
      <defs>
        <linearGradient id="plate" x2=".95" y2=".5">
          <stop stopColor="#e2ff9e" />
          <stop offset="1" stopColor="#b5ed76" />
        </linearGradient>
        <linearGradient id="held" x2=".9" y2=".6">
          <stop stopColor="#90deff" stopOpacity=".96" />
          <stop offset="1" stopColor="#4c8bff" stopOpacity=".8" />
        </linearGradient>
        <pattern id="strokes" width="3.8" height="3.8" patternUnits="userSpaceOnUse">
          <path d="M1 0v4" stroke="white" strokeOpacity=".42" strokeWidth=".85" />
        </pattern>
      </defs>
      {[3, 2, 1, 0].map((i) => {
        const unlocked = Math.min(1, Math.max(0, fraction * 4 - i))
        return (
          <g key={i} transform={`translate(119 ${79 + i * 21})`}>
            <g style={{ transform: `translateY(${-22 * unlocked}px)` }} className="plate">
              <path
                d="M-93 0v11q0 4 7 7l78 36q8 4 16 0l78-36q7-3 7-7V0"
                fill={unlocked ? "#7fc469" : "#2151de"}
                stroke="#dfffff"
                strokeWidth="1"
              />
              <path d="M-93 0v11q0 4 7 7l78 36q8 4 16 0l78-36q7-3 7-7V0" fill="url(#strokes)" />
              <path
                d="M-86-6 -9-43Q0-47 9-43L86-6Q100 0 86 6L9 43Q0 47-9 43L-86 6Q-100 0-86-6Z"
                fill="url(#held)"
                stroke="#c4e7ff"
              />
              <path
                d="M-86-6 -9-43Q0-47 9-43L86-6Q100 0 86 6L9 43Q0 47-9 43L-86 6Q-100 0-86-6Z"
                fill="url(#plate)"
                opacity={unlocked}
                stroke="white"
                strokeWidth="1.4"
              />
              {!i && (
                <g
                  transform="scale(1 .52)"
                  stroke={unlocked ? "#346339" : "white"}
                  strokeWidth="5.5"
                  fill="none"
                >
                  <path d="M-29 8A30 30 0 0 1 27-13L-39 20M29-8A30 30 0 0 1-27 13L39-20" />
                </g>
              )}
            </g>
          </g>
        )
      })}
    </svg>
  )
}
