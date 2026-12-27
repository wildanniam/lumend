"use client"
import { totalDue } from "@lumend/shared"
import Link from "next/link"
import { useEffect, useRef } from "react"
import type { Intent, Preview, Receipt } from "../wallet"
import { useDesk } from "./context"
import { Arc, Bars, Big } from "./figures"
import { Icon } from "./icons"
import { actor, clock, date, day, duration, near, percentage, share, units } from "./numbers"
import { explorer, Foot, Label, More, Note, Outcomes, Row, Sheet } from "./parts"

// Stellar keeps data for 180 days at most, and the contract asks for 14 more than the loan needs.
const KEPT = 166

/** What is being sent, in words that also fit a receipt restored after a reload. */
const names: Record<Intent["action"], string> = {
  post_request: "Your request",
  fund_offer: "Your offer",
  cancel: "Closing your listing",
  refund: "Your deposit",
  accept: "Your loan",
  repay: "Your payment",
  claim_remaining: "Your claim",
  withdraw_usdc: "Your withdrawal",
}

function heading({ intent }: Preview) {
  if ("terms" in intent) {
    const amount = `${units(intent.terms.principal)} USDC`
    return intent.action === "post_request" ? `Ask for ${amount}` : `Offer ${amount}`
  }
  const { kind, terms, paid, withdrawn, released, claimedXlm } = intent.position
  const deposit =
    kind === "Offer" ? `${units(terms.principal)} USDC` : `${units(terms.collateral)} XLM`
  switch (intent.action) {
    case "accept":
      return `${kind === "Offer" ? "Borrow" : "Lend"} ${units(terms.principal)} USDC`
    case "repay":
      return `Repay ${units(intent.amount)} USDC`
    case "cancel":
      return `Cancel ${kind === "Offer" ? "offer" : "request"}`
    case "refund":
      return `Take back ${deposit}`
    case "withdraw_usdc":
      return `Withdraw ${units(paid - withdrawn)} USDC`
    case "claim_remaining":
      return `Claim ${near(terms.collateral - released - claimedXlm)} XLM`
  }
}

/** Whether the panel shows a transaction. */
export function useRunning() {
  const { wallet, watching } = useDesk()
  return watching && ["ready", "signing", "pending", "confirmed"].includes(wallet.status)
}

function Review({ preview }: { preview: Preview }) {
  const { wallet, profile, deployment } = useDesk()
  const { intent, fee, expiresAt, transfers } = preview
  const signing = wallet.status === "signing"
  const post = "terms" in intent
  const terms = post ? intent.terms : intent.position.terms
  const starting = post || intent.action === "accept"
  const lender = actor(intent.action, post ? undefined : intent.position.kind) === "Lender"
  if (!wallet.address || !deployment) return null
  const who = (address: string) =>
    address === wallet.address
      ? "your wallet"
      : address === deployment.contractId
        ? "the Lumend contract"
        : "the borrower"
  const after = (asset: "USDC" | "XLM", before: bigint) =>
    transfers.reduce(
      (balance, t) => {
        if (t.asset !== asset) return balance
        if (t.to === wallet.address) return balance + t.amount
        return t.from === wallet.address ? balance - t.amount : balance
      },
      before - (asset === "XLM" ? fee : 0n),
    )
  return (
    <Sheet
      end={
        <>
          <div className="pair">
            {!signing && (
              <button type="button" className="go quiet" onClick={wallet.reset}>
                Back
              </button>
            )}
            <button
              type="button"
              className="go"
              disabled={signing}
              onClick={() => void wallet.confirm()}
            >
              {signing && <span className="spin" />}
              {signing ? "Waiting for your wallet" : "Confirm in wallet"}
            </button>
          </div>
          {(starting || ["cancel", "claim_remaining"].includes(intent.action)) && (
            <Foot>
              {starting &&
                (profile === "Accelerated"
                  ? `Demo loan. The borrower has only ${duration(profile, terms.term)} from the moment it starts, even offline. `
                  : post
                    ? `The loan starts as soon as a ${lender ? "borrower" : "lender"} takes it, even if you’re offline. A match isn’t guaranteed. `
                    : "")}
              {starting &&
                "A price drop never triggers a sale. After the deadline, the lender can claim the XLM still locked."}
              {starting &&
                profile === "Standard" &&
                terms.term > KEPT &&
                " If nothing happens on this loan for about 180 days, Stellar archives its data. It must be restored before anyone can repay or claim, and this app can’t do that yet."}
              {intent.action === "cancel" &&
                "Next, you approve once more to take your deposit back."}
              {intent.action === "claim_remaining" &&
                "Any USDC they repaid stays available to withdraw separately."}
            </Foot>
          )}
        </>
      }
    >
      <div>
        <Label side="Stellar Testnet">Check before you sign</Label>
        <h2 className="title" tabIndex={-1} data-focus>
          {heading(preview)}
        </h2>
      </div>
      <dl className="rows">
        {transfers.map((t) => (
          <Row
            key={t.asset}
            name={t.from === wallet.address ? `You send to ${who(t.to)}` : "You receive"}
          >
            {units(t.amount)} {t.asset}
          </Row>
        ))}
        {transfers.length === 0 && <Row name="You send">Nothing</Row>}
        {starting && (
          <>
            <Row name="Interest">
              {units(terms.interest)} USDC, {percentage(terms.interest, terms.principal)} for{" "}
              {duration(profile, terms.term)}
            </Row>
            <Row name={lender ? "They repay" : "You repay"}>{units(totalDue(terms))} USDC</Row>
          </>
        )}
        {intent.action === "repay" && (
          <Row name="Left to repay after this">
            {units(totalDue(terms) - intent.position.paid - intent.amount)} USDC
          </Row>
        )}
        {post ? (
          <Row name="Stays open for">{String(terms.listingSeconds / 3600n)} hours</Row>
        ) : (
          <Row name={intent.position.dueAt === null ? "Listing closes" : "Deadline"}>
            {date(String(intent.position.dueAt ?? intent.position.expiresAt), profile)}
          </Row>
        )}
        <Row name="Network fee, estimated">{units(fee)} XLM</Row>
      </dl>
      <div className="more">
        {lender && starting && <Outcomes terms={terms} />}
        <More title="Accounts and balances">
          <p>
            Your account <code>{wallet.address}</code>
          </p>
          <p>
            Lumend contract, {profile} <code>{deployment.contractId}</code>
          </p>
          {transfers.map((t) => (
            <p key={t.asset}>
              {units(t.amount)} {t.asset} from {who(t.from)} to {who(t.to)} <code>{t.to}</code>
            </p>
          ))}
          {wallet.balances && (
            <dl>
              <Row name="Your XLM after this">{units(after("XLM", wallet.balances.xlm))}</Row>
              <Row name="Your USDC after this">{units(after("USDC", wallet.balances.usdc))}</Row>
            </dl>
          )}
          <p>This check is valid until {date(expiresAt)}.</p>
        </More>
      </div>
    </Sheet>
  )
}

