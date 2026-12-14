import * as THREE from 'three'
import { CRACK } from '../../content/villages'
import { chartDir, CENTRE, groundPoint } from '../world/planet'
import { heightAtDir, PLANET_R } from '../terrain/heightfield'

/**
 * The Crack (docs/MINI-WORKERS.md section 6): the mini workers' way down to their temple, on the open ground at
 * chart (−90, 450). A dais of black rock 9.5 m high, crowned by broken slabs, with a causeway climbing to it
 * from the south between two rows of monoliths; in the dais's middle the bore, and in it a platform: the second
 * lift (cave/lift.ts), down to the Crack Foot (cave/layout.ts CRACK_PAD).
 *
 * Its frame, as the cave mouth's: x east, y up, z south, origin on the ground at the Crack. The platform sits at
 * (0, CRACK_H, 0), the causeway runs out along +z.
 */
export const CRACK_H = 9.5
export const DAIS_R = 10
export const RAMP_W = 3.2 // half-width
export const RAMP_SLOPE = Math.tan((11 * Math.PI) / 180)
export const RAMP_LEN = CRACK_H / RAMP_SLOPE
/** Where the causeway meets the dais (local z) and the ground (local z). */
export const RAMP_TOP_Z = DAIS_R - 1.2
export const RAMP_FOOT_Z = RAMP_TOP_Z + RAMP_LEN

let frame: { origin: THREE.Vector3; q: THREE.Quaternion } | null = null
/** The Crack's frame in world space (origin on the ground, rotation from the local axes). */
export function crackFrame() {
  if (!frame) {
    const d = chartDir(CRACK.x, CRACK.z)
    const origin = d.clone().multiplyScalar(PLANET_R + heightAtDir(d.x, d.y, d.z, 0.45)).add(CENTRE)
    const up = d.clone()
    // east: the chart's +x carried onto the sphere (as chartDir does), south: east × up… (x east, y up, z south)
    const e = chartDir(CRACK.x + 1, CRACK.z).sub(chartDir(CRACK.x, CRACK.z))
    e.addScaledVector(up, -e.dot(up)).normalize()
    const s = new THREE.Vector3().crossVectors(e, up).normalize()
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, up, s))
    frame = { origin, q }
  }
  return frame
}

const qi = new THREE.Quaternion()
/** Local (Crack frame) → world. */
export function crackToWorld(x: number, y: number, z: number, out = new THREE.Vector3()) {
  const f = crackFrame()
  return out.set(x, y, z).applyQuaternion(f.q).add(f.origin)
}
/** World → local (Crack frame). */
export function worldToCrack(p: THREE.Vector3, out = new THREE.Vector3()) {
  const f = crackFrame()
  return out.copy(p).sub(f.origin).applyQuaternion(qi.copy(f.q).invert())
}

/** The ground's height in the Crack's frame at local (x, z) (the moon curves away: ~2 m over the causeway). */
export function groundY(x: number, z: number) {
  return worldToCrack(groundPoint(crackToWorld(x, 0, z))).y
}
let footY: number | null = null
/** The causeway's surface height (local y) at local z, or null off it; the dais's top within its rim. */
export function causewayY(x: number, z: number): number | null {
  if (Math.hypot(x, z) < DAIS_R - 0.3) return CRACK_H
  if (Math.abs(x) > RAMP_W + 0.3 || z < RAMP_TOP_Z - 0.5 || z > RAMP_FOOT_Z) return null
  if (footY === null) footY = groundY(0, RAMP_FOOT_Z) - 0.25
  const k = Math.max(0, (z - RAMP_TOP_Z) / (RAMP_FOOT_Z - RAMP_TOP_Z))
  return CRACK_H + (footY - CRACK_H) * k
}

/**
 * The minis' stair (CrackGate.tsx draws it, systems/crowd/ritual.ts walks them through it): a stone stair-house on
 * the dais's far side from the causeway, its door toward the bore, steps going down from the door into the dark —
 * their own way down to the Hall (the lift is the rover's). Local frame: door at z = DOOR_Z, back wall at BACK_Z.
 */
export const STAIR = { door: -5.0, back: -8.35, w: 1.1, x: 1.45 }
/** How far down the stair (local y) at local z: level to a stride inside the door, then down ~0.9 m a metre. */
export function stairY(z: number) {
  return CRACK_H - Math.max(0, -z + STAIR.door - 0.6) * 0.9
}
/** Whether local (x, z) is on the stair, inside its house. */
export function onStair(x: number, z: number) {
  return Math.abs(x) < STAIR.w + 0.2 && z < STAIR.door && z > STAIR.back
}
