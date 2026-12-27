"use client"
import { useLayoutEffect, useRef } from "react"

/** One highlight that slides between neighbors instead of blinking on each. */
export function Slide({ className, rest, over }: Record<"className", string> & Marks) {
  const node = useRef<HTMLElement>(null)
  const hovered = useRef<HTMLElement | null>(null)
  // Every render can move, add or remove the element it belongs to.
  useLayoutEffect(() => {
    const mark = node.current
    const box = mark?.parentElement
    if (!mark || !box) return
    function put() {
      if (!mark || !box) return
      const at =
        over && hovered.current?.isConnected && hovered.current.matches(over)
          ? hovered.current
          : rest
            ? box.querySelector<HTMLElement>(rest)
            : null
      if (!at) {
        mark.hidden = true
        return
      }
      // Appear in place the first time, then slide.
      if (mark.hidden) mark.style.transition = "none"
      mark.hidden = false
      mark.style.width = `${at.offsetWidth}px`
      mark.style.height = `${at.offsetHeight}px`
      mark.style.translate = `${at.offsetLeft}px ${at.offsetTop}px`
      void mark.offsetWidth
      mark.style.transition = ""
    }
    function enter(e: PointerEvent) {
      if (!over || e.pointerType !== "mouse") return
      hovered.current = (e.target as Element).closest<HTMLElement>(over)
      put()
    }
    function leave() {
      hovered.current = null
      put()
    }
    put()
    const watch = new ResizeObserver(put)
    watch.observe(box)
    box.addEventListener("pointerover", enter)
    box.addEventListener("pointerleave", leave)
    return () => {
      watch.disconnect()
      box.removeEventListener("pointerover", enter)
      box.removeEventListener("pointerleave", leave)
    }
  })
  return <i className={className} ref={node} hidden aria-hidden="true" />
}
type Marks = { rest?: string; over?: string }

/**
 * A switch. A bright copy of its labels is cut to the chosen one, so each letter changes color
 * exactly when the edge passes it.
 */
export function Pick<T extends string | number>({
  label,
  options,
  value,
  change,
  disabled,
}: {
  label: string
  options: readonly (readonly [value: T, name: string])[]
  value?: T
  change: (value: T) => void
  disabled?: boolean
}) {
  const box = useRef<HTMLFieldSetElement>(null)
  useLayoutEffect(() => {
    const node = box.current
    if (!node) return
    function cut() {
      const on = node?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (!node || !on) return
      // Appear in place the first time, then slide.
      node.dataset.still = String(!node.style.getPropertyValue("--left"))
      node.style.setProperty("--left", `${on.offsetLeft}px`)
      node.style.setProperty("--right", `${node.clientWidth - on.offsetLeft - on.offsetWidth}px`)
      void node.offsetWidth
      delete node.dataset.still
    }
    cut()
    const watch = new ResizeObserver(cut)
    watch.observe(node)
    return () => watch.disconnect()
  })
  return (
    <fieldset className="pick" ref={box}>
      <legend className="unseen">{label}</legend>
      {options.map(([option, name]) => (
        <button
          type="button"
          key={option}
          disabled={disabled}
          aria-pressed={option === value}
          onClick={() => change(option)}
        >
          {name}
        </button>
      ))}
      <span
        className="ink"
        aria-hidden="true"
        data-off={!options.some(([option]) => option === value)}
      >
        {options.map(([option, name]) => (
          <span key={option} data-name={name} />
        ))}
      </span>
    </fieldset>
  )
}
