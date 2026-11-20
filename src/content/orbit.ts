import * as THREE from 'three'
import { PLANET_R } from '../experience/terrain/heightfield'

/**
 * The autodrive route (Q): an invisible great circle right round the little moon, through the landing
 * point along the rover's start heading — a 1.2 km lap that comes back to where it began.
 */
const START_HEADING = 0.35 // rad (the rover's start heading: see Experience.tsx)
export const ORBIT_RADIUS = PLANET_R // m (a great circle)
const UP0 = new THREE.Vector3(0, 1, 0)
const H0 = new THREE.Vector3(Math.cos(START_HEADING), 0, -Math.sin(START_HEADING)) // start heading
const N = new THREE.Vector3().crossVectors(UP0, H0) // the circle's axis

type P3 = { x: number; y: number; z: number }
const d = new THREE.Vector3()
const dirOf = (p: P3) => d.set(p.x, p.y + PLANET_R, p.z).normalize()

/** Distance (m, along the ground) from the route. */
export const roadDistance = (p: P3) => PLANET_R * Math.abs(Math.asin(THREE.MathUtils.clamp(dirOf(p).dot(N), -1, 1)))

/** Angle (rad) round the loop from the start, increasing in the driving direction. */
export function ringAngle(p: P3) {
  const v = dirOf(p)
  const a = Math.atan2(v.dot(H0), v.dot(UP0))
  return (a + 2 * Math.PI) % (2 * Math.PI)
}

/** A point on the route at angle `t` (on the datum sphere), and the driving direction there (world). */
export function ringPoint(t: number) {
  const c = Math.cos(t),
    s = Math.sin(t)
  const dir = UP0.clone().multiplyScalar(c).addScaledVector(H0, s)
  return {
    p: dir
      .clone()
      .multiplyScalar(PLANET_R)
      .add(new THREE.Vector3(0, -PLANET_R, 0)),
    along: UP0.clone().multiplyScalar(-s).addScaledVector(H0, c),
  }
}
