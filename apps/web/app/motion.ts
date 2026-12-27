import type { CSSProperties } from "react"

export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches
export const ease = "cubic-bezier(0.16, 1, 0.3, 1)"
export const count = (length: number) => Array.from({ length }, (_, i) => i)

/** Lay rolling digits over a number, from its previous value to this one, then take them away. */
export function roll(
  box: HTMLElement,
  before: string,
  after: string,
  { duration, stagger } = { duration: 560, stagger: 24 },
) {
  const text = box.firstChild
  if (!text) return
  const layer = document.createElement("span")
  layer.className = "roll"
  layer.ariaHidden = "true"
  const point = (value: string) => (value.includes(".") ? value.indexOf(".") : value.length)
  const shift = point(before) - point(after)
  const { left, width } = box.getBoundingClientRect()
  // A tilted or scaled parent changes what is measured, but not the layout inside it.
  const scale = box.offsetWidth / width
  const range = document.createRange()
  const runs: Animation[] = []
  box.append(layer)
  for (const [i, char] of [...after].entries()) {
    range.setStart(text, i)
    range.setEnd(text, i + 1)
    const place = range.getBoundingClientRect()
    const cell = document.createElement("i")
    const strip = document.createElement("b")
    cell.style.left = `${(place.left - left) * scale}px`
    cell.style.width = `${place.width * scale}px`
    cell.append(strip)
    layer.append(cell)
    const to = Number(char)
    // A digit is drawn by its data, so the page never holds the number twice.
    const digits = Number.isNaN(to) ? [char] : count(10)
    for (const digit of digits) {
      const place = document.createElement("u")
      place.dataset.digit = String(digit)
      strip.append(place)
    }
    if (Number.isNaN(to)) continue
    const at = (digit: number) => ({ transform: `translateY(${digit * -10}%)` })
    const from = Number(before[i + shift]) || 0
    const time = { duration, delay: i * stagger, easing: ease, fill: "both" } as const
    runs.push(strip.animate([at(from), at(to)], time))
  }
  box.dataset.rolling = ""
  const end = () => {
    layer.remove()
    delete box.dataset.rolling
  }
  const last = runs.at(-1)
  if (last) last.onfinish = end
  else end()
  return end
}
