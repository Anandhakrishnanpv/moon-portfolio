import * as THREE from 'three'
import { groundPoint } from '../world/planet'
import { mouthToWorld, worldToMouth } from '../../systems/autodrive/caveRun'
import { mouthFrame } from './CaveMouth'
import { COLLAR_R, MOUTH_PAD_Z } from './consts'
import { CRACK_H, crackFrame } from '../temple/crackPlace'
import { useCave } from '../../stores/cave'

/**
 * The lift between the surface and the caves, as one ride (CaveDirector.tsx drives it, LiftShaft.tsx draws it):
 * a steel platform set in the floor of the cave's mouth sinks with the rover into a shaft under it, lamp rings
 * sliding up past; while the caves are built (that is the loading) the shaft runs on, its walls looping past the
 * rover; once they're ready the ride crosses, unseen, into the caves' own shaft (the same radius, the same lamps)
 * and the platform sets down on the pad at the Shaft Foot. Coming back up is the same ride reversed, the platform
 * turning on the way so the rover faces out of the mouth at the top. No cut, no black: one shot.
 *
 * There are two ways down (`lift.gate`): the cave's mouth, to the Shaft Foot; and the Crack (temple/CrackGate.tsx),
 * the mini workers' way, to the Crack Foot by their temple. The same platform serves both: it is wherever the gate
 * in use is — below, the pad nearer the rover.
 */
export { PLATFORM_R } from './consts'
/** Where the platform sits in the mouth (its frame: x east, y up, z south; the bore runs in along −z). */
export { MOUTH_PAD_Z }
/** How far the platform really sinks under the mouth before the shaft starts looping past (m). */
export const DEPTH_A = 22
/** How high above the pad, in the caves' shaft, the ride crosses over (m). */
export const SWAP_H = 40
/** The rover's origin over the deck (m), standing on its wheels. */
export const ROVER_H = 0.62

type Layout = typeof import('./layout')

export const lift = {
  /** Which way down it serves (setGate). */
  gate: 'mouth' as 'mouth' | 'crack',
  /** Which shaft the platform is in. */
  where: 'mouth' as 'mouth' | 'cave',
  /** Under the mouth: how far it has sunk (m, ≤ DEPTH_A), and how far the looping walls have run past (m). */
  depth: 0,
  scroll: 0,
  /** In the caves: its height over the pad (m). */
  h: 0,
  /** The deck's turn about its axis (rad: it is a turntable), and the rails' turn in each shaft — the carriage under
   * the deck, its arms in the rails, keeps to them; carried across, the deck keeps its angle to the rails. */
  yaw: 0,
  railMouth: 0,
  railCave: 0,
  /** Moving: the lamps run brighter and the deck's ring chases. */
  moving: false,
  /** The caves' layout, once loaded (the cave side needs it). */
  lay: null as Layout | null,
  /** The platform's deck (its top, at the middle) and turn, world: updateLift() fills them. */
  pos: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  /** The carriage's turn (the rails' frame), world. */
  carriageQ: new THREE.Quaternion(),
}

type Gate = { origin: THREE.Vector3; q: THREE.Quaternion; floorY: number; padZ: number }
let mouth: Gate | null = null
let crack: Gate | null = null
/** A gate's frame (the mouth's, or the Crack's: x east, y up, z south), the floor's height (its y) where the platform
 * sits there, and the platform's place along its z. */
export function liftMouth(gate: 'mouth' | 'crack' = lift.gate): Gate {
  if (gate === 'crack') {
    if (!crack) {
      const f = crackFrame()
      crack = { origin: f.origin, q: f.q, floorY: CRACK_H + 0.04, padZ: 0 }
    }
    return crack
  }
  if (!mouth) {
    const m = mouthFrame()
    // (over the highest ground under the deck and its collar: level with the middle, a bump came up through it)
    let top = -Infinity
    for (let x = -COLLAR_R; x <= COLLAR_R; x += 0.6)
      for (let z = -COLLAR_R; z <= COLLAR_R; z += 0.6) if (Math.hypot(x, z) <= COLLAR_R) top = Math.max(top, worldToMouth(groundPoint(mouthToWorld(x, 0, MOUTH_PAD_Z + z))).y)
    mouth = { origin: m.origin, q: m.q, floorY: top + 0.03, padZ: MOUTH_PAD_Z }
  }
  return mouth
}
/** Switches the platform to a gate. */
export function setGate(g: 'mouth' | 'crack') {
  if (lift.gate === g) return
  lift.gate = g
  useCave.setState({ gate: g })
}
const qInv = new THREE.Quaternion()
/** A world point to a gate's frame. */
export function worldToGate(p: THREE.Vector3, gate: 'mouth' | 'crack', out = new THREE.Vector3()) {
  const m = liftMouth(gate)
  return out.copy(p).sub(m.origin).applyQuaternion(qInv.copy(m.q).invert())
}
/** The pad below for the gate in use (cave frame). */
export function cavePad(lay: Layout, gate: 'mouth' | 'crack' = lift.gate) {
  return gate === 'crack' ? lay.CRACK_PAD : lay.LIFT_PAD
}

/** Where the deck's top stands on a pad below (world). */
export function padDeck(lay: Layout, gate: 'mouth' | 'crack', out: THREE.Vector3) {
  const pad = cavePad(lay, gate)
  return out.set(lay.U0[0] + pad.x, lay.U0[1] + pad.y + 0.08, lay.U0[2] + pad.z)
}

const Y = new THREE.Vector3(0, 1, 0)
const qy = new THREE.Quaternion()
/** The platform's world pose from the lift's state (idempotent; call before reading lift.pos / lift.q). */
export function updateLift() {
  qy.setFromAxisAngle(Y, lift.yaw)
  if (lift.where === 'mouth' || !lift.lay) {
    const m = liftMouth()
    lift.pos.set(0, m.floorY - lift.depth, m.padZ).applyQuaternion(m.q).add(m.origin)
    lift.q.copy(m.q).multiply(qy)
    lift.carriageQ.copy(m.q).multiply(qy.setFromAxisAngle(Y, lift.railMouth))
  } else {
    padDeck(lift.lay, lift.gate, lift.pos).y += lift.h
    lift.q.copy(qy)
    lift.carriageQ.setFromAxisAngle(Y, lift.railCave)
  }
}

/** A point given in the platform's own frame (x, y up, z), to world. */
export function onPlatform(x: number, y: number, z: number, out: THREE.Vector3) {
  return out.set(x, y, z).applyQuaternion(lift.q).add(lift.pos)
}

const fw = new THREE.Vector3(),
  up = new THREE.Vector3(),
  sd = new THREE.Vector3(),
  M4 = new THREE.Matrix4()
/** The rover's rotation standing on the platform facing `psi` (rad, about its axis; 0 = its +x, π/2 = its −z). */
export function roverOnPlatform(psi: number, out: THREE.Quaternion) {
  fw.set(Math.cos(psi), 0, -Math.sin(psi)).applyQuaternion(lift.q)
  up.set(0, 1, 0).applyQuaternion(lift.q)
  sd.crossVectors(fw, up)
  return out.setFromRotationMatrix(M4.makeBasis(fw, up, sd))
}
