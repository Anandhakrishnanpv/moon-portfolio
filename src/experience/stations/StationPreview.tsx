import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { INTROS } from '../../content/work'
import { useInteraction } from '../../systems/interaction/interaction'
import { view } from '../../systems/interaction/view'
import { useWaypoint } from '../../systems/interaction/waypoint'
import { stationLocal, STATION_POS } from './stationPlace'
import '../../styles/preview.css'

/**
 * A station's preview, seen while roaming: as the rover comes within ~38 m of a station, a small hologram
 * card rises over it — the station's number and kind in mono, its title in the display serif, a one-line
 * teaser and what's inside, and the distance; in reach, "E · Open" in sunlight. It faces the camera, keeps a
 * readable size, and fades in with distance (the signal beam's label hands over to it: SignalBeam.tsx).
 * One card, moved to whichever station is nearest. Hidden while a panel is open and on the page.
 */
const SHOW = 38 // m: begins to appear
const FULL = 28 // m: fully there
const DF = 12 // drei distanceFactor (its size then follows the distance: evened out by --s below)
const num = (i: number) => String(i).padStart(2, '0')
const tmp = new THREE.Vector3()

export function StationPreview() {
  const [at, setAt] = useState(-1)
  const group = useRef<THREE.Group>(null)
  const card = useRef<HTMLDivElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  const nearby = useInteraction((s) => s.nearby)
  const next = useWaypoint((s) => s.next)

  useFrame(() => {
    if (!view.ready) return
    let best = -1,
      bd = Infinity
    STATIONS.forEach((_, i) => {
      const d = STATION_POS[i].distanceTo(view.pos)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    const show = bd < SHOW ? best : -1
    if (show !== at) setAt(show)
    if (show < 0 || !group.current) return
    stationLocal(show, 0, 4.6, 0, tmp)
    group.current.position.copy(tmp)
    const k = 1 - THREE.MathUtils.smoothstep(bd, FULL, SHOW) // (0 far … 1 near)
    if (card.current) {
      card.current.style.opacity = k.toFixed(3)
      card.current.style.setProperty('--k', k.toFixed(3))
      // (a steady ~300–350 px on screen whatever the distance: drei's own scale goes as 1/distance)
      card.current.style.setProperty('--s', THREE.MathUtils.clamp(bd / 22, 0.55, 1.3).toFixed(3))
    }
    if (dist.current) dist.current.textContent = `${Math.max(0, Math.round(bd))} m`
  })

  const st = at >= 0 ? STATIONS[at] : null
  const intro = st ? INTROS[st.id] : null
  const reach = !!st && nearby === st.id
  return (
    <group ref={group}>
      {st && intro && (
        <Html transform sprite distanceFactor={DF} zIndexRange={[5, 0]} pointerEvents="none" wrapperClass="sprev-wrap">
          <div ref={card} className={`sprev${reach ? ' is-reach' : ''}${next === at ? ' is-next' : ''}`} key={st.id}>
            <i className="sprev__plate" aria-hidden />
            <p className="sprev__kicker">
              <b>{num(at)}</b> {intro.kicker}
              {next === at && <em>Next</em>}
            </p>
            <p className="sprev__title">{intro.title}</p>
            <p className="sprev__lead">{intro.lead}</p>
            <p className="sprev__foot">
              <span className="sprev__chip">{intro.chip}</span>
              {reach ? (
                <span className="sprev__open">
                  <kbd>E</kbd> Open
                </span>
              ) : (
                <span ref={dist} className="sprev__dist" />
              )}
            </p>
            <i className="sprev__stem" aria-hidden />
          </div>
        </Html>
      )}
    </group>
  )
}
