import { useId } from "react"

// A milled edge, projected onto the front half of a cylinder.
const milling = Array.from({ length: 114 }, (_, n) => {
  const t = (Math.PI * (n + 1)) / 115
  return `M${(157 * Math.cos(t)).toFixed(2)} ${(5 + 81 * Math.sin(t)).toFixed(2)}v21`
}).join("")

const edge = [
  "#607bcc",
  "#bedcff",
  "#fff",
  "#abc2ff",
  "#f4faff",
  "#a7bcff",
  "#ffffff",
  "#edf5ff",
  "#b6d5ff",
  "#88aafe",
  "#778fee",
  "#adc6ff",
  "#f8ffff",
  "#83a4fc",
  "#4368e1",
]

function Disc({ id }: { id: string }) {
  return (
    <g id={id}>
      <linearGradient id={`${id}-edge`}>
        {edge.map((color, i) => (
          <stop key={color} offset={i / (edge.length - 1)} stopColor={color} />
        ))}
      </linearGradient>
      <linearGradient id={`${id}-face`} x2=".8" y2="1">
        <stop stopColor="#7096f0" />
        <stop offset=".35" stopColor="#ffffff" />
        <stop offset=".51" stopColor="#c1daff" />
        <stop offset=".86" stopColor="#83aaf9" />
        <stop offset="1" stopColor="#ffffff" />
      </linearGradient>
      <path fill={`url(#${id}-edge)`} d="M-157 0a157 81 0 0 0 314 0v30a157 81 0 0 1-314 0Z" />
      <path stroke="#fff" opacity=".35" strokeWidth=".85" d={milling} />
      <path
        stroke="#d5ecff"
        opacity=".8"
        strokeWidth="1.5"
        fill="none"
        d="M-157 28a157 81 0 0 0 314 0M-157 3a157 81 0 0 0 314 0"
      />
      <g transform="scale(1 .516)">
        <circle r="156" stroke="#e1f4ff" strokeWidth="2" fill={`url(#${id}-edge)`} />
        <circle r="151" stroke="white" strokeWidth="2" fill={`url(#${id}-face)`} />
        <circle
          r="142"
          stroke="white"
          strokeWidth="6"
          opacity=".56"
          fill="none"
          strokeDasharray="1.2 4.55"
        />
        <circle r="133" stroke="#fff" opacity=".47" fill="none" />
        <g color="#234fde">
          <path
            id={`${id}-star`}
            strokeWidth="18"
            fill="none"
            stroke="currentColor"
            d="M-76 18a78 78 0 0 1 127-77M76 -18a78 78 0 0 1-127 77M-104 36 99-68M-99 75 104-29"
          />
        </g>
        <use href={`#${id}-star`} transform="translate(0 -7)" color="#fff" />
      </g>
    </g>
  )
}

export function Coin() {
  const id = useId()
  return (
    <svg className="mini-coin" viewBox="-180 -145 360 310" aria-hidden="true" fill="none">
      <defs>
        <Disc id={id} />
      </defs>
      <use href={`#${id}`} transform="rotate(-28)" />
    </svg>
  )
}
