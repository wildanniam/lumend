"use client"
import { type Terms, totalDue } from "@lumend/shared"
import Link from "next/link"
import { type ReactNode, useEffect, useState } from "react"
import { type Meta, type PositionView, positionView } from "../data"
import { type Intent, readPosition, toPosition, type Update } from "../wallet"
import { useDesk, useIndexed } from "./context"
import { Arc, Bars, Big } from "./figures"
import { Icon } from "./icons"
import {
  clock,
  date,
  day,
  duration,
  near,
  percentage,
  remaining,
  share,
  side,
  units,
} from "./numbers"
import { Act, Foot, Label, More, Note, Outcomes, Row, Sheet, WalletButton } from "./parts"
import { Owed } from "./repayment"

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
              "Can’t confirm this on Stellar right now. Nothing can be sent until it’s checked.",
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

export type Seed = { meta: Meta; position: PositionView }

/**
 * The best verified state of one position. The index is enough while it is current. When it lags,
 * fails or disagrees with a confirmed receipt, only a direct contract read can enable an action.
 * Mount with the position ID as key.
 */
export function usePosition(id: string, seed?: Seed) {
  const { wallet, confirmed, deployment } = useDesk()
  const [attempt, setAttempt] = useState<string | null>(null)
  const checkRace =
    wallet.status === "error" &&
    !!wallet.address &&
    (attempt === wallet.address ||
      (wallet.receipt?.action === "accept" && wallet.receipt.id === id))
  const query = useIndexed<Seed>(`positions/${id}`)
  const { error, retry } = query
  const data = query.data ?? seed
  useEffect(() => {
    if (checkRace) retry()
    if (wallet.status === "idle") setAttempt(null)
  }, [checkRace, retry, wallet.status])
  const cached = data?.position.id === id ? data.position : undefined
  const mismatch = !!data && !cached
  const saved = confirmed.get(`${deployment?.deployment}/${id}`)
  const lagging =
    !!saved &&
    (!cached ||
      saved.position.revision > BigInt(cached.revision) ||
      saved.ledger > (data?.meta.indexedThrough ?? 0))
  const behind =
    !!error || mismatch || (!!cached && (cached.unresolved || data?.meta.freshness !== "current"))
  const fallback = behind || checkRace || lagging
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
  return {
    meta: query.data?.meta,
    p: direct ? positionView(id, direct.position, direct.ledger, direct.closeTime) : cached,
    now: direct?.closeTime ?? data?.meta.indexedCloseTime ?? null,
    allowed: (!!fresh && !readError) || !fallback,
    // Read from the contract because the index is behind.
    ledger: fresh && behind && !lagging ? fresh.ledger : null,
    error:
      readError && error === "Record not found."
        ? "There is no loan with this number."
        : (readError ?? null),
    recheck: () => {
      retry()
      recheck()
    },
    accepting: () => setAttempt(wallet.address),
  }
}

type View = ReturnType<typeof usePosition>
type Shown = { p: PositionView; terms: Terms; view: View; act: (intent: Intent) => void }

/** A blocked label while the state of a position is not confirmed. */
const gate = ({ allowed, error }: View) =>
  error ? { blocked: "Can’t confirm this right now" } : { allowed }

export const nameOf = (p: Pick<PositionView, "kind" | "acceptedAt">) =>
  p.acceptedAt ? "Loan" : p.kind

/** The number of a position leads to its full record. */
export function Name({ id, children }: { id: string; children: ReactNode }) {
  const { href } = useDesk()
  return (
    <Link className="name" href={href(`/loans/${id}`)}>
      {children} #{id}
      <Icon name="next" size={13} />
    </Link>
  )
}

