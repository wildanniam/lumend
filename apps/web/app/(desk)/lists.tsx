"use client"
import { createContext, type ReactNode, useContext, useState } from "react"
import { type Page, type PositionView, positionView } from "../data"
import { useDesk, useIndexed } from "./context"
import { side } from "./numbers"

export function usePage<T>(path: string | null, turn?: () => void) {
  const [at, set] = useState({ path, cursors: [] as string[] })
  // Another list, such as the one of another account, starts at its first page.
  const previous = at.path === path ? at.cursors : []
  const cursor = previous.at(-1)
  const { data, error, retry } = useIndexed<Page<T>>(
    path ? path + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "") : null,
  )
  const next = data?.nextCursor
  const go = (cursors: string[]) => {
    set({ path, cursors })
    turn?.()
  }
  const paging =
    cursor || next ? (
      <div className="paging">
        <button type="button" disabled={!cursor} onClick={() => go(previous.slice(0, -1))}>
          Newer
        </button>
        <span>Page {previous.length + 1}</span>
        <button type="button" disabled={!next} onClick={() => next && go([...previous, next])}>
          Older
        </button>
      </div>
    ) : null
  return { data, error, paging, retry, first: !cursor }
}

/** Newer confirmed receipts replace indexed rows until the index catches up. */
export function useLatest(page?: Page<PositionView>) {
  const { deployment, confirmed } = useDesk()
  return (page?.items ?? []).map((item) => {
    const saved = confirmed.get(`${deployment?.deployment}/${item.id}`)
    if (!saved || saved.position.revision <= BigInt(item.revision)) return item
    return positionView(
      item.id,
      saved.position,
      saved.ledger,
      Math.max(saved.closeTime, page?.meta.indexedCloseTime ?? 0),
    )
  })
}

type Mine = ReturnType<typeof usePage<PositionView>> & { items: PositionView[] }
const Mine = createContext<Mine | null>(null)

/** The account's positions, shared by the menu count and My activity. */
export function MineProvider({ children }: { children: ReactNode }) {
  const { deployment, wallet, confirmed } = useDesk()
  const account = wallet.address
  const page = usePage<PositionView>(
    account ? `activity?view=positions&address=${account}&limit=100` : null,
  )
  const items = useLatest(page.data)
  const { data } = page
  if (data && page.first) {
    // A loan that was just taken or posted belongs here before the index has seen it.
    const oldest = data.nextCursor ? BigInt(data.items.at(-1)?.id ?? 0) : 0n
    for (const [key, saved] of confirmed) {
      const id = key.slice(key.lastIndexOf("/") + 1)
      if (key !== `${deployment?.deployment}/${id}` || BigInt(id) < oldest) continue
      if (!items.some((item) => item.id === id))
        items.push(
          positionView(
            id,
            saved.position,
            saved.ledger,
            Math.max(saved.closeTime, data.meta.indexedCloseTime ?? 0),
          ),
        )
    }
  }
  return <Mine value={{ ...page, items: items.filter((p) => !!side(p, account)) }}>{children}</Mine>
}

export function useMine() {
  const mine = useContext(Mine)
  if (!mine) throw new Error("Missing dashboard")
  return mine
}