function Pending({ receipt }: { receipt: Receipt | null }) {
  const { wallet } = useDesk()
  return (
    <Sheet
      end={
        <div className="pair">
          <button type="button" className="go quiet" onClick={() => void wallet.recheck()}>
            Check again
          </button>
          {receipt && (
            <a className="go" target="_blank" rel="noreferrer" href={explorer(receipt.hash)}>
              View on Stellar
              <Icon name="out" size={16} />
            </a>
          )}
        </div>
      }
    >
      <div>
        <Label>Sent to Stellar</Label>
        <h2 className="title" tabIndex={-1} data-focus>
          {receipt ? names[receipt.action] : "Your transaction"} is being confirmed
        </h2>
        <p className="sub" role={wallet.error ? "alert" : undefined}>
          {wallet.error ??
            "This usually takes a few seconds. Don’t send it again. You can keep browsing or close this page."}
        </p>
      </div>
      <Arc />
    </Sheet>
  )
}

function Success({ receipt }: { receipt: Receipt }) {
  const { wallet, profile, href, reviewed, close } = useDesk()
  const p = receipt.updated?.position
  if (!p) return null
  const { terms } = p
  const borrower = p.borrower === wallet.address
  // Amounts moved by this action. A restored receipt only knows the resulting totals.
  const moved = (asset: "XLM" | "USDC") =>
    reviewed?.intent.action === receipt.action
      ? reviewed.transfers.find((t) => t.asset === asset && t.to === wallet.address)?.amount
      : undefined
  const total = totalDue(terms)
  const offer = p.kind === "Offer"
  const deposit = offer ? `${units(terms.principal)} USDC` : `${units(terms.collateral)} XLM`
  const locked = terms.collateral - p.released - p.claimedXlm
  const by = p.dueAt === null ? "" : ` by ${day(p.dueAt, profile, "long")}`
  const done = (
    <button
      type="button"
      className="go"
      onClick={() => {
        wallet.reset()
        close()
      }}
    >
      Done
    </button>
  )
  const see = (what: string) => (
    <Link className="go" href={href(`/activity?loan=${receipt.id}`)}>
      See my {what}
      <Icon name="arrow" size={17} />
    </Link>
  )
  const link = (
    <a href={explorer(receipt.hash)} target="_blank" rel="noreferrer">
      View on Stellar
    </a>
  )
  switch (receipt.action) {
    case "accept":
      return (
        <Sheet
          end={
            <>
              <Note>
                {borrower ? (
                  <>
                    Repay <b>{units(total)} USDC</b>
                    {by}, at once or in parts. Each payment sends back part of your{" "}
                    <b>{units(terms.collateral)} XLM</b>.
                  </>
                ) : (
                  <>
                    If they repay{by}, you get <b>{units(total)} USDC</b>. You can withdraw each
                    payment as it arrives. <b>{units(terms.collateral)} XLM</b> is locked for you.
                  </>
                )}
              </Note>
              {see("loan")}
            </>
          }
        >
          <div>
            <Label done side={link}>
              {borrower ? "In your wallet now" : "Lent"}
            </Label>
          </div>
          <Arc
            {...clock(profile, terms.term)}
            value={units(terms.principal)}
            unit={`USDC for ${duration(profile, terms.term)}`}
            ends={
              p.acceptedAt !== null && p.dueAt !== null
                ? [day(p.acceptedAt, profile, "long"), day(p.dueAt, profile, "long")]
                : undefined
            }
          />
        </Sheet>
      )
    case "post_request":
    case "fund_offer":
      return (
        <Sheet
          end={
            <>
              {see(offer ? "offer" : "request")}
              <Foot>
                The loan starts as soon as a {offer ? "borrower" : "lender"} takes it, even if
                you’re offline.
              </Foot>
            </>
          }
        >
          <div>
            <Label done side={link}>
              {offer ? "Your offer is open" : "Your request is open"}
            </Label>
            <Big value={units(terms.principal)} unit="USDC" />
          </div>
          <dl className="rows">
            <Row name="Waiting in the contract">{deposit}</Row>
            <Row name="Closes">{date(String(p.expiresAt))}</Row>
          </dl>
        </Sheet>
      )
    case "repay":
      return (
        <Sheet
          end={
            <>
              {done}
              <Foot>
                {locked
                  ? "Each payment sends more of your XLM back."
                  : "This loan is closed. All your XLM is back."}
              </Foot>
            </>
          }
        >
          <div>
            <Label done side={link}>
              {moved("XLM") ? "Back in your wallet" : "Back in your wallet so far"}
            </Label>
            <Big value={near(moved("XLM") ?? p.released)} unit="XLM" />
          </div>
          <Bars
            up={share(p.released, terms)}
            faint={[0, share(p.released - (moved("XLM") ?? p.released), terms)]}
          />
          <dl className="rows">
            {locked ? (
              <>
                <Row name="Still locked">{near(locked)} XLM</Row>
                <Row name="Left to repay">{units(total - p.paid)} USDC</Row>
                <Row name="Deadline">{p.dueAt && day(p.dueAt, profile, "long")}</Row>
              </>
            ) : (
              <>
                <Row name="You repaid">{units(total)} USDC</Row>
                <Row name="Still locked">Nothing</Row>
              </>
            )}
          </dl>
        </Sheet>
      )
    case "cancel":
      return (
        <Sheet
          end={
            <>
              <button type="button" className="go" onClick={wallet.reset}>
                Continue
                <Icon name="arrow" size={17} />
              </button>
              <Foot>One more approval sends it to your wallet.</Foot>
            </>
          }
        >
          <div>
            <Label done side={link}>
              {offer ? "Offer closed" : "Request closed"}
            </Label>
            <h2 className="title">Now take your deposit back</h2>
          </div>
          <dl className="rows">
            <Row name="Ready to take back">{deposit}</Row>
          </dl>
        </Sheet>
      )
    case "refund":
    case "withdraw_usdc":
    case "claim_remaining": {
      const asset =
        receipt.action === "claim_remaining" || (receipt.action === "refund" && !offer)
          ? "XLM"
          : "USDC"
      const amount =
        moved(asset) ??
        (receipt.action === "claim_remaining"
          ? p.claimedXlm
          : receipt.action === "withdraw_usdc"
            ? p.withdrawn
            : offer
              ? terms.principal
              : terms.collateral)
      return (
        <Sheet end={done}>
          <div>
            <Label done side={link}>
              In your wallet now
            </Label>
            <Big value={near(amount)} unit={asset} />
          </div>
        </Sheet>
      )
    }
  }
}

