import { useEffect, useRef, useState } from 'react'
import { STATIONS } from '../content/stations'
import { useInteraction } from '../systems/interaction/interaction'
import { REPAIRS } from '../content/story'
import { useRepairs, trackerAligned, TRACKER_FIELDS } from '../systems/story/repairs'
import { useShards } from '../systems/shards/shards'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { DotNum } from './DotNum'
import { Key } from './Key'
import '../styles/holo.css'
import '../styles/transmission.css'
import '../styles/repair.css'
import { Wordmark } from './Wordmark'

/** "E Open About": shown while the rover is in reach of a station and no panel is open. */
export function InteractionPrompt() {
  const nearby = useInteraction((s) => s.nearby)
  const open = useInteraction((s) => s.open)
  const st = STATIONS.find((s) => s.id === nearby)
  if (!st || open) return null
  return (
    <p className="prompt" role="status">
      <Key action="interact" /> {useRepairs.getState().done.includes(st.id) ? 'Open' : 'Repair'} {st.title}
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
const num = (i: number) => String(i).padStart(2, '0')
const titleOf = (id: string) => REPAIRS[id]?.title ?? id

export function StationPanel() {
  const open = useInteraction((s) => s.open)
  const close = useInteraction((s) => s.close)
  const discovered = useInteraction((s) => s.discovered)
  const next = useWaypoint((s) => s.next)
  const done = useRepairs((s) => s.done)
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

  // (QA: open any station's panel, every one received: scripts/qa/panels.js)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __openStation?: unknown }).__openStation = (id: string) => useInteraction.setState({ open: id, discovered: STATIONS.map((x) => x.id) })
  }, [])
  useEffect(() => {
    document.body.classList.toggle('is-holo', !!open)
    return () => document.body.classList.remove('is-holo')
  }, [open])

  const pick = (id: string) => {
    setSection(id)
    setSwitched(true)
  }
  const available = STATIONS.filter((s) => s.id === open || discovered.includes(s.id))
  const mounted = true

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
      const roots = [overlay.current].filter(Boolean) as HTMLElement[]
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
  const rp = REPAIRS[shown.id]
  const goNext = () => {
    close()
    useAutodrive.getState().set(true)
  }
  const nextSt = next >= 0 ? STATIONS[next] : null
  const lead = rp.brief
  const words = lead.split(' ')
  return (
    <div ref={overlay} className={`tx${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="tx-title">
      <i className="tx__scan" aria-hidden />
      <i className="tx__marks" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </i>
      {/* the feed's bar: live, which transmission, the clock, where */}
      <header className="tx__bar">
        <p className="tx__live">
          <i /> ECHO link
        </p>
        <p className="tx__count">
          Station <b>{num(idx)}</b> / {num(STATIONS.length - 1)} · {done.length} repaired
        </p>
        <Clock />
        <button ref={closeBtn} type="button" className="tx__close" onClick={close} aria-label="Close (Esc)" data-cursor="Close">
          <span>Esc</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </button>
      </header>

      <div className={`tx__main tx--${shown.id}${switched ? ' is-switch' : ''}`} key={shown.id}>
        <DotNum value={num(idx)} size={22} className="tx__ghost" />
        <header className="tx__head">
          <p className="tx__chapter">
            <DotNum value={num(idx)} size={3.2} label={`Station ${idx}`} />
            <span>Station {num(idx)}</span>
            <span>{rp.system}</span>
          </p>
          <h2 id="tx-title" className="tx__title">
            <Wordmark text={rp.title} className="is-display" />
          </h2>
          {/* the lead lights up word by word, as it's spoken */}
          <p className="tx__lead">
            {words.map((w, i) => (
              <span key={i} style={{ '--w': i } as React.CSSProperties}>
                {w}{' '}
              </span>
            ))}
            <svg className="tx__scribble" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 14 C 60 4, 120 18, 180 9 S 270 6, 298 12" />
            </svg>
          </p>
        </header>
        <div className="tx__body panel__body">
          <RepairBody id={shown.id} here={shown.id === open} fixed={done.includes(shown.id)} />
        </div>
      </div>

      {/* the index: every signal, received or not */}
      <nav className="tx__index" aria-label="Sections">
        {STATIONS.map((s, i) => {
          const ok = s.id === open || discovered.includes(s.id)
          const cur = s.id === shown.id
          return (
            <button key={s.id} type="button" className={`tx__item${cur ? ' is-current' : ''}${ok ? '' : ' is-locked'}`} disabled={!ok} aria-current={cur ? 'true' : undefined} onClick={() => pick(s.id)} style={{ '--i': i } as React.CSSProperties} data-cursor={ok ? 'Open' : undefined}>
              <DotNum value={num(i)} size={2.6} boot={false} />
              <span>
                {ok ? titleOf(s.id) : 'No signal'}
                {done.includes(s.id) && <i className="rp-tick" aria-label="repaired" />}
              </span>
            </button>
          )
        })}
      </nav>

      <footer className="tx__foot">
        <p className="tx__ticker" aria-hidden="true">
          <span>
            {Array.from({ length: 2 }, (_, r) => (
              <b key={r}>
                {STATIONS.map((s, i) => `${num(i)} ${titleOf(s.id)}`).join('  ·  ')}  ·  20°11′ N 30°46′ E  ·  Earth link lost  ·  {'  '}
              </b>
            ))}
          </span>
        </p>
        <button type="button" className="tx__cta" onClick={next >= 0 ? goNext : close} data-cursor="Go">
          <span className="tx__cta-k">{nextSt ? `Next · ${num(next)}` : 'Earth is listening'}</span>
          <span className="tx__cta-t">{nextSt ? (nextSt.id === shown.id ? 'Back to the rover' : `Drive to ${titleOf(nextSt.id)}`) : 'Fly home: to your ship'}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </button>
      </footer>
    </div>
  )
}

const HOLD_MS = 2400

/**
 * The repair, in the panel: the damage, then the fix — the landing site's in Moon Shards (its first fields re-align
 * the star tracker), the rest a hold-to-repair for now (each station's own puzzle comes in later rounds). Repairs
 * happen at the station itself; the others' panels, read from the index, only show their state.
 */
function RepairBody({ id, here, fixed }: { id: string; here: boolean; fixed: boolean }) {
  const rp = REPAIRS[id]
  const best = useShards((s) => s.best)
  const [p, setP] = useState(0)
  const hold = useRef<{ t0: number; raf: number } | null>(null)
  const stop = () => {
    if (hold.current) cancelAnimationFrame(hold.current.raf)
    hold.current = null
    setP((v) => (v >= 1 ? v : 0))
  }
  const start = () => {
    if (hold.current || fixed) return
    const t0 = performance.now()
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / HOLD_MS)
      setP(k)
      if (k >= 1) {
        hold.current = null
        useRepairs.getState().repair(id)
        return
      }
      hold.current = { t0, raf: requestAnimationFrame(step) }
    }
    hold.current = { t0, raf: requestAnimationFrame(step) }
  }
  useEffect(() => () => stop(), [])
  return (
    <div className="rp">
      <p className={`rp-status${fixed ? ' is-fixed' : ''}`}>
        <i aria-hidden /> {fixed ? 'Repaired' : 'Damaged'}
        {!fixed && <span> — {rp.damage}</span>}
      </p>
      {fixed ? (
        <p className="rp-done">{rp.done}</p>
      ) : !here ? (
        <p className="rp-note">Drive to the station to repair it.</p>
      ) : rp.puzzle === 'shards' ? (
        <>
          <p className="rp-note">
            Fields aligned <b>{trackerAligned(best)}</b> / {TRACKER_FIELDS}
          </p>
          <button
            type="button"
            className="rp-btn"
            onClick={() => {
              // (fields already aligned on an earlier visit, or from the pause menu: they calibrate it now)
              if (trackerAligned() >= TRACKER_FIELDS) return useRepairs.getState().repair(id)
              useInteraction.getState().close()
              useShards.getState().setOpen(true)
            }}
          >
            {trackerAligned(best) >= TRACKER_FIELDS ? 'Calibrate from the aligned fields' : rp.task}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="rp-btn rp-btn--hold"
            style={{ '--p': p } as React.CSSProperties}
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), start())}
            onKeyUp={(e) => (e.key === 'Enter' || e.key === ' ') && stop()}
          >
            <span>{rp.task}</span>
          </button>
          <p className="rp-note">Hold to repair</p>
        </>
      )}
    </div>
  )
}

/** Mission elapsed time since the page opened: T+ hh:mm:ss, ticking. */
function Clock() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const t0 = performance.now() - (performance.now() % 1000)
    const tick = () => {
      const s = Math.floor((performance.now() - t0) / 1000)
      const p = (n: number) => String(n).padStart(2, '0')
      if (ref.current) ref.current.textContent = `T+ ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="tx__clock" ref={ref} />
}
