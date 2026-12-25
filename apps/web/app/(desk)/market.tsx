"use client"
import { formatUnits, type Term, type Terms, totalDue } from "@lumend/shared"
import { useSearchParams } from "next/navigation"
import { useEffect, useEffectEvent, useState } from "react"
import type { PositionView } from "../data"
import { useDesk } from "./context"
import { useLatest, usePage } from "./lists"
import { amount, duration, near, percentage, typed, units } from "./numbers"
import { Left, Panel } from "./panel"
import { Act, AmountInput, BigInput, Delay, Foot, Freshness, Label, List } from "./parts"
import { PositionPanel } from "./position"

const lengths = [7, 14, 30] as const
type Side = "borrow" | "lend"

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0
const tidy = (value: number) => {
  try {
    return formatUnits(BigInt(Math.round(value * 100)) * 100000n)
  } catch {
    return ""
  }
}
const ratio = (part: string, whole: string) => Number(part) / Number(whole)

/** Terms in line with what is open now. They are a starting point, never a price. */
function suggest(principal: string, open: PositionView[]) {
  const value = Number(formatUnits(amount(principal) ?? 0n))
  if (!value || !open.length) return { lock: "", interest: "" }
  const lock = value * median(open.map((p) => ratio(p.terms.collateral, p.terms.principal)))
  return {
    lock: tidy(lock > 50 ? Math.round(lock / 5) * 5 : lock),
    interest: tidy(value * median(open.map((p) => ratio(p.terms.interest, p.terms.principal)))),
  }
}

/** Set your own terms when nothing on the list fits. */
function Ask({
  side,
  text,
  change,
  open,
  first,
}: {
  side: Side
  text: string
  change: (value: string) => void
  open: PositionView[]
  first: Term
}) {
  const { profile, wallet, deployment, busy } = useDesk()
  const borrow = side === "borrow"
  const [own, setOwn] = useState<{ lock: string; interest: string } | null>(null)
  const [term, setTerm] = useState(first)
  const [hours, setHours] = useState("24")
  const { status } = wallet
  useEffect(() => {
    if (status === "confirmed") setOwn(null)
  }, [status])
  const { lock, interest } = own ?? suggest(text, open)
  const principal = amount(text)
  const collateral = amount(lock)
  const fee = amount(interest)
  const have = borrow ? wallet.balances?.xlm : wallet.balances?.usdc
  const need = borrow ? collateral : principal
  function check(): { terms?: Terms; blocked?: string } {
    if (!deployment) return { blocked: "The Testnet market is offline" }
    if (!principal) return { blocked: "Enter an amount" }
    if (!collateral) return { blocked: "Enter the XLM to lock" }
    if (fee === null) return { blocked: "Enter the interest" }
    if (!/^[1-9][0-9]{0,5}$/.test(hours)) return { blocked: "Enter how long it stays open" }
    if (have !== undefined && need && have < need)
      return { blocked: `You need ${near(need - have)} more ${borrow ? "XLM" : "USDC"}` }
    const terms = {
      principal,
      collateral,
      interest: fee,
      term,
      listingSeconds: BigInt(hours) * 3600n,
    }
    try {
      totalDue(terms)
      return { terms }
    } catch {
      return { blocked: "This amount is too large" }
    }
  }
  const { terms, blocked } = check()
  return (
    <form
      className="item"
      onSubmit={(e) => {
        e.preventDefault()
        if (!terms || !wallet.address || busy) return
        void wallet.review({ action: borrow ? "post_request" : "fund_offer", terms })
      }}
    >
      <div>
        <Label>{borrow ? "You get" : "You lend"}</Label>
        <BigInput id="amount" value={text} change={change} label="Amount in USDC" disabled={busy} />
      </div>
      <div className="set">
        <label htmlFor="lock">
          <span>{borrow ? "You lock" : "They lock"}</span>
          <span>
            <AmountInput
              id="lock"
              label="XLM to lock"
              value={lock}
              disabled={busy}
              change={(lock) => setOwn({ lock, interest })}
            />
            XLM
          </span>
        </label>
        <label htmlFor="interest">
          <span>Interest</span>
          <span>
            <AmountInput
              id="interest"
              label="Interest in USDC"
              value={interest}
              disabled={busy}
              change={(interest) => setOwn({ lock, interest })}
            />
            USDC
          </span>
        </label>
        <fieldset>
          <legend>{borrow ? "Repay in" : "They repay in"}</legend>
          <div className="chips">
            {lengths.map((t) => (
              <button
                key={t}
                type="button"
                disabled={busy}
                aria-pressed={term === t}
                onClick={() => setTerm(t)}
              >
                {duration(profile, t)}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div>
        <Act blocked={blocked}>Post {borrow ? "request" : "offer"}</Act>
        <Foot>
          {open.length
            ? `We suggest terms from current ${borrow ? "offers" : "requests"}. Change any of them. `
            : "Set the terms you want. "}
          Open for{" "}
          <input
            className="hours"
            aria-label="Hours it stays open"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            size={Math.max(hours.length, 2)}
            value={hours}
            disabled={busy}
            onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))}
          />{" "}
          hours, and you can cancel.
        </Foot>
      </div>
    </form>
  )
}

