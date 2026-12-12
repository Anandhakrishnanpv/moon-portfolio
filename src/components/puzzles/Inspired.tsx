import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BEAM_TURN,
  beamStart,
  CIRCUITS,
  circuitSolved,
  extendPath,
  flipMirror,
  GLYPH_KEY,
  INCOMING,
  RING_STEPS,
  ringsSolved,
  TRANSMISSIONS,
  traceBeam,
  turnRing,
  WORDS,
  RING_LINKS,
  type Node,
  type Word,
} from '../../systems/puzzles/logic'
import { Shell, type PuzzleProps } from './Puzzles'
import { useSolved } from './useSolved'

/**
 * The station puzzles with a lineage (each an original take on an idea the great puzzle games made famous):
 *  - Rings (Power Relay): a mechanical lock box of geared rings, each dragging its neighbour;
 *  - Circuit (Habitat Uplink): line panels: one unbroken line through every dot, never along a cut;
 *  - Codebook (Signal Decoder): a script to read from what it's said — deduce each glyph's word, the right ones
 *    confirmed only in pairs;
 *  - Beam (Relay Tower): a laser off mirrors and a half-mirror that splits it, onto both receivers.
 */

// ── the shapes: drawn exactly (regular polygons, true arcs) ────────────────────────────────────────────────
const poly = (n: number, r: number, a0 = -Math.PI / 2) =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + (i / n) * Math.PI * 2
    return `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`
  }).join(' ')
/** The ring lock's six marks: the bolt (power) is the one to bring to the top. */
function Mark({ k, r = 7 }: { k: number; r?: number }) {
  switch (k) {
    case 0:
      return <path d={`M${r * 0.2} ${-r}L${-r * 0.55} ${r * 0.12}H${r * 0.05}L${-r * 0.2} ${r}L${r * 0.55} ${-r * 0.12}H${-r * 0.05}Z`} className="is-key" />
    case 1:
      return <circle r={r * 0.72} />
    case 2:
      return <polygon points={poly(3, r * 0.85)} />
    case 3:
      return <rect x={-r * 0.62} y={-r * 0.62} width={r * 1.24} height={r * 1.24} />
    case 4:
      return <polygon points={poly(6, r * 0.78, 0)} />
    default:
      return <polygon points={poly(4, r * 0.85)} />
  }
}

// ── Power Relay: the ring lock ───────────────────────────────────────────────────────────────────────────────
const RING_R = [86, 62, 38]
const RING_NAMES = ['Outer', 'Middle', 'Inner']
export function Rings({ onSolved }: PuzzleProps) {
  const [a, setA] = useState([2, 4, 3])
  // (each ring's turn counted up, never wrapped, so it always animates the short way round)
  const [spin, setSpin] = useState([2, 4, 3])
  const done = ringsSolved(a)
  useSolved(done, onSolved)
  const turn = (i: number) => {
    if (done) return
    setA((s) => turnRing(s, i))
    setSpin((s) => {
      const out = [...s]
      out[i] += 1
      for (const [j, d] of RING_LINKS[i]) out[j] += d
      return out
    })
  }
  return (
    <Shell
      how="A lock box of three geared rings. Bring the bolt on every ring to the top notch. Turning the outer ring drags the middle one back; the middle drags the inner forward."
      status={`${a.filter((v) => v === 0).length} / 3 aligned`}
      done={done}
    >
      <div className="pzl-rings">
        <svg viewBox="-100 -104 200 204" aria-hidden>
          <defs>
            <radialGradient id="pzl-rings-face">
              <stop offset="0" stopColor="#1a2230" />
              <stop offset="1" stopColor="#0b0f16" />
            </radialGradient>
          </defs>
          <circle r="98" fill="url(#pzl-rings-face)" className="pzl-rings__case" />
          {RING_R.map((r, i) => (
            <g key={i} className={`pzl-rings__ring${a[i] === 0 ? ' is-on' : ''}`} style={{ transform: `rotate(${(-spin[i] * 360) / RING_STEPS}deg)` }}>
              <circle r={r} className="pzl-rings__track" />
              <circle r={r + 11} className="pzl-rings__edge" />
              {Array.from({ length: RING_STEPS }, (_, k) => {
                const ang = (k / RING_STEPS) * Math.PI * 2 - Math.PI / 2
                return (
                  <g key={k} transform={`translate(${(Math.cos(ang) * r).toFixed(2)} ${(Math.sin(ang) * r).toFixed(2)})`} className="pzl-rings__mark">
                    <Mark k={k} />
                  </g>
                )
              })}
              {/* the gear teeth on its rim */}
              {Array.from({ length: 36 }, (_, k) => (
                <line key={k} x1="0" y1={-(r + 11)} x2="0" y2={-(r + 14)} transform={`rotate(${k * 10})`} className="pzl-rings__tooth" />
              ))}
            </g>
          ))}
          <path d="M-9 -103 L9 -103 L0 -91 Z" className={`pzl-rings__notch${done ? ' is-on' : ''}`} />
          <circle r="13" className="pzl-rings__hub" />
        </svg>
        <div className="pzl-rings__keys">
          {RING_NAMES.map((n, i) => (
            <button key={n} type="button" className="pzl-key" disabled={done} onClick={() => turn(i)}>
              Turn {n.toLowerCase()}
            </button>
          ))}
        </div>
      </div>
    </Shell>
  )
}

