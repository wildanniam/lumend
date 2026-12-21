import Link from "next/link"
import "./check.css"
import WalletCheck from "./wallet-check"

function Mark() {
  return (
    <svg viewBox="0 0 40 40" width="38" height="38" fill="none" aria-hidden="true">
      <rect width="40" height="40" fill="var(--blue)" rx="11" />
      <path d="M10 9h8v14l-8 8zM20 23h12v8H12z" fill="white" />
    </svg>
  )
}

// Fixed geometry keeps the illustration stable across server and client renders.
function Orbit() {
  const radii = Array.from({ length: 72 }, (_, i) => 167 - i / 2)
  return (
    <svg className="orbit" viewBox="0 0 470 390" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="rim" x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".52" stopColor="#b7e8ff" stopOpacity=".78" />
          <stop offset="1" stopColor="#82bdff" stopOpacity=".14" />
        </linearGradient>
      </defs>
      <g transform="translate(224 204) rotate(-31)" stroke="url(#rim)" strokeWidth="1.2">
        {radii.map((radius, i) => (
          <ellipse
            key={radius}
            rx={radius}
            ry={77 + i / 3}
            transform={`translate(${i * 2.2 - 78} 0) rotate(${i * 1.52 - 42})`}
          />
        ))}
      </g>
    </svg>
  )
}

export default function Page() {
  return (
    <div className="preflight">
      <div className="frame mx-auto flex min-h-svh flex-col">
        <header className="flex items-center justify-between">
          <Link href="/app" className="brand flex items-center gap-2.5">
            <Mark />
            Lumend
          </Link>
          <span className="network inline-flex items-center gap-2">
            <span className="dot" />
            Stellar Testnet
          </span>
        </header>
        <main className="flex flex-1 items-center">
          <div className="workspace grid w-full">
            <aside className="relative isolate overflow-hidden">
              <h2>
                Liquidation-free
                <br />
                lending on Stellar.
              </h2>
              <Orbit />
              <div className="pair flex items-center gap-3">
                <span>XLM collateral</span>
                <span className="rule" />
                <span>USDC loans</span>
              </div>
            </aside>
            <WalletCheck />
          </div>
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-3">
          <span>Test assets only</span>
          <div className="flex gap-6">
            <a href="https://lab.stellar.org/" target="_blank" rel="noreferrer">
              Stellar Lab ↗
            </a>
            <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
              USDC faucet ↗
            </a>
          </div>
        </footer>
      </div>
    </div>
  )
}