export function Market({ side }: { side: Side }) {
  const { profile, deployment, wallet, open, leave } = useDesk()
  const params = useSearchParams()
  const borrow = side === "borrow"
  const [text, setText] = useState(() => typed(params.get("principal") ?? "", ""))
  const [want, setWant] = useState(() => amount(text) ?? 0n)
  const [term, setTerm] = useState(0)
  const [sort, setSort] = useState(0)
  const [picked, pick] = useState<string | null>(null)
  // Listings found taken here. The index may still show them for a few seconds.
  const [taken, setTaken] = useState<string[]>([])
  const { data, error, retry, paging } = usePage<PositionView>(
    `market?kind=${borrow ? "offers" : "requests"}&limit=100`,
    () => choose(null),
  )
  const listed = useLatest(data).filter(
    (p) => p.rights.accept && p.maker !== wallet.address && !taken.includes(p.id),
  )
  const keys: ((p: PositionView) => number)[] = [
    (p) => Math.abs(Number(BigInt(p.terms.principal) - want)),
    ...(borrow
      ? [
          (p: PositionView) => Number(p.terms.collateral),
          (p: PositionView) => ratio(p.terms.interest, p.terms.principal),
        ]
      : [
          (p: PositionView) => -ratio(p.terms.interest, p.terms.principal),
          (p: PositionView) => -ratio(p.terms.collateral, p.terms.principal),
        ]),
    (p) => p.terms.term,
  ]
  const by = keys[sort] ?? keys[0]
  const rows = listed
    .filter((p) => !term || p.terms.term === term)
    .sort((a, b) => (by ? by(a) - by(b) : 0))
  const loaded = !!data || !!error || !deployment
  const first = rows[0]?.id ?? "ask"
  // Hold the choice while the list refreshes. A new or closer offer must never replace the one
  // that someone is about to approve.
  useEffect(() => {
    if (!picked && loaded) pick(first)
  }, [picked, loaded, first])
  const settle = useEffectEvent(() => {
    const value = amount(text) ?? 0n
    if (value === want) return
    setWant(value)
    setSort(0)
    if (picked !== "ask") pick(null)
  })
  // Let someone finish typing before the list moves.
  // biome-ignore lint/correctness/useExhaustiveDependencies: Every keystroke restarts the wait.
  useEffect(() => {
    const timer = window.setTimeout(() => settle(), 450)
    return () => window.clearTimeout(timer)
  }, [text])
  const { status } = wallet
  const posted = status === "confirmed" && picked === "ask"
  useEffect(() => {
    if (posted) setText("")
  }, [posted])
  const type = (value: string) => {
    setText(value)
    leave()
  }
  const current = picked ?? (loaded ? first : null)
  const choose = (id: string | null) => {
    leave()
    pick(id)
  }
  const seed = data && rows.find((p) => p.id === current)
  const heads = borrow
    ? ["You get", "You lock", "Interest", "Time"]
    : ["You lend", "You earn", "They lock", "Time"]
  return (
    <>
      <Left>
        <h1>
          {borrow ? "I need" : "I can lend"}{" "}
          <label className="fill" htmlFor="want">
            <AmountInput id="want" value={text} change={type} label="Amount in USDC" />
          </label>{" "}
          USDC
        </h1>
        {profile === "Accelerated" && (
          <p className="sub">Demo loans. They run in minutes, so you can see one end.</p>
        )}
        <fieldset className="pick">
          <legend className="unseen">Loan length</legend>
          {[0, ...lengths].map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={t === term}
              onClick={() => {
                setTerm(t)
                choose(null)
              }}
            >
              {t ? duration(profile, t) : "Any length"}
            </button>
          ))}
        </fieldset>
        <Delay meta={data?.meta} error={error} retry={retry} />
        <List>
          {rows.length > 0 && (
            <div className="cols">
              {heads.map((head, i) => (
                <button
                  type="button"
                  key={head}
                  aria-pressed={i === sort}
                  onClick={() => {
                    setSort(i)
                    choose(null)
                  }}
                >
                  {head}
                </button>
              ))}
            </div>
          )}
          {!loaded && <Loading />}
          {loaded && rows.length === 0 && (
            <p className="none">
              {!deployment
                ? "The Testnet market is offline."
                : !data
                  ? `Can’t load ${borrow ? "offers" : "requests"} right now.`
                  : `No one is ${borrow ? "offering" : "asking for"} USDC ${term ? `for ${duration(profile, term)} ` : ""}${paging ? "on this page" : "right now"}.`}
            </p>
          )}
          {rows.map(({ id, terms }) => {
            const interest = (
              <span>
                <span className="m">{borrow ? "Interest" : "Earn"} </span>
                {units(terms.interest)} USDC
                <small>{percentage(BigInt(terms.interest), BigInt(terms.principal))}</small>
              </span>
            )
            const lock = (
              <span>
                <span className="m">{borrow ? "Lock" : "They lock"} </span>
                {units(terms.collateral)} XLM
              </span>
            )
            return (
              <button
                type="button"
                className="row"
                key={id}
                aria-pressed={id === current}
                onClick={() => {
                  choose(id)
                  open()
                }}
              >
                <b>{units(terms.principal)} USDC</b>
                {borrow ? lock : interest}
                {borrow ? interest : lock}
                <span>{duration(profile, terms.term)}</span>
              </button>
            )
          })}
          {loaded && (
            <button
              type="button"
              className="row ask"
              aria-pressed={current === "ask"}
              onClick={() => {
                choose("ask")
                open()
              }}
            >
              <b>
                {rows.length > 0 && "Nothing fits? "}Make your own {borrow ? "request" : "offer"}
              </b>
            </button>
          )}
        </List>
        {paging}
        <Freshness meta={data?.meta} error={error} />
      </Left>
      <Panel name={current ?? ""}>
        {current === "ask" ? (
          <Ask
            key="ask"
            side={side}
            text={text}
            change={type}
            open={listed}
            first={lengths.find((t) => t === term) ?? (profile === "Accelerated" ? 7 : 30)}
          />
        ) : current ? (
          <PositionPanel
            key={current}
            id={current}
            seed={seed && data ? { meta: data.meta, position: seed } : undefined}
            next={() => {
              setTaken([...taken, current])
              choose(null)
            }}
          />
        ) : (
          <Label>Looking for {borrow ? "offers" : "requests"}</Label>
        )}
      </Panel>
    </>
  )
}

export function Loading() {
  return (
    <div className="loading" role="status" aria-label="Loading">
      <i />
      <i />
      <i />
      <i />
    </div>
  )
}
