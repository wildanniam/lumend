"use client"
import { type PointerEvent, useEffect, useRef, useState } from "react"
import { Icon } from "../(desk)/icons"
import { Pick } from "../controls"
import { count, still, vars } from "../motion"
import { chase, clamp, mix, settle, smooth, span, useFrame } from "./motion"
import { Card, Count, Head } from "./parts"
import { CornerPlate } from "./plate"

/** What the contract fixes for the whole loan: the share per payment, the interest and the date. */
export function Terms() {
  return (
    <section className="section" id="terms" tabIndex={-1}>
      <Head name="Example loan" lines={["Agree the terms once.", "The price can’t change them."]} />
      <div className="bento">
        <Payback />
        <Card className="fee" order={1}>
          <h3>Fixed interest</h3>
          <p>Set before the loan starts. It never grows.</p>
          <p className="big">
            <Count text="2" />
            <small>USDC</small>
          </p>
          <div className="split" aria-hidden="true">
            <i />
            <i />
          </div>
          <p className="ends">
            <span>
              <b>80</b> borrowed
            </span>
            <span>
              <b>82</b> due
            </span>
          </p>
        </Card>
        <Length />
      </div>
    </section>
  )
}

// The loan is paid back in twenty pieces: 4.10 USDC returns 50 XLM.
const PIECES = 20
const usdc = (pieces: number) =>
  Number.isInteger(pieces) && pieces % 10 === 0 ? String(pieces * 4.1) : (pieces * 4.1).toFixed(2)
const xlm = (pieces: number) => Math.round(pieces * 50).toLocaleString("en-US")

