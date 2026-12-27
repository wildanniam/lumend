"use client"
import { useEffect, useRef } from "react"
import { still } from "../motion"
import { engrave, pixels } from "./engrave"
import { chase, clamp, mouse, settle, span, uncovered, useFrame } from "./motion"
import { Launch, SectionLink } from "./parts"

const WEIGHT = 560

/** The page lifts at the end and the name rises behind it. */
export function Footer() {
  const foot = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const below = useRef<HTMLDivElement>(null)
  const word = useRef<HTMLDivElement>(null)
  const draw = useRef<ReturnType<typeof engrave>>(undefined)
  const size = useRef({ width: 0, height: 0, density: 1, line: 0 })
  const near = useRef(0)
  // Each letter's middle is measured while it still has its own width.
  const letters = useRef({ weights: Array.from("Lumend", () => WEIGHT), middles: [] as number[] })

  useEffect(() => {
    const node = canvas.current
    if (!node) return
    draw.current = engrave(node)
    const watch = new ResizeObserver(() => {
      const density = pixels(1.75)
      const [width, height] = [node.offsetWidth, node.offsetHeight]
      node.width = Math.round(width * density)
      node.height = Math.round(height * density)
      const line = (below.current?.offsetTop ?? 0) + (below.current?.offsetHeight ?? 0)
      size.current = { width, height, density, line }
      letters.current.middles = []
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  useFrame((now, dt) => {
    const node = foot.current
    if (!node) return
    const open = uncovered()
    node.dataset.open = String(open > 0)
    near.current = chase(near.current, Number(mouse.here), 6, dt)
    if (!open) return
    const { width, height, density, line } = size.current
    const calm = still()
    const top = innerHeight - height
    const all = [...(word.current?.children ?? [])] as HTMLElement[]
    for (const [i, letter] of all.entries()) {
      const up = calm ? 1 : settle(span(open, 0.28 + i * 0.055, 0.68 + i * 0.055))
      letter.style.transform = up > 0.999 ? "none" : `translateY(${(1 - up) * 96}%)`
    }
    // The letters under the mouse get heavier, as if pressed deeper into the page.
    const l = letters.current
    const pressed = !calm && mouse.here && open > 0.98 && mouse.y > innerHeight - height * 0.62
    if (pressed && !l.middles.length)
      l.middles = all.map((letter) => {
        const box = letter.getBoundingClientRect()
        return box.left + box.width / 2
      })
    for (const [i, letter] of all.entries()) {
      const away = (mouse.x - (l.middles[i] ?? 0)) / (innerWidth * 0.13)
      const goal = pressed ? WEIGHT - 60 + 250 * Math.exp(-(away ** 2)) : WEIGHT
      const was = l.weights[i] ?? WEIGHT
      if (Math.abs(goal - was) < 0.6) continue
      const next = chase(was, goal, 9, dt)
      l.weights[i] = next
      letter.style.fontWeight = next.toFixed(1)
    }
    draw.current?.({
      density,
      center: [width / 2, height * 1.12],
      stretch: width < 861 ? 0.9 : clamp(width / 760, 1.2, 2.4),
      fade: [line + 6, line + (height - line) * 0.5],
      time: calm ? 22 : now / 1000 + 20,
      mouse: [mouse.x, mouse.y - top],
      near: near.current,
      ink: calm ? 1 : span(open, 0.1, 0.8),
    })
  })

  return (
    <>
      <div className="lift" id="end" />
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Focus on a link inside brings the footer into view. */}
      <footer
        ref={foot}
        onFocus={() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" })}
      >
        {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: A canvas cannot take focus. */}
        <canvas ref={canvas} aria-hidden="true" />
        <div className="call">
          <h2>
            Borrow or lend
            <br />
            on Stellar.
          </h2>
          <Launch />
        </div>
        <div className="small" ref={below}>
          <span>Stellar Testnet. Test assets only.</span>
          <SectionLink href="#hero">Back to top</SectionLink>
        </div>
        <div className="word" ref={word} aria-hidden="true">
          {Array.from("Lumend", (letter) => (
            <i key={letter}>{letter}</i>
          ))}
        </div>
      </footer>
    </>
  )
}
