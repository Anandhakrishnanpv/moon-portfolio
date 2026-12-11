import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { SHARD_LEVELS, type ShardLevel } from '../content/shards'
import { soundLevel } from '../systems/audio/music'
import { controls } from '../systems/input/controls'
import { buildLevel, shardOpen, shardsSolved, useShards } from '../systems/shards/shards'
import '../styles/shards.css'

// (the puzzle's 3D view is its own small chunk, loaded when the puzzle first opens)
const ShardScene = lazy(() => import('../experience/shards/ShardScene'))

/** A level's drawing as an SVG (the level picker's tiles, the aligned card). */
export function ShardGlyph({ level, size = 56 }: { level: ShardLevel; size?: number }) {
  const d = level.lines.map((l) => 'M' + l.map(([x, y]) => `${(x * 46 + 50).toFixed(1)} ${(50 - y * 46).toFixed(1)}`).join('L')).join('')
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** The hum: a soft tone that rises as the view nears the answer, and a chime when it locks (Web Audio, no files). */
class Hum {
  ctx: AudioContext | null = null
  osc: OscillatorNode | null = null
  gain: GainNode | null = null
  start() {
    if (this.ctx || soundLevel() === 0) return
    try {
      const ctx = new AudioContext()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 110
      gain.gain.value = 0
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      Object.assign(this, { ctx, osc, gain })
    } catch {
      // (no audio)
    }
  }
  set(close: number) {
    if (!this.ctx || !this.osc || !this.gain) return
    const t = this.ctx.currentTime
    this.osc.frequency.setTargetAtTime(110 + 330 * close, t, 0.08)
    this.gain.gain.setTargetAtTime(0.035 * close * soundLevel(), t, 0.08)
  }
  chime() {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    for (const [i, f] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'triangle'
      o.frequency.value = f
      g.gain.setValueAtTime(0, t + i * 0.07)
      g.gain.linearRampToValueAtTime(0.06 * soundLevel(), t + i * 0.07 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 1.4)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.07)
      o.stop(t + i * 0.07 + 1.5)
    }
    this.gain?.gain.setTargetAtTime(0, t, 0.05)
  }
  stop() {
    this.ctx?.close().catch(() => {})
    this.ctx = null
    this.osc = null
    this.gain = null
  }
}

type Phase = 'play' | 'aligned' | 'timeout'

/**
 * Moon Shards (pause menu → Moon Shards): ten alignment puzzles over the paused world. A cloud of moon-rock fragments;
 * turn it (drag, arrow keys or a controller's left stick) until, from one direction only, it lines up into a shape.
 * The ring and a rising hum say how close; inside the level's tolerance the view locks. Each level opens the next;
 * the best times are kept on this device, and aligning 5 and all 10 earns two paint jobs in the garage.
 * Esc (B on a controller) steps back: from a level to the list, from the list to the game.
 */
