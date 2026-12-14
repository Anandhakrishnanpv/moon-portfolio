import { useEffect, useRef, useState } from 'react'
import { useReveal } from '../stores/reveal'
import { useWorld } from '../stores/world'
import { useMusic } from '../systems/audio/music'
import { useDevice } from '../systems/input/device'
import { useTour, type Mode } from '../systems/tour/tour'
import { goLandscape, useTouchDevice } from '../systems/input/touchDevice'
import { OWNER } from '../content/work'
import { asset } from '../utils/asset'
import { DotNum } from './DotNum'
import { SignalField } from './SignalField'
import { orbit } from '../stores/orbit'
import { flag } from '../stores/profileFlags'
import { STATIONS } from '../content/stations'
import '../styles/start.css'
import '../styles/transmission.css'
import { Wordmark } from './Wordmark'
import { Emblem } from './Emblem'
import { audioCtx, audioOut } from '../systems/audio/engine'
import { useWorkSite } from '../stores/workSite'

/**
 * The start, as a film's title sequence:
 *   1. card — a short opening card on black: the monogram and the name;
 *   2. loading — the world loads from the first moment, behind one cinematic frame: the key art
 *      (public/start/start-bg-clean.webp) full bleed, pushing in slowly, graded by the scene's two lights,
 *      drifting a little against the pointer, in a hairline viewfinder; the name rises letter by letter;
 *      at the foot a tip and the loading counter;
 *   3. ready — the two ways in: Explore the Moon (Enter, or A on a controller) and View the Work (the
 *      portfolio as a page over the world: components/Tour.tsx);
 *   4. launch — a whoosh and a cut to black, and the game's own opening (or the page) takes over.
 * Everything that moves is CSS animation: it keeps moving while loading keeps the main thread busy.
 * Enter, a key or a tap during the card skips it.
 */
const TIPS = [
  'Tab opens the map. Click anywhere on it to set your own waypoint.',
  'Q hands the wheel to autodrive: it follows the route to the next station.',
  'Five stunt ramps wait on the open plains. Hit them fast.',
  'Twelve mission patches are hidden in hollows. They glow only up close.',
  'F to climb out and walk, seen through your own visor (C: from behind).',
  'P for photo mode: the world holds still and the HUD steps aside.',
  'N tunes the rover’s radio. Three stations, all made up as they play.',
  'Every station is a section of the portfolio. Drive up and open it.',
]
const TOUCH_TIPS = [
  'Left thumb drives. Drag anywhere else to look around, pinch to zoom.',
  'Auto hands the wheel over: it follows the route to the next station.',
  'Tap the radar for the map, and anywhere on the map for a waypoint.',
  'Hold Turbo on the open plains: five stunt ramps wait there.',
  'The menu, top right, has photo mode, the garage and the radio.',
]
/** The launch page's outputs: the signal (SignalField), the feed (the key art). */
const CARD_MS = 1700
const TIP_MS = 6000
const LAUNCH_MS = 900

type Phase = 'card' | 'loading' | 'ready' | 'launch'

