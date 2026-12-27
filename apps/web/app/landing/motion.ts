"use client"
import { useEffect, useEffectEvent, useRef } from "react"
import { ease, still } from "../motion"

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** How far a value has come between two others, from 0 to 1. */
export const span = (value: number, from: number, to: number) => clamp((value - from) / (to - from))
/** Eases in and out. */
export const smooth = (t: number) => t * t * (3 - 2 * t)
/** Starts fast and comes to rest slowly. */
export const settle = (t: number) => 1 - (1 - t) ** 4
/** One step toward a goal. A higher rate gets there sooner, equally fast on every display. */
export const chase = (value: number, goal: number, rate: number, dt: number) =>
  Math.abs(goal - value) < 0.0004 ? goal : mix(value, goal, 1 - Math.exp(-dt * rate))

/** Every piece of the collateral answers that it is still there. */
export function pulse(pieces: HTMLElement) {
  if (still()) return
  for (const [i, piece] of [...pieces.children].entries())
    piece.animate(
      [{ transform: "none" }, { transform: "scaleY(2.2)", offset: 0.35 }, { transform: "none" }],
      { duration: 620, delay: i * 16, easing: ease },
    )
}

type Step = (now: number, dt: number) => void
const steps = new Set<Step>()
let request = 0
let before = 0

function run(now: number) {
  const dt = clamp((now - before) / 1000, 0.001, 0.04)
  before = now
  for (const step of steps) step(now, dt)
  request = requestAnimationFrame(run)
}

/** Run a step on every frame. The whole page shares one loop. */
export function useFrame(step: Step) {
  const latest = useEffectEvent(step)
  useEffect(() => {
    const each: Step = (now, dt) => latest(now, dt)
    steps.add(each)
    if (steps.size === 1) request = requestAnimationFrame(run)
    return () => {
      steps.delete(each)
      if (!steps.size) cancelAnimationFrame(request)
    }
  }, [])
}

/** Do something the first time enough of an element is on screen. CSS sees it as data-seen. */
export function useSeen<T extends HTMLElement>(act?: (node: T) => void) {
  const node = useRef<T>(null)
  const arrive = useEffectEvent((element: T) => act?.(element))
  useEffect(() => {
    const element = node.current
    if (!element) return
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        watch.disconnect()
        element.dataset.seen = ""
        arrive(element)
      },
      { rootMargin: "0px 0px -16% 0px", threshold: 0.12 },
    )
    watch.observe(element)
    return () => watch.disconnect()
  }, [])
  return node
}

/** Where the mouse is in the window. A finger leaves no resting place, so it does not count. */
export const mouse = { x: 0, y: 0, here: false }

export function useMouse() {
  useEffect(() => {
    function move(e: PointerEvent) {
      if (e.pointerType === "touch") return
      Object.assign(mouse, { x: e.clientX, y: e.clientY, here: true })
    }
    function leave() {
      mouse.here = false
    }
    const root = document.documentElement
    window.addEventListener("pointermove", move, { passive: true })
    root.addEventListener("pointerleave", leave)
    return () => {
      window.removeEventListener("pointermove", move)
      root.removeEventListener("pointerleave", leave)
    }
  }, [])
}

/** How much of the footer shows under the lifted page, from 0 to 1. */
export function uncovered() {
  const root = document.documentElement
  const left = root.scrollHeight - innerHeight - scrollY
  const height = document.getElementById("end")?.offsetHeight ?? 0
  return height ? clamp(1 - left / height) : 0
}
