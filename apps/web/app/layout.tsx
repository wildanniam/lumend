import type { Metadata } from "next"
import localFont from "next/font/local"
import { Splash } from "./splash"
import "./globals.css"

const sans = localFont({
  src: "./fonts/dm-sans-latin.woff2",
  weight: "400 800",
  display: "swap",
  variable: "--font-sans-lumend",
})

export const metadata: Metadata = {
  title: "Lumend · Stellar Testnet",
  description: "Liquidation-free lending on Stellar",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>
        {children}
        <Splash />
      </body>
    </html>
  )
}
