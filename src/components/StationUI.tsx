import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { STATIONS } from '../content/stations'
import { useInteraction } from '../systems/interaction/interaction'
import { SECTION_CONTENT } from '../content/sections'
import { INTROS, OWNER } from '../content/work'
import { useHoloSlots } from '../experience/stations/holoAnchor'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { HoloAstronaut, NavIcon } from './HoloArt'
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
 * camera glides round to face the projector, the beam climbs out of the lens, and the panel opens out of
 * the light — a line, then the panel — its contents resolving row by row.
 *
 * It is built in depth, in the art direction of the rest of the site (styles/global.css): CSS 3D layers in
 * the world's own perspective — a glass plate behind (earthlight-tinted, its edges catching the light), a
 * fine grid behind that, the station's number in huge outlined display type set back in the glass, the
 * content on the front plane, corner brackets and a scan line in front of it — so the layers slide past
 * each other as the camera drifts, and the whole panel tilts toward the pointer. Beside it, the section
 * rail, angled in; on the pad below, the call to go on (in sunlight).
 *
 * The panel and the call are this component's DOM, rendered through portals into the hologram (fixed in the
 * world); on narrow screens they're shown flat over the scene instead. Keyboard first: focus moves into it
 * when it opens and stays inside it (Tab cycles), ↑/↓ change section, Esc or Close shuts it.
 */
