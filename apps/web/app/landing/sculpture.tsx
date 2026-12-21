import { useId } from "react"

// A milled edge, projected onto the front half of a cylinder.
const milling = Array.from({ length: 114 }, (_, n) => {
  const t = (Math.PI * (n + 1)) / 115
  return `M${(157 * Math.cos(t)).toFixed(2)} ${(5 + 81 * Math.sin(t)).toFixed(2)}v21`
}).join("")

const rim = [
  "#02176a",
  "#2d5bf6",
  "#e6ffff",
  "#678fff",
  "#234bfd",
  "#071ecc",
  "#779cff",
  "#3957ff",
  "#0834e8",
  "#0b25a4",
  "#112481",
  "#254bf5",
  "#a1d0ff",
  "#2559ff",
  "#010c66",
]
const ice = [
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

function Disc({ id, clear = false }: { id: string; clear?: boolean }) {
  const edge = clear ? ice : rim
  return (
    <g id={id}>
      <linearGradient id={`${id}-edge`}>
        {edge.map((color, i) => (
          <stop key={color} offset={i / (edge.length - 1)} stopColor={color} />
        ))}
      </linearGradient>
      <linearGradient id={`${id}-face`} x2=".8" y2="1">
        <stop stopColor={clear ? "#7096f0" : "#1231c0"} />
        <stop offset=".35" stopColor={clear ? "#ffffff" : "#568aff"} />
        <stop offset=".51" stopColor={clear ? "#c1daff" : "#2c5cff"} />
        <stop offset=".86" stopColor={clear ? "#83aaf9" : "#0b24c2"} />
        <stop offset="1" stopColor={clear ? "#ffffff" : "#4a7bff"} />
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
        <g color={clear ? "#234fde" : "#001787"}>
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
        <Disc id={id} clear />
      </defs>
      <use href={`#${id}`} transform="rotate(-28)" />
    </svg>
  )
}

export function Sculpture({ released }: { released: number }) {
  const uid = useId()
  return (
    <svg className="sculpture" viewBox="0 0 600 500" aria-hidden="true" fill="none">
      <defs>
        <Disc id={`${uid}-blue`} />
        <Disc id={`${uid}-glass`} clear />
        <radialGradient id={`${uid}-shadow`}>
          <stop stopColor="#0a2cb9" stopOpacity=".57" />
          <stop offset="1" stopColor="#2f66ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        cx="323"
        cy="411"
        rx="207"
        ry="64"
        fill={`url(#${uid}-shadow)`}
        transform="rotate(-10 323 411)"
      />
      <g transform="translate(300 262) rotate(-13)">
        {[3, 2, 1, 0].map((i) => (
          <g
            key={i}
            className="disc"
            style={{ transform: `translateY(${i * 49 - 61 - (i < released ? 66 : 0)}px)` }}
          >
            <use href={`#${uid}-blue`} />
            <use href={`#${uid}-glass`} opacity={i < released ? 1 : 0} />
          </g>
        ))}
      </g>
    </svg>
  )
}
