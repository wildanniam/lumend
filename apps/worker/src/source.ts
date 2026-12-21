import type { Position, PositionChanged } from "@lumend/shared"

export type Snapshot = { id: bigint; position: Position; ledger: number }
export type IndexedEvent = {
  eventId: string
  txHash: string
  ledger: number
  change: PositionChanged
  raw: { topic: string[]; value: string }
}
export interface Source {
  verify(): Promise<{ head: number; oldest: number }>
  scan(
    start: number,
    end: number,
  ): Promise<{ events: IndexedEvent[]; closeTime: number; cursor: string }>
  lastId(): Promise<bigint>
  snapshots(ids: bigint[]): Promise<Snapshot[]>
}