// ── Habitat Uplink: the circuit panels ───────────────────────────────────────────────────────────────────────
const CELL = 46
const PAD = 26
export function Circuit({ onSolved }: PuzzleProps) {
  const [k, setK] = useState(0)
  const panel = CIRCUITS[Math.min(k, CIRCUITS.length - 1)]
  const [path, setPath] = useState<Node[]>([])
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const drawing = useRef(false)
  const done = k >= CIRCUITS.length
  useSolved(done, onSolved)
  const size = PAD * 2 + CELL * (panel.n - 1)
  const at = (p: Node) => [PAD + p[0] * CELL, PAD + p[1] * CELL] as const
  const end = path[path.length - 1]
  const atExit = !!end && end[0] === panel.exit[0] && end[1] === panel.exit[1]
  const solved = circuitSolved(panel, path)
  // reaching the exit: solved, on to the next panel; or a dot missed (it flashes)
  useEffect(() => {
    if (!atExit || done) return
    setFlash(solved ? 'ok' : 'bad')
    const t = setTimeout(
      () => {
        setFlash(null)
        if (solved) {
          setPath([])
          setK((v) => v + 1)
        }
      },
      solved ? 900 : 700,
    )
    return () => clearTimeout(t)
  }, [atExit, solved, done])
  const touch = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * size
    const y = ((e.clientY - r.top) / r.height) * size
    const p: Node = [Math.round((x - PAD) / CELL), Math.round((y - PAD) / CELL)]
    const [cx, cy] = at(p)
    if (Math.hypot(cx - x, cy - y) > CELL * 0.36) return
    setPath((s) => extendPath(panel, s, p))
  }
  const keys = (e: React.KeyboardEvent) => {
    const m: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const v = m[e.key]
    if (!v || done) return
    e.preventDefault()
    e.stopPropagation()
    setPath((s) => {
      if (!s.length) return [panel.start]
      const [x, y] = s[s.length - 1]
      return extendPath(panel, s, [x + v[0], y + v[1]])
    })
  }
  if (done)
    return (
      <Shell how="" done>
        <p className="pzl__how">All three panels closed. The uplink is talking sense.</p>
      </Shell>
    )
  const line = path.map((p) => at(p).join(',')).join(' ')
  const on = new Set(path.map((p) => p.join(',')))
  // the exit: a short stub off the edge it sits on
  const [ex, ey] = at(panel.exit)
  const stub = panel.exit[1] === 0 ? [ex, ey - 16] : panel.exit[1] === panel.n - 1 ? [ex, ey + 16] : panel.exit[0] === 0 ? [ex - 16, ey] : [ex + 16, ey]
  return (
    <Shell
      how="Draw one line from the big node to the exit: through every dot, never across itself, never over a gap. Drag, or use the arrow keys."
      status={`Panel ${k + 1} / ${CIRCUITS.length}${flash === 'bad' ? ' · a dot was missed' : ''}`}
      done={false}
    >
      <svg
        ref={svg}
        viewBox={`0 0 ${size} ${size}`}
        className={`pzl-circ${flash ? ` is-${flash}` : ''}`}
        tabIndex={0}
        role="application"
        aria-label={`Circuit panel ${k + 1}: arrow keys draw the line`}
        onKeyDown={keys}
        onPointerDown={(e) => {
          ;(e.target as Element).setPointerCapture?.(e.pointerId)
          drawing.current = true
          if (!path.length || flash) setPath([])
          touch(e)
        }}
        onPointerMove={(e) => drawing.current && touch(e)}
        onPointerUp={() => (drawing.current = false)}
      >
        <rect x="2" y="2" width={size - 4} height={size - 4} rx="10" className="pzl-circ__plate" />
        {/* the grid's lanes, with their gaps */}
        {Array.from({ length: panel.n }, (_, i) =>
          Array.from({ length: panel.n }, (_, j) =>
            (
              [
                [1, 0],
                [0, 1],
              ] as const
            ).map(([dx, dy]) => {
              const a: Node = [i, j]
              const b: Node = [i + dx, j + dy]
              if (b[0] >= panel.n || b[1] >= panel.n) return null
              const cut = panel.cuts.includes([a.join(','), b.join(',')].sort().join('-'))
              const [x1, y1] = at(a)
              const [x2, y2] = at(b)
              if (!cut) return <line key={`${i}${j}${dx}`} x1={x1} y1={y1} x2={x2} y2={y2} className="pzl-circ__lane" />
              const mx = (x1 + x2) / 2
              const my = (y1 + y2) / 2
              return (
                <g key={`${i}${j}${dx}`} className="pzl-circ__lane">
                  <line x1={x1} y1={y1} x2={mx - dx * 7} y2={my - dy * 7} />
                  <line x1={mx + dx * 7} y1={my + dy * 7} x2={x2} y2={y2} />
                </g>
              )
            }),
          ),
        )}
        <line x1={ex} y1={ey} x2={stub[0]} y2={stub[1]} className="pzl-circ__lane is-exit" />
        <circle cx={at(panel.start)[0]} cy={at(panel.start)[1]} r="11" className="pzl-circ__start" />
        {path.length > 0 && <polyline points={line + (atExit ? ` ${stub.join(',')}` : '')} className="pzl-circ__line" />}
        {path.length > 0 && <circle cx={at(panel.start)[0]} cy={at(panel.start)[1]} r="11" className="pzl-circ__start is-lit" />}
        {panel.dots.map((d) => {
          const [x, y] = at(d)
          return <polygon key={d.join()} points={poly(6, 5, 0)} transform={`translate(${x} ${y})`} className={`pzl-circ__dot${on.has(d.join(',')) ? ' is-on' : ''}`} />
        })}
      </svg>
    </Shell>
  )
}

