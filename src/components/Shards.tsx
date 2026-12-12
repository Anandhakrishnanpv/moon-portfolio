import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { SHARD_LEVELS, type ShardShape } from '../content/shards'
import type { Pointer } from '../experience/shards/ShardScene'

/** The opening shot's length (experience/shards/ShardScene.tsx INTRO_S: kept equal). */
const INTRO_S = 11
import { soundLevel } from '../systems/audio/music'
import { controls } from '../systems/input/controls'
import { buildLevel, shardOpen, shardsSolved, shardStars, starsFor, useShards } from '../systems/shards/shards'
import '../styles/shards.css'

// (the puzzle's 3D view is its own chunk, loaded when the puzzle first opens)
const ShardScene = lazy(() => import('../experience/shards/ShardScene'))

/** A shape's drawing as an SVG (the level list, the briefing, the result). */
export function ShardGlyph({ shape, size = 56 }: { shape: ShardShape; size?: number }) {
  const d = shape.lines.map((l) => 'M' + l.map(([x, y]) => `${(x * 46 + 50).toFixed(1)} ${(50 - y * 46).toFixed(1)}`).join('L')).join('')
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Three stars, `n` of them lit. */
function Stars({ n, label = true }: { n: number; label?: boolean }) {
  return (
    <span className="shards__stars" aria-label={label ? `${n} of 3 stars` : undefined} aria-hidden={!label}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={i < n ? 'is-on' : ''} aria-hidden>
          <path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z" />
        </svg>
      ))}
    </span>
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
  /** The opening shot's score: a low swell under the move, a shimmer as the title comes up. */
  swell() {
    this.start()
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    const v = soundLevel()
    for (const [f, type, peak] of [[55, 'sine', 0.07], [82.4, 'triangle', 0.03], [110.2, 'sine', 0.025]] as const) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.setValueAtTime(f, t)
      o.frequency.linearRampToValueAtTime(f * 1.5, t + INTRO_S)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(peak * v, t + 6)
      g.gain.linearRampToValueAtTime(0, t + INTRO_S + 1.5)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + INTRO_S + 1.6)
    }
    for (const [i, f] of [659.25, 987.77, 1318.5].entries()) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      const at = t + 7.6 + i * 0.18
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.035 * v, at + 0.05)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.6)
      o.connect(g).connect(ctx.destination)
      o.start(at)
      o.stop(at + 2.7)
    }
  }
  stop() {
    this.ctx?.close().catch(() => {})
    this.ctx = null
    this.osc = null
    this.gain = null
  }
}

type Phase = 'intro' | 'brief' | 'play' | 'done' | 'timeout'

/** The opening shot's words, in time (s): a lower third, ECHO, the title. */
const INTRO_LINES: { at: number; to: number; kind: 'place' | 'echo' | 'title'; a: string; b: string }[] = [
  { at: 0.6, to: 3.6, kind: 'place', a: 'Landing Site', b: 'Star tracker · knocked out of alignment' },
  { at: 3.9, to: 7.3, kind: 'echo', a: 'ECHO', b: 'The tracker lost its stars, Commander. They are hiding in the shards: ten fields of them.' },
  { at: 7.7, to: 11.5, kind: 'title', a: 'Moon Shards', b: 'Ten fields. One point of view each.' },
]

/**
 * Moon Shards (pause menu → Moon Shards): ten asteroid fields over the paused world. Each opens on a briefing (the
 * shape to find, and the new idea the level brings); then turn the field (drag, arrow keys/WASD, a controller's left
 * stick) and set the distance (scroll, pinch, Q/E, the − and + buttons, the right stick) until its fragments line up.
 * The ring and a rising hum say how close; the scanner (H, or its button; a few a level) points the way. Two shapes
 * hide in the last two fields. Stars: three for a solve inside half the time without the scanner. Each level opens
 * the next; best times and stars are kept on this device; 5 and all 10 aligned earn two paint jobs in the garage.
 * Esc (B on a controller) steps back: from a level to the list, from the list to the game.
 */
