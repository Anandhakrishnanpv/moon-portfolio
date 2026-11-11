import { useEffect, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { useReveal } from '../stores/reveal'
import { useWorld } from '../stores/world'
import { useMusic } from '../systems/audio/music'
import '../styles/start.css'

/**
 * The start page, played like a game's title sequence:
 *   1. boot — system lines type in on black;
 *   2. reveal — the camera pushes in on the key art (public/start/start-bg-clean.webp) with a sunrise flare;
 *   3. title — MOON_POTO glitches in letter by letter;
 *   4. button — the HUD rings and the PLAY frame draw themselves, light rails shoot out, PLAY lights up;
 *   5. idle — stars twinkle, shooting stars, dust, rings turn, a light sweep crosses PLAY;
 *   6. launch (PLAY / Enter) — warp: stars streak, the scene dives into the button, a white flash, the game.
 * Enter or a click during the intro skips straight to the button. The world loads behind all of it; if it
 * isn't ready at launch the regular loader shows until it is.
 *
 * Everything that lines up with the art sits in `.start__stage`, a box with the image's 1672×941 aspect that
 * covers the screen, so percentages are positions in the picture and `cqw` scales with it.
 */
const TITLE = 'MOON_POTO'
const BOOT = [
  ['LUNAR LINK', 'ESTABLISHED'],
  ['ROVER IRIS', 'ONLINE'],
  ['TERRAIN STREAM', 'SYNCED'],
  ['NAV SYSTEMS', 'READY'],
] as const
const LAUNCH_MS = 2100

type Phase = 'intro' | 'ready' | 'launch'

export function StartScreen() {
  const started = useReveal((s) => s.started)
  const start = useReveal((s) => s.start)
  const [gone, setGone] = useState(started)
  const [phase, setPhase] = useState<Phase>('intro')
  const [skipped, setSkipped] = useState(false)
  const warp = useRef(false)
  const skippedAt = useRef(0)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const { progress, active } = useProgress()
  const terrain = useWorld((s) => s.terrainProgress)
  const loaded = !active && terrain > 0.98
  const pct = Math.round((progress / 100) * 40 + terrain * 60)

  // The intro hands over to the idle loop when its last animation ends (CSS animations wait for a busy main
  // thread while the world loads, so a timer would cut them short). Reduced motion has no intro; the long
  // fallback covers a tab that never ran the animations.
  useEffect(() => {
    if (gone || phase !== 'intro') return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = setTimeout(() => setPhase('ready'), reduce ? 0 : 15000)
    return () => clearTimeout(id)
  }, [gone, phase])

  useEffect(() => {
    if (phase !== 'ready') return
    buttonRef.current?.focus({ preventScroll: true })
    // Start loading the world now; a frame later so the idle loop's first frame is drawn first.
    const id = setTimeout(() => useReveal.getState().loadWorld(), 120)
    return () => clearTimeout(id)
  }, [phase])

  const skip = () => {
    skippedAt.current = performance.now()
    setSkipped(true)
    setPhase('ready')
  }
  const launch = () => {
    if (phase === 'launch' || performance.now() - skippedAt.current < 400) return // (the click that skipped the intro)
    setPhase('launch')
    warp.current = true
    start()
    if (!useMusic.getState().muted) whoosh()
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(() => setGone(true), reduce ? 400 : LAUNCH_MS)
  }

  useEffect(() => {
    if (gone) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space') return
      e.preventDefault()
      if (phase === 'intro') skip()
      else if (phase === 'ready') launch()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  if (gone) return null
  return (
    <div
      className={`start is-${phase}${skipped ? ' is-skipped' : ''}`}
      role="dialog"
      aria-label="MOON_POTO start"
      onPointerDown={phase === 'intro' ? skip : undefined}
      onAnimationEnd={(e) => {
        if (phase === 'intro' && e.animationName === 'start-text-in') setPhase('ready')
      }}
    >
      <div className="start__stage">
        <div className="start__cam">
          <div className="start__drift">
            <img className="start__art" src="/start/start-bg-clean.webp" alt="" draggable={false} />
            <i className="start__sun" />
            <i className="start__earth" />
            <i className="start__beacon" />
          </div>
        </div>

        <h1 className="start__title" aria-label={TITLE}>
          {[...TITLE].map((ch, i) => (
            <span key={i} style={{ '--i': i } as React.CSSProperties} data-ch={ch}>
              {ch}
            </span>
          ))}
        </h1>
        <p className="start__subtitle">Lunar exploration · Portfolio</p>

        <svg className="start__rings" viewBox="0 0 200 200" aria-hidden>
          <circle className="start__ring start__ring--a" cx="100" cy="100" r="96" pathLength={1} />
          <circle className="start__ring start__ring--b" cx="100" cy="100" r="82" pathLength={1} />
          <circle className="start__ring start__ring--c" cx="100" cy="100" r="68" pathLength={1} />
          <g className="start__ticks">
            {Array.from({ length: 24 }, (_, i) => (
              <line key={i} x1="100" y1="1" x2="100" y2={i % 6 === 0 ? 9 : 5} transform={`rotate(${i * 15} 100 100)`} />
            ))}
          </g>
        </svg>

        <i className="start__rail start__rail--l" />
        <i className="start__rail start__rail--r" />

        <button ref={buttonRef} type="button" className="start__play" onClick={launch} disabled={phase === 'intro'} aria-label="Play">
          <svg viewBox="0 0 507 113" aria-hidden>
            <defs>
              <linearGradient id="start-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#0d2747" stopOpacity="0.92" />
                <stop offset="1" stopColor="#040b18" stopOpacity="0.92" />
              </linearGradient>
            </defs>
            <path className="start__btn-fill" d="M28 1.5H479L505.5 56.5 479 111.5H28L1.5 56.5Z" fill="url(#start-fill)" />
            <path className="start__btn-frame" d="M28 1.5H479L505.5 56.5 479 111.5H28L1.5 56.5Z" pathLength={1} />
            <path className="start__btn-inner" d="M36 10H471L493 56.5 471 103H36L14 56.5Z" pathLength={1} />
            <path className="start__btn-accent" d="M120 1.5H220M287 111.5H387M479 1.5 505.5 56.5M28 111.5 1.5 56.5" />
            <polygon className="start__btn-icon" points="148,32 148,81 190,56.5" />
            <text className="start__btn-text" x="330" y="57" textAnchor="middle" dominantBaseline="central">
              PLAY
            </text>
          </svg>
          <span className="start__sweep" />
        </button>
      </div>

      <StarField warp={warp} />
      <i className="start__vignette" />
      <i className="start__streak" />

      <div className="start__boot" aria-hidden>
        {BOOT.map(([k, v], i) => (
          <p key={k} style={{ '--i': i } as React.CSSProperties}>
            <span>{k}</span>
            <b>{v}</b>
          </p>
        ))}
      </div>

      <p className="start__status">{phase === 'intro' ? 'Press Enter to skip' : loaded ? 'Press Enter or click Play' : `Preparing lunar surface ${pct}%`}</p>
      <i className="start__flash" />
    </div>
  )
}

/** A short launch whoosh (noise swept up through a band-pass, plus a low thump), made on the fly. */
function whoosh() {
  try {
    const ac = new AudioContext()
    const t = ac.currentTime
    const len = ac.sampleRate * 1.6
    const buf = ac.createBuffer(1, len, ac.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const noise = ac.createBufferSource()
    noise.buffer = buf
    const bp = ac.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.2
    bp.frequency.setValueAtTime(220, t)
    bp.frequency.exponentialRampToValueAtTime(3800, t + 1.3)
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.35, t + 1.05)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
    noise.connect(bp).connect(g).connect(ac.destination)
    noise.start(t)
    const osc = ac.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(90, t + 1.1)
    osc.frequency.exponentialRampToValueAtTime(38, t + 1.9)
    const og = ac.createGain()
    og.gain.setValueAtTime(0.0001, t + 1.1)
    og.gain.exponentialRampToValueAtTime(0.5, t + 1.18)
    og.gain.exponentialRampToValueAtTime(0.0001, t + 2)
    osc.connect(og).connect(ac.destination)
    osc.start(t + 1.1)
    osc.stop(t + 2.1)
    setTimeout(() => void ac.close(), 2600)
  } catch {
    // (no audio)
  }
}

/**
 * Stars that twinkle, the odd shooting star and low drifting dust on one 2D canvas; on launch the stars turn
 * into warp streaks rushing out from the PLAY button.
 */
function StarField({ warp }: { warp: React.RefObject<boolean> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    type Star = { x: number; y: number; r: number; p: number; s: number }
    type Dust = { x: number; y: number; r: number; vx: number; vy: number; a: number }
    type Streak = { a: number; d: number; v: number; r: number }
    let stars: Star[] = []
    let dust: Dust[] = []
    let streaks: Streak[] = []
    let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null
    let nextShoot = 5
    let warpT = -1

    // The PLAY button's centre on screen (the warp's vanishing point).
    const centre = () => {
      const b = canvas.parentElement?.querySelector('.start__play')?.getBoundingClientRect()
      return b ? { cx: b.left + b.width / 2, cy: b.top + b.height / 2 } : { cx: w / 2, cy: h / 2 }
    }

    const resize = () => {
      w = innerWidth
      h = innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      stars = Array.from({ length: Math.round((w * h) / 9000) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * 0.62,
        r: Math.random() * 1.1 + 0.25,
        p: Math.random() * Math.PI * 2,
        s: Math.random() * 1.6 + 0.5,
      }))
      dust = Array.from({ length: Math.round(w / 28) }, () => ({
        x: Math.random() * w,
        y: h * (0.7 + Math.random() * 0.3),
        r: Math.random() * 1.4 + 0.4,
        vx: Math.random() * 6 + 2,
        vy: -(Math.random() * 2 + 0.5),
        a: Math.random() * 0.35 + 0.1,
      }))
    }
    resize()
    addEventListener('resize', resize)

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const t = now / 1000
      ctx.clearRect(0, 0, w, h)

      if (warp.current && !still) {
        if (warpT < 0) {
          warpT = 0
          const diag = Math.hypot(w, h)
          streaks = Array.from({ length: 420 }, () => ({
            a: Math.random() * Math.PI * 2,
            d: Math.random() * diag * 0.5 + 8,
            v: Math.random() * 0.8 + 0.6,
            r: Math.random() * 1.2 + 0.5,
          }))
        }
        warpT += dt
        const { cx, cy } = centre()
        const speed = 0.25 + warpT ** 2.4 * 9 // accelerating
        ctx.lineCap = 'round'
        for (const s of streaks) {
          const d0 = s.d
          s.d *= 1 + speed * s.v * dt
          if (s.d > Math.hypot(w, h)) s.d = 6 + Math.random() * 40
          const c = Math.cos(s.a)
          const sn = Math.sin(s.a)
          const tail = Math.min(s.d - 2, d0 - (s.d - d0) * 3)
          ctx.globalAlpha = Math.min(1, warpT * 2.5) * Math.min(1, s.d / 120)
          ctx.strokeStyle = '#cfe9ff'
          ctx.lineWidth = s.r * (1 + warpT)
          ctx.beginPath()
          ctx.moveTo(cx + c * Math.max(0, tail), cy + sn * Math.max(0, tail))
          ctx.lineTo(cx + c * s.d, cy + sn * s.d)
          ctx.stroke()
        }
      } else {
        for (const s of stars) {
          ctx.globalAlpha = still ? 0.6 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.s + s.p)) ** 3
          ctx.fillStyle = '#dfe9ff'
          ctx.beginPath()
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
          ctx.fill()
        }
        if (!still) {
          nextShoot -= dt
          if (!shoot && nextShoot <= 0) {
            const fromLeft = Math.random() < 0.5
            shoot = {
              x: fromLeft ? Math.random() * w * 0.5 : w * (0.5 + Math.random() * 0.5),
              y: Math.random() * h * 0.3,
              vx: (fromLeft ? 1 : -1) * (w * 0.55 + Math.random() * 200),
              vy: h * 0.22 + Math.random() * 80,
              life: 0,
            }
            nextShoot = 4 + Math.random() * 5
          }
          if (shoot) {
            shoot.life += dt
            shoot.x += shoot.vx * dt
            shoot.y += shoot.vy * dt
            const k = Math.sin(Math.min(1, shoot.life / 0.9) * Math.PI)
            const g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * 0.12, shoot.y - shoot.vy * 0.12)
            g.addColorStop(0, `rgba(220,235,255,${0.9 * k})`)
            g.addColorStop(1, 'rgba(120,180,255,0)')
            ctx.globalAlpha = 1
            ctx.strokeStyle = g
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.moveTo(shoot.x, shoot.y)
            ctx.lineTo(shoot.x - shoot.vx * 0.12, shoot.y - shoot.vy * 0.12)
            ctx.stroke()
            if (shoot.life > 0.9) shoot = null
          }
          ctx.fillStyle = '#cfd6e2'
          for (const d of dust) {
            d.x += d.vx * dt
            d.y += d.vy * dt + Math.sin(t + d.x * 0.01) * 0.05
            if (d.x > w + 4 || d.y < h * 0.62) {
              d.x = -4
              d.y = h * (0.75 + Math.random() * 0.25)
            }
            ctx.globalAlpha = d.a
            ctx.beginPath()
            ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
    }
  }, [warp])
  return <canvas ref={ref} className="start__stars" aria-hidden />
}
