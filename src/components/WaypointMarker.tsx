import { useEffect, useRef } from 'react'
import { arcDistance } from '../experience/world/planet'
import { formatDistance, view } from '../systems/interaction/view'
import { guide, marker, routeRemaining } from '../systems/route/guide'
import { useTouchDevice } from '../systems/input/touchDevice'
import '../styles/marker.css'

/**
 * The destination marker, as in a racing game's navigation: a gold pin floating over the target (the next
 * station, or the player's own map waypoint, magenta) with
 * its name and the distance left along the route. Off screen (or behind), it rides the screen's edge with
 * an arrow pointing the way. Only while there's a station left to visit; it gives way to the station
 * itself within 12 m. Positioned on its own animation frame from where the scene put it (systems/route/guide.ts).
 */
const EDGE = 56 // px kept clear of the screen's edge
const THUMBS = 150 // px, on touch screens, kept clear at the bottom (the controls)

export function WaypointMarker() {
  const el = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLSpanElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let raf = 0
    let shown = -2
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const e = el.current
      if (!e) return
      if (!marker.visible || !view.ready) {
        if (e.classList.contains('is-on')) e.classList.remove('is-on')
        return
      }
      const W = innerWidth,
        H = innerHeight
      let x = ((marker.x + 1) / 2) * W,
        y = ((1 - marker.y) / 2) * H
      const low = useTouchDevice.getState().touch ? THUMBS : EDGE
      const inside = !marker.behind && x > EDGE && x < W - EDGE && y > EDGE && y < H - low
      let angle = 0
      if (!inside) {
        // Push it out along the line from the centre to the screen's edge.
        const dx = x - W / 2,
          dy = y - H / 2
        const s = Math.min((W / 2 - EDGE) / Math.max(Math.abs(dx), 1e-3), (dy > 0 ? H / 2 - low : H / 2 - EDGE) / Math.max(Math.abs(dy), 1e-3))
        x = W / 2 + dx * s
        y = H / 2 + dy * s
        angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
      }
      const tr = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      if (e.style.transform !== tr) e.style.transform = tr
      if (!inside) e.style.setProperty('--arrow', `${angle.toFixed(0)}deg`)
      if (!e.classList.contains('is-on')) e.classList.add('is-on')
      if (e.classList.contains('is-edge') === inside) e.classList.toggle('is-edge', !inside)
      if (shown !== marker.key && name.current) {
        shown = marker.key
        name.current.textContent = marker.title
        e.classList.toggle('is-custom', marker.kind === 'waypoint')
        e.classList.toggle('is-gate', marker.kind === 'gate')
      }
      if (dist.current) {
        const m = guide.goal === marker.key && guide.route ? routeRemaining() : arcDistance(view.pos, marker.pos)
        const t = formatDistance(m)
        if (dist.current.textContent !== t) dist.current.textContent = t
      }
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="wpmark" ref={el} aria-hidden="true">
      <span className="wpmark__pin">
        <span className="wpmark__arrow" />
      </span>
      <span className="wpmark__label">
        <span className="wpmark__name" ref={name} />
        <span className="wpmark__dist" ref={dist} />
      </span>
    </div>
  )
}