export function Shards() {
  const open = useShards((s) => s.open)
  const story = useShards((s) => s.story)
  const [introT, setIntroT] = useState(0)
  const best = useShards((s) => s.best)
  const [level, setLevel] = useState(-1)
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState<Phase>('brief')
  const [time, setTime] = useState(0)
  const [found, setFound] = useState<number[]>([])
  const [toast, setToast] = useState('')
  const [scans, setScans] = useState(0)
  const [pointer, setPointer] = useState<Pointer | null>(null)
  const [result, setResult] = useState<{ t: number; stars: number; prev?: { t: number; s: number } } | null>(null)
  const ring = useRef<SVGCircleElement>(null)
  const started = useRef(0)
  const hum = useRef(new Hum())
  const ctl = useRef({ zoom: 0 })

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
  // From the Landing Site: the opening shot over the next field still to align, then its briefing.
  useEffect(() => {
    if (!open || !story) return
    const b = useShards.getState().best
    const i = SHARD_LEVELS.findIndex((l) => b[l.id] === undefined)
    setLevel(i < 0 ? 0 : i)
    setAttempt((a) => a + 1)
    setFound([])
    setScans(0)
    setPointer(null)
    setResult(null)
    setPhase('intro')
    setIntroT(-1)
  }, [open, story])
  // the shot's clock (its words), and any key or click skips it
  const rolling = phase === 'intro' && introT >= 0
  useEffect(() => {
    if (phase !== 'intro') return
    const skip = (e: KeyboardEvent) => {
      if (e.code === 'Escape') return
      e.preventDefault()
      setPhase('brief')
    }
    addEventListener('keydown', skip)
    return () => removeEventListener('keydown', skip)
  }, [phase])
  useEffect(() => {
    if (!rolling) return
    hum.current.swell()
    const t0 = performance.now()
    const id = setInterval(() => setIntroT((performance.now() - t0) / 1000), 100)
    return () => clearInterval(id)
  }, [rolling])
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
        setPointer(null)
        hum.current.set(0)
      }
    }, 100)
    return () => clearInterval(t)
  }, [lv, phase, attempt])

  // H: the scanner.
  const scanLeft = lv ? lv.scans - scans : 0
  const doScan = () => {
    if (phase !== 'play' || scanLeft <= 0) return
    setScans((n) => n + 1)
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.code === 'KeyH' && !e.repeat && doScan()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })

  if (!open) return null

  const brief = (i: number) => {
    setLevel(i)
    setAttempt((a) => a + 1)
    setPhase('brief')
    setFound([])
    setScans(0)
    setPointer(null)
    setResult(null)
    setToast('')
  }
  const start = () => {
    hum.current.start()
    setPhase('play')
  }
  const onClose = (c: number) => {
    hum.current.set(c)
    // (the ring: a circle's dash filled to how close)
    if (ring.current) ring.current.style.strokeDashoffset = String(113.1 * (1 - c))
  }
  const onFound = (k: number, last: boolean) => {
    if (!lv) return
    hum.current.chime()
    setFound((f) => [...f, k])
    setPointer(null)
    if (!last) {
      setToast(`${lv.shapes[k].name} found. One more.`)
      setTimeout(() => setToast(''), 2600)
      return
    }
    const s = Math.round(((performance.now() - started.current) / 1000) * 10) / 10
    const stars = starsFor(lv, s, scans)
    setResult({ t: s, stars, prev: useShards.getState().best[lv.id] })
    setPhase('done')
    setTime(s)
    useShards.getState().solve(lv.id, s, stars)
  }
  const solved = shardsSolved(best)
  const left = lv ? Math.max(0, Math.ceil(lv.time - time)) : 0
  // (the list focuses the first level still to solve)
  const next = SHARD_LEVELS.findIndex((l, i) => shardOpen(i, best) && best[l.id] === undefined)
  const twin = lv ? lv.shapes.length > 1 : false
  const rangeMatters = lv ? lv.rangeTol < 1 : false

  return (
    <div className="shards" role="dialog" aria-modal="true" aria-label="Moon Shards">
      {lv && built ? (
        <>
          <Suspense fallback={<p className="shards__loading">Charting the field…</p>}>
            <ShardScene
              key={attempt}
              built={built}
              level={lv}
              active={phase === 'play'}
              scan={scans}
              ctl={ctl.current}
              onClose={onClose}
              onPointer={setPointer}
              onFound={onFound}
              intro={phase === 'intro'}
              onIntroDone={() => setPhase((p) => (p === 'intro' ? 'brief' : p))}
              onReady={() => setIntroT((t) => (t < 0 ? 0 : t))}
            />
          </Suspense>

          {phase === 'intro' && (
            <div className="shards-film" onClick={() => setPhase('brief')}>
              <i className="shards-film__bar" aria-hidden />
              <i className="shards-film__bar is-low" aria-hidden />
              {INTRO_LINES.filter((l) => introT >= l.at && introT < l.to).map((l) => (
                <div key={l.kind} className={`shards-film__line is-${l.kind}`} role="status">
                  <p className="shards-film__a">{l.a}</p>
                  <p className="shards-film__b">{l.b}</p>
                </div>
              ))}
              <button type="button" className="shards-film__skip" onClick={() => setPhase('brief')}>
                Skip <kbd>Space</kbd>
              </button>
            </div>
          )}

          {phase === 'brief' && (
            <div className="shards__brief" role="group" aria-label="Briefing">
              <p className="shards__kind">
                Field {String(level + 1).padStart(2, '0')} / {SHARD_LEVELS.length} · {lv.name}
              </p>
              <h2 className="shards__title">{twin ? 'Find both shapes' : 'Find the shape'}</h2>
              <div className="shards__targets">
                {lv.shapes.map((s) => (
                  <figure key={s.id}>
                    <ShardGlyph shape={s} size={84} />
                    <figcaption>{s.name}</figcaption>
                  </figure>
                ))}
              </div>
              <p className="shards__hint">{lv.hint}</p>
              {lv.teach && (
                <p className="shards__teach">
                  <b>New</b> {lv.teach}
                </p>
              )}
              <ul className="shards__tags">
                <li>{lv.time} s</li>
                <li>
                  {lv.scans} scan{lv.scans === 1 ? '' : 's'}
                </li>
                {rangeMatters && <li>Distance matters</li>}
                {lv.drift > 0 && <li>Drifting field</li>}
                {twin && <li>Two shapes</li>}
              </ul>
              <div className="shards__row">
                <button type="button" className="shards__btn" autoFocus onClick={start}>
                  Start
                </button>
                <button type="button" className="shards__btn shards__btn--ghost" onClick={() => setLevel(-1)}>
                  All levels
                </button>
              </div>
            </div>
          )}

          {phase !== 'brief' && phase !== 'intro' && (
            <>
              <header className="shards__top">
                <div>
                  <p className="shards__kind">
                    Field {String(level + 1).padStart(2, '0')} / {SHARD_LEVELS.length} · {lv.name}
                  </p>
                  <h2 className="shards__title">
                    {phase === 'done' ? (twin ? lv.shapes.map((s) => s.name).join(' + ') : lv.shapes[0].name) : twin ? 'Find both' : `Find: ${lv.shapes[0].name}`}
                  </h2>
                  <ul className="shards__find">
                    {lv.shapes.map((s, k) => (
                      <li key={s.id} className={found.includes(k) ? 'is-found' : ''}>
                        <ShardGlyph shape={s} size={30} />
                        <span>{s.name}</span>
                      </li>
                    ))}
                  </ul>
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
                <span>{phase === 'done' ? time.toFixed(1) : left}</span>
              </div>
              {phase === 'play' && (
                <div className="shards__tools">
                  {rangeMatters && (
                    <div className="shards__zoom" role="group" aria-label="Distance">
                      <button type="button" aria-label="Move back" onPointerDown={() => (ctl.current.zoom += 0.12)}>
                        −
                      </button>
                      <button type="button" aria-label="Move closer" onPointerDown={() => (ctl.current.zoom -= 0.12)}>
                        +
                      </button>
                    </div>
                  )}
                  <button type="button" className="shards__scan" disabled={scanLeft <= 0} onClick={doScan}>
                    <svg viewBox="0 0 24 24" aria-hidden>
                      <circle cx="12" cy="12" r="3" />
                      <path d="M12 3a9 9 0 0 1 9 9M12 6.5a5.5 5.5 0 0 1 5.5 5.5" />
                    </svg>
                    Scan <kbd>H</kbd> <span>{scanLeft} left</span>
                  </button>
                </div>
              )}
              {pointer && phase === 'play' && (
                <div className="shards__pointer" aria-live="polite">
                  <svg viewBox="-50 -50 100 100" style={{ rotate: `${Math.atan2(pointer.y, pointer.x)}rad` }} aria-hidden>
                    <path d="M18 0H44M34 -9L44 0L34 9" />
                  </svg>
                  <p>
                    Drag this way
                    {rangeMatters && <> · {pointer.range < 0 ? 'move closer' : pointer.range > 0 ? 'move back' : 'distance is right'}</>}
                  </p>
                </div>
              )}
              {toast && (
                <p className="shards__toast" role="status">
                  {toast}
                </p>
              )}
              {phase === 'play' && (
                <p className="shards__help">
                  Drag to turn{rangeMatters ? ' · scroll or pinch for distance' : ''} · Shift for fine moves
                </p>
              )}
              {phase === 'done' && result && (
                <div className="shards__card" role="status">
                  <div className="shards__cardglyphs">
                    {lv.shapes.map((s) => (
                      <ShardGlyph key={s.id} shape={s} size={twin ? 52 : 68} />
                    ))}
                  </div>
                  <Stars n={result.stars} />
                  <p className="shards__kind">Aligned in {result.t.toFixed(1)} s</p>
                  <h3>{twin ? lv.shapes.map((s) => s.name).join(' + ') : lv.shapes[0].name}</h3>
                  <p className="shards__sub">
                    {scans ? `${scans} scan${scans > 1 ? 's' : ''} used` : 'No scans'} · par {Math.round(lv.time / 2)} s
                    {result.prev && result.prev.t < result.t ? ` · best ${result.prev.t.toFixed(1)} s` : result.prev ? ' · new best' : ''}
                  </p>
                  {solved === 5 && level === 4 && <p className="shards__sub">Unlocked: Shard Teal paint (garage, G)</p>}
                  {solved === SHARD_LEVELS.length && level === SHARD_LEVELS.length - 1 && <p className="shards__sub">All ten aligned. Unlocked: Starlight paint (garage, G)</p>}
                  <div className="shards__row">
                    {level + 1 < SHARD_LEVELS.length ? (
                      <button type="button" className="shards__btn" autoFocus onClick={() => brief(level + 1)}>
                        Next field
                      </button>
                    ) : (
                      <button type="button" className="shards__btn" autoFocus onClick={() => useShards.getState().setOpen(false)}>
                        Finish
                      </button>
                    )}
                    {result.stars < 3 && (
                      <button type="button" className="shards__btn shards__btn--ghost" onClick={() => brief(level)}>
                        Replay
                      </button>
                    )}
                    <button type="button" className="shards__btn shards__btn--ghost" onClick={() => setLevel(-1)}>
                      All levels
                    </button>
                  </div>
                </div>
              )}
              {phase === 'timeout' && (
                <div className="shards__card" role="status">
                  <p className="shards__kind">Out of time</p>
                  <h3>The field drifted apart</h3>
                  <p className="shards__sub">A new field, the same {twin ? 'shapes' : 'shape'}.</p>
                  <div className="shards__row">
                    <button type="button" className="shards__btn" autoFocus onClick={() => brief(level)}>
                      Try again
                    </button>
                    <button type="button" className="shards__btn shards__btn--ghost" onClick={() => setLevel(-1)}>
                      All levels
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <div className="shards__list">
          <header className="shards__head">
            <div>
              <p className="shards__kind">
                Puzzle · {solved} / {SHARD_LEVELS.length} aligned · {shardStars(best)} / {SHARD_LEVELS.length * 3} stars
              </p>
              <h2 className="shards__title">Moon Shards</h2>
              <p className="shards__hint">
                Asteroid fields drift off the moon. In each, fragments line up into a shape from exactly one point in space: the right angle and
                the right distance. Find it before the field drifts apart.
              </p>
            </div>
            <button type="button" className="shards__btn shards__btn--ghost" onClick={() => useShards.getState().setOpen(false)}>
              Back to the moon <kbd>Esc</kbd>
            </button>
          </header>
          <ol className="shards__grid">
            {SHARD_LEVELS.map((l, i) => {
              const b = best[l.id]
              const can = shardOpen(i, best)
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    className={`shards__tile${b ? ' is-done' : ''}`}
                    disabled={!can}
                    onClick={() => brief(i)}
                    autoFocus={i === next}
                    aria-label={`Field ${i + 1}, ${l.name}${b ? `: ${l.shapes.map((s) => s.name).join(' and ')}, ${b.s} stars, best ${b.t.toFixed(1)} seconds` : can ? '' : ', locked'}`}
                  >
                    <span className="shards__num">{String(i + 1).padStart(2, '0')}</span>
                    {b ? (
                      <span className="shards__tileglyphs">
                        {l.shapes.map((s) => (
                          <ShardGlyph key={s.id} shape={s} size={l.shapes.length > 1 ? 38 : 52} />
                        ))}
                      </span>
                    ) : (
                      <span className="shards__q">{can ? '?' : '·'}</span>
                    )}
                    <span className="shards__name">{can ? l.name : 'Locked'}</span>
                    {b ? <Stars n={b.s} label={false} /> : <span className="shards__marks">{l.shapes.length > 1 ? 'Two shapes' : l.drift ? 'Drifting' : l.rangeTol < 1 ? 'Range' : ''}</span>}
                    {b && <span className="shards__best">{b.t.toFixed(1)} s</span>}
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
