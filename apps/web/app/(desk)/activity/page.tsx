"use client"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import type { ActivityEvent, PositionView } from "../../data"
import { useDesk } from "../context"
import { useMine, usePage } from "../lists"
import { Loading } from "../market"
import { date, day, story, task } from "../numbers"
import { Left, Panel } from "../panel"
import { Delay, explorer, Foot, Freshness, Label, List } from "../parts"
import { PositionPanel } from "../position"
import { Example } from "../repayment"

const name = (p: ActivityEvent["position"]) => (p.acceptedAt ? "Loan" : p.kind)

type Tab = "now" | "history"

function Tabs({ tab, change }: { tab: Tab; change: (tab: Tab) => void }) {
  return (
    <div className="pick">
      {(["now", "history"] as const).map((name) => (
        <button type="button" key={name} aria-pressed={tab === name} onClick={() => change(name)}>
          {name === "now" ? "Now" : "History"}
        </button>
      ))}
    </div>
  )
}

function Start() {
  const { href } = useDesk()
  return (
    <List>
      <Link className="row two" href={href("/borrow")}>
        <b>Borrow USDC</b>
        <span>Lock XLM and get it back as you repay</span>
      </Link>
      <Link className="row two" href={href("/lend")}>
        <b>Lend USDC</b>
        <span>Earn fixed interest</span>
      </Link>
    </List>
  )
}

function Now({ account, change }: { account: string; change: (tab: Tab) => void }) {
  const { profile, open, leave } = useDesk()
  const { data, error, retry, paging, items } = useMine()
  const asked = useSearchParams().get("loan")
  const [picked, pick] = useState(asked)
  const now = data?.meta.indexedCloseTime ?? null
  const list = items
    .map((p) => ({ p, ...task(p, account, now, profile) }))
    .sort((a, b) => a.rank - b.rank || Number(a.p.dueAt ?? 0) - Number(b.p.dueAt ?? 0))
  const active = list.filter((item) => !item.done)
  // A loan that just closed stays until another one is chosen.
  const shown = list.filter((item) => !item.done || item.p.id === picked)
  const first = active[0]?.p.id
  // Hold the choice while the list refreshes, as on the market.
  useEffect(() => {
    if (!picked && first) pick(first)
  }, [picked, first])
  const current = picked ?? first
  const seed = data && items.find((p) => p.id === current)
  const groups = [
    ["Your turn", shown.filter((item) => item.turn)],
    ["Nothing to do", shown.filter((item) => !item.turn && !item.done)],
    ["Closed", shown.filter((item) => item.done)],
  ] as const
  const row = ({ p, title, when, note }: (typeof list)[number]) => (
    <button
      type="button"
      className="row"
      key={p.id}
      aria-pressed={p.id === current}
      onClick={() => {
        leave()
        pick(p.id)
        open()
      }}
    >
      <b>{title}</b>
      <span>{when}</span>
      <span className="q">{note}</span>
    </button>
  )
  const empty = !!data && items.length === 0 && !paging
  return (
    <>
      <Left>
        <div className="act">
          <h1>
            {active[0]?.head ??
              (!data ? "My activity" : empty ? "No loans yet" : "Nothing to do right now")}
          </h1>
          {empty ? (
            <p className="sub">Pick a side to start, or try a payment on the example.</p>
          ) : (
            <Tabs tab="now" change={change} />
          )}
          <Delay meta={data?.meta} error={error} retry={retry} />
          {!data && !error && <Loading />}
          {!data && error && <p className="none">Can’t load your loans right now.</p>}
          {data && active.length === 0 && <Start />}
          {shown.length > 0 && (
            <List>
              {groups.map(
                ([name, items]) =>
                  items.length > 0 && (
                    <div className="grp" key={name}>
                      <p>{name}</p>
                      {items.map(row)}
                    </div>
                  ),
              )}
            </List>
          )}
          {paging}
          <Freshness meta={data?.meta} error={error} />
        </div>
      </Left>
      <Panel name={current ?? ""}>
        {current ? (
          <PositionPanel
            key={current}
            id={current}
            seed={seed && data ? { meta: data.meta, position: seed as PositionView } : undefined}
          />
        ) : data ? (
          <Example />
        ) : (
          <div>
            <Label>{error ? "Not available" : "Looking for your loans"}</Label>
            {error && <p className="mid">Your loans are still on Stellar</p>}
          </div>
        )}
      </Panel>
    </>
  )
}

function History({ account, change }: { account: string; change: (tab: Tab) => void }) {
  const { profile, open, leave, href } = useDesk()
  const { data, error, retry, paging } = usePage<ActivityEvent>(
    `activity?view=events&address=${account}`,
  )
  const [picked, pick] = useState<string | null>(null)
  // The other side's listing is on the loan page. Here it would repeat the row above it.
  const items = (data?.items ?? []).filter((e) => e.revision !== "1" || e.actor === account)
  const current = items.find((e) => e.id === picked) ?? items[0]
  const [title, note] = current ? story(current, account) : ["", ""]
  return (
    <>
      <Left>
        <div className="act">
          <h1>What happened</h1>
          <Tabs tab="history" change={change} />
          <Delay meta={data?.meta} error={error} retry={retry} />
          {!data && !error && <Loading />}
          {items.length === 0 && (data || error) && (
            <p className="none">
              {error && !data ? "Can’t load your history right now." : "Nothing here yet."}
            </p>
          )}
          {items.length > 0 && (
            <List>
              {items.map((e) => {
                const [title, note] = story(e, account)
                return (
                  <button
                    type="button"
                    className="row"
                    key={e.id}
                    aria-pressed={e === current}
                    onClick={() => {
                      leave()
                      pick(e.id)
                      open()
                    }}
                  >
                    <b>{title}</b>
                    <span>{day(e.timestamp, profile, "short")}</span>
                    <span className="q">{note}</span>
                  </button>
                )
              })}
            </List>
          )}
          {paging}
          <Freshness meta={data?.meta} error={error} />
        </div>
      </Left>
      <Panel name={current?.id ?? ""}>
        {current ? (
          <div className="item fade" key={current.id}>
            <div>
              <Label>{date(current.timestamp)}</Label>
              <h2 className="mid tall">{title}</h2>
            </div>
            <div>
              <Label>{name(current.position)}</Label>
              <p className="mid">{note}</p>
            </div>
            <div>
              <a className="go" href={explorer(current.txHash)} target="_blank" rel="noreferrer">
                View on Stellar
              </a>
              <Link className="go quiet" href={href(`/loans/${current.positionId}`)}>
                See the {name(current.position).toLowerCase()}
              </Link>
              <Foot>The receipt is public. Anyone can check it.</Foot>
            </div>
          </div>
        ) : (
          <Label>{data ? "No receipts yet" : "Looking for receipts"}</Label>
        )}
      </Panel>
    </>
  )
}

export default function Activity() {
  const { wallet, leave } = useDesk()
  const [tab, setTab] = useState<Tab>("now")
  if (!wallet.address)
    return (
      <>
        <Left>
          <div className="act">
            <h1>Your loans show up here</h1>
            <p className="sub">Connect your wallet to see them, or try a payment on the example.</p>
            <Start />
          </div>
        </Left>
        <Panel name="example">
          <Example />
        </Panel>
      </>
    )
  const change = (next: Tab) => {
    leave()
    setTab(next)
  }
  const Page = tab === "now" ? Now : History
  return <Page key={wallet.address} account={wallet.address} change={change} />
}
