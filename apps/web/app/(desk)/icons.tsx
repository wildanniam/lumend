const paths = {
  arrow: "M4 12h16M13 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  check: "M4 12l5 5L20 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  down: "M6 9.5l6 6 6-6",
  next: "M9 5l7 7-7 7",
  lock: "M8 11V8a4 4 0 0 1 8 0v3M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z",
  out: "M7 17L17 7M8 7h9v9",
  slide: "M9 7l-5 5 5 5M15 7l5 5-5 5",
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

export function Mark({ size = 33 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} fill="none" aria-hidden="true">
      <rect width="40" height="40" fill="var(--blue)" rx="11" />
      <path d="M10 9h8v14l-8 8zM20 23h12v8H12z" fill="white" />
    </svg>
  )
}

export function Token({ asset, size = 24 }: { asset: "XLM" | "USDC"; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none">
      <circle cx="16" cy="16" r="16" fill={asset === "XLM" ? "#101626" : "#2775ca"} />
      {asset === "XLM" ? (
        <path
          stroke="white"
          strokeWidth="2.1"
          d="M7.4 18a8.8 8.8 0 0 1 14.3-8.6M24.6 14A8.8 8.8 0 0 1 10.3 22.6M4 19.7 27 8M5 24 28 12.3"
        />
      ) : (
        <path
          stroke="white"
          strokeWidth="1.9"
          strokeLinecap="round"
          d="M11.8 6.2a10.7 10.7 0 0 0 0 19.6m8.4-19.6a10.7 10.7 0 0 1 0 19.6M16 9v1.9m0 10.2V23m3.5-10c-.9-3.4-7.1-2.8-7.1.4 0 3.8 7.3 1.3 7.3 5.2 0 3.2-6.7 3.7-7.6-.1"
        />
      )}
    </svg>
  )
}
