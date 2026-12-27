"use client"
import { useEffect, useRef, useState } from "react"
import { still } from "../motion"
import { engrave, pixels } from "./engrave"
import { Loan } from "./loan"
import { chase, clamp, mouse, smooth, useFrame } from "./motion"
import { Launch, SectionLink, Xlm } from "./parts"

/** The first screen. The example loan lies flat below the headline and stands up on scroll. */
export function Hero() {
  const hero = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const space = useRef<HTMLDivElement>(null)
  const draw = useRef<ReturnType<typeof engrave>>(undefined)
  const sky = useRef({ width: 0, height: 0, density: 1, center: 0, ink: 0 })
  const near = useRef({ x: 0, y: 0, on: 0 })
  // 1 is flat, 0 is upright.
  const tilt = useRef(1)
  const lean = useRef({ x: 0, y: 0 })
  const [shown, setShown] = useState(false)
  const [falling, setFalling] = useState(false)

  useEffect(() => {
    const node = canvas.current
    const box = hero.current
    if (!node || !box) return
    draw.current = engrave(node)
    if (still()) sky.current.ink = 1
    function size() {
      if (!node || !title.current) return
      const { offsetTop, offsetHeight } = title.current
      const density = pixels(1.75)
      const [width, height] = [node.offsetWidth, node.offsetHeight]
      node.width = Math.round(width * density)
      node.height = Math.round(height * density)
      const center = offsetTop + offsetHeight * 0.95
      Object.assign(sky.current, { width, height, density, center })
    }
    size()
    const watch = new ResizeObserver(size)
    watch.observe(node)
    watch.observe(box)
    // The opening is plain CSS and may have begun before this script. Join it where it is.
    const rise = space.current?.firstElementChild?.getAnimations()[0]
    const wait = Number(rise?.effect?.getTiming().delay ?? 0) - Number(rise?.currentTime ?? 0)
    const timer = setTimeout(() => setShown(true), Math.max(0, wait))
    return () => {
      watch.disconnect()
      clearTimeout(timer)
    }
  }, [])

  useFrame((now, dt) => {
    const panel = space.current
    if (!panel) return
    const calm = still()
    const height = panel.offsetHeight
    const top = panel.offsetTop - Math.max(76, (innerHeight - height) / 2)
    const goal = calm ? 0 : 1 - smooth(clamp((scrollY / Math.max(160, top)) * 1.06))
    // After a jump down the page the panel must still lie flat, or it would cover what follows.
    const turning = tilt.current !== goal
    tilt.current = calm ? 0 : chase(tilt.current, goal, 12, dt)

    const n = near.current
    if (mouse.here && n.on < 0.02) Object.assign(n, { x: mouse.x, y: mouse.y + scrollY })
    n.on = chase(n.on, Number(mouse.here), 6, dt)
    n.x = chase(n.x, mouse.x, 12, dt)
    n.y = chase(n.y, mouse.y + scrollY, 12, dt)
    const l = lean.current
    const pull = calm ? 0 : n.on * (1 - tilt.current * 0.4)
    l.x = chase(l.x, pull * ((mouse.x / innerWidth) * 2 - 1), 5, dt)
    l.y = chase(l.y, pull * ((mouse.y / innerHeight) * 2 - 1), 5, dt)
    if (turning || scrollY < panel.offsetTop + height) {
      panel.style.setProperty("--tilt", tilt.current.toFixed(4))
      panel.style.setProperty("--x", l.x.toFixed(3))
      panel.style.setProperty("--y", l.y.toFixed(3))
    }

    const s = sky.current
    if (scrollY > s.height) return
    s.ink = chase(s.ink, 1, 2.5, dt)
    draw.current?.({
      density: s.density,
      center: [s.width / 2, s.center],
      stretch: s.width < 861 ? 0.72 : clamp(s.width / 1240, 0.9, 1.5),
      fade: [30, 260],
      time: calm ? 14 : now / 1000,
      mouse: [n.x, n.y],
      near: n.on,
      ink: s.ink,
    })
  })

  return (
    <section className="hero" id="hero" ref={hero} tabIndex={-1}>
      <div className="sky" aria-hidden="true">
        <canvas ref={canvas} />
      </div>
      <p className="tag">
        <Xlm />
        Fixed-date loans against XLM
      </p>
      <h1 ref={title}>
        <span>
          <b>Liquidation-free </b>
        </span>
        <span>
          <b>lending on Stellar</b>
        </span>
      </h1>
      <p className="sub">
        Borrow USDC against your XLM.
        <br />
        Price drops can’t force an early sale.
      </p>
      <div className="act">
        <Launch />
        <SectionLink className="see" href="#loan" onClick={() => setFalling(true)}>
          Try a price drop
        </SectionLink>
      </div>
      <div className="space" id="loan" ref={space} tabIndex={-1}>
        <Loan tilt={tilt} shown={shown} falling={falling} fallen={() => setFalling(false)} />
      </div>
    </section>
  )
}
