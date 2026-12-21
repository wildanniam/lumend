"use client"
import Link from "next/link"
import { useState } from "react"
import { type ActivityEvent, type Page, type PositionView, positionView } from "../data"
import { useDesk, useIndexed } from "./context"
import { Icon, Token } from "./icons"
import { date, duration, nextAction, percentage, side, state, timeLeft, units } from "./numbers"
import { Address, Evidence, ReceiptArt } from "./parts"
import { Spotlight } from "./spotlight"
import "./markets.css"

function usePage<T>(path: string | null) {
  const [previous, set] = useState<string[]>([])
  const cursor = previous.at(-1)
  const { data, error, retry } = useIndexed<Page<T>>(
    path ? path + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "") : null,
  )
  const next = data?.nextCursor
  const paging =
    cursor || next ? (
      <div className="paging">
        <button
          className="link"
          type="button"
          disabled={!cursor}
          onClick={() => set(previous.slice(0, -1))}
        >
          Previous
        </button>
        <span>Page {previous.length + 1}</span>
        <button
          className="link"
          type="button"
          disabled={!next}
          onClick={() => next && set([...previous, next])}
        >
          Next
        </button>
      </div>
    ) : null
  return { data, error, paging, retry }
}

function LoanClock({ position: p, now }: { position: PositionView; now: number | null }) {
  if (p.unresolved) return null
  if (!p.acceptedAt || !p.dueAt)
    return p.rights.accept ? <small>{timeLeft(p.expiresAt, now)}</small> : null
  return (
    <details className="loan-clock">
      <summary>
        {p.rights.repay ? timeLeft(p.dueAt, now) : "Loan dates"}
        <Icon name="down" size={13} />
      </summary>
      <p>Funded {date(p.acceptedAt)}</p>
      <p>Due {date(p.dueAt)}</p>
    </details>
  )
}

function OrderRow({
  position: p,
  market,
  now,
}: {
  position: PositionView
  market: boolean
  now: number | null
}) {
  const { wallet, href, profile } = useDesk()
  const account = wallet.address
  const role = side(p, account)
  const { terms } = p
  const label = state(p)
  const offer = p.kind === "Offer"
  const action =
    market && p.maker !== account ? "View terms" : account ? nextAction(p, account) : "View"
  return (
    <div className="order-row">
      <div className="order-name">
        {market ? (
          <Token asset="USDC" size={30} />
        ) : (
          <div className="order-direction" data-role={role}>
            <Icon name={role === "Lender" ? "lend" : "borrow"} size={17} />
          </div>
        )}
        <div>
          <b>{units(terms.principal)} USDC</b>
          <small>
            #{p.id} · {market ? duration(profile, terms.term) : role}
          </small>
        </div>
      </div>
      {p.unresolved ? (
        <small>Unavailable · recheck</small>
      ) : market ? (
        <div>
          <b>{units(terms.collateral)} XLM</b>
          <span className="narrow-label"> collateral</span>
          <small>{p.maker === account ? "You" : <Address value={p.maker} />}</small>
        </div>
      ) : p.acceptedAt ? (
        <div>
          <b>{units(p.lockedXlm)} XLM</b>
          <span className="narrow-label"> locked</span>
          <small>
            {p.lender === account
              ? `${units(p.availableUsdc)} USDC available`
              : `${units(p.remainingDue)} USDC outstanding`}
          </small>
        </div>
      ) : (
        <div>
          <b>{offer ? `${units(terms.principal)} USDC` : `${units(terms.collateral)} XLM`}</b>
          <small>{p.refunded ? "Returned" : "In escrow"}</small>
        </div>
      )}
      {market ? (
        <div className="order-interest">
          <div>
            <b>{percentage(BigInt(terms.interest), BigInt(terms.principal))}</b>
            <span className="narrow-label"> interest</span>
          </div>
          <small>{units(terms.interest)} USDC</small>
        </div>
      ) : (
        <div className="order-status">
          <span data-state={label}>{label}</span>
          <LoanClock position={p} now={now} />
        </div>
      )}
      <div className="order-action">
        {market && !p.unresolved && <small>{timeLeft(p.expiresAt, now)}</small>}
        <Link
          href={href(`/loans/${p.id}`)}
          className="link"
          aria-label={`${action} for ${offer ? "offer" : "request"} #${p.id}`}
        >
          {action}
          <Icon name="arrow" size={16} />
        </Link>
      </div>
    </div>
  )
}

