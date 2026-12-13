import * as THREE from 'three'
import { groundPoint } from '../world/planet'
import { mouthToWorld, worldToMouth } from '../../systems/autodrive/caveRun'
import { mouthFrame } from './CaveMouth'

/**
 * The lift between the surface and the caves, as one ride (CaveDirector.tsx drives it, LiftShaft.tsx draws it):
 * a steel platform set in the floor of the cave's mouth sinks with the rover into a shaft under it, lamp rings
 * sliding up past; while the caves are built (that is the loading) the shaft runs on, its walls looping past the
 * rover; once they're ready the ride crosses, unseen, into the caves' own shaft (the same radius, the same lamps)
 * and the platform sets down on the pad at the Shaft Foot. Coming back up is the same ride reversed, the platform
 * turning on the way so the rover faces out of the mouth at the top. No cut, no black: one shot.
 */
export const PLATFORM_R = 3.3
/** Where the platform sits in the mouth (its frame: x east, y up, z south; the bore runs in along −z). */
export const MOUTH_PAD_Z = -5.5
/** How far the platform really sinks under the mouth before the shaft starts looping past (m). */
export const DEPTH_A = 22
/** How high above the pad, in the caves' shaft, the ride crosses over (m). */
export const SWAP_H = 40
/** The rover's origin over the deck (m), standing on its wheels. */
export const ROVER_H = 0.62

type Layout = typeof import('./layout')

export const lift = {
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

let mouth: { origin: THREE.Vector3; q: THREE.Quaternion; floorY: number } | null = null
/** The mouth's frame, and the floor's height (its y) where the platform sits. */
export function liftMouth() {
  if (!mouth) {
    const m = mouthFrame()
    const g = groundPoint(mouthToWorld(0, 0, MOUTH_PAD_Z))
    mouth = { origin: m.origin, q: m.q, floorY: worldToMouth(g).y + 0.04 }
  }
  return mouth
}

const Y = new THREE.Vector3(0, 1, 0)
const qy = new THREE.Quaternion()
/** The platform's world pose from the lift's state (idempotent; call before reading lift.pos / lift.q). */
export function updateLift() {
  qy.setFromAxisAngle(Y, lift.yaw)
  if (lift.where === 'mouth' || !lift.lay) {
    const m = liftMouth()
    mouthToWorld(0, m.floorY - lift.depth, MOUTH_PAD_Z, lift.pos)
    lift.q.copy(m.q).multiply(qy)
    lift.carriageQ.copy(m.q).multiply(qy.setFromAxisAngle(Y, lift.railMouth))
  } else {
    const { U0, LIFT_PAD } = lift.lay
    lift.pos.set(U0[0] + LIFT_PAD.x, U0[1] + LIFT_PAD.y + 0.08 + lift.h, U0[2] + LIFT_PAD.z)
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