/** The running transaction takes over the panel until it is finished or set aside. */
export function Transaction() {
  const { wallet } = useDesk()
  const { status, preview, receipt } = wallet
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (status === "ready" || status === "pending" || status === "confirmed")
      box.current?.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true })
  }, [status])
  const done = status === "confirmed"
  return (
    <div className="item" ref={box}>
      <p className="unseen" role="status">
        {done && receipt && `${names[receipt.action]} is confirmed on Stellar.`}
      </p>
      {preview && (status === "ready" || status === "signing") && <Review preview={preview} />}
      {status === "pending" && <Pending receipt={receipt} />}
      {done && receipt && <Success receipt={receipt} />}
    </div>
  )
}

/** A short message at the top of the panel: what failed, or what is still running elsewhere. */
export function Strip({ outside }: { outside?: boolean }) {
  const { wallet, watching, watch } = useDesk()
  const { status, error, receipt } = wallet
  if (status === "error" && error)
    return (
      <div className="strip" role="alert">
        <p>
          {error}{" "}
          {receipt && (
            <a href={explorer(receipt.hash)} target="_blank" rel="noreferrer">
              View on Stellar
            </a>
          )}
        </p>
        <button type="button" onClick={() => void wallet.recheck()}>
          Dismiss
        </button>
      </div>
    )
  if ((watching && !outside) || !["ready", "signing", "pending", "confirmed"].includes(status))
    return null
  return (
    <div className="strip" role="status">
      <p>
        {status === "signing"
          ? "Waiting for your wallet."
          : `${receipt ? names[receipt.action] : "Your transaction"} is ${status === "pending" ? "being confirmed" : "confirmed"}.`}
      </p>
      <button type="button" onClick={watch}>
        View
      </button>
    </div>
  )
}
