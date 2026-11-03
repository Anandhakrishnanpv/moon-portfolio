import { useEffect, useRef } from 'react'
import { STATIONS } from '../content/stations'
import { useInteraction } from '../systems/interaction/interaction'
import { formatDistance, view } from '../systems/interaction/view'
import { STATION_POS } from '../experience/stations/stationPlace'
import { arcDistance, bearingTo } from '../experience/world/planet'
import { useWaypoint } from '../systems/interaction/waypoint'
import { useReveal } from '../stores/reveal'

const SPAN = 120 // degrees across the strip

/**
 * The compass strip: headings (N, E, S, W and ticks) and every station's direction and distance — its
 * name once it has been discovered. Updated each animation frame straight in the DOM.
 */
export function Compass() {
  const discovered = useInteraction((s) => s.discovered)
  const found = useRef(discovered)
  found.current = discovered
  const stage = useReveal((s) => s.stage)
  const strip = useRef<HTMLDivElement>(null)
  const marks = useRef<(HTMLDivElement | null)[]>([])
  const ticks = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    let raf = 0
    /** Offset from the strip's centre (degrees, −180…180) of a bearing. */
    const offset = (az: number) => ((az - view.heading + 540) % 360) - 180
    const at = (el: HTMLElement, d: number) => {
      el.style.visibility = 'visible'
      el.style.left = `${50 + (d / SPAN) * 100}%`
    }
    const frame = () => {
      raf = requestAnimationFrame(frame)
      if (!view.ready) return
      for (let k = 0; k < 24; k++) {
        const el = ticks.current[k]
        if (!el) continue
        const d = offset(k * 15)
        if (Math.abs(d) > SPAN / 2) el.style.visibility = 'hidden'
        else at(el, d)
      }
      // Nearest first. On the strip: one row; a mark whose label would overlap a nearer one's shows only its
      // diamond. Off the strip: one arrow per side, at the edge, for the nearest station that way (with how
      // many more lie beyond it).
      const order = STATIONS.map((s, i) => ({ s, i, d: arcDistance(view.pos, STATION_POS[i]) })).sort((a, b) => a.d - b.d)
      const labels: number[] = []
      const edge = { [-1]: -1, [1]: -1 } as Record<number, number>
      const beyond = { [-1]: 0, [1]: 0 } as Record<number, number>
      for (const { s, i, d } of order) {
        const el = marks.current[i]
        if (!el) continue
        const off = offset(bearingTo(view.frame, view.pos, STATION_POS[i]))
        const dist = el.querySelector('i')
        if (dist) dist.textContent = formatDistance(d)
        // (Close to an edge counts as past it: a mark there would sit under the edge arrow.)
        if (Math.abs(off) > SPAN / 2 - 9) {
          const side = Math.sign(off)
          if (edge[side] < 0) {
            edge[side] = i
            el.style.visibility = 'visible'
            el.style.left = side < 0 ? '4%' : '96%'
            el.className = `compass__mark is-edge ${side < 0 ? 'is-left' : 'is-right'}${found.current.includes(s.id) ? ' is-found' : ''}${useWaypoint.getState().next === i ? ' is-next' : ''}`
          } else {
            beyond[side]++
            el.style.visibility = 'hidden'
          }
          continue
        }
        at(el, off)
        const more = el.querySelector('em')
        if (more) more.textContent = ''
        const left = 50 + (off / SPAN) * 100
        // (Its label would overlap another's, or an edge arrow's label: just the diamond.)
        const crowded = left < 18 || left > 82 || labels.some((l) => Math.abs(l - left) < 13)
        if (!crowded) labels.push(left)
        const isNext = useWaypoint.getState().next === i
        el.className = `compass__mark${crowded && !isNext ? ' is-compact' : ''}${found.current.includes(s.id) ? ' is-found' : ''}${isNext ? ' is-next' : ''}`
      }
      for (const side of [-1, 1]) {
        const el = marks.current[edge[side]]
        const more = el?.querySelector('em')
        if (more) more.textContent = beyond[side] > 0 ? `+${beyond[side]}` : ''
      }
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])

  if (stage !== 'done') return null
  return (
    <div className="compass" ref={strip} aria-hidden="true">
      {Array.from({ length: 24 }, (_, k) => (
        <span key={k} ref={(el) => void (ticks.current[k] = el)} className={`compass__tick${k % 6 === 0 ? ' is-cardinal' : ''}`}>
          {k % 6 === 0 ? 'NESW'[k / 6] : ''}
        </span>
      ))}
      {STATIONS.map((s, i) => (
        <div key={s.id} ref={(el) => void (marks.current[i] = el)} className={`compass__mark${discovered.includes(s.id) ? ' is-found' : ''}`}>
          <b />
          <span className={discovered.includes(s.id) ? '' : 'compass__name-next'}>{s.title}</span>
          <i />
          <em />
        </div>
      ))}
    </div>
  )
}
