"use client"
import { formatUnits, type Terms, totalDue } from "@lumend/shared"
import { useState } from "react"
import { useDesk } from "./context"
import { Collateral, Icon } from "./icons"
import { duration, preview, units } from "./numbers"

type PaymentProps = {
  terms: Terms
  paid?: bigint
  released?: bigint
  submit?: (payment: bigint) => void
  disabled?: boolean
}
export function Payment({ terms, paid = 0n, released = 0n, submit, disabled }: PaymentProps) {
  const { busy, wallet, profile } = useDesk()
  const due = totalDue(terms) - paid
  const [text, set] = useState(() => formatUnits(due > 1n ? due / 2n : due))
  const result = preview(terms, text, paid, released)
  const fraction = Number(((result?.releasing ?? 0n) * 10000n) / terms.collateral) / 10000
  const ratio = Number((released * 10000n) / terms.collateral) / 10000
  return (
    <div className={submit ? "payment" : "example"}>
      {!submit && (
        <div className="release-art">
          <div className="eyeline">
            <Icon name="lock" size={15} />
            Collateral preview
          </div>
          <Collateral fraction={fraction} />
          <div
            className={
              result && units(result.releasing).length > 5
                ? "release-result long"
                : "release-result"
            }
          >
            <strong>
              {result ? units(result.releasing) : "—"} <small>XLM</small>
            </strong>
            <p>Would return to your wallet</p>
          </div>
          <span className="art-badge">Example only</span>
        </div>
      )}
      <section className="calculator">
        <h2>{submit ? "Repay USDC" : "Try a repayment"}</h2>
        {!submit && (
          <p>
            Borrow {units(terms.principal)} USDC for {duration(profile, terms.term)} against{" "}
            {units(terms.collateral)} XLM. Repay {units(due)} USDC including {units(terms.interest)}{" "}
            USDC fixed interest.
          </p>
        )}
        <label className="amount-field">
          <span>Payment amount</span>
          <span className="field-box">
            <input
              inputMode="decimal"
              disabled={!!submit && busy}
              value={text}
              autoComplete="off"
              aria-invalid={!result}
              aria-describedby="repayment-result"
              onChange={(e) => set(e.target.value)}
            />
            <strong>USDC</strong>
          </span>
        </label>
        <div className="quick">
          {[25, 50, 75, 100].map((percent) => {
            const portion = (due * BigInt(percent)) / 100n
            return (
              <button
                type="button"
                key={percent}
                disabled={portion === 0n || (!!submit && busy)}
                aria-pressed={result?.payment === portion}
                onClick={() => set(formatUnits(portion))}
              >
                {percent === 100 ? "Full" : `${percent}%`}
              </button>
            )
          })}
        </div>
        <div id="repayment-result" aria-live="polite">
          {!result && (
            <p role="alert">
              Enter up to {units(due)} USDC with at most 7 decimals. The payment must release at
              least one unit of collateral.
            </p>
          )}
          <div className="unlock-track" aria-hidden="true">
            <div style={{ width: `${ratio * 100}%` }} />
            <div style={{ width: `${fraction * 100}%` }} />
          </div>
          <dl className="figures">
            {released > 0n && (
              <div>
                <dt>Already released</dt>
                <dd>{units(released)} XLM</dd>
              </div>
            )}
            <div>
              <dt>Would release</dt>
              <dd className="positive">{result ? `${units(result.releasing)} XLM` : "—"}</dd>
            </div>
            <div>
              <dt>Still locked</dt>
              <dd>{result ? `${units(result.locked)} XLM` : "—"}</dd>
            </div>
            <div>
              <dt>Left to repay</dt>
              <dd>{result ? `${units(result.remaining)} USDC` : "—"}</dd>
            </div>
          </dl>
        </div>
        {submit && (
          <button
            className="btn solid wide"
            type="button"
            disabled={disabled || !result || busy}
            onClick={() => result && submit(result.payment)}
          >
            {wallet.status === "reviewing" ? "Checking…" : "Review repayment"}
            <Icon name="arrow" />
          </button>
        )}
      </section>
    </div>
  )
}

export const standard: Terms = {
  principal: 800000000n,
  collateral: 10000000000n,
  interest: 20000000n,
  term: 30,
  listingSeconds: 86400n,
}

export const accelerated: Terms = {
  principal: 80000000n,
  collateral: 1000000000n,
  interest: 2000000n,
  term: 7,
  listingSeconds: 86400n,
}
