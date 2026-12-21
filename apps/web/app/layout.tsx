import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Lumend • Wallet check",
  description: "Check two public Stellar Testnet accounts before a Lumend rehearsal.",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
