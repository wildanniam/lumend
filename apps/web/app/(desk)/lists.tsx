"use client"
import Link from "next/link"
import { useState } from "react"
import { type ActivityEvent, type Page, type PositionView, positionView } from "../data"
import { useDesk, useIndexed } from "./context"
import { Icon } from "./icons"
import { date, duration, nextAction, side, state, timeLeft, units } from "./numbers"
import { Address, Evidence } from "./parts"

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

export function Positions({
  overview = false,
  kind,
  term,
}: {
  overview?: boolean
  kind?: "requests" | "offers"
  term?: string
}) {
  const { deployment, wallet, href, profile, confirmed } = useDesk()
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
    <section className={overview ? "card pad" : "listing"}>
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
          {error ? "Positions unavailable" : "Checking positions…"}
        </div>
      ) : items.length === 0 ? (
        <div className="empty">
          <Icon name={market ? "activity" : "wallet"} size={22} />
          <h3>
            {data.nextCursor
              ? "No results on this page"
              : market
                ? `No matching ${kind}`
                : "No positions here"}
          </h3>
          <p>
            {data.nextCursor
              ? "Continue to the next page for older entries."
              : market
                ? "Choose your own terms or try a sample below."
                : "Use this wallet to borrow or lend USDC."}
          </p>
        </div>
      ) : (
        <div className="records">
          {items.map((p) => (
            <Link className="record" href={href(`/loans/${p.id}`)} key={p.id}>
              <div>
                <span>
                  {market
                    ? `#${p.id} · ${duration(profile, p.terms.term)}`
                    : `#${p.id} · ${side(p, account)}`}
                </span>
                <b>{units(p.terms.principal)} USDC</b>
                {market ? (
                  <small>{units(p.terms.interest)} USDC interest</small>
                ) : (
                  <small>{state(p)}</small>
                )}
              </div>
              <div>
                {p.unresolved ? (
                  <small>Unavailable · recheck</small>
                ) : !market && !p.acceptedAt ? (
                  <>
                    <span>{p.refunded ? "Returned" : "In escrow"}</span>
                    <b>
                      {p.kind === "Offer"
                        ? `${units(p.terms.principal)} USDC`
                        : `${units(p.terms.collateral)} XLM`}
                    </b>
                  </>
                ) : (
                  <>
                    <span>{market ? "Collateral" : "XLM locked"}</span>
                    <b>{units(market ? p.terms.collateral : p.lockedXlm)} XLM</b>
                    {market ? (
                      <small>
                        Maker <Address value={p.maker} />
                      </small>
                    ) : (
                      <small>
                        {p.lender === account
                          ? `${units(p.availableUsdc)} USDC available`
                          : `${units(p.remainingDue)} USDC outstanding`}
                      </small>
                    )}
                  </>
                )}
              </div>
              <div className="record-action">
                {p.acceptedAt ? (
                  <>
                    <small>Funded {date(p.acceptedAt)}</small>
                    {p.dueAt && <small>Due {date(p.dueAt)}</small>}
                  </>
                ) : (
                  <small>{timeLeft(p.expiresAt, data.meta.indexedCloseTime)}</small>
                )}
                <strong>
                  {market && p.maker !== account
                    ? "View terms"
                    : account
                      ? nextAction(p, account)
                      : "View"}{" "}
                  <Icon name="arrow" size={16} />
                </strong>
              </div>
            </Link>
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
            <div>
              <Link className="link" href={href(`/loans/${event.positionId}`)}>
                #{event.positionId}
              </Link>{" "}
              <strong>{event.action.replaceAll("_", " ").replace("usdc", "USDC")}</strong>
              <p>{date(event.timestamp)}</p>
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
