/**
 * The autodrive route (Q): an invisible 900 m-radius loop through the landing point, tangent to the
 * rover's start heading and curving right (5.65 km). Chosen from candidate loops for the gentlest
 * ground (steepest grade ~12°) that passes every station at least 20 m off.
 */
const START_HEADING = 0.35 // rad (the rover's start heading: see Experience.tsx)
export const ORBIT_RADIUS = 900 // m
/** The loop's centre (x, z): to the rover's right of the start. */
export const ORBIT_CENTRE: [number, number] = [Math.sin(START_HEADING) * ORBIT_RADIUS, Math.cos(START_HEADING) * ORBIT_RADIUS]

/** Distance (m) from the route. */
export const roadDistance = (x: number, z: number) => Math.abs(Math.hypot(x - ORBIT_CENTRE[0], z - ORBIT_CENTRE[1]) - ORBIT_RADIUS)

/** Angle (rad) round the loop from the start, increasing in the driving direction. */
export function ringAngle(x: number, z: number) {
  const a0 = Math.atan2(-ORBIT_CENTRE[1], -ORBIT_CENTRE[0])
  const d = Math.atan2(z - ORBIT_CENTRE[1], x - ORBIT_CENTRE[0]) - a0
  return ((d % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
}

/** A point on the route at angle `t`, and the driving direction there. */
export function ringPoint(t: number) {
  const a = Math.atan2(-ORBIT_CENTRE[1], -ORBIT_CENTRE[0]) + t
  return { x: ORBIT_CENTRE[0] + Math.cos(a) * ORBIT_RADIUS, z: ORBIT_CENTRE[1] + Math.sin(a) * ORBIT_RADIUS, dx: -Math.sin(a), dz: Math.cos(a) }
}
