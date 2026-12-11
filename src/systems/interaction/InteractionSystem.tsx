import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useInteraction } from './interaction'
import { controls } from '../input/controls'
import { useReveal } from '../../stores/reveal'
import type { RoverPose } from '../../experience/rover/RoverVehicle'
import { view } from './view'
import { useWaypoint } from './waypoint'
import { stationGlow, stationUniforms } from '../../experience/stations/stationGlow'
import { STATIONS } from '../../content/stations'
import { STATION_POS } from '../../experience/stations/stationPlace'
import * as THREE from 'three'

/** How long a station's panel has to stay open to count as read. */
const READ_MS = 2500

/**
 * Wires interaction to the world: feeds the rover's position to the interaction store each frame, maps
 * E and Esc to it, and holds the rover still while a panel is open.
 */
export function InteractionSystem({ pose }: { pose: React.RefObject<RoverPose> }) {
  const open = useInteraction((s) => s.open)
  const stage = useReveal((s) => s.stage)
  useEffect(() => {
    controls.setLock('panel', !!open)
    if (open && document.pointerLockElement) document.exitPointerLock() // (the panel wants the mouse)
  }, [open])
  // A mission is done when its station has been read: its panel opened (E) and kept open a moment, then
  // closed — not on merely driving into the ring.
  useEffect(() => {
    let since = 0
    return useInteraction.subscribe((s, o) => {
      if (s.open && !o.open) since = performance.now()
      if (!s.open && o.open && performance.now() - since >= READ_MS) useWaypoint.getState().reach(o.open)
    })
  }, [])
  useEffect(
    () =>
      controls.onPress((a) => {
        if (useReveal.getState().stage !== 'done') return
        const s = useInteraction.getState()
        if (a === 'interact') s.interact()
        if (a === 'exit') s.close()
      }),
    [],
  )
  const fwd = useRef(new THREE.Vector3())
  useFrame(({ camera, clock }) => {
    const p = pose.current
    if (!p.ready) return
    if (stage === 'done') {
      useInteraction.getState().update(p.position)
    }
    // For the HUD: the camera's and the rover's headings, and where the rover is.
    camera.getWorldDirection(fwd.current)
    const f = p.frame
    view.heading = ((Math.atan2(fwd.current.dot(f.east), -fwd.current.dot(f.south)) * 180) / Math.PI + 360) % 360
    // (the rover's heading is counter-clockwise from east, in radians; the HUD's are bearings)
    view.roverHeading = (((90 - (p.heading * 180) / Math.PI) % 360) + 360) % 360
    view.pos.copy(p.position)
    view.frame.up.copy(f.up)
    view.frame.east.copy(f.east)
    view.frame.south.copy(f.south)
    view.ready = stage === 'done'
    // Stations: the beam fades as the rover arrives; the ring on the ground brightens and, once in
    // reach, pulses gently.
    const nearby = useInteraction.getState().nearby
    STATIONS.forEach((s, i) => {
      const d = STATION_POS[i].distanceTo(p.position)
      stationGlow.beam[i] = THREE.MathUtils.smoothstep(d, 12, 45)
      const near = 1 - THREE.MathUtils.smoothstep(d, 12, 30)
      // The spire's lights come up as the rover nears (stations/Stations.tsx).
      stationGlow.holo[i] = stage === 'done' ? 1 - THREE.MathUtils.smoothstep(d, 18, 34) : 0
      // (the first station's is drawn, all but unseen, behind the loader: the graphics card finishes a shader only
      // when it is first drawn with, and it took 0.7 s of the game's first moment)
      if (stage === 'loading' && i === 0) stationGlow.holo[i] = 0.03
      const pulse = nearby === s.id ? 0.75 + 0.25 * Math.sin(clock.elapsedTime * 3) : 0.55
      stationUniforms.uStationGlow.value[i] = stage === 'done' ? near * pulse : 0
    })
  })
  return null
}
