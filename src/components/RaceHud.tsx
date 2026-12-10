import { useEffect, useRef, useState } from 'react'
import { FIELD, formatRaceTime, ITEMS, LAPS, PLAYER, raceCommands, raceLive, useRace, type Item } from '../systems/race/race'
import { TRACK_LENGTH } from '../systems/race/track'
import { useReveal } from '../stores/reveal'
import '../styles/race.css'

/**
 * The Moon Rally on screen (experience/race/Race.tsx runs it): by the grid, a card to start it; the 3-2-1 and
 * GO big in the middle; while racing, the place and lap at the top right with the clock, the standings down the
 * left (each rover's colour and its gap to you), the power-up slot at the bottom (F, or tap it), a word now and
 * then ("Final lap", "Hit by Vega's EMP pulse"); at the finish, the results.
 */
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`

function ItemIcon({ item }: { item: Item }) {
  const c = ITEMS[item].color
  if (item === 'boost')
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M8 30 L22 24 L8 18 Z M22 30 L36 24 L22 18 Z" fill={c} />
        <path d="M36 16 L42 24 L36 32" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    )
  if (item === 'pulse')
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="5" fill={c} />
        <circle cx="24" cy="24" r="12" stroke={c} strokeWidth="3" fill="none" opacity="0.8" />
        <circle cx="24" cy="24" r="19" stroke={c} strokeWidth="2" fill="none" opacity="0.45" />
      </svg>
    )
  if (item === 'mine')
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <ellipse cx="24" cy="30" rx="13" ry="6" fill={c} opacity="0.35" />
        <path d="M13 28 Q24 12 35 28 Z" fill={c} />
        <path d="M24 14 V8 M17 17 L13 12 M31 17 L35 12" stroke={c} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    )
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 6 L38 12 V24 C38 33 31 39 24 42 C17 39 10 33 10 24 V12 Z" fill="none" stroke={c} strokeWidth="3" strokeLinejoin="round" />
      <path d="M17 24 L22 29 L31 19" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function RaceHud() {
  const stage = useReveal((s) => s.stage)
  const phase = useRace((s) => s.phase)
  const place = useRace((s) => s.playerPlace)
  const lap = useRace((s) => s.playerLap)
  const item = useRace((s) => s.item)
  const order = useRace((s) => s.order)
  const banner = useRace((s) => s.banner)
  const clockRef = useRef<HTMLSpanElement>(null)
  const gapRefs = useRef<(HTMLSpanElement | null)[]>([])
  const [count, setCount] = useState(0)
  const [nearGrid, setNearGrid] = useState(false)
  const [go, setGo] = useState(false)
  const [shownBanner, setShownBanner] = useState<typeof banner>(null)

  // The running numbers, straight into the DOM each frame.
  useEffect(() => {
    let raf = 0
    let lastNear = false
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const s = useRace.getState()
      if (s.phase === 'countdown') setCount(Math.max(0, Math.ceil(-raceLive.clock)))
      if ((s.phase === 'racing' || s.phase === 'finished') && clockRef.current) {
        const mine = s.phase === 'finished' ? s.order.find((o) => o.racer === PLAYER)?.time : null
        const t = formatRaceTime(Math.max(0, mine ?? raceLive.clock))
        if (clockRef.current.textContent !== t) clockRef.current.textContent = t
      }
      if (s.phase === 'racing') {
        const me = raceLive.progress[PLAYER]
        s.order.forEach((o, i) => {
          const el = gapRefs.current[i]
          if (!el) return
          const d = raceLive.progress[o.racer] - me
          const txt = o.racer === PLAYER ? '' : `${d > 0 ? '+' : '−'}${Math.abs(d / 11).toFixed(1)}s`
          if (el.textContent !== txt) el.textContent = txt
        })
      }
      const near = s.phase === 'idle' && raceLive.toGrid >= 0 && raceLive.toGrid < 22
      if (near !== lastNear) {
        lastNear = near
        setNearGrid(near)
      }
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])
  useEffect(() => {
    if (phase !== 'racing') return
    setGo(true)
    const t = setTimeout(() => setGo(false), 900)
    return () => clearTimeout(t)
  }, [phase])
  useEffect(() => {
    if (!banner) return
    setShownBanner(banner)
    const t = setTimeout(() => setShownBanner(null), 1800)
    return () => clearTimeout(t)
  }, [banner])
  useEffect(() => {
    document.body.classList.toggle('is-racing', phase === 'countdown' || phase === 'racing' || phase === 'finished')
    return () => document.body.classList.remove('is-racing')
  }, [phase])

  if (stage !== 'done') return null

  if (phase === 'idle')
    return nearGrid ? (
      <div className="rally-card" role="dialog" aria-label="Moon Rally">
        <span className="rally-card__kicker">Race</span>
        <strong className="rally-card__title">Moon Rally</strong>
        <span className="rally-card__sub">
          {LAPS} laps · {FIELD.length} rovers · {(TRACK_LENGTH / 1000).toFixed(1)} km a lap
        </span>
        <div className="rally-card__field">
          {FIELD.slice(0, PLAYER).map((r) => (
            <span key={r.name} className="rally-chip" style={{ ['--c' as string]: r.color }}>
              {r.name}
            </span>
          ))}
        </div>
        <button className="rally-btn" onClick={() => raceCommands.start()}>
          <kbd>E</kbd> Start the race
        </button>
      </div>
    ) : null

  const fin = phase === 'finished'
  return (
    <div className="rally" aria-live="polite">
      {phase === 'countdown' && count > 0 && (
        <div className="rally-count" key={count}>
          {count}
        </div>
      )}
      {go && <div className="rally-count rally-count--go">GO!</div>}
      {shownBanner && (
        <div className={`rally-banner rally-banner--${shownBanner.tone}`} key={shownBanner.key}>
          {shownBanner.text}
        </div>
      )}

      <div className="rally-pos">
        <div className="rally-pos__place">
          <b>{ord(place)}</b>
          <span>/ {FIELD.length}</span>
        </div>
        <div className="rally-pos__row">
          <span>Lap</span>
          <b>
            {Math.min(LAPS, lap)}
            <i> / {LAPS}</i>
          </b>
        </div>
        <div className="rally-pos__row">
          <span>Time</span>
          <b ref={clockRef}>0:00.00</b>
        </div>
      </div>

      {!fin && order.length > 0 && (
        <ol className="rally-standings">
          {order.map((o, i) => (
            <li key={o.racer} className={o.racer === PLAYER ? 'is-you' : ''} style={{ ['--c' as string]: FIELD[o.racer].color }}>
              <span className="rally-standings__n">{i + 1}</span>
              <span className="rally-standings__name">{FIELD[o.racer].name}</span>
              <span
                className="rally-standings__gap"
                ref={(el) => {
                  gapRefs.current[i] = el
                }}
              />
            </li>
          ))}
        </ol>
      )}

      {!fin && (
        <button className={`rally-item${item ? ' has-item' : ''}`} onClick={() => raceCommands.useItem()} disabled={!item} aria-label={item ? `Use ${ITEMS[item].name}` : 'No power-up'}>
          <span className="rally-item__slot" style={item ? { ['--c' as string]: ITEMS[item].color } : undefined}>
            {item ? <ItemIcon item={item} /> : <span className="rally-item__empty">?</span>}
          </span>
          <span className="rally-item__text">
            <b>{item ? ITEMS[item].name : 'Power-up'}</b>
            <span>{item ? ITEMS[item].hint : 'drive through a pod'}</span>
          </span>
          {item && <kbd>F</kbd>}
        </button>
      )}

      {fin && (
        <div className="rally-results" role="dialog" aria-label="Race results">
          <span className="rally-card__kicker">Moon Rally · Finished</span>
          <strong className="rally-results__title">{place === 1 ? 'You win!' : `${ord(place)} place`}</strong>
          <ol>
            {order.map((o, i) => (
              <li key={o.racer} className={o.racer === PLAYER ? 'is-you' : ''} style={{ ['--c' as string]: FIELD[o.racer].color }}>
                <span className="rally-standings__n">{i + 1}</span>
                <span className="rally-standings__name">{FIELD[o.racer].name}</span>
                <span className="rally-results__time">{o.time !== null ? formatRaceTime(o.time) : `lap ${Math.min(LAPS, o.lap + 1)}`}</span>
              </li>
            ))}
          </ol>
          <div className="rally-results__actions">
            <button className="rally-btn" onClick={() => raceCommands.start()}>
              Race again
            </button>
            <button className="rally-btn rally-btn--ghost" onClick={() => raceCommands.quit()}>
              Leave
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
