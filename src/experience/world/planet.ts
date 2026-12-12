import * as THREE from 'three'
import { heightAtDir, PLANET_R } from '../terrain/heightfield'
import { isDeep } from './deep'

/**
 * The little moon's geometry, shared by everything that lives on it: a sphere PLANET_R (≈ 191 m) round
 * its centre CENTRE, straight below the landing point (the world origin, on top).
 *
 * Every point has a local frame: `up` away from the centre, `east` and `south` along the ground. East is
 * round the pole axis (world −z is "north"), so at the landing point the frame is the world's own
 * (x east, y up, z south) and everything near there works as on flat ground. The frame is undefined at
 * the two poles (as on any globe); the autodrive loop runs round the equator, far from them.
 */
export { PLANET_R }
export const CENTRE = new THREE.Vector3(0, -PLANET_R, 0)
const POLE = new THREE.Vector3(0, 0, -1)

export interface Frame {
  up: THREE.Vector3
  east: THREE.Vector3
  south: THREE.Vector3
}
export const newFrame = (): Frame => ({ up: new THREE.Vector3(0, 1, 0), east: new THREE.Vector3(1, 0, 0), south: new THREE.Vector3(0, 0, 1) })

/** The local frame at world point `p`. */
export function frameAt(p: THREE.Vector3, out: Frame = newFrame()): Frame {
  // (deep in the moon — the caves — gravity is level, the frame the world's own: world/deep.ts)
  if (isDeep(p.x, p.y, p.z)) {
    out.up.set(0, 1, 0)
    out.east.set(1, 0, 0)
    out.south.set(0, 0, 1)
    return out
  }
  out.up.copy(p).sub(CENTRE).normalize()
  out.east.crossVectors(POLE, out.up)
  if (out.east.lengthSq() < 1e-8) out.east.set(1, 0, 0) // (at a pole)
  out.east.normalize()
  out.south.crossVectors(out.east, out.up).normalize()
  return out
}

const m4 = new THREE.Matrix4()
/** The rotation taking the world's axes (x, y, z) to the frame's (east, up, south). */
export function frameQuaternion(f: Frame, out = new THREE.Quaternion()) {
  return out.setFromRotationMatrix(m4.makeBasis(f.east, f.up, f.south))
}

/** Unit direction (from the centre) of world point p. */
export const dirOf = (p: THREE.Vector3, out = new THREE.Vector3()) => out.copy(p).sub(CENTRE).normalize()

/** Height of the ground (m above the datum sphere) under world point p. */
export function groundHeight(p: THREE.Vector3, minFeature = 0.45) {
  const d = dirOf(p, tmp)
  return heightAtDir(d.x, d.y, d.z, minFeature)
}
const tmp = new THREE.Vector3()

/** The ground point straight below (or above) world point p. */
export function groundPoint(p: THREE.Vector3, out = new THREE.Vector3(), minFeature = 0.45) {
  const d = dirOf(p, out)
  const h = heightAtDir(d.x, d.y, d.z, minFeature)
  return out.multiplyScalar(PLANET_R + h).add(CENTRE)
}

/** How far world point p is above the ground (m, along the local up). */
export function altitude(p: THREE.Vector3, minFeature = 0.45) {
  if (isDeep(p.x, p.y, p.z)) return Infinity // (the surface's ground is nothing to the caves)
  return p.distanceTo(CENTRE) - PLANET_R - groundHeight(p, minFeature)
}

/** Lifts world point p (in place) to at least `clearance` m above the ground. */
export function keepAbove(p: THREE.Vector3, clearance: number, minFeature = 1) {
  const r = p.distanceTo(CENTRE)
  const ground = PLANET_R + groundHeight(p, minFeature)
  // (far under the surface — the hollow inside the moon, past the cave: docs/HOLLOW-MOON.md — the surface's
  // ground isn't this point's ground: left alone. Lifted to it, the camera went up through the crust.)
  if (r < ground - 6) return p
  const floor = ground + clearance
  if (r < floor)
    p.sub(CENTRE)
      .multiplyScalar(floor / r)
      .add(CENTRE)
  return p
}

/** Great-circle distance (m, along the datum sphere) between world points a and b. */
export function arcDistance(a: THREE.Vector3, b: THREE.Vector3) {
  const da = dirOf(a, tmp),
    db = dirOf(b, tmp2)
  return PLANET_R * Math.acos(THREE.MathUtils.clamp(da.dot(db), -1, 1))
}
const tmp2 = new THREE.Vector3()

/** A point given in "chart" metres from the landing point (x east, z south, along the ground) — how the
 * stations are laid out — on the datum sphere's surface direction (unit vector). */
export function chartDir(x: number, z: number, out = new THREE.Vector3()) {
  const d = Math.hypot(x, z)
  if (d < 1e-9) return out.set(0, 1, 0)
  const a = d / PLANET_R
  return out.set((x / d) * Math.sin(a), Math.cos(a), (z / d) * Math.sin(a))
}

/** The ground point (world) at chart position (x, z), plus `lift` m. */
export function chartPoint(x: number, z: number, lift = 0, out = new THREE.Vector3()) {
  const d = chartDir(x, z, out)
  const h = heightAtDir(d.x, d.y, d.z, 0.45)
  return out.multiplyScalar(PLANET_R + h + lift).add(CENTRE)
}

/** Heading (rad: 0 = east, counter-clockwise seen from above, as the rover's) of world direction v at p. */
export function headingAt(f: Frame, v: THREE.Vector3) {
  return Math.atan2(-v.dot(f.south), v.dot(f.east))
}

/** The world direction (along the ground at frame f) of heading h. */
export function headingDir(f: Frame, h: number, out = new THREE.Vector3()) {
  return out.copy(f.east).multiplyScalar(Math.cos(h)).addScaledVector(f.south, -Math.sin(h))
}

/** Bearing (° from north through east) from the frame's origin to world point t (for the compass). */
export function bearingTo(f: Frame, from: THREE.Vector3, t: THREE.Vector3) {
  tmp.copy(t).sub(from)
  return ((Math.atan2(tmp.dot(f.east), -tmp.dot(f.south)) * 180) / Math.PI + 360) % 360
}
