"use client"

import { totalDue } from "@lumend/shared"
import Link from "next/link"
import { useEffect, useRef } from "react"
import type { Intent, Preview } from "../wallet"
import { useDesk } from "./context"
import { Icon } from "./icons"
import { explorer } from "./lists"
import { date, units } from "./numbers"
import { Address, Consequences, Downside, LoanTerms } from "./parts"

const actionLabel: Record<Intent["action"], string> = {
  post_request: "Post request",
  fund_offer: "Post offer",
  cancel: "Cancel listing",
  refund: "Refund deposit",
  accept: "Accept terms",
  repay: "Make repayment",
  claim_remaining: "Claim collateral",
  withdraw_usdc: "Withdraw USDC",
}

function Review({ preview }: { preview: Preview }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { wallet, profile, deployment } = useDesk()
  const { intent, fee, expiresAt, transfers } = preview
  const pending = wallet.status === "signing"
  const post = "terms" in intent
  const terms = post ? intent.terms : intent.position.terms
  const lender =
    intent.action === "fund_offer" ||
    (intent.action === "accept" && intent.position.kind === "Request")
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  if (!wallet.address || !deployment) return null
  const projected = (asset: "USDC" | "XLM", before: bigint) => {
    const after = transfers.reduce(
      (balance, t) => {
        if (t.asset !== asset) return balance
        if (t.to === wallet.address) return balance + t.amount
        return t.from === wallet.address ? balance - t.amount : balance
      },
      before - (asset === "XLM" ? fee : 0n),
    )
    return (
      <div>
        <dt>{asset}</dt>
        <dd>
          {units(before)} → {units(after)}
        </dd>
      </div>
    )
  }
  const identify = (address: string) =>
    address === wallet.address
      ? "Your wallet"
      : address === deployment.contractId
        ? "Lumend escrow"
        : "Counterparty"
  return (
    <dialog
      ref={dialog}
      className="card pad confirm"
      aria-labelledby="review-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) wallet.reset()
      }}
    >
      <div className="section-heading">
        <h2 id="review-title">
          {actionLabel[intent.action]}
          {!post && ` #${intent.id}`}
        </h2>
        <button aria-label="Close review" type="button" disabled={pending} onClick={wallet.reset}>
          <Icon name="close" />
        </button>
      </div>
      <p>
        Stellar Testnet · {profile} · Valid until {date(expiresAt)}
      </p>
      <div className="mono">Account {wallet.address}</div>
      <LoanTerms terms={terms} profile={profile} />
      <dl className="figures">
        {post ? (
          <div>
            <dt>Listing lifetime</dt>
            <dd>{String(terms.listingSeconds / 3600n)} hours</dd>
          </div>
        ) : intent.position.dueAt !== null ? (
          <div>
            <dt>Repayment deadline</dt>
            <dd>{date(String(intent.position.dueAt))}</dd>
          </div>
        ) : (
          <div>
            <dt>Listing expires</dt>
            <dd>{date(String(intent.position.expiresAt))}</dd>
          </div>
        )}
        {intent.action === "repay" && (
          <div>
            <dt>Balance after payment</dt>
            <dd>{units(totalDue(terms) - intent.position.paid - intent.amount)} USDC</dd>
          </div>
        )}
        <div>
          <dt>Estimated network fee</dt>
          <dd>{units(fee)} XLM</dd>
        </div>
      </dl>
      <h3>Expected transfers</h3>
      {transfers.length === 0 && (
        <p>No assets move. Refund the deposit separately after confirmation.</p>
      )}
      {transfers.map((t) => (
        <div className="transfer" key={t.from + t.to + t.asset}>
          <strong>
            {units(t.amount)} {t.asset}
          </strong>{" "}
          · {identify(t.from)} → {identify(t.to)}
          <div className="mono">From {t.from}</div>
          <div className="mono">To {t.to}</div>
        </div>
      ))}
      {wallet.balances && (
        <>
          <h3>Spendable balance</h3>
          <p>Before signing → estimated after fees</p>
          <dl className="figures">
            {projected("XLM", wallet.balances.xlm)}
            {projected("USDC", wallet.balances.usdc)}
          </dl>
        </>
      )}
      {lender && <Downside terms={terms} />}
      {(post || intent.action === "accept") && (
        <Consequences terms={terms} profile={profile} posting={post} />
      )}
      {intent.action === "claim_remaining" && (
        <p>Claiming XLM leaves any unwithdrawn USDC available separately.</p>
      )}
      <button
        type="button"
        className="btn solid wide"
        disabled={pending}
        onClick={() => void wallet.confirm()}
      >
        {pending ? "Waiting for wallet…" : "Confirm in wallet"}
      </button>
    </dialog>
  )
}

export function Transaction() {
  const { wallet, href } = useDesk()
  const { status, receipt, preview, error } = wallet
  const notice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (status === "pending" || status === "confirmed" || status === "error")
      notice.current?.scrollIntoView({ block: "nearest" })
  }, [status])
  if (preview && (status === "ready" || status === "signing")) return <Review preview={preview} />
  if (status === "idle" || status === "connecting") return null
  const done = status === "confirmed"
  const pending = status === "pending"
  const checking = status === "reviewing" || status === "signing"
  return (
    <div
      className={`message transaction ${done ? "success" : error ? "warning" : ""}`}
      ref={notice}
      role={error ? "alert" : "status"}
    >
      <div>
        <strong>
          {done
            ? "Confirmed on Stellar Testnet"
            : pending
              ? "Awaiting network confirmation"
              : checking
                ? "Checking transaction…"
                : "Action unavailable"}
        </strong>
        {error && <p>{error}</p>}
        {pending && <p>Checking the saved transaction hash. Do not send again.</p>}
        {receipt && (
          <p>
            {actionLabel[receipt.action]} {receipt.ledger && `· ledger ${receipt.ledger} `}
            <a className="link" target="_blank" rel="noreferrer" href={explorer(receipt.hash)}>
              <Address value={receipt.hash} /> ↗
            </a>
          </p>
        )}
        {done && wallet.balances && (
          <p>
            Spendable · {units(wallet.balances.xlm)} XLM · {units(wallet.balances.usdc)} USDC
          </p>
        )}
      </div>
      {receipt?.id && (
        <Link className="link" href={href(`/loans/${receipt.id}`)}>
          Position #{receipt.id}
        </Link>
      )}
      {(pending || (status === "error" && wallet.address)) && (
        <button type="button" className="link" onClick={() => void wallet.recheck()}>
          Recheck
        </button>
      )}
      {!pending && !checking && (
        <button type="button" aria-label="Dismiss" onClick={wallet.reset}>
          <Icon name="close" />
        </button>
      )}
    </div>
  )
}