// ── Signal Decoder: the codebook ─────────────────────────────────────────────────────────────────────────────
/** The relay's script: five glyphs of its own (drawn from strokes on a 20-unit square). */
const GLYPH_PATHS = [
  'M4 16 L10 4 L16 16 M7 11 H13', // a peak with a bar
  'M4 10 A6 6 0 1 1 16 10 M10 10 V18', // an arc on a stem
  'M4 4 H16 M10 4 V16 M5 16 H15', // a column
  'M4 6 Q10 0 16 6 M4 12 Q10 6 16 12 M4 18 Q10 12 16 18', // three waves
  'M10 3 A7 7 0 1 0 10 17 A5 5 0 1 1 10 3', // a crescent
]
function Glyph({ g, size = 30 }: { g: number; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className="pzl-glyph" aria-hidden>
      <path d={GLYPH_PATHS[g]} />
    </svg>
  )
}
export function Codebook({ onSolved }: PuzzleProps) {
  const [book, setBook] = useState<(Word | null)[]>(() => GLYPH_KEY.map(() => null))
  const [locked, setLocked] = useState<boolean[]>(() => GLYPH_KEY.map(() => false))
  const [news, setNews] = useState('')
  const done = locked.every(Boolean)
  useSolved(done, onSolved)
  // right guesses are confirmed only in pairs (the last on its own): a single lucky guess gives nothing away
  useEffect(() => {
    const right = book.map((w, i) => !locked[i] && w === GLYPH_KEY[i])
    const n = right.filter(Boolean).length
    const left = locked.filter((v) => !v).length
    if (n >= 2 || (n === left && n > 0)) {
      setLocked((l) => l.map((v, i) => v || right[i]))
      setNews(n >= 2 ? `${n} glyphs confirmed` : 'Last glyph confirmed')
      const t = setTimeout(() => setNews(''), 2200)
      return () => clearTimeout(t)
    }
  }, [book, locked])
  const cycle = (i: number, back = false) => {
    if (locked[i]) return
    setBook((b) => {
      const opts: (Word | null)[] = [null, ...WORDS]
      const at = opts.indexOf(b[i])
      const out = [...b]
      out[i] = opts[(at + (back ? opts.length - 1 : 1)) % opts.length]
      return out
    })
  }
  const read = useMemo(() => INCOMING.map((g) => book[g]), [book])
  return (
    <Shell
      how="The relay speaks its own script, and it doesn't keep our word order. Read the four intercepts, then give each glyph its word. Right answers are confirmed two at a time."
      status={news || `${locked.filter(Boolean).length} / ${GLYPH_KEY.length} glyphs read`}
      done={done}
    >
      <ol className="pzl-code2__log">
        {TRANSMISSIONS.map((t, i) => (
          <li key={i}>
            <span className="pzl-code2__glyphs">
              {t.glyphs.map((g, j) => (
                <Glyph key={j} g={g} size={24} />
              ))}
            </span>
            <span className="pzl-code2__text">“{t.text}”</span>
          </li>
        ))}
      </ol>
      <div className="pzl-code2__book" role="group" aria-label="Codebook">
        {GLYPH_KEY.map((_, i) => (
          <button
            key={i}
            type="button"
            className={`pzl-code2__cell${locked[i] ? ' is-locked' : ''}`}
            disabled={locked[i] || done}
            onClick={() => cycle(i)}
            onContextMenu={(e) => {
              e.preventDefault()
              cycle(i, true)
            }}
            aria-label={`Glyph ${i + 1}: ${book[i] ?? 'unread'}${locked[i] ? ', confirmed' : ''}`}
          >
            <Glyph g={i} size={34} />
            <span>{book[i] ?? '· · ·'}</span>
          </button>
        ))}
      </div>
      <p className="pzl-code2__in">
        <b>Incoming</b>
        {INCOMING.map((g, j) => (
          <Glyph key={j} g={g} size={20} />
        ))}
        <span>{read.map((w) => w ?? '?').join(' ')}</span>
      </p>
    </Shell>
  )
}