export function Shards() {
  const open = useShards((s) => s.open)
  const best = useShards((s) => s.best)
  const [level, setLevel] = useState(-1)
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState<Phase>('play')
  const [time, setTime] = useState(0)
  const ring = useRef<SVGCircleElement>(null)
  const started = useRef(0)
  const hum = useRef(new Hum())

  // Esc / B: back one step (deferred, so the pause menu doesn't take the same press as a reason to open).
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a !== 'exit' || !useShards.getState().open) return
        setTimeout(() => {
          setLevel((l) => {
            if (l < 0) useShards.getState().setOpen(false)
            return -1
          })
        }, 0)
      }),
    [],
  )
  useEffect(() => {
    if (!open) {
      setLevel(-1)
      hum.current.stop()
    }
  }, [open])
  useEffect(() => () => hum.current.stop(), [])

  const lv = level >= 0 ? SHARD_LEVELS[level] : null
  const built = useMemo(() => (lv ? buildLevel(lv, (Date.now() ^ (attempt * 7919)) >>> 0) : null), [lv, attempt])

  // The clock.
  useEffect(() => {
    if (!lv || phase !== 'play') return
    started.current = performance.now()
    setTime(0)
    const t = setInterval(() => {
      const s = (performance.now() - started.current) / 1000
      setTime(s)
      if (s >= lv.time) {
        setPhase('timeout')
        hum.current.set(0)
      }
    }, 100)
    return () => clearInterval(t)
  }, [lv, phase, attempt])

  if (!open) return null

  const play = (i: number) => {
    hum.current.start()
    setLevel(i)
    setAttempt((a) => a + 1)
    setPhase('play')
  }
  const onClose = (c: number) => {
    hum.current.set(c)
    // (the ring: a circle's dash filled to how close)
    if (ring.current) ring.current.style.strokeDashoffset = String(113.1 * (1 - c))
  }
  const onAligned = () => {
    const s = (performance.now() - started.current) / 1000
    setPhase('aligned')
    setTime(s)
    hum.current.chime()
    if (lv) useShards.getState().solve(lv.id, Math.round(s * 10) / 10)
  }
  const solved = shardsSolved(best)
  // (the list focuses the first level still to solve)
  const next = SHARD_LEVELS.findIndex((l, i) => shardOpen(i, best) && best[l.id] === undefined)
  const left = lv ? Math.max(0, Math.ceil(lv.time - time)) : 0

  return (
    <div className="shards" role="dialog" aria-modal="true" aria-label="Moon Shards">
      {lv && built ? (
        <>
          <Suspense fallback={<p className="shards__loading">Loading…</p>}>
            <ShardScene key={attempt} built={built} level={lv} active={phase === 'play'} onClose={onClose} onAligned={onAligned} />
          </Suspense>
          <header className="shards__top">
            <div>
              <p className="shards__kind">
                Moon Shards · {String(level + 1).padStart(2, '0')} / {SHARD_LEVELS.length}
              </p>
              <h2 className="shards__title">{phase === 'aligned' ? lv.name : 'Find the shape'}</h2>
              <p className="shards__hint">{lv.hint}</p>
            </div>
            <button type="button" className="shards__btn shards__btn--ghost" onClick={() => setLevel(-1)}>
              All levels
            </button>
          </header>
          <div className={`shards__meter${left <= 10 && phase === 'play' ? ' is-late' : ''}`} aria-hidden>
            <svg viewBox="0 0 40 40" width={64} height={64}>
              <circle cx="20" cy="20" r="18" className="shards__ring-bg" />
              <circle ref={ring} cx="20" cy="20" r="18" className="shards__ring" />
            </svg>
            <span>{phase === 'aligned' ? time.toFixed(1) : left}</span>
          </div>
          <p className="shards__help">Drag to turn · arrow keys · Shift for fine turns</p>
          {phase !== 'play' && (
            <div className="shards__card" role="status">
              {phase === 'aligned' ? (
                <>
                  <ShardGlyph level={lv} size={72} />
                  <p className="shards__kind">Aligned in {time.toFixed(1)} s</p>
                  <h3>{lv.name}</h3>
                  {best[lv.id] !== undefined && best[lv.id] < Math.round(time * 10) / 10 && <p className="shards__sub">Best {best[lv.id].toFixed(1)} s</p>}
                  {solved === 5 && level === 4 && <p className="shards__sub">Unlocked: Shard Teal paint (garage, G)</p>}
                  {solved === SHARD_LEVELS.length && level === SHARD_LEVELS.length - 1 && <p className="shards__sub">All ten aligned. Unlocked: Starlight paint (garage, G)</p>}
                  <div className="shards__row">
                    {level + 1 < SHARD_LEVELS.length ? (
                      <button type="button" className="shards__btn" autoFocus onClick={() => play(level + 1)}>
                        Next level
                      </button>
                    ) : (
                      <button type="button" className="shards__btn" autoFocus onClick={() => useShards.getState().setOpen(false)}>
                        Back to the moon
                      </button>
                    )}
                    <button type="button" className="shards__btn shards__btn--ghost" onClick={() => setLevel(-1)}>
                      All levels
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="shards__kind">Out of time</p>
                  <h3>The shards drifted apart</h3>
                  <p className="shards__sub">A new cloud, the same shape.</p>
                  <div className="shards__row">
                    <button type="button" className="shards__btn" autoFocus onClick={() => play(level)}>
                      Try again
                    </button>
                    <button type="button" className="shards__btn shards__btn--ghost" onClick={() => setLevel(-1)}>
                      All levels
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="shards__list">
          <header className="shards__head">
            <div>
              <p className="shards__kind">Puzzle · {solved} / {SHARD_LEVELS.length} aligned</p>
              <h2 className="shards__title">Moon Shards</h2>
              <p className="shards__hint">
                Fragments of the moon hang in space. From exactly one direction they line up into a shape. Turn the cloud until it reads.
              </p>
            </div>
            <button type="button" className="shards__btn shards__btn--ghost" onClick={() => useShards.getState().setOpen(false)}>
              Back to the moon <kbd>Esc</kbd>
            </button>
          </header>
          <ol className="shards__grid">
            {SHARD_LEVELS.map((l, i) => {
              const done = best[l.id] !== undefined
              const can = shardOpen(i, best)
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    className={`shards__tile${done ? ' is-done' : ''}`}
                    disabled={!can}
                    onClick={() => play(i)}
                    autoFocus={i === next}
                    aria-label={`Level ${i + 1}${done ? `: ${l.name}, best ${best[l.id].toFixed(1)} seconds` : can ? '' : ', locked'}`}
                  >
                    <span className="shards__num">{String(i + 1).padStart(2, '0')}</span>
                    {done ? <ShardGlyph level={l} /> : <span className="shards__q">{can ? '?' : '·'}</span>}
                    <span className="shards__name">{done ? l.name : can ? 'Unsolved' : 'Locked'}</span>
                    {done && <span className="shards__best">{best[l.id].toFixed(1)} s</span>}
                  </button>
                </li>
              )
            })}
          </ol>
          <p className="shards__foot">Align 5 for the Shard Teal paint, all 10 for Starlight.</p>
        </div>
      )}
    </div>
  )
}
