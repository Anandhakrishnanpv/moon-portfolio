import { useEffect, useState } from 'react'
import { switchMode } from './SiteShell'
import { useTour, TOUR_STOPS } from '../systems/tour/tour'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useMap } from '../systems/map/pauseMap'
import { useCinematic } from '../experience/camera/cinematic'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { usePhoto } from '../systems/photo/photo'
import { controls } from '../systems/input/controls'
import { INTROS, OWNER } from '../content/work'
import '../styles/site.css'

/**
 * The site's own chrome over the game, in the art direction of the portfolio rather than the HUD:
 *  - the header — monogram and name (the page), the section index with a progress line (the page), and
 *    the switch between the two ways through: Explore (the game) and View the Work (the page);
 *  - the mode's side effects (ModeEffects): entering the page closes what the game had open, stops the
 *    rover being driven and lets the keys scroll; leaving it hands everything back.
 */

export function ModeEffects() {
  const mode = useTour((s) => s.mode)
  useEffect(() => {
    const work = mode === 'work'
    document.body.classList.toggle('is-work', work)
    controls.setLock('tour', work)
    if (work) {
      useInteraction.getState().close()
      useMap.getState().set(false)
      if (useCinematic.getState().on) useCinematic.getState().toggle()
      useAutodrive.getState().set(false)
      usePhoto.setState({ on: false })
      if (document.pointerLockElement) document.exitPointerLock()
    }
  }, [mode])
  return null
}

export function SiteHeader() {
  const started = useReveal((s) => s.started)
  const stage = useReveal((s) => s.stage)
  const mode = useTour((s) => s.mode)
  const progress = useTour((s) => s.progress)
  const at = Math.round(progress)
  // (after the start page, once the world is handed over — or at once on the page)
  if (!started || (stage !== 'done' && mode !== 'work')) return null
  const work = mode === 'work'
  return (
    <header className={`site${work ? ' is-work' : ''}`}>
      <a
        className="site__brand"
        href="#top"
        onClick={(e) => {
          e.preventDefault()
          switchMode('work', 0)
        }}
        data-cursor="View"
      >
        <span className="site__mono" aria-hidden>
          {OWNER.monogram}
        </span>
        <span className="site__who">
          <b>{OWNER.name}</b>
          <span>{OWNER.role}</span>
        </span>
      </a>
      {work && (
        <nav className="site__index" aria-label="Sections">
          {TOUR_STOPS.slice(1).map((id, i) => (
            <button key={id} type="button" className={at === i + 1 ? 'is-on' : undefined} onClick={() => useTour.getState().goTo(i + 1)}>
              <span className="site__num">{String(i + 1).padStart(2, '0')}</span>
              <span className="site__label">{INTROS[id].title === 'Selected work' ? 'Work' : INTROS[id].title}</span>
            </button>
          ))}
        </nav>
      )}
      <div className="site__switch" role="group" aria-label="How to view the portfolio">
        <button type="button" className={!work ? 'is-on' : undefined} aria-pressed={!work} onClick={() => switchMode('explore')} data-cursor="Drive">
          Explore
        </button>
        <button type="button" className={work ? 'is-on' : undefined} aria-pressed={work} onClick={() => switchMode('work', at)} data-cursor="Read">
          View the work
        </button>
        <i className="site__thumb" style={{ transform: `translateX(${work ? 100 : 0}%)` }} aria-hidden />
      </div>
      {work && <i className="site__progress" style={{ transform: `scaleX(${progress / (TOUR_STOPS.length - 1)})` }} aria-hidden />}
    </header>
  )
}

/**
 * Every station visited in the game: an invitation to the closing — the credits and contact on the page
 * (Tour.tsx's last section). Dismissable; it stays away once dismissed this visit.
 */
export function FinaleCall() {
  const done = useWaypoint((s) => s.next === -1)
  const mode = useTour((s) => s.mode)
  const stage = useReveal((s) => s.stage)
  const [closed, setClosed] = useState(false)
  if (!done || closed || mode !== 'explore' || stage !== 'done') return null
  return (
    <aside className="finale-call" aria-label="Mission complete">
      <p>
        <span>Mission complete</span>
        All seven stations visited.
      </p>
      <button type="button" className="finale-call__go" onClick={() => switchMode('work', TOUR_STOPS.length - 1)} data-cursor="Credits">
        Roll the credits <i aria-hidden>→</i>
      </button>
      <button type="button" className="finale-call__x" onClick={() => setClosed(true)} aria-label="Dismiss">
        ×
      </button>
    </aside>
  )
}