export function StartScreen() {
  const started = useReveal((s) => s.started)
  const start = useReveal((s) => s.start)
  const [gone, setGone] = useState(started)
  const [phase, setPhase] = useState<Phase>('card')
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length))
  const device = useDevice((s) => s.device)
  const coarse = useTouchDevice((s) => s.touch)
  const launched = useRef(false)
  // a way in chosen while the moon is still loading: taken as soon as it's ready (the buttons show at once)
  const [pending, setPending] = useState<Mode | null>(null)
  // which output is on screen: the signal, or the camera's feed (the key art)
  // the page's two views: the signal first (one button dives to the moon), then the moon from orbit
  const [view, setView] = useState<'signal' | 'moon'>(useReveal.getState().started ? 'moon' : 'signal')

  const progress = useWorld((s) => s.assetProgress)
  const active = useWorld((s) => s.assetsActive)
  const terrain = useWorld((s) => s.terrainProgress)
  // (latched: once the world is ready it stays so — ground streaming in as the camera dives lowers the live progress
  // again, which held the dive back and flicked the loading line on and off while scrolling)
  const ready = !active && terrain > 0.98
  const [loadedOnce, setLoadedOnce] = useState(ready)
  if (ready && !loadedOnce) setLoadedOnce(true)
  const loaded = ready || loadedOnce
  const pct = Math.min(100, Math.round((progress / 100) * 40 + terrain * 60))
  const status = progress < 100 ? 'Rover and lander' : terrain < 0.98 ? 'Lunar surface' : 'Ready'
  // the moon itself, from orbit (the game's own scene: camera/CameraShot.tsx), once it's there to be seen; until
  // then the signal stands in for it
  // (latched: once it's up, the moon stays, even while closer ground streams in as the camera comes down)
  const [moonUp, setMoonUp] = useState(false)
  useEffect(() => {
    if (!loaded || moonUp) return
    // (and once the globe is made and the camera holds it: camera/OrbitMoon.tsx)
    let raf = 0
    const f = () => (orbit.ready ? setMoonUp(true) : (raf = requestAnimationFrame(f)))
    f()
    return () => cancelAnimationFrame(raf)
  }, [loaded, moonUp])
  const moon = view === 'moon' && moonUp && !flag('noorbit')
  const sig = !moon
  // the loader: full screen until everything is in — the world and the moon from orbit — counting to 100 (no stutter
  // under a page while it loads)
  const booting = !loaded || (!moonUp && !flag('noorbit'))
  const [shownPct, setShownPct] = useState(0)
  const target = booting ? Math.min(99, pct) : 100
  if (target > shownPct) setShownPct(target)
  const moonRef = useRef(moon)
  moonRef.current = moon
  const loadedRef = useRef(loaded)
  loadedRef.current = loaded
  // scrolling down carries the camera toward the surface; all the way, and it lands (no cut: one shot)
  useEffect(() => {
    if (!moon || gone) return
    let lastY = -1
    const push = (d: number) => {
      if (launched.current) return
      if (orbit.auto && d < 0) orbit.auto = false
      orbit.rise = false
      // (until the surface has loaded, the dive holds well above it: landing early queued a launch that fired
      // later from wherever the camera was — from orbit, after a scroll back up, a sudden jump to the ground)
      orbit.dive = Math.min(loadedRef.current ? 1 : 0.6, Math.max(0, orbit.dive + d))
    }
    // (the camera follows the scroll smoothly: once it has come all the way down, the game takes over)
    let raf = 0
    const watch = () => {
      raf = requestAnimationFrame(watch)
      if (orbit.landed) launchRef.current('explore', true)
    }
    raf = requestAnimationFrame(watch)
    const lean = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      orbit.px = (e.clientX / innerWidth) * 2 - 1
      orbit.py = (e.clientY / innerHeight) * 2 - 1
    }
    addEventListener('pointermove', lean)
    const wheel = (e: WheelEvent) => push((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0007)
    const tdown = (e: PointerEvent) => void (lastY = e.clientY)
    const tmove = (e: PointerEvent) => {
      if (lastY < 0 || e.pointerType === 'mouse') return
      push((lastY - e.clientY) * 0.003)
      lastY = e.clientY
    }
    const tup = () => void (lastY = -1)
    addEventListener('wheel', wheel, { passive: true })
    addEventListener('pointerdown', tdown)
    addEventListener('pointermove', tmove)
    addEventListener('pointerup', tup)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('pointermove', lean)
      removeEventListener('wheel', wheel)
      removeEventListener('pointerdown', tdown)
      removeEventListener('pointermove', tmove)
      removeEventListener('pointerup', tup)
    }
  }, [moon, gone])

  // Load the world as soon as the card hands over to the frame (loading busies the main thread: begun
  // under the card, it held the card's own timer up for seconds; the frame animates on the compositor).
  useEffect(() => {
    if (gone || phase === 'card') return
    const id = setTimeout(() => useReveal.getState().loadWorld(), 120)
    return () => clearTimeout(id)
  }, [gone, phase])

  // The card, then the frame.
  useEffect(() => {
    if (gone || phase !== 'card') return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = setTimeout(() => setPhase('loading'), reduce ? 0 : CARD_MS)
    return () => clearTimeout(id)
  }, [gone, phase])
  useEffect(() => {
    if (phase === 'loading' && loaded) setPhase('ready')
  }, [phase, loaded])

  // Back from the game (scrolled out past the chase camera's farthest): the page again, ready to land once more.
  useEffect(() => {
    if (started || !gone) return
    setView('moon')
    // (the game had the mouse captured: let it go, so the cursor is back for the page)
    if (document.pointerLockElement) document.exitPointerLock()
    launched.current = false
    orbit.auto = false
    orbit.landed = false
    setPhase('ready')
    setGone(false)
  }, [started, gone])

  // A way in chosen early: taken once the world is ready.
  useEffect(() => {
    if (!pending || !loaded || gone) return
    setPending(null)
    // Explore with the moon up: the dive flies the camera down (one shot, as scrolling does); otherwise straight in
    if (pending === 'explore' && moonRef.current) {
      orbit.rise = false
      orbit.auto = true
      return
    }
    launchRef.current(pending, true)
  }, [pending, loaded, gone])

  // Tips in turn.
  useEffect(() => {
    if (gone) return
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), TIP_MS)
    return () => clearInterval(id)
  }, [gone])

  const launch = (mode: Mode = 'explore', now = false) => {
    if (launched.current) return
    if (mode === 'work' && !flag('tour3d')) return void useWorkSite.getState().show()
    if (!loaded) {
      setPending(mode)
      return
    }
    // from orbit, Explore flies the camera down first (the same path as scrolling); it lands, then the game starts
    if (mode === 'explore' && !now && moonRef.current) {
      orbit.auto = true
      return
    }
    launched.current = true
    if (mode === 'explore') void goLandscape()
    useTour.getState().setMode(mode)
    if (mode === 'work') useTour.getState().goTo(0)
    setPhase('launch')
    start()
    if (!useMusic.getState().muted) whoosh()
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(() => setGone(true), reduce ? 200 : LAUNCH_MS)
  }
  // (made at the visitor's first touch or key — a browser lets sound start only then anyway — not while the page
  // loads: creating an audio context can take a while, and held the loading page up)
  useEffect(() => {
    const go = () => prepareWhoosh()
    addEventListener('pointerdown', go, { once: true })
    addEventListener('keydown', go, { once: true })
    return () => {
      removeEventListener('pointerdown', go)
      removeEventListener('keydown', go)
    }
  }, [])
  const launchRef = useRef(launch)
  launchRef.current = launch
  const want3d = useWorkSite((s) => s.want3d)
  useEffect(() => {
    if (!want3d) return
    useWorkSite.getState().took3d()
    launchRef.current('explore')
  }, [want3d])
  const workOpen = useWorkSite((s) => s.open)
  const dive = () => {
    if (flag('noorbit')) return launch('explore')
    setView('moon')
  }
  const advance = () => {
    if (phase === 'card') setPhase('loading')
    else if (booting) return
    else if (view === 'signal') dive()
    else if (phase === 'ready' || phase === 'loading') launch()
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
  const prompt = device === 'gamepad' ? 'A' : device === 'touch' || (coarse && device === 'keyboard') ? null : 'Enter'
  return (
    <div
      className={`start is-${phase}${moon ? ' is-moon' : ''}${booting && phase !== 'card' ? ' is-booting' : ''} is-view-${view}`}
      role="dialog"
      aria-label={`${OWNER.name} — portfolio`}
      onPointerDown={phase === 'card' ? advance : undefined}
      onPointerMove={(e) => {
        // (a few pixels of parallax: the frame drifts against the pointer)
        const el = e.currentTarget
        el.style.setProperty('--px', `${((e.clientX / innerWidth - 0.5) * -18).toFixed(1)}px`)
        el.style.setProperty('--py', `${((e.clientY / innerHeight - 0.5) * -12).toFixed(1)}px`)
      }}
    >
      {/* The frame: the key art, graded, pushing in, shifting a little with the pointer — seen as a live feed. */}
      {/* the signal: the moon's relief as a live, liquid signal (components/SignalField.tsx); OUT 01 */}
      <SignalField on={sig && phase !== 'card' && !booting && !workOpen} />
      {moon && <OrbitLabels />}
      <i className="start__grade" aria-hidden />
      <i className="start__monitor" aria-hidden />
      <div className="start__frame" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      {/* The feed's bar: who, the mission clock, where */}
      <header className="start__feed" aria-hidden>
        <p className="start__cap">
          <Emblem /> {OWNER.name}
        </p>
        <p className="start__met">
          <span>Mission elapsed</span>
          <MetClock />
        </p>
      </header>
      <p className="start__play" aria-hidden>
        {moon ? (coarse ? 'Swipe up to land' : 'Scroll to land') : coarse ? 'Drag to bend. Tap to melt.' : 'Move to bend. Click to melt.'}
      </p>
      {/* Telemetry: what's coming down the line, live */}
      <Telemetry pct={pct} terrain={terrain} assets={progress} />
      {/* a note by hand, at the rover in the picture */}

      {/* The title block: the name first. */}
      <div className="start__lockup">
        <p className="start__eyebrow">
          <span>Portfolio</span>
          <span>{OWNER.role}</span>
          <span>2026</span>
        </p>
        <h2 className="start__title" aria-label={OWNER.name}>
          {/* (the whole name on one line) */}
          <span className="line" aria-hidden>
            <Letters text={OWNER.first} />{' '}
            <span className="sunword">
              <Letters text={OWNER.last} from={OWNER.first.length} />
            </span>
          </span>
        </h2>
        <p className="start__subtitle">
          <b>Application Engineer at HWYL, building in Python, Java and the web.</b> I built this moon from NASA's elevation data of the Apollo 11 site: drive a
          rover between seven stations, or read it as a page.
        </p>
        <p className="start__hire">
          <a href={asset('resume.pdf')} target="_blank" rel="noreferrer">
            Résumé (PDF) ↗
          </a>
          <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a>
        </p>
      </div>

      {/* The foot: loading, then the two ways in. */}
      <div className="start__corner" aria-live="polite">
        {phase !== 'card' && !booting && view === 'signal' ? (
          <div className="start__ways">
            <button type="button" className="start__way is-primary is-dive" onClick={dive} autoFocus data-cursor="Dive">
              <DotNum value="GO" size={2.6} boot={false} className="start__ch" />
              <b>
                <Wordmark text="Dive to the moon" className="is-display" /> {prompt && <kbd>{prompt}</kbd>}
              </b>
              <small>A portfolio on a small moon · from orbit to the surface</small>
            </button>
          </div>
        ) : phase !== 'card' && !booting ? (
          <div className="start__ways">
            <button type="button" className="start__way" onClick={() => launch('work')} data-cursor="Read">
              <DotNum value="CH02" size={2.6} boot={false} className="start__ch" />
              <b>
                <Wordmark text="View the work" className="is-display" /> <span aria-hidden>↓</span>
              </b>
              <small>Scroll the portfolio · 2 min</small>
            </button>
            <button type="button" className="start__way is-primary" onClick={() => launch('explore')} autoFocus data-cursor="Drive">
              <DotNum value="CH01" size={2.6} boot={false} className="start__ch" />
              <b>
                <Wordmark text="Explore the moon" all className="is-display" /> {prompt && <kbd>{prompt}</kbd>}
              </b>
              <small>Drive the rover · {coarse ? 'touch controls' : 'keyboard or controller'}</small>
            </button>
          </div>
        ) : (
          <div className="start__loading">
            <span className="start__count" aria-label={`${pct}% loaded`}>
              <DotNum value={`${String(pct).padStart(3, '0')}%`} size={9} boot={false} />
            </span>
            <span className="start__status">
              <i /> {status}
            </span>
          </div>
        )}
        {/* the loader: a row of ticks, lit as it comes */}
        <i className="start__ticks" aria-hidden style={{ '--p': pct / 100 } as React.CSSProperties} />
      </div>
      <p className="start__ticker" aria-hidden>
        <span key={coarse ? 't' : 'k'}>
          {[0, 1].map((r) => (
            <b key={r}>{(coarse ? TOUCH_TIPS : TIPS).join('   ✦   ')} ✦ </b>
          ))}
        </span>
      </p>
      <span className="sr-only" role="status">
        {coarse ? TOUCH_TIPS[tip % TOUCH_TIPS.length] : TIPS[tip]}
      </span>

      {/* The loader: everything in before the page shows (no stutter under it) */}
      {phase !== 'card' && booting && (
        <div className="start__boot" role="status" aria-label={`Loading, ${shownPct}%`}>
          <DotNum value={`${String(shownPct).padStart(3, '0')}%`} size={11} boot={false} className="start__boot-pct" />
          <i className="start__boot-bar" style={{ '--p': shownPct / 100 } as React.CSSProperties} />
          <p className="start__boot-status">{loaded ? 'The moon from orbit' : status}</p>
        </div>
      )}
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

/** Text as letters, each a span with its index (--i) for a staggered reveal (styles/start.css). */
function Letters({ text, from = 0 }: { text: string; from?: number }) {
  return (
    <>
      {[...text].map((c, k) => (
        <span key={k} className="ch" style={{ '--i': from + k } as React.CSSProperties}>
          {c === ' ' ? ' ' : c}
        </span>
      ))}
    </>
  )
}

/** A short launch whoosh (noise swept up through a band-pass, plus a low thump), made on the fly. */
// (its audio context and noise made ahead, while the page waits: made at the moment of landing, they held that
// frame up for a third of a second)
let ready: { ac: AudioContext; buf: AudioBuffer } | null = null
function prepareWhoosh() {
  if (ready) return
  try {
    const ac = audioCtx()
    if (!ac) return
    const len = ac.sampleRate * 1.1
    const buf = ac.createBuffer(1, len, ac.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    ready = { ac, buf }
  } catch {
    // (no audio)
  }
}
function whoosh() {
  try {
    prepareWhoosh()
    if (!ready) return
    const { ac, buf } = ready
    void ac.resume()
    const t = ac.currentTime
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
    noise.connect(bp).connect(g).connect(audioOut())
    noise.start(t)
    const osc = ac.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(85, t + 0.6)
    osc.frequency.exponentialRampToValueAtTime(36, t + 1.3)
    const og = ac.createGain()
    og.gain.setValueAtTime(0.0001, t + 0.6)
    og.gain.exponentialRampToValueAtTime(0.45, t + 0.66)
    og.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
    osc.connect(og).connect(audioOut())
    osc.start(t + 0.6)
    osc.stop(t + 1.5)
    // (the shared engine stays open: closing it, as the whoosh once did with its own, would silence the game)
    setTimeout(() => {
      ready = null
    }, 2000)
  } catch {
    // (no audio)
  }
}

/** Mission elapsed time since the page opened: T+ hh:mm:ss. */
function MetClock() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const t0 = performance.now()
    const p = (n: number) => String(n).padStart(2, '0')
    const tick = () => {
      const s = Math.floor((performance.now() - t0) / 1000)
      if (ref.current) ref.current.textContent = `T+ ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return <b ref={ref} />
}

/** The feed's readouts, live: the signal (what's loaded), frames a second, the ground and the hardware coming in. */
function Telemetry({ pct, terrain, assets }: { pct: number; terrain: number; assets: number }) {
  const fps = useRef<HTMLElement>(null)
  useEffect(() => {
    let raf = 0,
      n = 0,
      t = performance.now()
    const f = (now: number) => {
      raf = requestAnimationFrame(f)
      n++
      if (now - t > 500) {
        if (fps.current) fps.current.textContent = String(Math.round((n * 1000) / (now - t)))
        n = 0
        t = now
      }
    }
    raf = requestAnimationFrame(f)
    return () => cancelAnimationFrame(raf)
  }, [])
  const rows: [string, React.ReactNode][] = [
    ['Signal', (0.6 + 0.4 * (pct / 100)).toFixed(3)],
    ['Frames', <b ref={fps}>60</b>],
    ['Surface', `${Math.round(terrain * 100)}%`],
    ['Payload', `${Math.round(assets)}%`],
    ['Gravity', '1.62 m/s²'],
    ['Light delay', '1.28 s'],
  ]
  return (
    <dl className="start__tele" aria-hidden>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The stations on the moon from orbit, labelled where they are (orbit.labels, written by the scene). */
function OrbitLabels() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const f = () => {
      raf = requestAnimationFrame(f)
      const el = box.current
      if (!el) return
      // (how far down the camera is: the words give way to the ground as it comes, start.css)
      ;(el.parentElement as HTMLElement).style.setProperty('--dive', orbit.k.toFixed(3))
      orbit.labels.forEach((l, i) => {
        const n = el.children[i] as HTMLElement | undefined
        if (!n) return
        n.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px)`
        n.style.opacity = l.on && orbit.dive < 0.85 ? '1' : '0'
      })
    }
    f()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="start__labels" ref={box} aria-hidden>
      {STATIONS.map((s, i) => (
        <p key={s.id}>
          <i />
          <b>{s.id === 'start' ? 'Landing site' : s.title}</b>
          <span>Station {String(i).padStart(2, '0')}</span>
        </p>
      ))}
    </div>
  )
}
