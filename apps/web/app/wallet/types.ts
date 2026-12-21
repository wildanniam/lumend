import type { Position, Terms } from "@lumend/shared"

export type Intent =
  | { action: "post_request" | "fund_offer"; terms: Terms }
  | { action: "repay"; id: string; position: Position; amount: bigint }
  | {
      action: "accept" | "cancel" | "refund" | "withdraw_usdc" | "claim_remaining"
      id: string
      position: Position
    }

export type Transfer = { from: string; to: string; asset: "XLM" | "USDC"; amount: bigint }
export type Preview = { fee: bigint; expiresAt: number; transfers: Transfer[]; intent: Intent }
export type Update = { position: Position; ledger: number; closeTime: number }
export type Receipt = {
  hash: string
  action: Intent["action"]
  id: string | null
  revision: string | null
  ledger: number | null
  updated?: Update
}
export type Balances = { xlm: bigint; usdc: bigint }
export type WalletStatus =
  "idle" | "connecting" | "reviewing" | "ready" | "signing" | "pending" | "confirmed" | "error"
export type WalletState = {
  address: string | null
  balances: Balances | null
  status: WalletStatus
  error: string | null
  preview: Preview | null
  receipt: Receipt | null
}
export type Wallet = WalletState & {
  connect(): Promise<void>
  disconnect(): void
  review(intent: Intent): Promise<void>
  confirm(): Promise<void>
  reset(): void
  recheck(): Promise<void>
}
