"use client"

import { formatUnits, positionId } from "@lumend/shared"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { type Meta, type PositionView, positionView } from "../../../data"
import { type Intent, readPosition, toPosition, type Update } from "../../../wallet"
import { useDesk, useIndexed } from "../../context"
import { Icon } from "../../icons"
import { Events } from "../../lists"
import { date, percentage, side, state, timeLeft, units } from "../../numbers"
import { Consequences, Downside, Evidence, LoanTerms, WalletButton } from "../../parts"
import { Payment } from "../../repayment"

function useContract(id: string, required: boolean) {
  const { deployment } = useDesk()
  const [result, set] = useState<{ update?: Update; error?: string }>({})
  const [request, retry] = useState(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Manual recheck also restarts direct reads.
  useEffect(() => {
    if (!deployment || !required) {
      set({})
      return
    }
    let cancelled = false
    let timer: number
    async function refresh() {
      if (!deployment) return
      try {
        const update = await readPosition(deployment, id)
        if (!cancelled) set({ update })
      } catch {
        if (!cancelled)
          set((last) => ({
            ...last,
            error:
              "The contract could not be verified. Retry or restore an archived position before acting.",
          }))
      }
      if (!cancelled) timer = window.setTimeout(refresh, 10000)
    }
    void refresh()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [id, required, deployment, request])
  return { ...result, recheck: () => retry((n) => n + 1) }
}

function Rights({
  p,
  allowed,
  onAccept,
}: {
  p: PositionView
  allowed: boolean
  onAccept: () => void
}) {
  const { profile, wallet, busy, href } = useDesk()
  const role = side(p, wallet.address)
  const position = toPosition(p)
  const { terms } = position
  const borrow = p.kind === "Offer"
  const reviewing = wallet.status === "reviewing"
  function review(intent: Intent) {
    if (busy || !allowed) return
    if (intent.action === "accept") onAccept()
    void wallet.review(intent)
  }
  function action(
    action: "accept" | "cancel" | "refund" | "withdraw_usdc" | "claim_remaining",
    text: string,
  ) {
    return (
      <button
        type="button"
        className="btn solid wide"
        disabled={!allowed || busy}
        onClick={() => review({ action, id: p.id, position })}
      >
        {reviewing ? "Checking…" : text}
      </button>
    )
  }
  const lender = role === "Lender"
  const owner = wallet.address === p.maker
  const r = p.rights
  if (!p.acceptedAt && owner)
    return (
      <>
        <h2>Your {p.kind.toLowerCase()}</h2>
        <p>
          Deposit ·{" "}
          {borrow ? `${units(p.terms.principal)} USDC` : `${units(p.terms.collateral)} XLM`}
        </p>
        {r.cancel && (
          <>
            <p>
              Any eligible wallet can match your listing until it expires. Cancel first to release
              the deposit for refund.
            </p>
            {action("cancel", "Cancel listing")}
          </>
        )}
        {r.refund && (
          <>
            <p>Take your full deposit back to the maker wallet.</p>
            {action("refund", "Refund deposit")}
          </>
        )}
        {p.refunded && <p>Deposit returned.</p>}
      </>
    )
  if (r.accept)
    return (
      <>
        <h2>
          {borrow ? "Borrow" : "Lend"} {units(terms.principal)} USDC
        </h2>
        <p>
          {borrow
            ? `Lock ${units(terms.collateral)} XLM to receive the principal.`
            : `The borrower receives your USDC directly against ${units(terms.collateral)} XLM in escrow.`}{" "}
          The term starts when funding is confirmed.
        </p>
        <Consequences terms={terms} profile={profile} />
        {!borrow && <Downside terms={terms} />}
        {wallet.address ? (
          action("accept", borrow ? "Review borrowing" : "Review funding")
        ) : (
          <WalletButton />
        )}
      </>
    )
  if (!role && p.acceptedAt && p.remainingDue === "0" && p.lockedXlm === "0" && !r.withdraw) {
    const returned = percentage(position.released, terms.collateral)
    return (
      <div className="settlement">
        <h2>Collateral returned</h2>
        <strong>{returned}</strong>
        <div className="unlock-track" aria-hidden="true">
          <div
            style={{ width: `${(Number(position.released) / Number(terms.collateral)) * 100}%` }}
          />
        </div>
        <dl className="figures">
          <div>
            <dt>To borrower</dt>
            <dd>{units(p.released)} XLM</dd>
          </div>
          <div>
            <dt>To lender</dt>
            <dd>{units(p.claimedXlm)} XLM</dd>
          </div>
        </dl>
      </div>
    )
  }
  if (!wallet.address)
    return (
      <>
        <h2>Manage position</h2>
        <p>Connect the borrower, lender or listing wallet to see available actions.</p>
        <WalletButton />
      </>
    )
  if (!role)
    return (
      <>
        <h2>Listing unavailable</h2>
        <p>
          This position cannot be matched. Browse the market or create your own listing for the same
          amount.
        </p>
        <Link
          className="link"
          href={href(`/${borrow ? "borrow" : "lend"}?principal=${formatUnits(terms.principal)}`)}
        >
          Back to {borrow ? "offers" : "requests"}
          <Icon name="arrow" />
        </Link>
      </>
    )
  if (!lender && r.repay)
    return (
      <Payment
        key={p.revision}
        terms={terms}
        paid={position.paid}
        released={position.released}
        disabled={!allowed}
        submit={(amount) => review({ action: "repay", id: p.id, position, amount })}
      />
    )
  return (
    <>
      <h2>{lender ? "Lender proceeds" : "Borrower balance"}</h2>
      {lender ? (
        <>
          <dl className="figures">
            <div>
              <dt>Available to withdraw</dt>
              <dd>{units(p.availableUsdc)} USDC</dd>
            </div>
            <div>
              <dt>Already withdrawn</dt>
              <dd>{units(p.withdrawn)} USDC</dd>
            </div>
            <div>
              <dt>Remaining collateral</dt>
              <dd>{units(p.lockedXlm)} XLM</dd>
            </div>
            <div>
              <dt>Claimed</dt>
              <dd>{units(p.claimedXlm)} XLM</dd>
            </div>
          </dl>
          {r.claim && action("claim_remaining", `Claim ${units(p.lockedXlm)} XLM`)}
          {r.withdraw && action("withdraw_usdc", `Withdraw ${units(p.availableUsdc)} USDC`)}
          {!r.claim && !r.withdraw && <p>No proceeds to collect right now.</p>}
        </>
      ) : (
        <p>
          {p.rights.claim
            ? "The repayment deadline has passed. The lender can claim the remaining XLM."
            : p.claimedXlm !== "0"
              ? "The lender claimed the remaining collateral."
              : "All collateral has been released."}
        </p>
      )}
    </>
  )
}

function Loan({ id }: { id: string }) {
  const { wallet, confirmed, profile, deployment, href } = useDesk()
  const router = useRouter()
  const [attempt, setAttempt] = useState<string | null>(null)
  const checkRace =
    wallet.status === "error" &&
    !!wallet.address &&
    (attempt === wallet.address ||
      (wallet.receipt?.action === "accept" && wallet.receipt.id === id))
  const query = useIndexed<{ meta: Meta; position: PositionView }>(`positions/${id}`)
  const { data, error, retry } = query
  useEffect(() => {
    if (checkRace) retry()
    if (wallet.status === "idle") setAttempt(null)
  }, [checkRace, retry, wallet.status])
  const cached = data?.position.id === id ? data.position : undefined
  const mismatch = data && !cached ? "Incorrect position ID. Recheck the contract." : undefined
  const saved = confirmed.get(`${deployment?.deployment}/${id}`)
  const lagging =
    !!saved &&
    (!cached ||
      saved.position.revision > BigInt(cached.revision) ||
      saved.ledger > (data?.meta.indexedThrough ?? 0))
  const fallback =
    !!error ||
    !!mismatch ||
    checkRace ||
    (!!cached && (cached.unresolved || data?.meta.freshness !== "current")) ||
    lagging
  const { update, error: readError, recheck } = useContract(id, fallback)
  const fresh =
    fallback &&
    update &&
    (!lagging ||
      !saved ||
      (update.ledger >= saved.ledger && update.position.revision >= saved.position.revision)) &&
    (!cached || update.position.revision >= BigInt(cached.revision))
      ? update
      : null
  const direct = fresh ?? (lagging ? saved : null)
  const p = direct ? positionView(id, direct.position, direct.ledger, direct.closeTime) : cached
  const allowed = (!!fresh && !readError) || !fallback
  const now = direct?.closeTime ?? data?.meta.indexedCloseTime ?? null
  const role = p && side(p, wallet.address)
  const settled = p?.dueAt && !p.unresolved && p.remainingDue === "0"
  // A failed signature alone says nothing about a listing. Only return to the
  // market after the contract or a refreshed index confirms the match was lost.
  const lost = checkRace && p && !p.unresolved && !p.rights.accept && !role
  const marketLink = lost
    ? href(
        `/${p.kind === "Offer" ? "borrow" : "lend"}?principal=${formatUnits(BigInt(p.terms.principal))}`,
      )
    : null
  useEffect(() => {
    if (marketLink) router.replace(marketLink)
  }, [marketLink, router])
  const back = !p || role ? "/activity" : p.kind === "Offer" ? "/borrow" : "/lend"
  return (
    <>
      <Link href={href(back)} className="link back">
        <Icon name="back" size={16} />
        {back === "/activity"
          ? "My activity"
          : back === "/borrow"
            ? "Funded offers"
            : "Open requests"}
      </Link>
      <div className="page-intro">
        <h1>Position #{id}</h1>
        <p>
          {profile} · {role ?? "Public view"} · {p ? state(p) : "Checking…"}
        </p>
      </div>
      <Evidence
        meta={data?.meta}
        error={error ?? mismatch}
        retry={() => {
          retry()
          recheck()
        }}
      />
      {direct && (
        <p className="message">
          {fresh ? "Contract read" : "Confirmed position"} · ledger {direct.ledger} ·{" "}
          {date(direct.closeTime)}. Indexer data may lag.
        </p>
      )}
      {fallback && !readError && !fresh && (
        <p className="message" role="status">
          Verifying the current position on Stellar…
        </p>
      )}
      {fallback && readError && (
        <p role="alert" className="message warning">
          {readError}
        </p>
      )}
      {p && (
        <div className="two-pane detail">
          <section className="card pad actions">
            {p.dueAt ? (
              <div className="deadline">
                <strong>{settled || p.unresolved ? state(p) : timeLeft(p.dueAt, now)}</strong>
                <p>
                  {settled ? "Original deadline" : "Repayment deadline"} · {date(p.dueAt)}
                </p>
              </div>
            ) : (
              <div className="deadline">
                <strong>
                  {p.kind} · {state(p)}
                </strong>
                <p>
                  Expires {date(p.expiresAt)} · {timeLeft(p.expiresAt, now)}
                </p>
              </div>
            )}
            {p.unresolved ? (
              <p className="warning">
                This position requires reconciliation. Recheck before acting.
              </p>
            ) : (
              <Rights allowed={allowed} p={p} onAccept={() => setAttempt(wallet.address)} />
            )}
          </section>
          <section className="card pad">
            <h2>Loan terms</h2>
            <LoanTerms terms={toPosition(p).terms} profile={profile} />
            {p.acceptedAt && !p.unresolved && (
              <dl className="figures">
                <div>
                  <dt>Funded</dt>
                  <dd>{date(p.acceptedAt)}</dd>
                </div>
                <div>
                  <dt>Paid</dt>
                  <dd>{units(p.paid)} USDC</dd>
                </div>
                <div>
                  <dt>Outstanding</dt>
                  <dd>{units(p.remainingDue)} USDC</dd>
                </div>
                <div>
                  <dt>Released</dt>
                  <dd>{units(p.released)} XLM</dd>
                </div>
                <div>
                  <dt>Locked</dt>
                  <dd>{units(p.lockedXlm)} XLM</dd>
                </div>
                <div>
                  <dt>Claimed</dt>
                  <dd>{units(p.claimedXlm)} XLM</dd>
                </div>
              </dl>
            )}
            <details className="parties">
              <summary>Contract &amp; accounts</summary>
              <p className="mono">Contract · {deployment?.contractId}</p>
              <p className="mono">Maker · {p.maker}</p>
              {p.borrower && <p className="mono">Borrower · {p.borrower}</p>}
              {p.lender && <p className="mono">Lender · {p.lender}</p>}
            </details>
          </section>
        </div>
      )}
      {p && (
        <div className="card pad loan-history">
          <h2>Receipt history</h2>
          <Events address={p.maker} id={id} />
        </div>
      )}
    </>
  )
}

export default function Detail() {
  const { id } = useParams<{ id: string }>()
  const query = useSearchParams()
  const { deployment } = useDesk()
  try {
    positionId(id)
  } catch {
    return <p role="alert">Invalid position ID.</p>
  }
  if (!deployment || !query.has("deployment"))
    return <p role="alert">A deployment-specific link is required.</p>
  return <Loan key={id} id={id} />
}
