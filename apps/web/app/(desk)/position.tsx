"use client"
import { type Terms, totalDue } from "@lumend/shared"
import { type ReactNode, useEffect, useState } from "react"
import { type Meta, type PositionView, positionView } from "../data"
import { type Intent, readPosition, toPosition, type Update } from "../wallet"
import { useDesk, useIndexed } from "./context"
import { date, day, duration, near, percentage, remaining, side, state, units } from "./numbers"
import { Act, Big, Blocks, Foot, Label, Mid, Outcomes, Timeline, WalletButton } from "./parts"
import { Repay } from "./repayment"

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

const reached = (p: PositionView, now: number | null) => {
  const start = Number(p.acceptedAt ?? p.postedAt)
  const end = Number(p.dueAt ?? p.expiresAt)
  return now === null ? 0 : Math.min(Math.max((now - start) / (end - start), 0), 1)
}

/** A blocked label while the state of a position is not confirmed. */
const gate = ({ allowed, error }: View) =>
  error ? { blocked: "Can’t confirm this right now" } : { allowed }

/** When a loan taken now would end. */
function useDue(terms: Terms, now: number | null) {
  const { profile, deployment } = useDesk()
  const seconds = terms.term * (deployment?.secondsPerUnit ?? 86400)
  return profile === "Standard"
    ? { by: `by ${day((now ?? Date.now() / 1000) + seconds, profile, "long")}`, from: "Today" }
    : { by: `within ${terms.term} minutes`, from: "Now" }
}

function Deal({ p, terms, view, act }: Shown) {
  const { wallet, profile } = useDesk()
  const { by, from } = useDue(terms, view.now)
  const borrow = p.kind === "Offer"
  const need = borrow ? terms.collateral : terms.principal
  const have = borrow ? wallet.balances?.xlm : wallet.balances?.usdc
  const asset = borrow ? "XLM" : "USDC"
  const short = have !== undefined && have < need && `You need ${near(need - have)} more ${asset}`
  const holding = have !== undefined && `You have ${near(have)} ${asset}`
  const interest = `${units(terms.interest)} USDC interest`
  const to = profile === "Standard" ? by.slice(3) : `In ${terms.term} minutes`
  const button = (
    <Act
      blocked={short}
      {...gate(view)}
      run={() => {
        view.accepting()
        act({ action: "accept", id: p.id, position: toPosition(p) })
      }}
    >
      {borrow ? `Lock ${units(need)} XLM` : `Lend ${units(need)} USDC`}
    </Act>
  )
  const demo = profile === "Accelerated"
  return borrow ? (
    <>
      <div>
        <Label>You get today</Label>
        <Big value={units(terms.principal)} unit="USDC" />
      </div>
      <div>
        <Label side={holding}>You lock</Label>
        <Mid value={units(terms.collateral)} unit="XLM" />
        <Blocks fill={() => "yours"} />
      </div>
      <div>
        <Label side={interest}>You repay</Label>
        <Mid value={units(totalDue(terms))} unit="USDC" />
        <Timeline from={from} to={to} />
      </div>
      <div>
        {button}
        <Foot>
          {demo
            ? `Demo loan. You have only ${terms.term} minutes to repay once it starts, even if you’re offline. After that, the lender can claim what’s still locked.`
            : `Repay ${by} and all your XLM comes back. After that, the lender can claim what’s still locked.`}
        </Foot>
      </div>
    </>
  ) : (
    <>
      <div>
        <Label side={holding}>If they repay</Label>
        <Big value={units(totalDue(terms))} unit="USDC" />
      </div>
      <div>
        <Label>If they don’t</Label>
        <Mid value={units(terms.collateral)} unit="XLM" />
        <Blocks fill={() => "locked"} />
      </div>
      <div>
        <Label side={interest}>You lend</Label>
        <Mid value={units(terms.principal)} unit="USDC" />
        <Timeline from={from} to={to} />
      </div>
      <div>
        {button}
        <Foot>
          {demo && `Demo loan. It ends ${terms.term} minutes after you fund it. `}
          If they repay part, you keep that USDC and can claim the XLM still locked. It may be worth
          less than your loan.
        </Foot>
      </div>
    </>
  )
}

