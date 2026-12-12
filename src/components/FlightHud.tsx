import { useEffect, useRef } from 'react'
import { fly, useFlight, ROCKET_FLIGHT } from '../systems/flight/flight'
import { useReveal } from '../stores/reveal'
import { useTour } from '../systems/tour/tour'
import '../styles/flight.css'
import { useGameMenu } from './GameMenu'
import { Wordmark } from './Wordmark'

/**
 * The rocket's instruments while it's flown (experience/rocket/Rocket.tsx): speed, altitude and climb, the
 * mothership's distance, the throttle; the keys along the foot. Out of the rocket, near it: how to board.
 * Read from `fly` on the page's own frame (no React renders while flying).
 */
const fmt = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`)

export function FlightHud() {
  const on = useFlight((s) => s.on)
  const started = useReveal((s) => s.started)
  const mode = useTour((s) => s.mode)
  const box = useRef<HTMLDivElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const f = () => {
      raf = requestAnimationFrame(f)
      const el = box.current
      if (el) {
        const set = (k: string, v: string) => {
          const n = el.querySelector(`[data-k="${k}"]`)
          if (n && n.textContent !== v) n.textContent = v
        }
        set('speed', fly.speed < 100 ? fly.speed.toFixed(1) : Math.round(fly.speed).toString())
        set('alt', fmt(fly.alt))
        set('climb', `${fly.climb >= 0 ? '+' : '−'}${Math.abs(fly.climb).toFixed(1)} m/s`)
        set('dist', fly.dock ? fmt(fly.dock) : fly.dist ? fmt(fly.dist) : '—')
        el.classList.toggle('is-docked', fly.docked)
        if (dock.current) dock.current.hidden = !fly.docked
        set('state', fly.landed ? 'Landed' : fly.throttle > 0.05 ? (fly.boost ? 'Boost' : 'Burn') : 'Coasting')
        el.style.setProperty('--thr', fly.throttle.toFixed(3))
        el.style.setProperty('--fuel', fly.fuel.toFixed(3))
        el.classList.toggle('is-low', fly.fuel < 0.2)
        set('pad', fly.pad < 1e8 ? fmt(fly.pad) : '—')
        set('fuel', `${Math.round(fly.fuel * 100)}%`)
        el.classList.toggle('is-boost', fly.boost && fly.throttle > 0.05)
      }
      if (hint.current) hint.current.classList.toggle('is-on', fly.roverDist < 70)
    }
    f()
    return () => cancelAnimationFrame(raf)
  }, [on])
  if (!started || mode !== 'explore' || !ROCKET_FLIGHT) return null
  if (!on)
    return (
      <p className="flight-hint" ref={hint} aria-live="polite">
        <kbd>2</kbd> Board the rocket
      </p>
    )
  return (
    <div className="flight" ref={box} role="status" aria-label="Rocket instruments">
      <div className="flight__read">
        <p className="flight__big">
          <b data-k="speed">0</b>
          <span>m/s</span>
        </p>
        <dl>
          <div>
            <dt>Altitude</dt>
            <dd data-k="alt">0 m</dd>
          </div>
          <div>
            <dt>Climb</dt>
            <dd data-k="climb">0</dd>
          </div>
          <div>
            <dt>Hangar</dt>
            <dd data-k="dist">—</dd>
          </div>
          <div>
            <dt>Fuel</dt>
            <dd data-k="fuel" className="flight__fuel">
              100%
            </dd>
          </div>
          <div>
            <dt>Nearest pad</dt>
            <dd data-k="pad">—</dd>
          </div>
          <div>
            <dt>Engine</dt>
            <dd data-k="state">Landed</dd>
          </div>
        </dl>
        <i className="flight__thr" aria-hidden />
      </div>
      <div className="dock-panel" ref={dock} hidden role="status">
        <h2>
          <Wordmark text="Welcome aboard!" className="is-display" />
        </h2>
        <p>
          You flew a rocket off a little moon and into a mothership's hangar. Thanks for exploring this far: if you'd like to work together, the contact details
          are one click away.
        </p>
        <p>
          Unlocked: the <b>Gold Foil</b> rocket livery (Esc, Progress).
        </p>
        <div className="dock-panel__row">
          <button type="button" className="gmenu__copy" onClick={() => useGameMenu.getState().set(true, 'contact')}>
            Contact
          </button>
          <span>
            <kbd>Space</kbd> undock
          </span>
        </div>
      </div>
      <p className="flight__keys">
        <span>
          <kbd>Space</kbd> thrust
        </span>
        <span>
          <kbd>Shift</kbd> boost
        </span>
        <span>
          <kbd>W</kbd>
          <kbd>S</kbd> pitch
        </span>
        <span>
          <kbd>A</kbd>
          <kbd>D</kbd> yaw
        </span>
        <span>
          <kbd>Q</kbd>
          <kbd>E</kbd> roll
        </span>
        <span>
          <kbd>X</kbd> retro
        </span>
        <span>
          <kbd>2</kbd> rover
        </span>
      </p>
    </div>
  )
}
