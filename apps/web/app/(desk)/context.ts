"use client"
import type { Deployment, Profile } from "@lumend/shared"
import { createContext, type RefObject, useCallback, useContext, useEffect, useState } from "react"
import type { Meta } from "../data"
import type { Preview, Update, Wallet } from "../wallet"

export const Desk = createContext<{
  profile: Profile
  deployment: Deployment | null
  href: (path: string) => string
  wallet: Wallet
  confirmed: Map<string, Update>
  busy: boolean
  // The last reviewed action. A receipt restored after a reload has none.
  reviewed: Preview | null
  // On small screens the panel is a sheet over the list.
  sheet: boolean
  open: () => void
  close: () => void
  // Whether the panel shows the running transaction. Browsing sets it aside.
  watching: boolean
  watch: () => void
  leave: () => void
  // The number that the panel showed last, so the next one rolls on from it.
  last: RefObject<{ big?: string }>
} | null>(null)

export function useDesk() {
  const desk = useContext(Desk)
  if (!desk) throw new Error("Missing dashboard")
  return desk
}

type Result<T> = { url: string; data?: T; error?: string }

// Coming back to a page within a minute shows its last answer at once, while it refreshes.
const answers = new Map<string | null, { data: unknown; at: number }>()

function recent<T>(url: string | null) {
  const answer = answers.get(url)
  return answer && Date.now() - answer.at < 60000 ? (answer.data as T) : undefined
}

export function useRead<T>(url: string | null, poll = 0) {
  const [result, set] = useState<Result<T>>()
  const [request, reload] = useState(0)
  const retry = useCallback(() => reload((v) => v + 1), [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: Recheck deliberately restarts the bounded request on the same URL.
  useEffect(() => {
    if (!url) return
    const abort = new AbortController()
    let timer: number
    async function update(url: string) {
      try {
        const res = await fetch(url, {
          cache: "no-store",
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(12000)]),
        })
        if (!res.ok) throw new Error(res.status.toString())
        const data: T = await res.json()
        answers.set(url, { data, at: Date.now() })
        if (!abort.signal.aborted) set({ url, data })
      } catch (err) {
        if (!abort.signal.aborted)
          set((previous) => ({
            url,
            data: previous?.url === url ? previous.data : recent<T>(url),
            error:
              err instanceof Error && err.message === "404"
                ? "Record not found."
                : "Could not refresh data. Deadlines still apply.",
          }))
      }
      if (poll && !abort.signal.aborted) timer = window.setTimeout(() => update(url), poll)
    }
    void update(url)
    return () => {
      abort.abort()
      window.clearTimeout(timer)
    }
  }, [url, poll, request])
  // Never commit another deployment or account's cached response to this screen.
  const shown = result?.url === url ? result : { data: recent<T>(url), error: undefined }
  return { retry, data: shown.data, error: shown.error }
}

export function useIndexed<T extends { meta: Meta }>(resource: string | null) {
  const { deployment: d, wallet } = useDesk()
  const refresh = wallet.status === "confirmed" ? wallet.receipt?.hash : ""
  const url =
    d && resource
      ? `/api/${resource}${resource.includes("?") ? "&" : "?"}deployment=${encodeURIComponent(d.deployment)}`
      : null
  const state = useRead<T>(url, 10000)
  const { data } = state
  const { retry } = state
  // Refresh active pages immediately after a wallet confirmation.
  useEffect(() => {
    if (refresh) retry()
  }, [refresh, retry])
  if (
    data &&
    (!d ||
      data.meta.deployment !== d.deployment ||
      data.meta.network !== d.network ||
      data.meta.profile !== d.profile ||
      data.meta.contractId !== d.contractId)
  ) {
    return { retry, data: undefined, error: "This response belongs to a different deployment." }
  }
  return state
}
