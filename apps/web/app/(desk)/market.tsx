"use client"
import { isTerm, MAX_TERM, type Terms, totalDue } from "@lumend/shared"
import { useSearchParams } from "next/navigation"
import { useEffect, useEffectEvent, useState } from "react"
import { Pick } from "../controls"
import type { PositionView } from "../data"
import { arrive } from "../splash"
import { useDesk } from "./context"
import { Arc } from "./figures"
import { Icon } from "./icons"
import { useLatest, usePage } from "./lists"
import { amount, duration, field, near, percentage, typed, units } from "./numbers"
import { Intro, Left, Panel } from "./panel"
import {
  Act,
  AmountInput,
  BigInput,
  Delay,
  Foot,
  Freshness,
  Label,
  List,
  Row,
  Sheet,
} from "./parts"
import { Name, PositionPanel } from "./position"

type Side = "borrow" | "lend"

// Each option of the filter ends where the next one starts.
const spans = [
  [7, "1–7"],
  [30, "8–30"],
  [MAX_TERM, "31+"],
] as const

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0
const tidy = (value: number) => {
  try {
    return field(BigInt(Math.round(value * 100)) * 100000n)
  } catch {
    return ""
  }
}
const ratio = (part: string, whole: string) => Number(part) / Number(whole)

/** Terms in line with what is open now. They are a starting point, never a price. */
function suggest(principal: string, open: PositionView[]) {
  const value = Number(amount(principal) ?? 0n) / 1e7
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
  first: number
}) {
  const { profile, wallet, deployment, busy } = useDesk()
  const borrow = side === "borrow"
  const [own, setOwn] = useState<{ lock: string; interest: string } | null>(null)
  const [length, setLength] = useState(String(first))
  const [hours, setHours] = useState("24")
  const { status } = wallet
  useEffect(() => {
    if (status === "confirmed") setOwn(null)
  }, [status])
  const { lock, interest } = own ?? suggest(text, open)
  const principal = amount(text)
  const collateral = amount(lock)
  const fee = amount(interest)
  const term = Number(length)
  const have = borrow ? wallet.balances?.xlm : wallet.balances?.usdc
  const need = borrow ? collateral : principal
  const unit = profile === "Standard" ? "days" : "minutes"
  function check(): { terms?: Terms; blocked?: string } {
    if (!deployment) return { blocked: "The Testnet market is offline" }
    if (!principal) return { blocked: "Enter an amount" }
    if (!collateral) return { blocked: "Enter the XLM to lock" }
    if (fee === null) return { blocked: "Enter the interest" }
    if (!term) return { blocked: "Enter how long the loan runs" }
    if (!isTerm(term)) return { blocked: `The longest is ${duration(profile, MAX_TERM)}` }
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
  const input = (
    id: string,
    label: string,
    value: string,
    change: (value: string) => void,
    unit: string,
  ) => (
    <label htmlFor={id}>
      <AmountInput id={id} label={label} value={value} disabled={busy} change={change} /> {unit}
    </label>
  )
  return (
    <form
      className="item"
      onSubmit={(e) => {
        e.preventDefault()
        if (!terms || !wallet.address || busy) return
        void wallet.review({ action: borrow ? "post_request" : "fund_offer", terms })
      }}
    >
      <Sheet
        end={
          <>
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
          </>
        }
      >
        <div>
          <Label>{borrow ? "You get" : "You lend"}</Label>
          <BigInput
            id="amount"
            value={text}
            change={change}
            label="Amount in USDC"
            disabled={busy}
          />
        </div>
        <dl className="rows set">
          <Row name={borrow ? "Repay in" : "They repay in"}>
            {input(
              "length",
              `Loan length in ${unit}`,
              length,
              (value) => setLength(value.replace(/\D/g, "").slice(0, 5)),
              term === 1 ? unit.slice(0, -1) : unit,
            )}
          </Row>
          <Row name={borrow ? "You lock" : "They lock"}>
            {input("lock", "XLM to lock", lock, (lock) => setOwn({ lock, interest }), "XLM")}
          </Row>
          <Row name="Interest">
            {input(
              "interest",
              "Interest in USDC",
              interest,
              (interest) => setOwn({ lock, interest }),
              "USDC",
            )}
          </Row>
          <Row name={borrow ? "You repay" : "They repay"}>
            {terms ? `${units(totalDue(terms))} USDC` : "–"}
          </Row>
        </dl>
      </Sheet>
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
    .filter((p) => !term || spans.find(([most]) => p.terms.term <= most)?.[0] === term)
    .sort((a, b) => (by ? by(a) - by(b) : 0))
  const span = spans.find(([most]) => most === term)
  const short = profile === "Standard" ? "days" : "min"
  const loaded = !!data || !!error || !deployment
  const first = rows[0]?.id ?? "ask"
  useEffect(() => {
    if (loaded) arrive()
  }, [loaded])
  // Connecting a wallet can show that the chosen listing is one's own.
  const own = !!data?.items.some((p) => p.id === picked && p.maker === wallet.address)
  // Hold the choice while the list refreshes. A new or closer offer must never replace the one
  // that someone is about to approve.
  useEffect(() => {
    if ((!picked || own) && loaded) pick(first)
  }, [picked, own, loaded, first])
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
      <Intro
        title={
          <>
            {borrow ? "I need" : "I can lend"}{" "}
            <label className="fill" htmlFor="want">
              <AmountInput id="want" value={text} change={type} label="Amount in USDC" />
            </label>{" "}
            USDC
          </>
        }
        note={
          profile === "Accelerated" && "Demo loans. They run in minutes, so you can see one end."
        }
      >
        <Pick
          label="Loan length"
          options={[
            [0, "Any"] as const,
            ...spans.map(([most, name]) => [most, `${name} ${short}`] as const),
          ]}
          value={term}
          change={(t) => {
            setTerm(t)
            choose(null)
          }}
        />
      </Intro>
      <Left>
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
                  <Icon name="down" size={13} />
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
                  : `No one is ${borrow ? "offering" : "asking for"} USDC ${span ? `for ${span[1]} ${short} ` : ""}${paging ? "on this page" : "right now"}.`}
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
                data-key={id}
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
              <Icon name="arrow" size={18} />
            </button>
          )}
        </List>
        {paging}
        <Freshness meta={data?.meta} error={error} />
      </Left>
      <Panel
        name={current ?? ""}
        title={
          current && current !== "ask" && <Name id={current}>{borrow ? "Offer" : "Request"}</Name>
        }
      >
        {current === "ask" ? (
          <Ask
            key="ask"
            side={side}
            text={text}
            change={type}
            open={listed}
            first={term === MAX_TERM ? 60 : term || (profile === "Accelerated" ? 5 : 30)}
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
          <Sheet>
            <Label>Looking for {borrow ? "offers" : "requests"}</Label>
            <Arc />
          </Sheet>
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
