import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/RoverVehicle'
import { dayNight } from './daynight'
import { cinema } from './cinema'
import { useCave } from '../../stores/cave'
import { firstHit } from '../physics/physicsQuery'

/**
 * The rover's headlights: one spotlight from its front, low and wide, reaching ~45 m (no shadow: the scene's one
 * shadow is the Sun's). Always in the scene (off by day: a light added later recompiles every material); on at night.
 */
export function Headlights({ pose }: { pose: React.RefObject<RoverPose> }) {
  const camera = useThree((s) => s.camera)
  const toCam = useMemo(() => new THREE.Vector3(), [])
  const wall = useMemo(() => ({ k: 1, end: new THREE.Vector3() }), [])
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
    const up = p.frame.up
    light.position.copy(p.position).addScaledVector(p.forward, 1.9).addScaledVector(up, 1.25)
    // (standing in front of the rover, on foot: the ground at your feet a white blot — dimmed close to)
    toCam.copy(camera.position).sub(light.position)
    const d = toCam.length()
    const facing = toCam.dot(p.forward) / Math.max(d, 1e-3)
    const glare = facing > 0.3 ? 1 - (1 - THREE.MathUtils.smoothstep(d, 3, 16)) * 0.8 * Math.min(1, (facing - 0.3) / 0.4) : 1
    // (something solid close ahead — a stone, a wall, a bank — took the whole beam at a metre or two: a white blot)
    let near = 1
    if (light.intensity > 0 || dayNight.k > 0 || cinema.cave > 0) {
      wall.end.copy(light.position).addScaledVector(p.forward, 9).addScaledVector(up, -0.3)
      const h = firstHit(light.position, wall.end, true, true)
      if (h) near = 0.15 + 0.85 * THREE.MathUtils.smoothstep(h.toi * 9.0 / Math.max(1e-3, light.position.distanceTo(wall.end)), 1.5, 8)
    }
    wall.k += (near - wall.k) * Math.min(1, dt * 6)
    light.intensity = 120 * Math.max(dayNight.k, cinema.cave) * shaft.k * glare * wall.k
    light.visible = true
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
