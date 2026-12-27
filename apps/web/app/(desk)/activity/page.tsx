"use client"
import { totalDue } from "@lumend/shared"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Pick } from "../../controls"
import type { ActivityEvent, PositionView } from "../../data"
import { toPosition } from "../../wallet"
import { useDesk } from "../context"
import { Arc, Bars } from "../figures"
import { Icon } from "../icons"
import { useMine, usePage } from "../lists"
import { Loading } from "../market"
import { date, day, duration, near, share, story, task, units } from "../numbers"
import { Intro, Left, Panel } from "../panel"
import { Delay, explorer, Freshness, Label, List, Row, Sheet } from "../parts"
import { Name, nameOf, PositionPanel } from "../position"
import { Example } from "../repayment"

type Tab = "now" | "history"
const tabs = [
  ["now", "Now"],
  ["history", "History"],
] as const

function Start() {
  const { href } = useDesk()
  return (
    <List>
      <Link className="row two" href={href("/borrow")}>
        <b>Borrow USDC</b>
        <span>Lock XLM and get it back as you repay</span>
        <Icon name="arrow" size={18} />
      </Link>
      <Link className="row two" href={href("/lend")}>
        <b>Lend USDC</b>
        <span>Earn fixed interest</span>
        <Icon name="arrow" size={18} />
      </Link>
    </List>
  )
}

type Props = { account: string; change: (tab: Tab) => void }

function Now({ account, change }: Props) {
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
      data-key={p.id}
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
      <Intro
        title={
          active[0]?.head ??
          (!data ? "My activity" : empty ? "No loans yet" : "Nothing to do right now")
        }
        note={empty && "Pick a side to start, or try a payment on the example."}
      >
        {!empty && <Pick label="Show" options={tabs} value="now" change={change} />}
      </Intro>
      <Left>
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
      </Left>
      <Panel
        name={current ?? ""}
        title={current && <Name id={current}>{seed ? nameOf(seed) : "Loan"}</Name>}
      >
        {current ? (
          <PositionPanel
            key={current}
            id={current}
            seed={seed && data ? { meta: data.meta, position: seed as PositionView } : undefined}
          />
        ) : data ? (
          <Example />
        ) : (
          <Sheet>
            <div>
              <Label>{error ? "Not available" : "Looking for your loans"}</Label>
              {error && <p className="title">Your loans are still on Stellar</p>}
            </div>
            {!error && <Arc />}
          </Sheet>
        )}
      </Panel>
    </>
  )
}

/** One receipt: what moved, and where the loan stood right after it. */
function Past({ e, account }: { e: ActivityEvent; account: string }) {
  const { profile, href } = useDesk()
  const { position } = e
  const p = toPosition(position)
  const [title, note] = story(e, account)
  const name = nameOf(position)
  const locked = p.terms.collateral - p.released - p.claimedXlm
  return (
    <Sheet
      end={
        <div className="pair">
          <Link className="go quiet" href={href(`/loans/${e.positionId}`)}>
            See the {name.toLowerCase()}
          </Link>
          <a className="go" href={explorer(e.txHash)} target="_blank" rel="noreferrer">
            View on Stellar
            <Icon name="out" size={16} />
          </a>
        </div>
      }
    >
      <div>
        <Label>{date(e.timestamp)}</Label>
        <h2 className="title">{title}</h2>
        <p className="sub">{note}</p>
      </div>
      {p.dueAt && (
        <Bars
          up={share(p.released, p.terms)}
          faint={p.claimedXlm ? [share(p.released, p.terms), 1] : undefined}
        />
      )}
      <dl className="rows">
        {p.dueAt ? (
          <>
            <Row name="Repaid by then">
              {units(p.paid)} of {units(totalDue(p.terms))} USDC
            </Row>
            <Row name="Still locked">{near(locked)} XLM</Row>
            <Row name="Deadline">{day(p.dueAt, profile, "long")}</Row>
          </>
        ) : (
          <>
            <Row name="Loan">
              {units(p.terms.principal)} USDC for {duration(profile, p.terms.term)}
            </Row>
            <Row name="Interest">{units(p.terms.interest)} USDC</Row>
            <Row name="Collateral">{units(p.terms.collateral)} XLM</Row>
          </>
        )}
        <Row name="Recorded in ledger">{e.ledger}</Row>
      </dl>
    </Sheet>
  )
}

function History({ account, change }: Props) {
  const { profile, open, leave } = useDesk()
  const { data, error, retry, paging } = usePage<ActivityEvent>(
    `activity?view=events&address=${account}`,
  )
  const [picked, pick] = useState<string | null>(null)
  // The other side's listing is on the loan page. Here it would repeat the row above it.
  const items = (data?.items ?? []).filter((e) => e.revision !== "1" || e.actor === account)
  const current = items.find((e) => e.id === picked) ?? items[0]
  return (
    <>
      <Intro title="What happened">
        <Pick label="Show" options={tabs} value="history" change={change} />
      </Intro>
      <Left>
        <Delay meta={data?.meta} error={error} retry={retry} />
        {!data && !error && <Loading />}
        {items.length === 0 && (data || error) && (
          <p className="none">
            {error && !data ? "Can’t load your history right now." : "Nothing here yet."}
          </p>
        )}
        {items.length > 0 && (
          <List>
            <div className="grp">
              <p>Newest first</p>
              {items.map((e) => {
                const [title, note] = story(e, account)
                return (
                  <button
                    type="button"
                    className="row"
                    key={e.id}
                    data-key={e.id}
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
            </div>
          </List>
        )}
        {paging}
        <Freshness meta={data?.meta} error={error} />
      </Left>
      <Panel
        name={current?.positionId ?? ""}
        title={current && <Name id={current.positionId}>{nameOf(current.position)}</Name>}
      >
        {current ? (
          <div className="item" key={current.id}>
            <Past e={current} account={account} />
          </div>
        ) : (
          <Sheet>
            <Label>{data ? "No receipts yet" : "Looking for receipts"}</Label>
            {!data && !error && <Arc />}
          </Sheet>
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
        <Intro
          title="Your loans show up here"
          note="Connect your wallet to see them, or try a payment on the example."
        />
        <Left>
          <Start />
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