// ── Relay Tower: the beam ────────────────────────────────────────────────────────────────────────────────────
const BC = 44
export function Beam({ onSolved }: PuzzleProps) {
  const [g, setG] = useState(beamStart)
  const { segs, hit, done } = traceBeam(g)
  useSolved(done, onSolved)
  const H = g.length
  const W = g[0].length
  const c = (v: number) => BC * 0.5 + v * BC + 22
  const turnable = (x: number, y: number) => BEAM_TURN.some(([a, b]) => a === x && b === y)
  return (
    <Shell
      how="Carry the laser to both receivers. Click a bright mirror to turn it; the pale glass halves the beam: half goes on, half is turned."
      status={`${hit.size} / 2 receivers lit`}
      done={done}
    >
      <svg viewBox={`0 0 ${W * BC + 44} ${H * BC + 8}`} className={`pzl-beam${done ? ' is-done' : ''}`}>
        <rect x="22" y="4" width={W * BC} height={H * BC} rx="8" className="pzl-beam__plate" />
        {g.map((row, y) => row.map((_, x) => <rect key={`${x},${y}`} x={22 + x * BC + 2} y={4 + y * BC + 2} width={BC - 4} height={BC - 4} rx="4" className="pzl-beam__cell" />))}
        {/* the emitter */}
        <rect x="4" y={4 + 2 * BC + BC / 2 - 9} width="18" height="18" rx="3" className="pzl-beam__emit" />
        {/* the beam: a wide soft glow under a bright core */}
        <g className="pzl-beam__ray">
          {segs.map(([x1, y1, x2, y2], i) => (
            <line key={`g${i}`} x1={c(x1)} y1={c(y1) - 18} x2={c(x2)} y2={c(y2) - 18} className="is-glow" />
          ))}
          {segs.map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={c(x1)} y1={c(y1) - 18} x2={c(x2)} y2={c(y2) - 18} />
          ))}
        </g>
        {g.map((row, y) =>
          row.map((cell, x) => {
            const cx = c(x)
            const cy = c(y) - 18
            if (cell === '#') return <rect key={`${x},${y}`} x={cx - 15} y={cy - 15} width="30" height="30" rx="3" className="pzl-beam__block" />
            if (cell === 'R')
              return (
                <g key={`${x},${y}`} transform={`translate(${cx} ${cy})`} className={`pzl-beam__rx${hit.has(`${x},${y}`) ? ' is-on' : ''}`}>
                  <circle r="13" />
                  <circle r="6" className="is-core" />
                </g>
              )
            if (cell === 'S') return <line key={`${x},${y}`} x1={cx - 14} y1={cy + 14} x2={cx + 14} y2={cy - 14} className="pzl-beam__split" />
            if (cell === '/' || cell === '\\') {
              const t = turnable(x, y)
              return (
                <g key={`${x},${y}`} transform={`translate(${cx} ${cy})`}>
                  <g className="pzl-beam__mirror" style={{ transform: `rotate(${cell === '/' ? -45 : 45}deg)` }}>
                    <rect x="-17" y="-2.5" width="34" height="5" rx="2.5" className={t ? 'is-turn' : ''} />
                  </g>
                  {t && (
                    <rect
                      x="-20"
                      y="-20"
                      width="40"
                      height="40"
                      rx="6"
                      className="pzl-beam__hit"
                      role="button"
                      tabIndex={done ? -1 : 0}
                      aria-label={`Mirror ${x + 1}, ${y + 1}: turn`}
                      onClick={() => !done && setG((s) => flipMirror(s, x, y))}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return
                        e.preventDefault()
                        if (!done) setG((s) => flipMirror(s, x, y))
                      }}
                    />
                  )}
                </g>
              )
            }
            return null
          }),
        )}
      </svg>
    </Shell>
  )
}
