"use client"
import { type ReactNode, useLayoutEffect, useRef } from "react"
import { count, roll, still, vars } from "../motion"
import { useDesk } from "./context"
import type { Clock } from "./numbers"

const twenty = count(20)

/** The text is always the exact value. Only its digits move. */
function Reel({ text }: { text: string }) {
  const node = useRef<HTMLSpanElement>(null)
  const { last } = useDesk()
  const before = useRef(text)
  useLayoutEffect(() => {
    if (last.current.big !== text) before.current = last.current.big ?? ""
    last.current.big = text
    if (node.current && before.current !== text && !still())
      return roll(node.current, before.current, text)
  }, [text, last])
  return (
    <span className="reel" ref={node}>
      {text}
    </span>
  )
}

export function Big({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="big" style={vars({ "--n": value.length })}>
      <Reel text={value} />
      <small>{unit}</small>
    </p>
  )
}

const RADIUS = 164
const WIDTH = 26
const point = (angle: number, r: number) =>
  `${(Math.cos(angle) * r).toFixed(2)} ${(Math.sin(angle) * r).toFixed(2)}`

/** Before a loan starts, its days grow brighter toward the deadline. */
export const bright = (i: number, n: number) => 0.3 + 0.7 * ((i + 1) / n) ** 1.15

/** One day of the arc. Its 5px outline rounds the corners. Too many days become thin lines. */
export function segment(i: number, n: number) {
  const from = Math.PI * (1 + i / n)
  const to = Math.PI * (1 + (i + 1) / n)
  if (n > 39) {
    const middle = (from + to) / 2
    return `M${point(middle, RADIUS)}L${point(middle, RADIUS - WIDTH)}`
  }
  const outer = RADIUS - 2.5
  const inner = RADIUS - WIDTH + 2.5
  const [a, b] = [5 / outer, 5 / inner]
  return `M${point(from + a, outer)}A${outer} ${outer} 0 0 1 ${point(to - a, outer)}L${point(to - b, inner)}A${inner} ${inner} 0 0 0 ${point(from + b, inner)}Z`
}

/**
 * The time of one loan around its amount, from the first day on the left to the deadline on the
 * right. Every piece is a day, or a minute of a demo loan. Days that passed are faint. Past 90
 * pieces, each one stands for a few days.
 */
export function Arc({
  term = 30,
  left = term,
  value,
  unit,
  ends,
}: Partial<Clock> & { value?: string; unit?: string; ends?: [start: string, end: string] }) {
  const step = Math.ceil(term / 90)
  const n = Math.ceil(term / step)
  const light = (i: number) => (left === term ? bright(i, n) : i * step >= term - left ? 1 : 0.2)
  return (
    <div className="arc" data-wait={!value}>
      <svg viewBox="-164 -164 328 164" aria-hidden="true" data-fine={n > 39}>
        {count(n).map((i) => (
          <path key={i} d={segment(i, n)} style={vars({ "--i": i, "--light": light(i) })} />
        ))}
      </svg>
      {value && <Big value={value} unit={unit ?? ""} />}
      {ends && (
        <p className="ends">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </p>
      )}
    </div>
  )
}

/**
 * Twenty bars stand for all the XLM in a loan. A tall bar is free and a short one is locked.
 * `up` is the free share from the left. `faint` is the part that is not about this moment.
 */
export function Bars({
  up = 0,
  faint: [from, to] = [0, 0],
  children,
}: {
  up?: number
  faint?: [from: number, to: number]
  children?: ReactNode
}) {
  return (
    <div
      className="bars"
      aria-hidden="true"
      style={vars({ "--up": up * 20, "--faint-from": from * 20, "--faint-to": to * 20 })}
    >
      {twenty.map((i) => (
        <i key={i} style={vars({ "--i": i })} />
      ))}
      {children}
    </div>
  )
}
