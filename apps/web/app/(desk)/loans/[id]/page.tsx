"use client"
import { positionId } from "@lumend/shared"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import type { ActivityEvent } from "../../../data"
import { toPosition } from "../../../wallet"
import { useDesk } from "../../context"
import { usePage } from "../../lists"
import { day, side, state, story } from "../../numbers"
import { Left, Panel } from "../../panel"
import { Delay, explorer, Freshness } from "../../parts"
import { Facts, Position, usePosition } from "../../position"

function Receipts({ address, id }: { address: string; id: string }) {
  const { profile, wallet } = useDesk()
  const { data, error, retry, paging } = usePage<ActivityEvent>(
    `activity?view=events&address=${address}&positionId=${id}`,
  )
  return (
    <div className="grp">
      <p>Receipts</p>
      <Delay meta={data?.meta} error={error} retry={retry} />
      {!data?.items.length && (
        <p className="none">
          {data
            ? "No receipts here yet."
            : error
              ? "Can’t load the receipts."
              : "Looking for receipts…"}
        </p>
      )}
      {data?.items.map((e) => {
        const [title, note] = story(e, wallet.address)
        return (
          <a className="row" key={e.id} href={explorer(e.txHash)} target="_blank" rel="noreferrer">
            <b>{title}</b>
            <span>{day(e.timestamp, profile, "short")}</span>
            <span className="q">{note}</span>
          </a>
        )
      })}
      {paging}
      <Freshness meta={data?.meta} error={error} />
    </div>
  )
}

function Loan({ id }: { id: string }) {
  const { wallet, href, open } = useDesk()
  const view = usePosition(id)
  const { p, now } = view
  const mine = !!p && !!side(p, wallet.address)
  const market = p?.kind === "Request" ? "/lend" : "/borrow"
  const back = !p || p.acceptedAt || mine ? "/activity" : market
  return (
    <>
      <Left>
        <div className="act">
          <Link className="back" href={href(back)}>
            {back === "/activity" ? "My activity" : back === "/lend" ? "Lend" : "Borrow"}
          </Link>
          <h1>
            {p && !p.acceptedAt ? p.kind : "Loan"} #{id}
          </h1>
          {p && (
            <>
              <p className="sub">{state(p)}</p>
              <button type="button" className="again only-small" onClick={open}>
                See what you can do
              </button>
              <Facts p={p} terms={toPosition(p).terms} now={now} />
              <Receipts address={p.maker} id={id} />
            </>
          )}
        </div>
      </Left>
      <Panel name={id}>
        <Position id={id} view={view} />
      </Panel>
    </>
  )
}

export default function Detail() {
  const { id } = useParams<{ id: string }>()
  const query = useSearchParams()
  const { deployment } = useDesk()
  let valid = !!deployment && query.has("deployment")
  try {
    positionId(id)
  } catch {
    valid = false
  }
  if (!valid)
    return (
      <section className="left" id="desk-content" tabIndex={-1}>
        <h1>This link isn’t complete</h1>
        <p className="sub" role="alert">
          A loan link needs its number and the market it belongs to.
        </p>
        <Link className="again" href="/borrow">
          Go to Borrow
        </Link>
      </section>
    )
  return <Loan key={id} id={id} />
}