export function Positions({
  overview = false,
  kind,
  term,
}: {
  overview?: boolean
  kind?: "requests" | "offers"
  term?: string
}) {
  const { deployment, wallet, href, confirmed } = useDesk()
  const account = wallet.address
  const market = !!kind
  const path = market
    ? `market?kind=${kind}${term ? `&term=${term}` : ""}`
    : account
      ? `activity?view=positions&address=${account}${overview ? "&limit=100" : ""}`
      : null
  const { data, error, retry, paging } = usePage<PositionView>(path)
  let syncing = false
  const list = (data?.items ?? [])
    .map((item) => {
      const saved = confirmed.get(`${deployment?.deployment}/${item.id}`)
      if (!saved || saved.position.revision <= BigInt(item.revision)) return item
      syncing = true
      return positionView(
        item.id,
        saved.position,
        saved.ledger,
        Math.max(saved.closeTime, data?.meta.indexedCloseTime ?? 0),
      )
    })
    .filter((p) => (market ? p.rights.accept || p.unresolved : !!side(p, account)))
  const priority = (item: PositionView) => {
    if (!account) return 4
    const borrower = side(item, account) === "Borrower"
    if (borrower && item.rights.repay) return 0
    if (!borrower && item.rights.claim) return 1
    if ((!borrower && item.rights.withdraw) || item.rights.refund) return 2
    return 3
  }
  const items = overview
    ? [...list]
        .sort((a, b) => priority(a) - priority(b) || Number(a.dueAt) - Number(b.dueAt))
        .slice(0, 4)
    : list
  return (
    <>
      {overview && data && account && (
        <Spotlight
          positions={items}
          account={account}
          current={!error && data.meta.freshness === "current" && !syncing}
        />
      )}
      <section className={overview ? "card pad listing" : "listing"}>
        {overview && (
          <div className="section-heading">
            <h2>Your positions</h2>
            <Link className="link" href={href("/activity")}>
              View all <Icon name="arrow" />
            </Link>
          </div>
        )}
        {!deployment ? (
          <div className="empty">
            <Icon name="lock" />
            <h3>Testnet market offline</h3>
            <p>There’s no active deployment for this profile. You can still preview terms.</p>
          </div>
        ) : !data ? (
          <div className="empty" role="status">
            {!error && <span className="book-loading" />}
            {error ? "Positions unavailable" : "Checking positions…"}
          </div>
        ) : items.length === 0 ? (
          <div className="empty">
            <ReceiptArt asset={kind === "requests" ? "XLM" : "USDC"} />
            <h3>
              {data.nextCursor
                ? "No results on this page"
                : market
                  ? `No matching ${kind}`
                  : "No positions yet"}
            </h3>
            <p>
              {data.nextCursor
                ? "Continue to the next page for older entries."
                : market
                  ? kind === "offers"
                    ? "Post a request or preview an example offer."
                    : "Post an offer or preview an example request."
                  : "Use this wallet to borrow or lend USDC."}
            </p>
          </div>
        ) : (
          <div className={market ? "order-list order-market" : "order-list"}>
            <div className="order-labels">
              <span>Principal</span>
              <span>{market ? "Collateral" : "Locked"}</span>
              <span>{market ? "Interest" : "Status"}</span>
              <span>{market ? "Expires" : "Action"}</span>
            </div>
            {items.map((p) => (
              <OrderRow key={p.id} position={p} market={market} now={data.meta.indexedCloseTime} />
            ))}
          </div>
        )}
        {syncing && <p>Showing confirmed changes while the indexer catches up.</p>}
        {overview
          ? data &&
            (data.nextCursor || list.length > 4) && (
              <p>Showing up to four positions from your latest 100.</p>
            )
          : paging}
        <Evidence meta={data?.meta} error={error} retry={retry} />
      </section>
    </>
  )
}

export function Events({ address, id }: { address: string; id?: string }) {
  const { deployment, href } = useDesk()
  const { data, error, retry, paging } = usePage<ActivityEvent>(
    `activity?view=events&address=${address}${id ? `&positionId=${id}` : ""}`,
  )
  if (!deployment) return <p>Receipt history unavailable. No active deployment.</p>
  return (
    <>
      {data?.items.length ? (
        data.items.map((event) => (
          <div className="receipt" key={event.id}>
            <div className="receipt-row">
              <span aria-hidden="true" className="receipt-tick">
                <Icon name="check" size={14} />
              </span>
              <div>
                <Link className="link" href={href(`/loans/${event.positionId}`)}>
                  #{event.positionId}
                </Link>{" "}
                <strong>{event.action.replaceAll("_", " ").replace("usdc", "USDC")}</strong>
                <p>{date(event.timestamp)}</p>
              </div>
            </div>
            <a className="link" href={explorer(event.txHash)} target="_blank" rel="noreferrer">
              <Address value={event.txHash} />
              <Icon name="lend" size={15} />
            </a>
          </div>
        ))
      ) : (
        <p className="empty">
          {!data
            ? error
              ? "History unavailable"
              : "Reading history…"
            : data.nextCursor
              ? "No receipts on this page. Continue for earlier records."
              : "No receipts in this view."}
        </p>
      )}
      {paging}
      <Evidence meta={data?.meta} error={error} retry={retry} />
    </>
  )
}

export function explorer(hash: string) {
  return `https://stellar.expert/explorer/testnet/tx/${encodeURIComponent(hash)}`
}