function Deal({ p, terms, view, act }: Shown) {
  const { wallet, profile, deployment } = useDesk()
  const borrow = p.kind === "Offer"
  const asset = borrow ? "XLM" : "USDC"
  const need = borrow ? terms.collateral : terms.principal
  const have = borrow ? wallet.balances?.xlm : wallet.balances?.usdc
  const demo = profile === "Accelerated"
  const length = duration(profile, terms.term)
  const last = day(
    (view.now ?? Date.now() / 1000) + terms.term * (deployment?.secondsPerUnit ?? 86400),
    profile,
    "long",
  )
  const due = units(totalDue(terms))
  return (
    <Sheet
      end={
        <>
          <Note>
            {borrow ? (
              <>
                Repay <b>{due} USDC</b> {demo ? `within ${length}` : `by ${last}`} and all your XLM
                comes back. After that, the lender can claim what’s still locked.
              </>
            ) : (
              <>
                If they don’t, you can claim <b>{units(terms.collateral)} XLM</b>. It may be worth
                less than your loan.
              </>
            )}
          </Note>
          <Act
            blocked={
              have !== undefined && have < need && `You need ${near(need - have)} more ${asset}`
            }
            {...gate(view)}
            run={() => {
              view.accepting()
              act({ action: "accept", id: p.id, position: toPosition(p) })
            }}
          >
            {borrow ? "Lock" : "Lend"} {units(need)} {asset}
          </Act>
        </>
      }
    >
      <Label>{borrow ? "You get today" : "If they repay, you get"}</Label>
      <Arc
        {...clock(profile, terms.term)}
        value={borrow ? units(terms.principal) : due}
        unit={`USDC ${borrow ? "for" : "in"} ${length}`}
        ends={demo ? ["Start", "Deadline"] : ["Today", last]}
      />
    </Sheet>
  )
}

/** Something this account posted that nobody has taken yet. */
function Listing({ p, terms, view, act }: Shown) {
  const { profile } = useDesk()
  const offer = p.kind === "Offer"
  const [value, unit] = offer ? [units(terms.principal), "USDC"] : [units(terms.collateral), "XLM"]
  const name = offer ? "offer" : "request"
  const back = p.rights.refund
  return (
    <Sheet
      end={
        p.refunded ? (
          <Foot>This {name} is closed.</Foot>
        ) : (
          <>
            <Act
              quiet={!back}
              {...gate(view)}
              run={() =>
                act({ action: back ? "refund" : "cancel", id: p.id, position: toPosition(p) })
              }
            >
              {back ? `Take back ${value} ${unit}` : `Cancel ${name}`}
            </Act>
            <Foot>
              {!back
                ? `The loan starts as soon as a ${offer ? "borrower" : "lender"} takes it, even if you’re offline. To cancel, you approve twice: once to close it, once to take your ${unit} back.`
                : p.cancelled
                  ? `You cancelled this ${name}.`
                  : `No one took this ${name} in time.`}
            </Foot>
          </>
        )
      }
    >
      <div>
        <Label done={p.refunded}>
          {p.refunded
            ? "Back in your wallet"
            : back
              ? "Ready to take back"
              : "Waiting in the contract"}
        </Label>
        <Big value={value} unit={unit} />
      </div>
      <dl className="rows">
        <Row name={offer ? "They lock" : "You receive"}>
          {offer ? `${units(terms.collateral)} XLM` : `${units(terms.principal)} USDC`}
        </Row>
        <Row name="Interest">
          {units(terms.interest)} USDC, {percentage(terms.interest, terms.principal)}
        </Row>
        <Row name="Loan length">{duration(profile, terms.term)}</Row>
        {!back && !p.refunded && (
          <Row name="Closes in">
            {(view.now !== null && remaining(p.expiresAt, view.now)) || "a moment"}
          </Row>
        )}
      </dl>
    </Sheet>
  )
}

