"use client"

import { useState } from "react"
import { Token } from "../(desk)/icons"
import "./vault.css"

export default function Vault() {
  const [lifted, setLifted] = useState(false)

  return (
    <button
      type="button"
      className="lm-vault"
      aria-label="Lift example loan layers"
      aria-pressed={lifted}
      aria-describedby="loan-preview"
      onClick={() => setLifted(!lifted)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setLifted(false)
      }}
    >
      <svg className="lm-engine" viewBox="0 0 600 480" fill="none" aria-hidden="true">
        <defs>
          <path id="lm-mark" d="M10 9h8v14l-8 8zM20 23h12v8H12z" />
          <linearGradient id="lm-cable">
            <stop stopColor="#8ab1ff" stopOpacity="0" />
            <stop offset=".34" stopColor="#7daaff" />
            <stop offset=".53" stopColor="#1d52ff" />
            <stop offset=".77" stopColor="#80aeff" />
            <stop offset="1" stopColor="#bddaff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lm-blue" x1=".1" y1=".2" x2=".8" y2=".86">
            <stop stopColor="#81cbff" />
            <stop offset=".15" stopColor="#4c93ff" />
            <stop offset=".41" stopColor="#2566ff" />
            <stop offset=".76" stopColor="#183bfa" />
            <stop offset=".97" stopColor="#112fce" />
            <stop offset="1" stopColor="#648fff" />
          </linearGradient>
          <linearGradient id="lm-edge">
            <stop stopColor="#2754e8" />
            <stop offset=".012" stopColor="#79b6ff" />
            <stop offset=".043" stopColor="#154ffc" />
            <stop offset=".25" stopColor="#103cf9" />
            <stop offset=".43" stopColor="#2e67fd" />
            <stop offset=".486" stopColor="#75afff" />
            <stop offset=".522" stopColor="#184bf4" />
            <stop offset=".56" stopColor="#0b29ca" />
            <stop offset=".83" stopColor="#061ba0" />
            <stop offset=".971" stopColor="#1032e6" />
            <stop offset=".994" stopColor="#3477ff" />
            <stop offset="1" stopColor="#1438be" />
          </linearGradient>
          <linearGradient id="lm-rim">
            <stop stopColor="#fff" />
            <stop offset=".2" stopColor="#8ebaff" />
            <stop offset=".46" stopColor="#f5feff" />
            <stop offset=".58" stopColor="#80bbff" />
            <stop offset=".88" stopColor="#a5d2ff" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <linearGradient id="lm-glass" x1=".35" y1=".1" x2=".6" y2=".9">
            <stop stopColor="white" stopOpacity=".7" />
            <stop offset=".5" stopColor="#d8edff" stopOpacity=".4" />
            <stop offset=".84" stopColor="#f8fcff" stopOpacity=".82" />
            <stop offset="1" stopColor="#dceeff" />
          </linearGradient>
          <linearGradient id="lm-clear">
            <stop stopColor="#729ce0" />
            <stop offset=".011" stopColor="#fff" />
            <stop offset=".03" stopColor="#a0bbf6" />
            <stop offset=".14" stopColor="#ebf7ff" />
            <stop offset=".45" stopColor="#bcd9ff" />
            <stop offset=".49" stopColor="#fff" />
            <stop offset=".525" stopColor="#abcaff" />
            <stop offset=".78" stopColor="#7ba2f4" />
            <stop offset=".95" stopColor="#afcfff" />
            <stop offset=".985" stopColor="#f9ffff" />
            <stop offset="1" stopColor="#97b1ec" />
          </linearGradient>
          <radialGradient id="lm-glow">
            <stop stopColor="#156bff" stopOpacity=".72" />
            <stop offset=".7" stopColor="#2976ff" stopOpacity=".25" />
            <stop offset="1" stopColor="#5481ff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lm-white">
            <stop stopColor="white" />
            <stop offset=".4" stopColor="#a6eaff" stopOpacity=".84" />
            <stop offset="1" stopColor="#8ecaff" stopOpacity="0" />
          </radialGradient>
          <filter id="lm-shadow" x="-40%" y="-80%" width="180%" height="280%">
            <feGaussianBlur stdDeviation="18" />
          </filter>
          <pattern id="lm-etch" width="6" height="3.2" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="1.6" r=".66" fill="#fff" />
          </pattern>
          <path
            id="lm-face"
            d="M-143-14 -28-76 Q0-91 28-76 L143-14 Q169 0 143 14 L28 76 Q0 91-28 76 L-143 14 Q-169 0-143-14Z"
          />
          <path
            id="lm-wall"
            d="M-156 0 V17 Q-156 24-143 31L-28 93Q0 108 28 93L143 31Q156 24 156 17V0Z"
          />
          <g id="lm-pane">
            <use href="#lm-face" y="17" fill="#d0e1ff" stroke="#96baf5" strokeWidth="2" />
            <use href="#lm-wall" fill="url(#lm-clear)" stroke="#fff" strokeWidth="1.3" />
            <use href="#lm-face" fill="url(#lm-glass)" stroke="#fff" strokeWidth="2.2" />
            <use href="#lm-face" transform="scale(.94)" stroke="#9bbbff" strokeWidth="1.2" />
            <path d="M-149 12 -28 77Q0 92 28 77L149 12" stroke="#fff" strokeWidth="2" />
            <path d="M-103 44 -78 57.5" stroke="#477aff" strokeWidth="2.8" strokeLinecap="round" />
            <path
              d="M-72 61 -68 63M-62 66 -58 68"
              stroke="#fff"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </g>
          <path
            id="lm-flow"
            pathLength="1"
            d="M-65 262 45 202Q63 192 81 202L204 268Q220 276 235 268L388 186Q403 178 421 187L486 221Q505 232 530 219L692 132"
          />
          <path
            id="lm-flow2"
            pathLength="1"
            d="M-70 355 25 304Q41 295 58 304L108 331Q126 340 145 330L221 289Q236 280 252 289L430 385Q449 395 467 385L535 348Q552 339 571 349L710 423"
          />
          <path
            id="lm-flow3"
            pathLength="1"
            d="M-25 27 110 100Q130 110 115 119L71 143Q53 154 71 164L300 288 505 177Q527 165 503 152L453 125Q432 114 452 103L615 15"
          />
          <path
            id="lm-flow4"
            pathLength="1"
            d="M10 459 220 345Q243 333 219 320L179 298M357 254 524 344Q542 354 562 343L663 289"
          />
        </defs>
        <g stroke="url(#lm-cable)" strokeWidth="1.2">
          <use href="#lm-flow" />
          <use href="#lm-flow" y="9" opacity=".3" />
          <use href="#lm-flow2" />
          <use href="#lm-flow2" y="11" opacity=".4" />
          <use href="#lm-flow3" />
          <use href="#lm-flow3" y="-8" opacity=".38" />
          <use href="#lm-flow4" opacity=".55" />
        </g>
        <g stroke="var(--blue)" strokeWidth="2.8">
          <use href="#lm-flow3" className="lm-ray" />
          <use href="#lm-flow2" className="lm-ray lm-return" />
        </g>
        <g fill="#fff" stroke="#689bfa" strokeWidth="1.7">
          <ellipse cx="62" cy="198" rx="6" ry="3.2" />
          <ellipse cx="509" cy="155" rx="6" ry="3.2" />
          <ellipse cx="450" cy="104" rx="6" ry="3.2" />
          <ellipse cx="112" cy="404" rx="6" ry="3.2" />
          <ellipse cx="551" cy="344" rx="6" ry="3.2" />
        </g>
        <g className="lm-stack">
          <g transform="translate(300 306)">
            <use href="#lm-face" y="28" fill="#2a67eb" opacity=".24" filter="url(#lm-shadow)" />
            <ellipse cy="20" rx="207" ry="110" fill="url(#lm-glow)" opacity=".52" />
            <g transform="scale(1.13)">
              <use href="#lm-pane" />
            </g>
            <use
              href="#lm-face"
              transform="translate(0 -6) scale(.93)"
              fill="#4378fd"
              opacity=".6"
              filter="url(#lm-shadow)"
            />
            <use
              href="#lm-face"
              transform="translate(0 -12) scale(.98)"
              stroke="#609cff"
              strokeWidth="4"
            />
            <use
              href="#lm-face"
              transform="translate(0 -13) scale(.98)"
              stroke="white"
              strokeWidth="1.4"
            />
          </g>
          <g transform="translate(300 263) scale(1.05)">
            <use href="#lm-pane" />
            <use
              href="#lm-face"
              transform="scale(.82)"
              fill="#2e6dff"
              opacity=".72"
              filter="url(#lm-shadow)"
            />
            <use href="#lm-face" transform="scale(.91)" fill="url(#lm-glow)" />
            <use href="#lm-face" transform="scale(.93)" stroke="white" strokeWidth="3" />
            <ellipse rx="144" ry="80" fill="url(#lm-white)" />
          </g>
          <g className="lm-crown">
            <g transform="translate(300 205)">
              <use href="#lm-face" y="31" fill="#0031b8" filter="url(#lm-shadow)" opacity=".46" />
              <use href="#lm-face" y="24" stroke="#1d39d4" strokeWidth="2" fill="#1e4bfa" />
              <use href="#lm-wall" transform="scale(1 1.27)" fill="url(#lm-edge)" />
              <use href="#lm-face" fill="url(#lm-blue)" stroke="url(#lm-rim)" strokeWidth="2.5" />
              <use
                href="#lm-face"
                transform="scale(.973)"
                stroke="#f7fcff"
                strokeOpacity=".22"
                strokeWidth="1.1"
              />
              <use href="#lm-face" transform="scale(.935)" fill="url(#lm-etch)" opacity=".21" />
              <path
                d="M-152 9 -29 76Q0 92 29 76L152 9"
                stroke="#9aedff"
                opacity=".95"
                strokeWidth="1.5"
              />
              <path d="M-151-9 -28-76Q0-91 28-76L150-10" stroke="#fff" strokeWidth="2" />
              <g transform="matrix(3.64 -1.96 3.64 1.96 -149 -4) rotate(20 20 20)">
                <use href="#lm-mark" y="1" x="1" fill="#072fc6" />
                <use href="#lm-mark" y=".66" x=".66" fill="#9bbfff" />
                <use href="#lm-mark" fill="#fff" />
              </g>
              <path
                d="M78 59 130 31"
                stroke="#061daa"
                strokeWidth="8"
                strokeLinecap="round"
                opacity=".7"
              />
              <path d="M78 58 128 31" stroke="#86ecff" strokeWidth="3.3" strokeLinecap="round" />
              <path d="M78 58 128 31" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
              <path
                d="M-134 31 -129 34M-124 36 -119 39M-114 41 -109 44"
                stroke="white"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>
          </g>
        </g>
      </svg>

      <span id="loan-preview">
        <span className="lm-badge lm-deposit">
          <Token asset="XLM" />
          <span>
            Collateral<strong>1,000 XLM</strong>
          </span>
        </span>
        <span className="lm-badge lm-payout">
          <Token asset="USDC" />
          <span>
            You borrow<strong>80 USDC</strong>
          </span>
        </span>
      </span>
    </button>
  )
}