const LEAVE_MS = 420
const FLAT_QUERY = '(max-width: 760px), (max-aspect-ratio: 1/1), (pointer: coarse) and (max-height: 600px)'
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
const num = (i: number) => String(i).padStart(2, '0')
const titleOf = (id: string) => (id === 'start' ? 'Mission brief' : (INTROS[id]?.title ?? STATIONS.find((s) => s.id === id)?.title ?? id))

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
      const f = roots.flatMap((r) => [
        ...r.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, textarea, select, [tabindex]:not([tabindex="-1"])'),
      ])
      if (!f.length) return
      const at = f.indexOf(document.activeElement as HTMLElement)
      let to = -1
      if (at < 0) to = 0
      else if (e.shiftKey && at === 0) to = f.length - 1
      else if (!e.shiftKey && at === f.length - 1) to = 0
      else to = at + (e.shiftKey ? -1 : 1)
      e.preventDefault()
      f[to].focus({ preventScroll: true })
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  })

  const st = STATIONS.find((s) => s.id === shownStation)
  if (!st) return null
  const shown = STATIONS.find((s) => s.id === section) ?? st
  const idx = STATIONS.indexOf(shown)
  const intro = INTROS[shown.id]
  const found = STATIONS.filter((s) => s.id === open || discovered.includes(s.id)).length
  const goNext = () => {
    close()
    useAutodrive.getState().set(true)
  }
  // Tilt toward the pointer: the layers' depths do the rest.
  const tilt = (e: React.PointerEvent<HTMLDivElement>) => {
    if (flat) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5
    e.currentTarget.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`)
    e.currentTarget.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`)
  }
  const untilt = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--ry', '0deg')
    e.currentTarget.style.setProperty('--rx', '0deg')
  }

  const card: ReactNode = (
    <div className={`hwrap${leaving ? ' is-leaving' : ''}${flat ? ' hwrap--flat' : ''}`} key={st.id} onPointerMove={tilt} onPointerLeave={untilt}>
      <section className={`hc${shown.id === 'start' ? ' hc--profile' : ''}`} aria-labelledby="holo-title">
        {/* Depth, back to front. */}
        <i className="hc__plate" aria-hidden />
        <i className="hc__grid" aria-hidden />
        <span className="hc__num" aria-hidden>
          {num(idx)}
        </span>
        <i className="hc__corners" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </i>
        <button ref={closeBtn} type="button" className="hc__close" onClick={close} aria-label="Close (Esc)" data-cursor="Close">
          <span className="hc__esc">Esc</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </button>
        <div className={`hc__content${switched ? ' is-switch' : ''}`} key={shown.id}>
          {shown.id === 'start' ? (
            <div className="hprofile">
              <div className="hportrait">
                <i className="hportrait__ring" />
                <i className="hportrait__ring hportrait__ring--b" />
                <HoloAstronaut />
              </div>
              <div className="hprofile__text">
                <p className="hc__kicker">
                  <b>{num(idx)}</b> Landing site · Mission brief
                </p>
                <h2 id="holo-title" className="hprofile__name">
                  {OWNER.first} <em>{OWNER.last}</em>
                </h2>
                <p className="hprofile__role">{OWNER.role}</p>
                <p className="hprofile__lead">Seven stations, one moon. Each signal on the horizon is a section of this portfolio — drive to it, open it, read on.</p>
                <p className="hprofile__tag">
                  <span>Design</span>
                  <span>Build</span>
                  <span>Ship</span>
                </p>
              </div>
            </div>
          ) : (
            <>
              <header className="hc__head">
                <p className="hc__kicker">
                  <b>{num(idx)}</b> {intro?.kicker ?? 'Station'}
                </p>
                <h2 id="holo-title">{titleOf(shown.id)}</h2>
                {intro?.lead && <p className="hc__lead">{intro.lead}</p>}
              </header>
              <div className="hc__body panel__body">{SECTION_CONTENT[shown.id]}</div>
            </>
          )}
        </div>
        <i className="hc__scan" aria-hidden />
        <i className="hc__sheen" aria-hidden />
      </section>
      <nav className="hr" aria-label="Sections">
        <p className="hr__head">
          <span>Signals</span>
          <span>
            {found}/{STATIONS.length}
          </span>
        </p>
        <i className="hr__bar" aria-hidden>
          <i style={{ transform: `scaleX(${found / STATIONS.length})` }} />
        </i>
        {STATIONS.map((s, i) => {
          const ok = s.id === open || discovered.includes(s.id)
          const cur = s.id === shown.id
          return (
            <button
              key={s.id}
              type="button"
              className={`hr__item${cur ? ' is-current' : ''}${ok ? '' : ' is-locked'}`}
              disabled={!ok}
              aria-current={cur ? 'true' : undefined}
              onClick={() => pick(s.id)}
              style={{ '--i': i } as React.CSSProperties}
              data-cursor={ok ? 'Open' : undefined}
            >
              <span className="hr__num">{num(i)}</span>
              <span className="hr__label">{ok ? titleOf(s.id) : 'Undiscovered'}</span>
              <NavIcon id={ok ? s.id : 'lock'} />
            </button>
          )
        })}
      </nav>
    </div>
  )
  const nextSt = next >= 0 ? STATIONS[next] : null
  const cta: ReactNode = (
    <button type="button" className={`hcta${leaving ? ' is-leaving' : ''}`} onClick={next >= 0 ? goNext : close} data-cursor="Go">
      <span className="hcta__k">{nextSt ? `Next · ${num(next)}` : 'All signals found'}</span>
      <span className="hcta__t">{nextSt ? (st.id === 'start' ? 'Begin the tour' : `Drive to ${titleOf(nextSt.id)}`) : 'Back to the rover'}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12h13M13 6l6 6-6 6" />
      </svg>
    </button>
  )

  return (
    <>
      <div ref={overlay} className={`holo${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="holo-title">
        <header className="htop" aria-hidden="true">
          <p className="htop__live">
            <i /> Live signal
          </p>
          <p className="htop__where">
            Station <b>{num(idx)}</b> <span>/ {num(STATIONS.length - 1)}</span>
          </p>
          <p className="htop__dots">
            {STATIONS.map((s) => (
              <i key={s.id} className={`${s.id === shown.id ? 'is-current' : ''} ${s.id === open || discovered.includes(s.id) ? 'is-found' : ''}`} />
            ))}
          </p>
        </header>
        {flat && (
          <div className="holo__flat">
            {card}
            {cta}
          </div>
        )}
        <p className="holo__hint">
          <Key action="sections" /> sections <span>·</span> <Key action="exit" /> back to the rover
        </p>
      </div>
      {!flat && main && createPortal(card, main)}
      {!flat && ctaSlot && createPortal(cta, ctaSlot)}
    </>
  )
}
