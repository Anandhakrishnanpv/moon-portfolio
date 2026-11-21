import { useEffect, useRef, useState } from 'react'
import { STATIONS } from '../content/stations'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useReveal } from '../stores/reveal'
import { completeBanner, passedBanner, startBanner, useMissions } from '../systems/missions/missions'
import { sting } from '../systems/audio/sting'
import '../styles/missions.css'

/**
 * The mission cards (systems/missions/missions.ts): a cinematic title in the upper middle of the screen —
 * "Mission 3 / 8", the station's name, what to do — when a mission begins, and "Mission passed" in gold when
 * its station is reached; queued, each shown ~3.4 s, with a sting. Hidden while a
 * station's hologram or the cinematic camera is up (they wait in the queue).
 *
 * MissionDirector decides when: once the world is handed over, the current mission's card; then on each
 * station reached, "passed" and the next one's card (the station the rover starts beside is reached at
 * once — that one passes quietly, so the game opens on the next mission's card instead).
 */
const SHOW_MS = 3400

export function MissionDirector() {
  const stage = useReveal((s) => s.stage)
  const reached = useWaypoint((s) => s.reached)
  const seen = useRef<string[] | null>(null)
  const since = useRef(0)
  useEffect(() => {
    if (stage !== 'done') return
    const m = useMissions.getState()
    if (seen.current === null) {
      // The game begins beside the lander's station: it counts as reached at once (quietly), so the guide,
      // marker and objective lead on to the next one straight away (it can still be opened).
      if (STATIONS[0].id === 'start') useWaypoint.getState().reach('start')
      // The current mission's card.
      seen.current = [...useWaypoint.getState().reached]
      since.current = performance.now()
      const t = setTimeout(() => {
        const next = useWaypoint.getState().next
        seen.current = [...useWaypoint.getState().reached]
        if (next >= 0) m.push(startBanner(next))
      }, 1800)
      return () => clearTimeout(t)
    }
    const fresh = reached.filter((id) => !seen.current!.includes(id))
    seen.current = [...reached]
    if (!fresh.length || performance.now() - since.current < 1800) return
    for (const id of fresh) m.push(passedBanner(STATIONS.findIndex((s) => s.id === id)))
    const next = useWaypoint.getState().next
    m.push(next >= 0 ? startBanner(next) : completeBanner())
  }, [stage, reached])
  return null
}

export function MissionBanner() {
  const banner = useMissions((s) => s.queue[0])
  // (mounted only once it really shows: its animation mustn't play out while it waits behind a hologram)
  const [showing, setShowing] = useState(0)
  useEffect(() => {
    if (!banner) return
    // Wait while a hologram or the cinematic camera has the screen.
    let t = 0
    const show = () => {
      if (document.body.classList.contains('is-holo') || document.body.classList.contains('is-cinematic')) {
        t = window.setTimeout(show, 500)
        return
      }
      setShowing(banner.key)
      sting(banner.kind === 'start' ? 'start' : 'passed') // (the controller already pulses on reaching: haptics.ts)
      t = window.setTimeout(() => useMissions.getState().shift(), SHOW_MS)
    }
    show()
    return () => clearTimeout(t)
  }, [banner])
  if (!banner || showing !== banner.key) return null
  return (
    <div className={`mission is-${banner.kind}`} key={banner.key} role="status" aria-live="polite">
      <p className="mission__number">{banner.number}</p>
      <h2 className="mission__title">{banner.title}</h2>
      <i className="mission__rule" />
      <p className="mission__sub">{banner.sub}</p>
    </div>
  )
}
