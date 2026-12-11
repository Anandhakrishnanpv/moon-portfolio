import { useEffect, useMemo, useRef, useState } from 'react'
import { breakerStart, flow, panelStart, PANEL_STEPS, rng, rot, routeGrid, throwBreaker, turnPanel, UP, RIGHT, DOWN, LEFT } from '../../systems/puzzles/logic'
import '../../styles/puzzles.css'

/**
 * The station puzzles (content/story.ts: each station's repair), played in its panel (components/StationUI.tsx).
 * Each is small, readable at a glance and playable by mouse, touch and keyboard; `onSolved` repairs the station.
 */
export interface PuzzleProps {
  onSolved: () => void
}

/** Calls onSolved a beat after `done` turns true (so the solved state is seen first). */
function useSolved(done: boolean, onSolved: () => void) {
  const fired = useRef(false)
  useEffect(() => {
    if (!done || fired.current) return
    fired.current = true
    const t = setTimeout(onSolved, 900)
    return () => clearTimeout(t)
  }, [done, onSolved])
}

function Shell({ how, status, done, children }: { how: string; status?: React.ReactNode; done: boolean; children: React.ReactNode }) {
  return (
    <div className={`pzl${done ? ' is-done' : ''}`}>
      <p className="pzl__how">{how}</p>
      {children}
      <p className="pzl__status" role="status">
        {done ? 'Repaired' : status}
      </p>
    </div>
  )
}

// ── Power Relay: the breakers ────────────────────────────────────────────────────────────────────────────────
export function Breakers({ onSolved }: PuzzleProps) {
  const [on, setOn] = useState(() => breakerStart(5, 11))
  const done = on.every(Boolean)
  useSolved(done, onSolved)
  return (
    <Shell how="Throwing a breaker flips it and the ones beside it. Get all five on." status={`${on.filter(Boolean).length} / 5 on`} done={done}>
      <div className="pzl-brk">
        {on.map((v, i) => (
          <button key={i} type="button" className={`pzl-brk__b${v ? ' is-on' : ''}`} disabled={done} aria-pressed={v} aria-label={`Breaker ${i + 1}, ${v ? 'on' : 'off'}`} onClick={() => setOn((s) => throwBreaker(s, i))}>
            <i />
            <span>B{i + 1}</span>
          </button>
        ))}
      </div>
    </Shell>
  )
}

// ── Solar Array: the panels ──────────────────────────────────────────────────────────────────────────────────
const GEARS = [[1], [], [3], [0]] // (panel 1 turns 2 with it, 3 turns 4, 4 turns 1)
export function Panels({ onSolved }: PuzzleProps) {
  const [a, setA] = useState(() => panelStart(4, GEARS, 7))
  const done = a.every((v) => v === 0)
  useSolved(done, onSolved)
  return (
    <Shell how="Turn every panel to face the Sun. Some are geared together: the chain icon turns its partner too." status={`${a.filter((v) => v === 0).length} / 4 facing the Sun`} done={done}>
      <div className="pzl-pan">
        <i className="pzl-pan__sun" aria-hidden />
        {a.map((v, i) => (
          <button key={i} type="button" className={`pzl-pan__p${v === 0 ? ' is-on' : ''}`} disabled={done} aria-label={`Panel ${i + 1}: turn`} onClick={() => setA((s) => turnPanel(s, i, GEARS))}>
            <svg viewBox="-30 -30 60 60" aria-hidden>
              <circle r="27" className="pzl-pan__ring" />
              <g style={{ transform: `rotate(${(v * 360) / PANEL_STEPS}deg)` }} className="pzl-pan__arm">
                <rect x="-14" y="-24" width="28" height="9" rx="1.5" />
                <line x1="0" y1="-15" x2="0" y2="4" />
              </g>
              <circle r="4" className="pzl-pan__hub" />
            </svg>
            <span>
              P{i + 1}
              {GEARS[i].length > 0 && <em> ⛓ P{GEARS[i][0] + 1}</em>}
            </span>
          </button>
        ))}
      </div>
    </Shell>
  )
}

