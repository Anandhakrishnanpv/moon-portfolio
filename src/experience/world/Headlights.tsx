import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/RoverVehicle'
import { dayNight } from './daynight'
import { cinema } from './cinema'
import { useCave } from '../../stores/cave'

/**
 * The rover's headlights: one spotlight from its front, low and wide, reaching ~45 m (no shadow: the scene's one
 * shadow is the Sun's). Always in the scene (off by day: a light added later recompiles every material); on at night.
 */
export function Headlights({ pose }: { pose: React.RefObject<RoverPose> }) {
  const light = useMemo(() => {
    const l = new THREE.SpotLight(0xfff1dc, 0, 46, 0.62, 0.55, 1.6)
    l.castShadow = false
    return l
  }, [])
  useEffect(() => () => light.dispose(), [light])
  const ahead = useMemo(() => new THREE.Vector3(), [])
  const shaft = useMemo(() => ({ k: 1 }), [])
  useFrame((_, dt) => {
    const p = pose.current
    if (!p.ready) return
    // (on at night, and always in the caves)
    // (eased down to a glow in the lift's shaft: its wall a metre off the bumper drew a white blot on the screen)
    const ph = useCave.getState().phase
    shaft.k += ((ph === 'down' || ph === 'up' ? 0.06 : 1) - shaft.k) * Math.min(1, dt * 2.5)
    light.intensity = 120 * Math.max(dayNight.k, cinema.cave) * shaft.k
    light.visible = true
    const up = p.frame.up
    light.position.copy(p.position).addScaledVector(p.forward, 1.9).addScaledVector(up, 1.25)
    ahead.copy(p.position).addScaledVector(p.forward, 14).addScaledVector(up, -0.6)
    light.target.position.copy(ahead)
    light.target.updateMatrixWorld()
  })
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  )
}
