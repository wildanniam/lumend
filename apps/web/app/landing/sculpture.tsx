import { useId } from "react"

const face =
  "M-137 -8 -18 -64 Q0 -72 18 -64 L137 -8 Q154 0 137 8 L18 64 Q0 72 -18 64 L-137 8 Q-154 0 -137 -8Z"
const rim =
  "M-145.5 0V18 Q-145.5 23 -137 27 L-18 83 Q0 91 18 83 L137 27 Q145.5 23 145.5 18V0 L0 48Z"
const gradients = {
  steel: [
    "#e7f8ff",
    "#73aaf6",
    "#1548d7",
    "#3c92ff",
    "#103ac5",
    "#1106ab",
    "#79bdff",
    "#1541b8",
    "#2156d6",
    "#377cff",
    "#1533bc",
    "#89cfff",
    "#ffffff",
  ],
  foil: [
    "#ffffbc",
    "#bded22",
    "#c9ee62",
    "#a6d114",
    "#8fa900",
    "#c4ed4a",
    "#f7ffcf",
    "#87ac00",
    "#b2df23",
    "#c9f25d",
    "#b8dc2f",
    "#d4ff55",
    "#fffadb",
  ],
  blue: ["#99eaff", "#7cb8ff", "#2871ff", "#163bbb", "#71cfff"],
  lime: ["#fffed6", "#edffb0", "#d5fc4c", "#dfff71", "#ffffc2"],
}

// Each plate is exactly a quarter of the sample's collateral. Only the
// elevation and materials change as the example advances.
export function Stack({ percent }: { percent: number }) {
  const id = useId()
  const paint = (name: string) => `url(#${id}-${name})`
  return (
    <svg className="sculpture" viewBox="0 0 444 350" aria-hidden="true">
      <defs>
        {Object.entries(gradients).map(([name, stops]) => (
          <linearGradient
            key={name}
            id={`${id}-${name}`}
            x2="1"
            y2={stops.length === 5 ? "1" : "0"}
          >
            {stops.map((color, i) => (
              <stop key={color} offset={i / (stops.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
        ))}
        <pattern id={`${id}-cuts`} patternUnits="userSpaceOnUse" width="2.6" height="3">
          <path d="M1 0V3" stroke="#fff" strokeOpacity=".28" strokeWidth=".8" />
        </pattern>
        <radialGradient id={`${id}-shadow`}>
          <stop stopColor="#021745" stopOpacity=".6" />
          <stop offset="1" stopColor="#002e95" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="222" cy="284" rx="182" ry="54" fill={paint("shadow")} />
      <g className="paths" fill="none" stroke="currentColor" strokeWidth=".7">
        <ellipse cx="222" cy="181" rx="218" ry="86" transform="rotate(-22 222 181)" opacity=".54" />
        <ellipse
          cx="222"
          cy="166"
          rx="216"
          ry="96"
          transform="rotate(23 222 166)"
          strokeDasharray="2 4"
          opacity=".6"
        />
        <circle cx="49" cy="182" r="4" fill="currentColor" />
        <circle cx="414" cy="99" r="2" fill="currentColor" />
      </g>
      {[3, 2, 1, 0].map((i) => {
        const free = i * 25 < percent
        return (
          <g key={i} transform={`translate(222 ${103 + 39 * i})`}>
            <g className={free ? "slab free" : "slab"}>
              <path d={rim} fill={paint("steel")} stroke="#b4e8ff" />
              <path d={face} fill={paint("blue")} stroke="#d9efff" strokeWidth="1.4" />
              <g className="lime-face">
                <path d={rim} fill={paint("foil")} stroke="#f0ffa2" />
                <path d={face} fill={paint("lime")} stroke="#ffffbe" strokeWidth="1.4" />
              </g>
              <path d={rim} fill={paint("cuts")} opacity=".7" />
              <path d="M-141 21 -17 79Q0 86 17 79 L141 21" stroke="#fff" opacity=".6" fill="none" />
              <path
                d={face}
                transform="scale(.93)"
                stroke={free ? "#709e00" : "#efffff"}
                strokeWidth=".8"
                opacity=".6"
                fill="none"
              />
              {i === 0 && (
                <g
                  transform="matrix(1 -.02 0 .49 0 0)"
                  stroke={free ? "#293e06" : "#f7fcff"}
                  strokeWidth="8"
                  fill="none"
                >
                  <path d="M-39 10A40 40 0 0 1 31 -25 M39 -10 A40 40 0 0 1 -31 25 M-56 20 51 -34 M-51 34 56 -20" />
                </g>
              )}
            </g>
          </g>
        )
      })}
    </svg>
  )
}

export function Dial({ day }: { day: number }) {
  return (
    <svg className="dial" viewBox="0 0 400 400" aria-hidden="true">
      <circle cx="200" cy="200" r="186" stroke="#bdd7fc" fill="none" />
      <circle
        cx="200"
        cy="200"
        r="186"
        stroke="#2161f0"
        fill="none"
        strokeWidth="3"
        pathLength={30}
        strokeDasharray={`${day} 30`}
        transform="rotate(-90 200 200)"
      />
      {Array.from({ length: 60 }, (_, i) => i * 6).map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle} 200 200)`}
          d={angle % 30 ? "M200 23v5" : "M200 23v16"}
          stroke={angle % 30 ? "#84a9db" : "#2154ac"}
          strokeWidth="1.4"
        />
      ))}
      <circle
        cx="200"
        cy="14"
        r="6"
        fill="#2161f0"
        stroke="white"
        strokeWidth="2"
        transform={`rotate(${day * 12} 200 200)`}
      />
    </svg>
  )
}