// ── Habitat Uplink: the codes (watch, then repeat) ───────────────────────────────────────────────────────────
const GLYPHS = ['◐', '△', '◇', '✕', '○', '▢']
const ROUNDS = [3, 4, 5]
export function Codes({ onSolved }: PuzzleProps) {
  const seq = useMemo(() => {
    const r = rng(23)
    // (never the same code twice running: two flashes of one key read as one)
    const out: number[] = []
    while (out.length < 5) {
      const g = Math.floor(r() * GLYPHS.length)
      if (g !== out[out.length - 1]) out.push(g)
    }
    return out
  }, [])
  const [round, setRound] = useState(0)
  const [phase, setPhase] = useState<'show' | 'input' | 'wrong'>('show')
  const [lit, setLit] = useState(-1)
  const [got, setGot] = useState(0)
  const done = round >= ROUNDS.length
  useSolved(done, onSolved)
  const len = ROUNDS[Math.min(round, ROUNDS.length - 1)]
  useEffect(() => {
    if (phase !== 'show' || done) return
    const ts: number[] = []
    for (let k = 0; k < len; k++) {
      ts.push(window.setTimeout(() => setLit(seq[k]), 700 + k * 650))
      ts.push(window.setTimeout(() => setLit(-1), 700 + k * 650 + 420))
    }
    ts.push(
      window.setTimeout(() => {
        setGot(0)
        setPhase('input')
      }, 700 + len * 650),
    )
    return () => ts.forEach(clearTimeout)
  }, [phase, len, seq, done])
  const press = (g: number) => {
    if (phase !== 'input') return
    setLit(g)
    setTimeout(() => setLit(-1), 180)
    if (g !== seq[got]) {
      setPhase('wrong')
      setTimeout(() => setPhase('show'), 900)
      return
    }
    if (got + 1 === len) {
      setRound((r) => r + 1)
      setPhase('show')
    } else setGot(got + 1)
  }
  return (
    <Shell
      how="The uplink flashes its code. Repeat it. Three blocks, each one longer."
      status={phase === 'show' ? `Block ${round + 1} / 3: watch` : phase === 'wrong' ? 'Wrong code: watch again' : `Block ${round + 1} / 3: ${got} / ${len}`}
      done={done}
    >
      <div className={`pzl-code${phase === 'wrong' ? ' is-wrong' : ''}`}>
        {GLYPHS.map((g, i) => (
          <button key={i} type="button" className={`pzl-code__k${lit === i ? ' is-lit' : ''}`} disabled={done || phase !== 'input'} onClick={() => press(i)} aria-label={`Code ${i + 1}`}>
            {g}
          </button>
        ))}
      </div>
    </Shell>
  )
}

