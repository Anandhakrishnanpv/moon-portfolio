import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useInteraction } from './interaction'
import { controls } from '../input/controls'
import { useReveal } from '../../stores/reveal'
import type { RoverPose } from '../../experience/rover/RoverVehicle'
import { view } from './view'
import { stationGlow, stationUniforms } from '../../experience/stations/stationGlow'
import { STATIONS } from '../../content/stations'
import * as THREE from 'three'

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
      useInteraction.getState().update(p.position.x, p.position.z)
    }
    // For the compass: the camera's heading and where the rover is.
    camera.getWorldDirection(fwd.current)
    view.heading = ((Math.atan2(fwd.current.x, -fwd.current.z) * 180) / Math.PI + 360) % 360
    view.x = p.position.x
    view.z = p.position.z
    view.ready = stage === 'done'
    // Stations: the beam fades as the rover arrives; the ring on the ground brightens and, once in
    // reach, pulses gently.
    const nearby = useInteraction.getState().nearby
    STATIONS.forEach((s, i) => {
      const d = Math.hypot(s.x - p.position.x, s.z - p.position.z)
      stationGlow.beam[i] = THREE.MathUtils.smoothstep(d, 12, 45)
      const near = 1 - THREE.MathUtils.smoothstep(d, 12, 30)
      const pulse = nearby === s.id ? 0.75 + 0.25 * Math.sin(clock.elapsedTime * 3) : 0.55
      stationUniforms.uStations.value[i].w = stage === 'done' ? near * pulse : 0
    })
  })
  return null
}
