"use client"
import { type Deployment, TESTNET } from "@lumend/shared"
import { StrKey } from "@stellar/stellar-sdk"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { balances, checkedSignature, type Prepared, prepare, revalidate } from "./chain"
import { keyFor, type Pending, pending, resolve, submit } from "./recovery"
import type { Intent, Wallet, WalletState } from "./types"

export { toPosition } from "../data"
export { readPosition } from "./chain"
export type * from "./types"

const empty: WalletState = {
  status: "idle",
  address: null,
  balances: null,
  error: null,
  preview: null,
  receipt: null,
}
const remember = "lumend:varial"
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Testnet is unavailable. Try again."

async function timeout<T>(action: Promise<T>, ms = 15000): Promise<T> {
  let id: number | undefined
  try {
    return await Promise.race([
      action,
      new Promise<never>((_, reject) => {
        id = window.setTimeout(
          () => reject(Error("Varial timed out. Reconnect and review again.")),
          ms,
        )
      }),
    ])
  } finally {
    window.clearTimeout(id)
  }
}

async function current(request = false) {
  const wallet = await import("@stellar/varial-sdk")
  if (request && !(await wallet.isConnected()).isConnected)
    throw Error("Open the Varial extension on desktop, then try again.")
  const { address, error } = await (request ? wallet.requestAccess() : wallet.getAddress())
  if (error || !address || !StrKey.isValidEd25519PublicKey(address))
    throw Error("Wallet access unavailable. Reconnect a Stellar account.")
  const network = await wallet.getNetwork()
  if (network.error || network.networkPassphrase !== TESTNET.passphrase)
    throw Error("Switch Varial to Stellar Testnet and reconnect.")
  return address
}