// ── Signal Decoder: tune frequency and phase until the carrier is clean ────────────────────────────────────
export function Tune({ onSolved }: PuzzleProps) {
  const target = useMemo(() => ({ f: 68, p: 31 }), [])
  const [f, setF] = useState(20)
  const [p, setP] = useState(80)
  const [lock, setLock] = useState(0)
  const cv = useRef<HTMLCanvasElement>(null)
  const st = useRef({ f, p })
  st.current = { f, p }
  const done = lock >= 1
  useSolved(done, onSolved)
  useEffect(() => {
    let raf = 0,
      last = performance.now(),
      k = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const { f, p } = st.current
      const err = Math.min(1, Math.hypot((f - target.f) / 30, (p - target.p) / 40))
      const near = Math.abs(f - target.f) < 3 && Math.abs(p - target.p) < 4
      k = Math.max(0, Math.min(1, k + (near ? dt / 1.4 : -dt / 0.8)))
      setLock((v) => (v >= 1 ? 1 : Math.abs(v - k) > 0.01 || k === 0 || k === 1 ? k : v))
      const c = cv.current
      if (!c) return
      const g = c.getContext('2d')!
      const W = c.width,
        H = c.height
      g.clearRect(0, 0, W, H)
      g.strokeStyle = 'rgba(127,216,255,0.18)'
      g.beginPath()
      g.moveTo(0, H / 2)
      g.lineTo(W, H / 2)
      g.stroke()
      // the clean carrier the decoder is listening for, faint
      g.strokeStyle = 'rgba(143,227,176,0.35)'
      g.beginPath()
      for (let x = 0; x <= W; x += 2) g.lineTo(x, H / 2 - Math.sin((x / W) * Math.PI * 6 + now / 300) * H * 0.3)
      g.stroke()
      // what it hears: the tuned wave, buried in noise by the error
      g.strokeStyle = near ? '#8fe3b0' : '#7fd8ff'
      g.lineWidth = 2
      g.beginPath()
      const ff = 6 * (f / target.f),
        ph = ((p - target.p) / 40) * Math.PI
      for (let x = 0; x <= W; x += 2) {
        const y = Math.sin((x / W) * Math.PI * ff + ph + now / 300) * H * 0.3 + (Math.random() - 0.5) * H * 0.7 * err
        g.lineTo(x, H / 2 - y)
      }
      g.stroke()
      g.lineWidth = 1
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return (
    <Shell how="Tune frequency and phase until your wave sits on the faint green carrier, and hold it there." status={lock > 0 ? `Locking ${Math.round(lock * 100)}%` : 'Searching'} done={done}>
      <canvas ref={cv} className="pzl-tune__scope" width={460} height={120} />
      <div className="pzl-tune__k">
        <label>
          Frequency
          <input type="range" min={0} max={100} value={f} disabled={done} onChange={(e) => setF(+e.target.value)} />
        </label>
        <label>
          Phase
          <input type="range" min={0} max={100} value={p} disabled={done} onChange={(e) => setP(+e.target.value)} />
        </label>
      </div>
      <i className="pzl-meter" style={{ '--k': lock } as React.CSSProperties} aria-hidden />
    </Shell>
  )
}

// ── Observatory Dish: keep Earth in the reticle as it drifts ───────────────────────────────────────────────
const DW = 440,
  DH = 190
export function Dish({ onSolved }: PuzzleProps) {
  const [lock, setLock] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const earth = useRef<HTMLElement>(null)
  const ret = useRef<HTMLElement>(null)
  const aim = useRef({ x: 60, y: 150, tx: 60, ty: 150 })
  const done = lock >= 1
  useSolved(done, onSolved)
  useEffect(() => {
    let raf = 0,
      last = performance.now(),
      k = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const t = (now - t0) / 1000
      // Earth wanders slowly (the dish has to track it)
      const ex = DW / 2 + Math.sin(t * 0.37) * DW * 0.34 + Math.sin(t * 0.91) * 22
      const ey = DH / 2 + Math.sin(t * 0.53 + 1) * DH * 0.3
      // the dish slews toward where it's told to point, at a limited rate
      const a = aim.current
      const dx = a.tx - a.x,
        dy = a.ty - a.y,
        d = Math.hypot(dx, dy),
        step = 150 * dt
      if (d > step) {
        a.x += (dx / d) * step
        a.y += (dy / d) * step
      } else {
        a.x = a.tx
        a.y = a.ty
      }
      const on = Math.hypot(ex - a.x, ey - a.y) < 16
      k = Math.max(0, Math.min(1, k + (on ? dt / 3 : -dt / 2)))
      setLock((v) => (v >= 1 ? 1 : Math.abs(v - k) > 0.01 || k === 0 || k === 1 ? k : v))
      if (earth.current) earth.current.style.transform = `translate(${ex}px, ${ey}px)`
      if (ret.current) {
        ret.current.style.transform = `translate(${a.x}px, ${a.y}px)`
        ret.current.classList.toggle('is-on', on)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  const point = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    aim.current.tx = ((e.clientX - r.left) / r.width) * DW
    aim.current.ty = ((e.clientY - r.top) / r.height) * DH
  }
  const keys = (e: React.KeyboardEvent) => {
    const m: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const v = m[e.key]
    if (!v) return
    e.preventDefault()
    e.stopPropagation()
    const a = aim.current
    a.tx = Math.max(0, Math.min(DW, a.tx + v[0] * 18))
    a.ty = Math.max(0, Math.min(DH, a.ty + v[1] * 18))
  }
  return (
    <Shell how="Point the dish at Earth and track it as it drifts: drag in the view, or use the arrow keys. Hold it for three seconds." status={lock > 0 ? `Tracking ${Math.round(lock * 100)}%` : 'No signal'} done={done}>
      <div
        ref={box}
        className="pzl-dish"
        tabIndex={0}
        role="application"
        aria-label="Dish view: arrow keys to aim"
        onPointerDown={(e) => {
          ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
          point(e)
        }}
        onPointerMove={(e) => e.buttons && point(e)}
        onKeyDown={keys}
      >
        <i ref={earth} className="pzl-dish__earth" aria-hidden />
        <i ref={ret} className="pzl-dish__ret" aria-hidden />
      </div>
      <i className="pzl-meter" style={{ '--k': lock } as React.CSSProperties} aria-hidden />
    </Shell>
  )
}

// ── Relay Tower: route the signal through the nodes ────────────────────────────────────────────────────────
const RH = 4,
  RW = 5,
  IN = 1,
  OUT = 2
function Pipe({ t, lit }: { t: number; lit: boolean }) {
  const seg = (d: number, x: number, y: number) => (t & d ? <line x1="0" y1="0" x2={x} y2={y} /> : null)
  return (
    <svg viewBox="-20 -20 40 40" className={lit ? 'is-lit' : undefined} aria-hidden>
      {seg(UP, 0, -20)}
      {seg(RIGHT, 20, 0)}
      {seg(DOWN, 0, 20)}
      {seg(LEFT, -20, 0)}
      <circle r="4" />
    </svg>
  )
}
export function Route({ onSolved }: PuzzleProps) {
  const [grid, setGrid] = useState(() => routeGrid(RH, RW, IN, OUT, 5).grid)
  const { lit, through } = flow(grid, IN, OUT)
  useSolved(through, onSolved)
  return (
    <Shell how="Turn the nodes to carry the signal from the input on the left to the output on the right." status={`${lit.flat().filter(Boolean).length} nodes carrying`} done={through}>
      <div className="pzl-route">
        {grid.map((row, y) => (
          <div key={y} className="pzl-route__row">
            <i className={`pzl-route__end${y === IN ? ' is-in' : ''}`} aria-hidden />
            {row.map((t, x) => (
              <button key={x} type="button" className="pzl-route__t" disabled={through} aria-label={`Node ${y + 1}, ${x + 1}: turn`} onClick={() => setGrid((g) => g.map((r, yy) => r.map((v, xx) => (yy === y && xx === x ? rot(v) : v))))}>
                <Pipe t={t} lit={lit[y][x]} />
              </button>
            ))}
            <i className={`pzl-route__end${y === OUT ? (through ? ' is-out is-lit' : ' is-out') : ''}`} aria-hidden />
          </div>
        ))}
      </div>
    </Shell>
  )
}

// ── Deep Space Antenna: the call — transmit as the sweep crosses Earth, three times running ────────────────
export function Call({ onSolved }: PuzzleProps) {
  const [hits, setHits] = useState(0)
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null)
  const win = useRef({ at: 0.62, w: 0.16 })
  const pos = useRef(0)
  const bar = useRef<HTMLElement>(null)
  const zone = useRef<HTMLElement>(null)
  const done = hits >= 3
  useSolved(done, onSolved)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const t = (now - t0) / 1000
      pos.current = 0.5 - 0.5 * Math.cos(t * 2.1) // back and forth
      if (bar.current) bar.current.style.left = `${pos.current * 100}%`
      if (zone.current) {
        zone.current.style.left = `${(win.current.at - win.current.w / 2) * 100}%`
        zone.current.style.width = `${win.current.w * 100}%`
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  const send = () => {
    if (done) return
    const ok = Math.abs(pos.current - win.current.at) < win.current.w / 2
    setFlash(ok ? 'hit' : 'miss')
    setTimeout(() => setFlash(null), 350)
    if (ok) {
      const n = hits + 1
      setHits(n)
      // each burst lands: Earth's window narrows and moves
      win.current = { at: [0.62, 0.28, 0.8, 0.5][n] ?? 0.5, w: 0.16 - n * 0.03 }
    } else {
      setHits(0)
      win.current = { at: 0.62, w: 0.16 }
    }
  }
  return (
    <Shell how="The antenna sweeps the sky. Transmit as it crosses Earth: three bursts in a row. A miss starts the call again." status={`Bursts ${hits} / 3`} done={done}>
      <div className={`pzl-call${flash ? ` is-${flash}` : ''}`}>
        <i ref={zone} className="pzl-call__earth" aria-hidden />
        <i ref={bar} className="pzl-call__sweep" aria-hidden />
      </div>
      <button type="button" className="rp-btn" disabled={done} onClick={send} autoFocus>
        Transmit
      </button>
    </Shell>
  )
}

