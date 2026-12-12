import type { CSSProperties } from 'react'

/**
 * Dot-matrix figures, as a telemetry readout draws them: each character a 5 × 7 grid of dots, lit ones in the
 * ink, unlit ones a faint ghost (the panel's grid shows through). Lit dots come on one after another when
 * `boot` (styles/dotnum.css). Digits, a few letters and signs; anything else is a gap.
 */
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
}

export function DotNum({
  value,
  size = 6,
  boot = true,
  className = '',
  label,
}: {
  value: string
  size?: number
  boot?: boolean
  className?: string
  label?: string
}) {
  const chars = [...value.toUpperCase()]
  const gap = size * 0.28
  const W = chars.length * 5 * size + (chars.length - 1) * size * 1.4
  const H = 7 * size
  let k = 0
  return (
    <svg
      className={`dotnum${boot ? ' is-boot' : ''} ${className}`}
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {chars.map((ch, ci) => {
        const g = GLYPHS[ch]
        const ox = ci * (5 * size + size * 1.4)
        return g?.flatMap((row, y) =>
          [...row].map((b, x) => {
            const lit = b === '1'
            const i = lit ? k++ : 0
            return (
              <rect
                key={`${ci}-${x}-${y}`}
                className={lit ? 'on' : 'off'}
                x={ox + x * size + gap / 2}
                y={y * size + gap / 2}
                width={size - gap}
                height={size - gap}
                rx={(size - gap) * 0.18}
                style={lit ? ({ '--i': i } as CSSProperties) : undefined}
              />
            )
          }),
        )
      })}
    </svg>
  )
}