function Lent({ p, terms, view, act }: Shown) {
  const { profile } = useDesk()
  const position = toPosition(p)
  const total = units(totalDue(terms))
  const { claim, withdraw } = p.rights
  const claimed = p.claimedXlm !== "0"
  const time = clock(profile, terms.term, p.dueAt, view.now)
  const ends: [string, string] = [
    day(p.acceptedAt ?? "0", profile, "long"),
    day(p.dueAt ?? "0", profile, "long"),
  ]
  const take = withdraw && (
    <Act
      quiet={claim}
      {...gate(view)}
      run={() => act({ action: "withdraw_usdc", id: p.id, position })}
    >
      Withdraw {units(p.availableUsdc)} USDC
    </Act>
  )
  if (claim || claimed)
    return (
      <Sheet
        end={
          <>
            <Note>
              They repaid{" "}
              <b>
                {units(p.paid)} of {total} USDC
              </b>
              .
              {claim && withdraw
                ? " The XLM and the USDC are two separate approvals."
                : !claim && !withdraw && " This loan is closed. Everything is in your wallet."}
            </Note>
            {claim && (
              <Act
                {...gate(view)}
                run={() => act({ action: "claim_remaining", id: p.id, position })}
              >
                Claim {near(p.lockedXlm)} XLM
              </Act>
            )}
            {take}
          </>
        }
      >
        <Label done={!claim}>{claim ? "Yours to claim" : "Claimed, in your wallet"}</Label>
        <Arc {...time} value={near(claim ? p.lockedXlm : p.claimedXlm)} unit="XLM" ends={ends} />
      </Sheet>
    )
  if (p.lockedXlm === "0")
    return (
      <Sheet
        end={
          <>
            {take}
            <Foot>{!withdraw && "This loan is closed. Everything is in your wallet."}</Foot>
          </>
        }
      >
        <div>
          <Label done>Repaid in full</Label>
          <Big value={total} unit="USDC" />
        </div>
        <dl className="rows">
          <Row name="Ready to withdraw">{units(p.availableUsdc)} USDC</Row>
          <Row name="Already withdrawn">{units(p.withdrawn)} USDC</Row>
          <Row name="You earned">{units(terms.interest)} USDC</Row>
        </dl>
      </Sheet>
    )
  return (
    <Sheet
      end={
        <>
          <Note>
            {p.paid === "0" ? (
              "If they don’t"
            ) : (
              <>
                They repaid <b>{units(p.paid)} USDC</b> so far. If they stop
              </>
            )}
            , you can claim <b>{near(p.lockedXlm)} XLM</b>. It may be worth less than your loan.
          </Note>
          {take}
        </>
      }
    >
      <Label>If they repay, you get</Label>
      <Arc {...time} value={total} unit={`USDC, ${time.label.toLowerCase()}`} ends={ends} />
    </Sheet>
  )
}

/** A closed loan, a missed deadline or someone else's position. There is nothing to approve. */
function Settled({ p, terms, children }: Pick<Shown, "p" | "terms"> & { children?: ReactNode }) {
  const { profile, wallet } = useDesk()
  const mine = side(p, wallet.address) === "Borrower"
  const back = share(p.released, terms)
  const waiting = p.lockedXlm !== "0"
  const repaid = !waiting && p.claimedXlm === "0"
  return (
    <Sheet
      end={
        <>
          {children}
          <Foot>
            {mine && p.rights.claim
              ? "The deadline has passed, so this loan can’t be repaid anymore. The lender can claim the XLM still locked."
              : !waiting && "This loan is closed."}
          </Foot>
        </>
      }
    >
      <div>
        <Label done={repaid}>{mine ? "Back in your wallet" : "Returned to the borrower"}</Label>
        <Big value={near(p.released)} unit="XLM" />
      </div>
      <Bars up={back} faint={waiting ? undefined : [back, 1]} />
      <dl className="rows">
        <Row name="Repaid">
          {units(p.paid)} of {units(totalDue(terms))} USDC
        </Row>
        <Row name={waiting || repaid ? "Still locked" : "Claimed by the lender"}>
          {repaid ? "Nothing" : `${near(waiting ? p.lockedXlm : p.claimedXlm)} XLM`}
        </Row>
        {p.dueAt && <Row name="Deadline">{day(p.dueAt, profile, "long")}</Row>}
      </dl>
    </Sheet>
  )
}

/** Mount with the position ID as key. */
export function PositionPanel({ id, seed, next }: { id: string; seed?: Seed; next?: () => void }) {
  return <Position id={id} view={usePosition(id, seed)} next={next} />
}

