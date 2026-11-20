import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { STATIONS } from '../content/stations'
import { useInteraction } from '../systems/interaction/interaction'
import { SECTION_CONTENT } from '../content/sections'
import { useHoloSlots } from '../experience/stations/holoAnchor'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { HoloAstronaut, HoloFrame, HoloHeader, HoloRadar, NavIcon } from './HoloArt'
import { Key } from './Key'
import '../styles/holo.css'

/** "E Open About": shown while the rover is in reach of a station and no panel is open. */
export function InteractionPrompt() {
  const nearby = useInteraction((s) => s.nearby)
  const open = useInteraction((s) => s.open)
  const st = STATIONS.find((s) => s.id === nearby)
  if (!st || open) return null
  return (
    <p className="prompt" role="status">
      <Key action="interact" /> Open {st.title}
    </p>
  )
}

/**
 * A station's panel, as a hologram projected into the world (experience/stations/StationHologram.tsx): the
 * camera glides round to face the station's projector, the HUD gives way to the showcase's own (a header
 * bar, a radar), the projector powers up and its beam climbs to where the panel opens out of the light —
 * a line first, then the panel — and its contents resolve line by line. The menu of sections stands beside
 * it (the ones not yet found stay locked: the exploring still matters); the button under it sends the
 * rover on to the next station. Closing collapses it back into the beam.
 *
 * The panel and the button are this component's DOM, rendered through portals into the hologram (so they
 * stay fixed in the world); on narrow screens they're shown flat over the scene instead.
 *
 * Keyboard first: focus moves to it when it opens and stays inside it (Tab cycles), ↑/↓ change section,
 * Esc or Close shuts it, and focus goes back to where it was.
 */
const LEAVE_MS = 420
const LABEL: Record<string, string> = { start: 'Portfolio', about: 'About Me' }
const label = (id: string, title: string) => LABEL[id] ?? title