export function useWallet(deployment: Deployment | null): Wallet {
  const [state, set] = useState<WalletState>(empty)
  const [retry, retryNow] = useState(0)
  const epoch = useRef(0)
  const prepared = useRef<Prepared | null>(null)
  const { address, status } = state
  const scope = deployment && address ? keyFor(deployment, address) : null
  const busy = useRef(false)
  const tracking = useRef<Pending | null>(null)

  const clearSession = useCallback((address: string | null, error: string | null = null) => {
    ++epoch.current
    busy.current = false
    prepared.current = null
    set({ ...empty, address, error, status: error ? "error" : "idle" })
  }, [])

  async function connect() {
    if (busy.current) return
    busy.current = true
    const ticket = ++epoch.current
    set({ ...empty, status: "connecting" })
    try {
      const who = await timeout(current(true), 60000)
      if (ticket !== epoch.current) return
      localStorage.setItem(remember, "yes")
      clearSession(who)
    } catch (e) {
      if (ticket === epoch.current) clearSession(null, message(e))
    }
  }

  function disconnect() {
    clearSession(null)
    localStorage.removeItem(remember)
  }

  useEffect(() => {
    try {
      if (!localStorage.getItem(remember)) return
    } catch {
      return
    }
    const ticket = epoch.current
    timeout(current())
      .then((who) => {
        if (ticket === epoch.current) clearSession(who)
      })
      .catch(() => {})
  }, [clearSession])

  // Switching the deployment or account invalidates every outstanding review.
  // Reconnect an unresolved hash only in the matching context.
  useLayoutEffect(() => {
    if (!address) return
    ++epoch.current
    tracking.current = null
    prepared.current = null
    busy.current = false
    function resume() {
      if (!deployment || !address) return
      try {
        const receipt = pending(deployment, address, localStorage)
        if (receipt) {
          ++epoch.current
          tracking.current = receipt
          prepared.current = null
          busy.current = false
          set((previous) => ({
            ...empty,
            address,
            status: "pending",
            receipt,
            balances: previous.balances,
          }))
        }
      } catch (e) {
        clearSession(null, message(e))
      }
    }
    set((previous) => ({ ...empty, address, balances: previous.balances }))
    resume()
    const onStorage = (event: StorageEvent) => {
      if (event.key === scope && event.newValue) resume()
    }
    window.addEventListener("storage", onStorage)
    return () => {
      ++epoch.current
      window.removeEventListener("storage", onStorage)
    }
  }, [address, deployment, scope, clearSession])

  useEffect(() => {
    if (!address) return
    let cancelled = false
    let timer: number
    const check = async () => {
      try {
        const who = await timeout(current())
        if (!cancelled && who !== address) clearSession(who)
      } catch (e) {
        if (!cancelled) clearSession(null, message(e))
      }
      if (!cancelled) timer = window.setTimeout(check, 3000)
    }
    timer = window.setTimeout(check, 3000)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [address, clearSession])

  const confirmedHash = status === "confirmed" ? state.receipt?.hash : null
  // biome-ignore lint/correctness/useExhaustiveDependencies: manual recheck and settlement both invalidate balances.
  useEffect(() => {
    if (!address) return
    let cancelled = false
    balances(address)
      .then((value) => {
        if (!cancelled) set((previous) => ({ ...previous, balances: value }))
      })
      .catch(() => {
        if (!cancelled) set((previous) => ({ ...previous, balances: null }))
      })
    return () => {
      cancelled = true
    }
  }, [address, confirmedHash, retry])

  // biome-ignore lint/correctness/useExhaustiveDependencies: a recheck starts a new poll immediately.
  useEffect(() => {
    if (!address || !deployment || !scope || status !== "pending") return
    let stopped = false
    let timer: number
    const poll = async () => {
      try {
        const record = tracking.current
        if (!record) return
        const update = await resolve(deployment, record)
        if (stopped) return
        if (tracking.current?.hash !== record.hash) {
          retryNow((n) => n + 1)
          return
        }
        // Another tab may already have removed the receipt or moved on.
        if (update.status !== "pending") {
          if (pending(deployment, address, localStorage)?.hash === record.hash)
            localStorage.removeItem(scope)
          tracking.current = null
        }
        set((previous) => ({
          ...previous,
          ...update,
          preview: null,
          balances: update.status === "confirmed" ? null : previous.balances,
        }))
        if (update.status !== "pending") return
      } catch {
        if (!stopped)
          set((previous) => ({
            ...previous,
            error: "Confirmation unavailable. Check the saved hash. Deadlines still apply.",
          }))
      }
      if (!stopped) timer = window.setTimeout(poll, 4000)
    }
    void poll()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [address, deployment, scope, status, retry])

  function reset() {
    if (status === "pending" || status === "signing") return
    ++epoch.current
    busy.current = false
    prepared.current = null
    set((previous) =>
      previous.status === "pending"
        ? previous
        : { ...empty, address: previous.address, balances: previous.balances },
    )
  }

  async function recheck() {
    if (status !== "pending") reset()
    retryNow((n) => n + 1)
  }

  async function run(
    mode: "reviewing" | "signing",
    job: (guard: () => Promise<void>, valid: () => void) => Promise<void>,
  ) {
    if (!address || !deployment || status === "pending" || busy.current) return
    const ticket = ++epoch.current
    busy.current = true
    const valid = () => {
      if (ticket !== epoch.current) throw Error("Account or profile changed. Review again.")
    }
    const guard = async () => {
      const who = await timeout(current())
      valid()
      if (who !== address) {
        clearSession(who)
        throw Error("Account changed. Review again.")
      }
      if (pending(deployment, address, localStorage))
        throw Error("Previous transaction still pending. Check activity.")
    }
    set((previous) => ({
      ...previous,
      status: mode,
      error: null,
      receipt: null,
      preview: mode === "signing" ? previous.preview : null,
    }))
    try {
      await job(guard, valid)
    } catch (e) {
      if (ticket === epoch.current) {
        prepared.current = null
        set((previous) => ({ ...previous, status: "error", error: message(e), preview: null }))
      }
    } finally {
      if (ticket === epoch.current) busy.current = false
    }
  }

  async function review(intent: Intent) {
    if (!address || !deployment) return
    await run("reviewing", async (guard, valid) => {
      prepared.current = null
      await guard()
      const result = await prepare(address, deployment, structuredClone(intent))
      valid()
      prepared.current = result
      set((previous) => ({
        ...previous,
        status: "ready",
        preview: result.preview,
        balances: result.balances,
      }))
    })
  }

  async function confirm() {
    const checked = prepared.current
    if (!address || !deployment || !checked || status !== "ready") return
    await run("signing", async (guard, valid) => {
      if (!navigator.locks) throw Error("Use a browser with Web Locks over HTTPS to sign safely.")
      await navigator.locks.request(
        `lumend:sign:${address}`,
        { ifAvailable: true },
        async (lock) => {
          if (!lock) throw Error("Finish the wallet approval in the other tab, then review again.")
          valid()
          const extension = await import("@stellar/varial-sdk")
          await revalidate(address, deployment, checked)
          await guard()
          valid()
          const result = await timeout(
            extension.signTransaction(checked.tx.toXdr(), {
              address,
              networkPassphrase: TESTNET.passphrase,
            }),
            120000,
          )
          valid()
          if (result.error || !result.signedTxXdr)
            throw Error("Signature declined. Nothing was submitted. Review again when ready.")
          if (result.signerAddress !== address) throw Error("Signer changed. Review again.")
          const signed = checkedSignature(address, checked.tx, result.signedTxXdr)
          await revalidate(address, deployment, checked)
          await guard()
          valid()
          prepared.current = null
          await submit(deployment, signed, checked, localStorage, (receipt) => {
            tracking.current = receipt
            set((previous) => ({ ...previous, status: "pending", preview: null, receipt }))
          })
        },
      )
    })
  }
  return { ...state, connect, disconnect, reset, recheck, review, confirm }
}
