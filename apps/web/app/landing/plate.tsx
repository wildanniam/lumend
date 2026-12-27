"use client"
import { useEffect, useRef } from "react"
import { still } from "../motion"
import { type Engraving, engrave, pixels } from "./engrave"
import { chase, clamp, mix, smooth, useFrame } from "./motion"

const blue: Engraving["color"] = [0.11, 0.27, 0.86]
// Browsers allow only a few WebGL canvases. One hidden canvas prints every card in turn.
let press: { sheet: HTMLCanvasElement; draw: ReturnType<typeof engrave> } | undefined

function start() {
  const sheet = document.createElement("canvas")
  press = { sheet, draw: engrave(sheet) }
  return press
}

/**
 * The engraving behind a card. It appears with the card and moves only under the mouse. A lit
 * plate turns pale from its center, with blue lines.
 */
export function Plate({
  center,
  band,
  scale,
  strength = 1,
  time = 10,
  lit = false,
  delay = 0,
}: {
  center: (width: number, height: number) => [number, number]
  band: (width: number) => Engraving["band"]
  scale: number
  strength?: number
  time?: number
  lit?: boolean
  delay?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef({
    width: 0,
    height: 0,
    density: 1,
    time,
    visible: false,
    // Set when something other than the mouse changed the picture.
    stale: true,
    ink: 0,
    goal: 0,
    hot: 0,
    over: false,
    x: 0,
    y: 0,
    mouse: { x: 0, y: 0 },
    pale: { from: 0, to: 0, start: 0, now: 0 },
  })

  useEffect(() => {
    const node = canvas.current
    const card = node?.parentElement
    if (!node || !card) return
    const v = view.current
    function size() {
      if (!node) return
      v.density = pixels(2)
      v.width = node.offsetWidth
      v.height = node.offsetHeight
      node.width = Math.round(v.width * v.density)
      node.height = Math.round(v.height * v.density)
      v.stale = true
    }
    function move(e: PointerEvent) {
      if (!node || e.pointerType === "touch" || still()) return
      const box = node.getBoundingClientRect()
      v.mouse = { x: e.clientX - box.left, y: e.clientY - box.top }
      // The first touch of the mouse is felt right where it is.
      if (!v.over && v.hot < 0.03) Object.assign(v, v.mouse)
      v.over = true
    }
    function leave() {
      v.over = false
    }
    const resize = new ResizeObserver(size)
    resize.observe(node)
    const watch = new IntersectionObserver(
      ([entry]) => {
        v.visible = entry?.isIntersecting ?? false
        if (v.visible) v.goal = 1
        if (still()) v.ink = v.goal
      },
      { rootMargin: "0px 0px -8% 0px" },
    )
    watch.observe(node)
    card.addEventListener("pointermove", move)
    card.addEventListener("pointerleave", leave)
    return () => {
      resize.disconnect()
      watch.disconnect()
      card.removeEventListener("pointermove", move)
      card.removeEventListener("pointerleave", leave)
    }
  }, [])

  useEffect(() => {
    const { pale } = view.current
    if (pale.to === Number(lit)) return
    pale.from = still() ? Number(lit) : pale.now
    pale.to = Number(lit)
    pale.start = performance.now() + delay
    view.current.stale = true
  }, [lit, delay])

  useFrame((now, dt) => {
    const v = view.current
    const target = canvas.current?.getContext("2d")
    if (!v.visible || !v.width || !target) return
    const { pale } = v
    const turn = pale.from === pale.to ? 1 : clamp((now - pale.start) / 900)
    v.hot = chase(v.hot, Number(v.over), 6, dt)
    if (!v.over && v.hot < 0.004) v.hot = 0
    if (v.goal - v.ink < 0.004) v.ink = v.goal
    else v.ink = chase(v.ink, v.goal, 2.6, dt)
    if (!v.stale && !v.hot && v.ink === v.goal && turn === 1) return
    v.stale = v.ink !== v.goal || turn < 1
    pale.now = mix(pale.from, pale.to, smooth(turn))
    if (turn === 1) pale.from = pale.to
    v.time += dt * (v.hot * 1.5 + (v.ink < v.goal ? 0.8 : 0) + (turn < 1 ? 1.4 : 0))
    v.x = chase(v.x, v.mouse.x, 10, dt)
    v.y = chase(v.y, v.mouse.y, 10, dt)

    const { sheet, draw } = press ?? start()
    if (!draw) return
    const { width, height } = target.canvas
    if (sheet.width < width) sheet.width = width
    if (sheet.height < height) sheet.height = height
    const [x, y] = center(v.width, v.height)
    const print = (color?: Engraving["color"]) => {
      draw({
        size: [width, height],
        density: v.density * scale,
        center: [x / scale, y / scale],
        band: band(v.width),
        color,
        time: v.time,
        mouse: [v.x / scale, v.y / scale],
        near: v.hot * 0.9,
        reach: 62 / scale,
        ink: v.ink * strength,
      })
      target.drawImage(sheet, 0, sheet.height - height, width, height, 0, 0, width, height)
    }
    target.clearRect(0, 0, width, height)
    if (pale.now < 1) print()
    if (pale.now === 0) return
    // The pale side spreads from the center with the same wavy edge as the lines.
    const far = Math.hypot(Math.max(x, v.width - x), Math.max(y, v.height - y)) + 16
    const radius = pale.now * far
    target.save()
    target.beginPath()
    for (let i = 0; i <= 120; i++) {
      const angle = (i / 120) * Math.PI * 2
      const r = radius + 2.2 * Math.sin(angle * 9 + v.time) * Math.min(1, radius / 60)
      target.lineTo((x + r * Math.cos(angle)) * v.density, (y + r * Math.sin(angle)) * v.density)
    }
    target.clip()
    const paper = target.createLinearGradient(0, 0, width, height)
    paper.addColorStop(0, "#f0f4ff")
    paper.addColorStop(1, "#d3dfff")
    target.fillStyle = paper
    target.fillRect(0, 0, width, height)
    print(blue)
    target.restore()
  })

  // biome-ignore lint/a11y/noAriaHiddenOnFocusable: A canvas cannot take focus.
  return <canvas className="plate" ref={canvas} aria-hidden="true" />
}

/** Rings around the top right corner of a blue card. */
export function CornerPlate({ x, y, time }: { x: number; y: number; time?: number }) {
  return (
    <Plate
      center={(width) => [width - x, y]}
      band={(width) => (width < 480 ? [20, 90, 96, 205] : [26, 120, 210, 372])}
      scale={0.86}
      strength={0.9}
      time={time}
    />
  )
}
