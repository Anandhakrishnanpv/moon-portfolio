import { useEffect, useRef, useState } from 'react'
import { useReveal } from '../stores/reveal'
import { useWorld } from '../stores/world'
import { useMusic } from '../systems/audio/music'
import { useDevice } from '../systems/input/device'
import { useTour, type Mode } from '../systems/tour/tour'
import { OWNER } from '../content/work'
import '../styles/start.css'

/**
 * The start of the game, as an open-world game's loading sequence:
 *   1. card — a short opening card on black (MOON_POTO · an interactive portfolio);
 *   2. loading — the world loads from the first moment (not after an intro), behind a montage of panels cut
 *      from the key art (public/start/start-bg-clean.webp): three framed panels at angles, each slowly
 *      panning across a crop — the rover, Earth, the sunrise over the limb, the plain — and cutting to the
 *      next every few seconds, with a poster grade, halftone and grain; the title block bottom left; bottom
 *      right a spinner, what's loading and how far, and gameplay tips in turn;
 *   3. ready — once the world is in, the two ways in: Explore the Moon (Enter, or A on a controller) and
 *      View the Work (the portfolio as a page over the world: components/Tour.tsx);
 *   4. launch — a whoosh and a cut to black, and the game's own opening (or the page) takes over.
 * Name first: the owner's name in large display type over the montage from the first second, a counter
 * of how far the world has loaded at the foot.
 * The montage and spinner are pure CSS animation: they keep moving while loading keeps the main thread
 * busy. Enter, a key or a tap during the card skips it.
 */
const TIPS = [
  'Tab opens the map. Click anywhere on it to set your own waypoint.',
  'Q hands the wheel to autodrive: it follows the route to the next station.',
  'Five stunt ramps wait on the open plains. Hit them fast.',
  'Twelve mission patches are hidden in hollows. They glow only up close.',
  'F to climb out and walk. The low gravity makes every step a bound.',
  'P for photo mode: the world holds still and the HUD steps aside.',
  'N tunes the rover’s radio. Three stations, all made up as they play.',
  'Every station is a section of the portfolio. Drive up and open it.',
]
const CARD_MS = 1700
const TIP_MS = 6000
const LAUNCH_MS = 900

type Phase = 'card' | 'loading' | 'ready' | 'launch'

/** Each panel's three crops of the key art: where its centre is (% of the picture) and how far zoomed in. */
// (Each panel is first filled with the picture, then zoomed by z about the crop's point: a crop zoomed past
// ~2.3 of a 1672-px picture goes soft.)
const PANELS: { x: number; y: number; z: number }[][] = [
  [
    { x: 55, y: 60, z: 1 }, // the whole scene
    { x: 85, y: 70, z: 1.7 }, // the rover
    { x: 6, y: 36, z: 1.6 }, // sunrise over the limb
  ],
  [
    { x: 86, y: 16, z: 2.2 }, // Earth
    { x: 3, y: 30, z: 2.1 }, // the sunrise flaring over the limb
    { x: 80, y: 62, z: 2.1 }, // the rover's dish and mast
  ],
  [
    { x: 88, y: 76, z: 2.2 }, // the rover's wheels
    { x: 14, y: 72, z: 1.7 }, // the limb's foot and the plain
    { x: 40, y: 88, z: 1.6 }, // the rocks of the plain
  ],
]

