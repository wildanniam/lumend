const paths = {
  overview:
    "M5 3h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm11 0h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zm11 0h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z",
  panel: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm4 0v16",
  layers: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  lab: "M9 3h6M10 3v6L4 19a1.3 1.3 0 0 0 1 2h14a1.3 1.3 0 0 0 1-2L14 9V3M7 14h10",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.3",
  unlock: "M7 10V7a5 5 0 0 1 9.9-1M5 10h14v11H5zM12 14v3",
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