/** Everything one person can understand and do about one position. */
export function Position({ id, view, next }: { id: string; view: View; next?: () => void }) {
  const { wallet, busy, profile } = useDesk()
  const { p, error, recheck, ledger } = view
  if (!p)
    return (
      <Sheet
        end={
          error && (
            <button type="button" className="go quiet" onClick={recheck}>
              Check again
            </button>
          )
        }
      >
        <div>
          <Label>{error ? "Not available" : "Checking on Stellar"}</Label>
          {error && (
            <p className="title" role="alert">
              {error}
            </p>
          )}
        </div>
        {!error && <Arc />}
      </Sheet>
    )
  const { terms } = toPosition(p)
  const role = side(p, wallet.address)
  const act = (intent: Intent) => {
    if (!busy && view.allowed) void wallet.review(intent)
  }
  const shown = { p, terms, view, act }
  function content(p: PositionView) {
    if (p.unresolved)
      return (
        <Sheet
          end={
            <>
              <button type="button" className="go" onClick={recheck}>
                Check again
              </button>
              <Foot>
                Its latest state isn’t available yet, so nothing can be sent. Any deadline still
                runs on Stellar.
              </Foot>
            </>
          }
        >
          <div>
            <Label>Can’t confirm this loan</Label>
            <Big value={units(terms.principal)} unit="USDC" />
          </div>
        </Sheet>
      )
    if (!p.acceptedAt && role) return <Listing {...shown} />
    if (p.rights.accept) return <Deal {...shown} />
    if (role === "Lender") return <Lent {...shown} />
    if (role === "Borrower" && p.rights.repay && p.dueAt) {
      const short = (payment?: bigint) => {
        const have = wallet.balances?.usdc
        return payment && have !== undefined && have < payment
          ? `You need ${near(payment - have)} more USDC`
          : null
      }
      const position = toPosition(p)
      return (
        <Owed
          key={p.revision}
          terms={terms}
          paid={position.paid}
          released={position.released}
          time={clock(profile, terms.term, p.dueAt, view.now)}
          ends={[day(p.acceptedAt ?? "0", profile, "long"), day(p.dueAt, profile, "long")]}
          action={(amount, blocked) => (
            <Act
              {...gate(view)}
              {...((blocked ?? short(amount)) && { blocked: blocked ?? short(amount) })}
              run={() => amount && act({ action: "repay", id, position, amount })}
            >
              Repay {units(amount ?? 0n)} USDC
            </Act>
          )}
        >
          After {day(p.dueAt, profile, "long")}, the lender can claim any XLM still locked.
        </Owed>
      )
    }
    // An offer or a request that this account can no longer take.
    if (!p.acceptedAt || next)
      return (
        <Sheet
          end={
            next && (
              <>
                <button type="button" className="go" onClick={next}>
                  See the next one
                </button>
                <Foot>Nothing left your wallet.</Foot>
              </>
            )
          }
        >
          <div>
            <Label>
              {p.acceptedAt
                ? "Someone just took this one"
                : p.cancelled || p.refunded
                  ? "Closed by its owner"
                  : "No longer open"}
            </Label>
            <Big value={units(terms.principal)} unit="USDC" />
          </div>
        </Sheet>
      )
    return (
      <Settled p={p} terms={terms}>
        {!wallet.address && p.lockedXlm !== "0" && <WalletButton />}
      </Settled>
    )
  }
  return (
    <div className="item">
      {error ? (
        <p className="say" role="alert">
          {error}{" "}
          <button type="button" onClick={recheck}>
            Check again
          </button>
        </p>
      ) : (
        ledger && <p className="say">Read directly from Stellar, ledger {ledger}.</p>
      )}
      {content(p)}
    </div>
  )
}

/** Plain facts about a position for its own page. */
export function Facts({ p, terms, now }: { p: PositionView; terms: Terms; now: number | null }) {
  const { profile, deployment } = useDesk()
  const people = [
    ["Contract", deployment?.contractId],
    ["Posted by", p.maker],
    ["Borrower", p.borrower],
    ["Lender", p.lender],
  ] as const
  return (
    <>
      <dl className="rows facts">
        <Row name="Loan">{units(terms.principal)} USDC</Row>
        <Row name="Interest">
          {units(terms.interest)} USDC, {percentage(terms.interest, terms.principal)} for{" "}
          {duration(profile, terms.term)}
        </Row>
        <Row name="Collateral">{units(terms.collateral)} XLM</Row>
        <Row name={p.dueAt ? "Started" : "Closes"}>{date(p.acceptedAt ?? p.expiresAt)}</Row>
        {p.dueAt && (
          <Row name="Repay before">
            {date(p.dueAt)}
            {p.rights.repay && now !== null && `, ${remaining(p.dueAt, now)} left`}
          </Row>
        )}
      </dl>
      <div className="more">
        <More title="Contract and accounts">
          {people.map(
            ([name, value]) =>
              value && (
                <p key={name}>
                  {name} <code>{value}</code>
                </p>
              ),
          )}
        </More>
        {p.kind === "Request" && p.rights.accept && <Outcomes terms={terms} />}
      </div>
    </>
  )
}