export function StartScreen() {
  const started = useReveal((s) => s.started)
  const start = useReveal((s) => s.start)
  const [gone, setGone] = useState(started)
  const [phase, setPhase] = useState<Phase>('card')
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length))
  const device = useDevice((s) => s.device)
  const launched = useRef(false)

  const progress = useWorld((s) => s.assetProgress)
  const active = useWorld((s) => s.assetsActive)
  const terrain = useWorld((s) => s.terrainProgress)
  const loaded = !active && terrain > 0.98
  const pct = Math.min(100, Math.round((progress / 100) * 40 + terrain * 60))
  const status = progress < 100 ? 'Rover and lander' : terrain < 0.98 ? 'Lunar surface' : 'Ready'

  // Load the world as soon as the card hands over to the montage (loading busies the main thread: begun
  // under the card, it held the card's own timer up for seconds; the montage animates on the compositor).
  useEffect(() => {
    if (gone || phase === 'card') return
    const id = setTimeout(() => useReveal.getState().loadWorld(), 120)
    return () => clearTimeout(id)
  }, [gone, phase])

  // The card, then the montage.
  useEffect(() => {
    if (gone || phase !== 'card') return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = setTimeout(() => setPhase('loading'), reduce ? 0 : CARD_MS)
    return () => clearTimeout(id)
  }, [gone, phase])
  useEffect(() => {
    if (phase === 'loading' && loaded) setPhase('ready')
  }, [phase, loaded])

  // Tips in turn.
  useEffect(() => {
    if (gone) return
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), TIP_MS)
    return () => clearInterval(id)
  }, [gone])

  const launch = (mode: Mode = 'explore') => {
    if (launched.current) return
    launched.current = true
    useTour.getState().setMode(mode)
    if (mode === 'work') useTour.getState().goTo(0)
    setPhase('launch')
    start()
    if (!useMusic.getState().muted) whoosh()
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(() => setGone(true), reduce ? 200 : LAUNCH_MS)
  }
  const advance = () => {
    if (phase === 'card') setPhase('loading')
    else if (phase === 'ready') launch()
  }

  useEffect(() => {
    if (gone) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.preventDefault()
      else if (phase !== 'card') return
      advance()
    }
    // A controller's A (or Start) does the same.
    let raf = 0
    const was: boolean[] = []
    const poll = () => {
      raf = requestAnimationFrame(poll)
      const g = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected)
      if (!g) return
      for (const i of [0, 9]) {
        const down = (g.buttons[i]?.value ?? 0) > 0.5
        if (down && !was[i]) advance()
        was[i] = down
      }
    }
    addEventListener('keydown', onKey)
    raf = requestAnimationFrame(poll)
    return () => {
      removeEventListener('keydown', onKey)
      cancelAnimationFrame(raf)
    }
  })

  if (gone) return null
  // (a phone or tablet reads as touch before its first tap: no "Press Enter" on a screen without keys)
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  const prompt = device === 'gamepad' ? 'A' : device === 'touch' || (coarse && device === 'keyboard') ? null : 'Enter'
  return (
    <div className={`start is-${phase}`} role="dialog" aria-label={`${OWNER.name} — portfolio`} onPointerDown={phase === 'card' ? advance : undefined}>
      {/* The montage. */}
      <div className="start__montage" aria-hidden>
        {PANELS.map((layers, p) => (
          <div key={p} className={`start__panel start__panel--${p}`}>
            {layers.map((c, k) => (
              <i
                key={k}
                className="start__shot"
                style={
                  {
                    '--k': k,
                    '--z': c.z,
                    backgroundPosition: `${c.x}% ${c.y}%`,
                    transformOrigin: `${c.x}% ${c.y}%`,
                  } as React.CSSProperties
                }
              />
            ))}
            <i className="start__halftone" />
          </div>
        ))}
        <i className="start__grain" />
      </div>

      {/* The title block: the name first. */}
      <div className="start__lockup">
        <p className="start__eyebrow">
          <span>Portfolio</span>
          <span>{OWNER.role}</span>
          <span>2026</span>
        </p>
        <h1 className="start__title">
          <span className="line">
            <span>{OWNER.first}</span>
          </span>
          <span className="line">
            <span>
              <em>{OWNER.last}</em>
            </span>
          </span>
        </h1>
        <p className="start__subtitle">
          <b>An interactive portfolio on a small moon.</b> Drive a lunar rover between seven stations, or read it as a page while the camera flies the tour.
        </p>
      </div>

      {/* The foot: loading, then the two ways in. */}
      <div className="start__corner" aria-live="polite">
        <i className="start__bar" aria-hidden>
          <i style={{ transform: `scaleX(${pct / 100})` }} />
        </i>
        <p className="start__tip" key={tip}>
          <b>Tip</b> {TIPS[tip]}
        </p>
        {phase === 'ready' || phase === 'launch' ? (
          <div className="start__ways">
            <button type="button" className="start__way" onClick={() => launch('work')} data-cursor="Read">
              <b>
                View the work <span aria-hidden>↓</span>
              </b>
              <small>Scroll the portfolio · 2 min</small>
            </button>
            <button type="button" className="start__way is-primary" onClick={() => launch('explore')} autoFocus data-cursor="Drive">
              <b>
                Explore the moon {prompt && <kbd>{prompt}</kbd>}
              </b>
              <small>Drive the rover · {coarse ? 'touch controls' : 'keyboard or controller'}</small>
            </button>
          </div>
        ) : (
          <div className="start__loading">
            <span className="start__count" aria-label={`${pct}% loaded`}>
              {String(pct).padStart(3, '0')}
              <small>%</small>
            </span>
            <span className="start__status">{status}</span>
          </div>
        )}
      </div>

      {/* The opening card. */}
      <div className="start__card" aria-hidden={phase !== 'card'}>
        <i className="start__mark">{OWNER.monogram}</i>
        <p className="start__card-title">{OWNER.name}</p>
        <p className="start__card-sub">An interactive portfolio</p>
      </div>
      <i className="start__fade" />
    </div>
  )
}

/** A short launch whoosh (noise swept up through a band-pass, plus a low thump), made on the fly. */
function whoosh() {
  try {
    const ac = new AudioContext()
    const t = ac.currentTime
    const len = ac.sampleRate * 1.1
    const buf = ac.createBuffer(1, len, ac.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const noise = ac.createBufferSource()
    noise.buffer = buf
    const bp = ac.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.1
    bp.frequency.setValueAtTime(260, t)
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.7)
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.55)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05)
    noise.connect(bp).connect(g).connect(ac.destination)
    noise.start(t)
    const osc = ac.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(85, t + 0.6)
    osc.frequency.exponentialRampToValueAtTime(36, t + 1.3)
    const og = ac.createGain()
    og.gain.setValueAtTime(0.0001, t + 0.6)
    og.gain.exponentialRampToValueAtTime(0.45, t + 0.66)
    og.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
    osc.connect(og).connect(ac.destination)
    osc.start(t + 0.6)
    osc.stop(t + 1.5)
    setTimeout(() => void ac.close(), 2000)
  } catch {
    // (no audio)
  }
}
