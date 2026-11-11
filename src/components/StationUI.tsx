import { useEffect, useRef, useState } from 'react'
import { STATIONS } from '../content/stations'
import { useInteraction } from '../systems/interaction/interaction'
import { SECTION_CONTENT } from '../content/sections'
import '../styles/holo.css'

/** "E Open About": shown while the rover is in reach of a station and no panel is open. */
export function InteractionPrompt() {
  const nearby = useInteraction((s) => s.nearby)
  const open = useInteraction((s) => s.open)
  const st = STATIONS.find((s) => s.id === nearby)
  if (!st || open) return null
  return (
    <p className="prompt" role="status">
      <kbd>E</kbd> Open {st.title}
    </p>
  )
}

/**
 * A station's panel, as a hologram projected over the station: the camera glides out to frame the station
 * (camera/CameraRig.tsx), letterbox bars come in and the HUD fades; a beam of light rises from the pad and
 * the panel builds up line by line, with a menu of the other sections beside it (the ones not yet found
 * stay locked: the exploring still matters). Closing flickers it out.
 *
 * Keyboard first: focus moves to it when it opens and stays inside it (Tab cycles), ↑/↓ change section,
 * Esc or Close shuts it, and focus goes back to where it was.
 */
const LEAVE_MS = 380

export function StationPanel() {
  const open = useInteraction((s) => s.open)
  const close = useInteraction((s) => s.close)
  const discovered = useInteraction((s) => s.discovered)
  const panel = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  // The station shown (kept for a moment after closing, for the flicker-out) and the section on screen.
  const [shownStation, setShownStation] = useState<string | null>(open)
  const [section, setSection] = useState<string | null>(open)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (open) {
      setShownStation(open)
      setSection(open)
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

  const available = STATIONS.filter((s) => s.id === open || discovered.includes(s.id))
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const keys = (e: KeyboardEvent) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && section) {
        e.preventDefault()
        const ids = available.map((s) => s.id)
        const k = ids.indexOf(section)
        setSection(ids[(k + (e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length])
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      const f = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, textarea, select, [tabindex]:not([tabindex="-1"])')]
      if (!f.length) return
      const first = f[0],
        last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    addEventListener('keydown', keys)
    return () => {
      removeEventListener('keydown', keys)
      before?.focus?.()
    }
  })

  const st = STATIONS.find((s) => s.id === shownStation)
  if (!st) return null
  const shown = STATIONS.find((s) => s.id === section) ?? st
  const number = String(STATIONS.indexOf(shown) + 1).padStart(2, '0')
  return (
    <div ref={panel} className={`holo${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="holo-title">
      <i className="holo__bar holo__bar--top" />
      <i className="holo__bar holo__bar--bottom" />
      <i className="holo__beam" />
      <div className="holo__stage">
        <section className="holo__panel" key={shown.id}>
          <i className="holo__corner holo__corner--tl" />
          <i className="holo__corner holo__corner--tr" />
          <i className="holo__corner holo__corner--bl" />
          <i className="holo__corner holo__corner--br" />
          <header className="holo__head">
            <p className="holo__meta">
              <span>Station {number}</span>
              <span>Moon base · Portfolio</span>
            </p>
            <div className="holo__titlebar">
              <h2 id="holo-title">{shown.title}</h2>
              <button ref={closeBtn} type="button" className="holo__close" onClick={close}>
                Close <kbd>Esc</kbd>
              </button>
            </div>
          </header>
          <div className="holo__body panel__body">{SECTION_CONTENT[shown.id]}</div>
        </section>
        <nav className="holo__nav" aria-label="Sections">
          {STATIONS.map((s, i) => {
            const found = s.id === open || discovered.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                className={`holo__navitem${s.id === shown.id ? ' is-current' : ''}`}
                disabled={!found}
                aria-current={s.id === shown.id ? 'true' : undefined}
                onClick={() => setSection(s.id)}
              >
                <span className="holo__navnum">{String(i + 1).padStart(2, '0')}</span>
                <span>{found ? s.title : 'Not yet found'}</span>
              </button>
            )
          })}
        </nav>
      </div>
      <p className="holo__hint">
        <kbd>↑</kbd>
        <kbd>↓</kbd> sections · <kbd>Esc</kbd> back to the rover
      </p>
    </div>
  )
}