function Listing({ p, terms, view, act }: Shown) {
  const { profile } = useDesk()
  const offer = p.kind === "Offer"
  const deposit = offer ? `${units(terms.principal)} USDC` : `${units(terms.collateral)} XLM`
  const name = offer ? "offer" : "request"
  if (p.refunded)
    return (
      <>
        <div>
          <Label>Back in your wallet</Label>
          <Big
            value={units(offer ? terms.principal : terms.collateral)}
            unit={offer ? "USDC" : "XLM"}
          />
        </div>
        <Foot>This {name} is closed.</Foot>
      </>
    )
  const back = p.rights.refund
  return (
    <>
      <div>
        <Label>{back ? "Ready to take back" : "Waiting in the contract"}</Label>
        <Big
          value={units(offer ? terms.principal : terms.collateral)}
          unit={offer ? "USDC" : "XLM"}
        />
      </div>
      <div>
        <Label side={`${units(terms.interest)} USDC interest`}>
          {offer ? "They lock" : "You receive"}
        </Label>
        <Mid
          value={units(offer ? terms.collateral : terms.principal)}
          unit={`${offer ? "XLM" : "USDC"} for ${duration(profile, terms.term)}`}
        />
      </div>
      {!back && (
        <div>
          <Label>
            Closes in {(view.now !== null && remaining(p.expiresAt, view.now)) || "a moment"}
          </Label>
          <Timeline from={stamp(p.postedAt)} to={stamp(p.expiresAt)} past={reached(p, view.now)} />
        </div>
      )}
      <div>
        <Act
          quiet={!back}
          {...gate(view)}
          run={() => act({ action: back ? "refund" : "cancel", id: p.id, position: toPosition(p) })}
        >
          {back ? `Take back ${deposit}` : `Cancel ${name}`}
        </Act>
        <Foot>
          {back
            ? p.cancelled
              ? `You cancelled this ${name}.`
              : `No one took this ${name} in time.`
            : `The loan starts as soon as a ${offer ? "borrower" : "lender"} takes it, even if you’re offline. To cancel, you approve twice: once to close it, once to take your ${offer ? "USDC" : "XLM"} back.`}
        </Foot>
      </div>
    </>
  )
}