const FLAT_QUERY = '(max-width: 760px), (max-aspect-ratio: 1/1)'
function useFlat() {
  const [flat, setFlat] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(FLAT_QUERY).matches)
  useEffect(() => {
    const m = matchMedia(FLAT_QUERY)
    const on = () => setFlat(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return flat
}

export function StationPanel() {
  const open = useInteraction((s) => s.open)
  const close = useInteraction((s) => s.close)
  const discovered = useInteraction((s) => s.discovered)
  const next = useWaypoint((s) => s.next)
  const main = useHoloSlots((s) => s.main)
  const ctaSlot = useHoloSlots((s) => s.cta)
  const flat = useFlat()
  const overlay = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  // The station shown (kept for a moment after closing, for the collapse) and the section on screen.
  const [shownStation, setShownStation] = useState<string | null>(open)
  const [section, setSection] = useState<string | null>(open)
  const [switched, setSwitched] = useState(false)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (open) {
      setShownStation(open)
      setSection(open)
      setSwitched(false)
      setLeaving(false)
      return
    }
    if (!shownStation) return
    setLeaving(true)
    const id = setTimeout(() => {
      setShownStation(null)
      setLeaving(false)
    }, LEAVE_MS)
    return () => clearTimeout(id)
    // (only the open station drives this)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    document.body.classList.toggle('is-holo', !!open)
    return () => document.body.classList.remove('is-holo')
  }, [open])

  const pick = (id: string) => {
    setSection(id)
    setSwitched(true)
  }
  const available = STATIONS.filter((s) => s.id === open || discovered.includes(s.id))
  const mounted = flat || !!main

  // Focus: into the panel once it has opened out of the beam; kept inside it; back where it was after.
  useEffect(() => {
    if (!open || !mounted) return
    const before = document.activeElement as HTMLElement | null
    const id = setTimeout(() => closeBtn.current?.focus({ preventScroll: true }), 900)
    return () => {
      clearTimeout(id)
      before?.focus?.({ preventScroll: true })
    }
  }, [open, mounted])
  useEffect(() => {
    if (!open) return
    const keys = (e: KeyboardEvent) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && section) {
        e.preventDefault()
        const ids = available.map((s) => s.id)
        const k = ids.indexOf(section)
        pick(ids[(k + (e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length])
        return
      }
      if (e.key !== 'Tab') return
      const roots = [overlay.current, flat ? null : main, flat ? null : ctaSlot].filter(Boolean) as HTMLElement[]
      const f = roots.flatMap((r) => [...r.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, textarea, select, [tabindex]:not([tabindex="-1"])')])
      if (!f.length) return
      const at = f.indexOf(document.activeElement as HTMLElement)
      let to = -1
      if (at < 0) to = 0
      else if (e.shiftKey && at === 0) to = f.length - 1
      else if (!e.shiftKey && at === f.length - 1) to = 0
      else to = at + (e.shiftKey ? -1 : 1)
      // (moved by hand: the browser would scroll the world's DOM to bring the focused element into view)
      e.preventDefault()
      f[to].focus({ preventScroll: true })
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  })

  const st = STATIONS.find((s) => s.id === shownStation)
  if (!st) return null
  const shown = STATIONS.find((s) => s.id === section) ?? st
  const number = String(STATIONS.indexOf(shown) + 1).padStart(2, '0')
  const goNext = () => {
    close()
    useAutodrive.getState().set(true)
  }

  const card: ReactNode = (
    <div className={`hwrap${leaving ? ' is-leaving' : ''}${flat ? ' hwrap--flat' : ''}`} key={st.id}>
      <section className={`hcard${shown.id === 'start' ? ' hcard--profile' : ''}`} aria-labelledby="holo-title">
        <HoloFrame />
        <i className="hcard__scan" />
        <button ref={closeBtn} type="button" className="hcard__close" onClick={close} aria-label="Close (Esc)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className={`hcard__content${switched ? ' is-switch' : ''}`} key={shown.id}>
          {shown.id === 'start' ? (
            <div className="hprofile">
              <div className="hportrait">
                <i className="hportrait__ring" />
                <i className="hportrait__ring hportrait__ring--b" />
                <HoloAstronaut />
              </div>
              <div className="hprofile__text">
                <p className="hcard__kicker">Station {number} · Moon base</p>
                <h2 id="holo-title" className="hprofile__name">
                  Anandhakrishnan P V
                </h2>
                <p className="hprofile__role">Software Developer</p>
                <i className="hprofile__rule" />
                <p className="hprofile__tag">
                  Design <i>•</i> Build <i>•</i> Innovate
                </p>
              </div>
            </div>
          ) : (
            <>
              <header className="hcard__head">
                <p className="hcard__kicker">
                  Station {number} · Moon base
                </p>
                <h2 id="holo-title">{shown.title}</h2>
              </header>
              <div className="hcard__body panel__body">{SECTION_CONTENT[shown.id]}</div>
            </>
          )}
        </div>
      </section>
      <nav className="hnav" aria-label="Sections">
        {STATIONS.map((s) => {
          const found = s.id === open || discovered.includes(s.id)
          return (
            <button
              key={s.id}
              type="button"
              className={`hnav__item${s.id === shown.id ? ' is-current' : ''}`}
              disabled={!found}
              aria-current={s.id === shown.id ? 'true' : undefined}
              onClick={() => pick(s.id)}
            >
              <NavIcon id={found ? s.id : 'lock'} />
              <span>{found ? label(s.id, s.title) : 'Locked'}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
  const cta: ReactNode = (
    <button type="button" className={`hcta${leaving ? ' is-leaving' : ''}`} onClick={next >= 0 ? goNext : close}>
      <span>{next < 0 ? 'Back to the Rover' : st.id === 'start' ? 'Explore My Portfolio' : 'Next Station'}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  )

  return (
    <>
      <div ref={overlay} className={`holo${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="holo-title">
        <HoloHeader />
        <HoloRadar />
        {flat && (
          <div className="holo__flat">
            {card}
            {cta}
          </div>
        )}
        <p className="holo__hint">
          <Key action="sections" /> sections · <Key action="exit" /> back to the rover
        </p>
      </div>
      {!flat && main && createPortal(card, main)}
      {!flat && ctaSlot && createPortal(cta, ctaSlot)}
    </>
  )
}