/** Drag a payment. Each bar fills as it passes and springs into place on release. */
function Payback() {
  const [paid, setPaid] = useState(0)
  const bars = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLSpanElement>(null)
  const sent = useRef<HTMLElement>(null)
  const locked = useRef<HTMLElement>(null)
  const view = useRef({
    at: 0,
    speed: 0,
    // How far the edge is blurred over its neighbors, which follows the movement.
    stir: 0,
    // Where a finger or the first demonstration holds the edge. Null lets it spring to a bar.
    hold: null as number | null,
    demo: 0,
    dragging: false,
    before: 0,
    // Where a finger landed. It may still turn into a scroll.
    touch: null as number | null,
    drawn: "",
  })

  function paint() {
    const v = view.current
    const at = clamp(v.at, 0, PIECES)
    const key = `${at} ${v.stir}`
    if (key === v.drawn) return
    v.drawn = key
    const reach = v.stir * 1.5
    const push = clamp(Math.abs(v.speed) / 26) * 0.07
    for (const [i, bar] of [...(bars.current?.querySelectorAll("i") ?? [])].entries()) {
      const full = smooth(span(at - i, -reach, 1 + reach))
      const wave = push * Math.exp(-((at - i - 0.5) ** 2) / 5)
      bar.style.setProperty("--up", Math.min(1, 0.5 + 0.43 * full + wave).toFixed(4))
      bar.style.setProperty("--full", span(full, 0.15, 0.85).toFixed(3))
    }
    bars.current?.style.setProperty("--at", (at / PIECES).toFixed(4))
    if (back.current) back.current.textContent = xlm(at)
    if (sent.current) sent.current.textContent = `${usdc(at)} USDC`
    if (locked.current) locked.current.textContent = `${xlm(PIECES - at)} XLM`
  }

  // Show once what a payment does, unless the visitor got there first.
  function demonstrate() {
    const v = view.current
    if (paid || v.dragging) return
    setPaid(10)
    if (!still()) v.demo = performance.now() + 260
  }

  useFrame((now, dt) => {
    const v = view.current
    if (still()) {
      v.at = paid
      return paint()
    }
    if (v.demo) {
      const t = clamp((now - v.demo) / 1250)
      v.hold = 10 * smooth(t)
      if (t === 1) {
        v.demo = 0
        v.hold = null
      }
    }
    const goal = v.hold ?? paid
    if (v.at === goal && !v.stir && !v.speed) return
    if (v.hold !== null) {
      const next = chase(v.at, goal, 30, dt)
      v.speed = (next - v.at) / dt
      v.at = next
    } else {
      // A spring, in small steps so that it stays calm on a slow display.
      for (let i = 0; i < 4; i++) {
        v.speed += (-(v.at - goal) * 300 - v.speed * 25) * (dt / 4)
        v.at += v.speed * (dt / 4)
      }
      if (Math.abs(v.at - goal) < 0.003 && Math.abs(v.speed) < 0.05) {
        v.at = goal
        v.speed = 0
      }
    }
    v.stir = chase(v.stir, v.hold === null ? clamp(Math.abs(v.speed) / 14) : 1, 9, dt)
    if (v.stir < 0.004) v.stir = 0
    paint()
  })

  function drag(e: PointerEvent) {
    const box = bars.current?.getBoundingClientRect()
    if (!box) return
    const at = clamp((e.clientX - box.left) / box.width) * PIECES
    view.current.demo = 0
    view.current.hold = still() ? null : at
    setPaid(Math.round(at))
  }
  function release() {
    view.current.dragging = false
    view.current.hold = null
  }

  return (
    <Card className="payback" seen={demonstrate}>
      <div className="row">
        <div>
          <h3>Pay USDC, get XLM back</h3>
          <p>Every payment returns the same share of your XLM. Drag to try it.</p>
        </div>
        <p className="big">
          <span ref={back}>0</span>
          <small>XLM back</small>
        </p>
      </div>
      <div className="bars" ref={bars}>
        {count(PIECES).map((i) => (
          <i key={i} />
        ))}
        <input
          type="range"
          max={PIECES}
          value={paid}
          aria-label="Amount repaid"
          aria-valuetext={`${usdc(paid)} USDC repaid, ${xlm(paid)} XLM back`}
          onChange={(e) => {
            if (view.current.dragging) return
            view.current.demo = 0
            view.current.hold = null
            setPaid(Number(e.currentTarget.value))
          }}
          onPointerDown={(e) => {
            const touch = e.pointerType === "touch" ? e.clientX : null
            Object.assign(view.current, { dragging: true, before: paid, touch, demo: 0 })
            if (touch === null) drag(e)
          }}
          onPointerMove={(e) => {
            const v = view.current
            if (!v.dragging || (v.touch !== null && Math.abs(e.clientX - v.touch) < 7)) return
            v.touch = null
            drag(e)
          }}
          onPointerUp={(e) => {
            if (view.current.dragging) drag(e)
            release()
          }}
          onPointerCancel={() => {
            if (view.current.dragging) setPaid(view.current.before)
            release()
          }}
        />
        <span className="grip" aria-hidden="true">
          <Icon name="slide" size={20} />
        </span>
      </div>
      <p className="ends">
        <span>
          You paid <b ref={sent}>0 USDC</b> of 82
        </span>
        <span>
          <b ref={locked}>1,000 XLM</b> locked
        </span>
      </p>
    </Card>
  )
}

const lengths = [
  [7, "7 days"],
  [14, "14 days"],
  [30, "30 days"],
] as const
type Days = (typeof lengths)[number][0]
const isLength = (day: number): day is Days => lengths.some(([days]) => days === day)
// The ruler goes on after the longest loan, because something can still happen then.
const RULER = 42