const stamp = (time: string) =>
  new Date(Number(time) * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

function Lent({ p, terms, view, act }: Shown) {
  const { profile } = useDesk()
  const position = toPosition(p)
  const total = totalDue(terms)
  const repaid = Number((position.released * 10000n) / terms.collateral) / 10000
  const { claim, withdraw } = p.rights
  const left = view.now !== null && p.dueAt ? remaining(p.dueAt, view.now) : null
  const time = p.dueAt && (
    <div>
      <Label>{left ? `${left} left` : "The deadline has passed"}</Label>
      <Timeline
        from={day(p.acceptedAt ?? 0, profile, "short")}
        to={day(p.dueAt, profile, "long")}
        past={reached(p, view.now)}
      />
    </div>
  )
  const take = withdraw && (
    <Act
      quiet={claim}
      {...gate(view)}
      run={() => act({ action: "withdraw_usdc", id: p.id, position })}
    >
      Withdraw {units(p.availableUsdc)} USDC
    </Act>
  )
  if (claim || p.claimedXlm !== "0")
    return (
      <>
        <div>
          <Label>{claim ? "Yours to claim" : "Claimed, in your wallet"}</Label>
          <Big value={near(claim ? p.lockedXlm : p.claimedXlm)} unit="XLM" />
          <Blocks fill={(x) => (x < repaid ? "gone" : "yours")} />
        </div>
        <div>
          <Label side={`of ${units(total)} USDC`}>Repaid to you</Label>
          <Mid value={units(p.paid)} unit="USDC" />
        </div>
        {time}
        <div>
          {claim && (
            <Act {...gate(view)} run={() => act({ action: "claim_remaining", id: p.id, position })}>
              Claim {near(p.lockedXlm)} XLM
            </Act>
          )}
          {take}
          <Foot>{claim && withdraw && "The XLM and the USDC are two separate approvals."}</Foot>
        </div>
      </>
    )
  if (p.lockedXlm === "0")
    return (
      <>
        <div>
          <Label>Repaid in full</Label>
          <Big value={units(total)} unit="USDC" />
        </div>
        <div>
          <Label side={`${units(p.withdrawn)} USDC already withdrawn`}>Ready to withdraw</Label>
          <Mid value={units(p.availableUsdc)} unit="USDC" />
        </div>
        <div>
          {take}
          <Foot>{!withdraw && "This loan is closed. Everything is in your wallet."}</Foot>
        </div>
      </>
    )
  return (
    <>
      <div>
        <Label side={`${units(p.paid)} USDC repaid so far`}>If they repay</Label>
        <Big value={units(total)} unit="USDC" />
      </div>
      <div>
        <Label>If they don’t</Label>
        <Mid value={near(p.lockedXlm)} unit="XLM" />
        <Blocks fill={(x) => (x < repaid ? "gone" : "locked")} />
      </div>
      {time}
      <div>
        {take}
        <Foot>
          {p.dueAt && `After ${day(p.dueAt, profile, "long")}, `}you can claim any XLM still locked.
          It may be worth less than your loan.
        </Foot>
      </div>
    </>
  )
}

/** A closed loan, a missed deadline or someone else's position. There is nothing to approve. */
function Settled({ p, terms, view, children }: Omit<Shown, "act"> & { children?: ReactNode }) {
  const { profile, wallet } = useDesk()
  const position = toPosition(p)
  const mine = side(p, wallet.address) === "Borrower"
  const share = Number((position.released * 10000n) / terms.collateral) / 10000
  const waiting = p.lockedXlm !== "0"
  return (
    <>
      <div>
        <Label side={state(p)}>{mine ? "Back in your wallet" : "Returned to the borrower"}</Label>
        <Big value={near(p.released)} unit="XLM" />
        <Blocks fill={(x) => (x < share ? "yours" : waiting ? "locked" : "gone")} />
      </div>
      <div>
        <Label side={`of ${units(totalDue(terms))} USDC`}>Repaid</Label>
        <Mid value={units(p.paid)} unit="USDC" />
      </div>
      <div>
        {waiting || p.claimedXlm !== "0" ? (
          <>
            <Label>{waiting ? "Still locked" : "Claimed by the lender"}</Label>
            <Mid value={near(waiting ? p.lockedXlm : p.claimedXlm)} unit="XLM" />
          </>
        ) : (
          <Label>Nothing left locked</Label>
        )}
        {p.acceptedAt && p.dueAt && (
          <Timeline
            from={day(p.acceptedAt, profile, "short")}
            to={day(p.dueAt, profile, "long")}
            past={reached(p, view.now)}
          />
        )}
      </div>
      <div>
        {children}
        <Foot>
          {mine && p.rights.claim
            ? "The deadline has passed, so this loan can’t be repaid anymore. The lender can claim the XLM still locked."
            : !waiting && "This loan is closed."}
        </Foot>
      </div>
    </>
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
  const note = error ? (
    <p className="say" role="alert">
      {error}{" "}
      <button type="button" onClick={recheck}>
        Check again
      </button>
    </p>
  ) : (
    ledger && <p className="say">Read directly from Stellar, ledger {ledger}.</p>
  )
  if (!p)
    return (
      <div className="item">
        <div>
          <Label>{error ? "Not available" : "Checking on Stellar"}</Label>
          {error && (
            <p className="mid" role="alert">
              {error}
            </p>
          )}
        </div>
        {error && (
          <button type="button" className="go quiet" onClick={recheck}>
            Check again
          </button>
        )}
      </div>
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
        <>
          <div>
            <Label>Can’t confirm this loan</Label>
            <Mid value={units(terms.principal)} unit="USDC" />
          </div>
          <div>
            <button type="button" className="go" onClick={recheck}>
              Check again
            </button>
            <Foot>
              Its latest state isn’t available yet, so nothing can be sent. Any deadline still runs
              on Stellar.
            </Foot>
          </div>
        </>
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
      const due = day(p.dueAt, profile, "long")
      const position = toPosition(p)
      return (
        <Repay
          key={p.revision}
          terms={terms}
          paid={position.paid}
          released={position.released}
          time={
            <div>
              <Label>{(view.now !== null && remaining(p.dueAt, view.now)) || "Moments"} left</Label>
              <Timeline
                from={day(p.acceptedAt ?? 0, profile, "short")}
                to={due}
                past={reached(p, view.now)}
              />
            </div>
          }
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
          After {due}, the lender can claim any XLM still locked.
        </Repay>
      )
    }
    if (!p.acceptedAt)
      return (
        <>
          <div>
            <Label>{p.cancelled || p.refunded ? "Closed by its owner" : "No longer open"}</Label>
            <Mid value={units(terms.principal)} unit="USDC" />
          </div>
          <div>{next && <NextButton next={next} />}</div>
        </>
      )
    if (next)
      return (
        <>
          <div>
            <Label>Someone just took this one</Label>
            <Mid value={units(terms.principal)} unit="USDC" />
          </div>
          <div>
            <NextButton next={next} />
            <Foot>Nothing left your wallet.</Foot>
          </div>
        </>
      )
    return (
      <Settled {...shown}>{!wallet.address && p.lockedXlm !== "0" && <WalletButton />}</Settled>
    )
  }
  return (
    <div className="item fade">
      {note}
      {content(p)}
    </div>
  )
}

function NextButton({ next }: { next: () => void }) {
  return (
    <button type="button" className="go" onClick={next}>
      See the next one
    </button>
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
      <dl className="facts">
        <div>
          <dt>Loan</dt>
          <dd>{units(terms.principal)} USDC</dd>
        </div>
        <div>
          <dt>Interest</dt>
          <dd>
            {units(terms.interest)} USDC, {percentage(terms.interest, terms.principal)} for{" "}
            {duration(profile, terms.term)}
          </dd>
        </div>
        <div>
          <dt>Collateral</dt>
          <dd>{units(terms.collateral)} XLM</dd>
        </div>
        <div>
          <dt>{p.dueAt ? "Started" : "Closes"}</dt>
          <dd>{date(p.acceptedAt ?? p.expiresAt)}</dd>
        </div>
        {p.dueAt && (
          <div>
            <dt>Repay before</dt>
            <dd>
              {date(p.dueAt)}
              {p.rights.repay && now !== null && `, ${remaining(p.dueAt, now)} left`}
            </dd>
          </div>
        )}
      </dl>
      <details>
        <summary>Contract and accounts</summary>
        {people.map(
          ([name, value]) =>
            value && (
              <p key={name}>
                {name} <code>{value}</code>
              </p>
            ),
        )}
      </details>
      {p.kind === "Request" && p.rights.accept && <Outcomes terms={terms} />}
    </>
  )
}
