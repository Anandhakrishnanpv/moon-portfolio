import { useEffect, useRef } from 'react'
import { STATIONS } from '../content/stations'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useInteraction } from '../systems/interaction/interaction'
import { formatDistance, view } from '../systems/interaction/view'
import { STATION_POS } from '../experience/stations/stationPlace'
import { arcDistance, bearingTo } from '../experience/world/planet'
import { useReveal } from '../stores/reveal'

/**
 * The waypoint indicator under the compass: the next station to visit, an arrow turned toward it (relative
 * to where the camera looks) and its distance; "E" once the rover is in its ring. Updated each animation
 * frame straight in the DOM (no re-render per frame).
 */
export function WaypointHud() {
  const next = useWaypoint((s) => s.next)
  const stage = useReveal((s) => s.stage)
  const arrow = useRef<HTMLSpanElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (next < 0) return
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      if (!view.ready) return
      const t = STATION_POS[next]
      const rel = bearingTo(view.frame, view.pos, t) - view.heading
      if (arrow.current) arrow.current.style.transform = `rotate(${rel}deg)`
      const inReach = useInteraction.getState().nearby === STATIONS[next].id
      if (dist.current) dist.current.textContent = inReach ? 'here' : formatDistance(arcDistance(view.pos, t))
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [next])
  if (stage !== 'done') return null
  if (next < 0)
    return (
      <p className="waypoint is-done" role="status">
        Every section visited
      </p>
    )
  return (
    <p className="waypoint" role="status" aria-label={`Next: ${STATIONS[next].title}`}>
      <span className="waypoint__arrow" ref={arrow} aria-hidden="true" />
      <span className="waypoint__label">Next</span>
      <b>{STATIONS[next].title}</b>
      <span className="waypoint__dist" ref={dist} />
      <kbd className="waypoint__key">Q</kbd>
      <span className="waypoint__hint">drive there</span>
      <span className="waypoint__hint waypoint__hint--touch">Auto drives there</span>
    </p>
  )
}