/** Choose a length on the left and the one date that matters moves on the right. */
function Length() {
  const [term, setTerm] = useState<Days>(30)
  // The day that the moving date passes, rounded.
  const [day, setDay] = useState<number>(30)
  const due = useRef<HTMLDivElement>(null)
  const today = useRef<HTMLParagraphElement>(null)
  const tens = useRef<HTMLElement>(null)
  const ones = useRef<HTMLElement>(null)
  const view = useRef({
    day: 30,
    begun: false,
    trip: null as { from: number; to: number; start: number; duration: number } | null,
  })

  function paint(at: number) {
    const node = due.current
    if (!node || !tens.current || !ones.current || !today.current) return
    view.current.day = at
    setDay(Math.round(at))
    const x = (at / RULER) * node.offsetWidth
    const clear = today.current.offsetWidth
    // Early dates have no room on their left, so their label changes sides.
    const side = smooth(span(at, 9, 13))
    node.style.setProperty("--day", at.toFixed(3))
    node.style.setProperty("--due", Math.abs(side * 2 - 1).toFixed(3))
    node.style.setProperty("--today", span(x, clear + 2, clear + 22).toFixed(3))
    node.dataset.early = String(side < 0.5)
    // Two wheels of digits. The tens turn only while the ones pass from nine to zero.
    const one = at % 10
    const ten = Math.floor(at / 10) + Math.max(0, one - 9)
    turn(ones.current, one)
    turn(tens.current, ten, clamp(ten))
  }

  function go(to: Days, from = view.current.day, delay = 0) {
    if (still()) return paint(to)
    view.current.trip = {
      from,
      to,
      start: performance.now() + delay,
      duration: delay ? 1700 : 1000,
    }
  }
  function begin() {
    if (view.current.begun) return
    view.current.begun = true
    go(term, 0, 220)
  }
  function choose(next: Days) {
    setTerm(next)
    view.current.begun = true
    go(next)
  }

  useFrame((now) => {
    const { trip } = view.current
    if (!trip) return
    const t = clamp((now - trip.start) / trip.duration)
    if (t === 1) view.current.trip = null
    paint(mix(trip.from, trip.to, settle(t)))
  })
  // biome-ignore lint/correctness/useExhaustiveDependencies: Painting only reads refs.
  useEffect(() => {
    const node = due.current
    if (!node) return
    const watch = new ResizeObserver(() => paint(view.current.day))
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  return (
    <>
      <Card className="length" seen={begin}>
        <h3>Pick the length</h3>
        <Pick label="Loan length" options={lengths} value={term} change={choose} />
        <div className="days" aria-hidden="true">
          {count(30).map((i) => {
            const n = i + 1
            return (
              <i
                key={n}
                data-day={n < day ? "on" : n === day ? "end" : undefined}
                data-stop={isLength(n)}
                onPointerUp={() => isLength(n) && choose(n)}
              >
                {n}
              </i>
            )
          })}
        </div>
      </Card>
      <Card className="deep due" order={1} seen={begin}>
        <CornerPlate x={74} y={-6} />
        <h3>One date to remember</h3>
        <p className="big">
          <span aria-hidden="true">
            Day{" "}
            <span className="wheels">
              <i ref={tens}>
                {count(10).map((digit) => (
                  <u key={digit}>{digit}</u>
                ))}
              </i>
              <i ref={ones}>
                {count(11).map((digit) => (
                  <u key={digit}>{digit % 10}</u>
                ))}
              </i>
            </span>
          </span>
        </p>
        <p className="unseen" aria-live="polite">
          80 USDC received today. 82 USDC due on day {term}. After that, the lender can claim the
          XLM still locked.
        </p>
        <div className="rule" ref={due} aria-hidden="true">
          <div className="ticks">
            {count(RULER + 1).map((i) => (
              <i key={i} data-on={i <= day} style={vars({ "--i": i })} />
            ))}
          </div>
          <p className="today" ref={today}>
            Today<b>80 USDC received</b>
          </p>
          <i className="stick" />
          <p className="end">
            Due<b>82 USDC</b>
          </p>
          <p className="late">
            After that<b>Lender can claim</b>
          </p>
        </div>
      </Card>
    </>
  )
}

/** Turn a wheel to a digit. Its width changes from one digit to the next on the way. */
function turn(wheel: HTMLElement, at: number, open = 1) {
  const digits = wheel.children
  const size = Number.parseFloat(getComputedStyle(wheel).fontSize)
  const wide = (digit: number) => digits[digit]?.getBoundingClientRect().width ?? 0
  const from = Math.floor(at)
  const width = mix(wide(from), wide(from + 1) || wide(0), at - from) * open
  wheel.style.width = `${width / size}em`
  wheel.style.opacity = String(open)
  wheel.style.transform = `translateY(${-at * 1.06}em)`
}
