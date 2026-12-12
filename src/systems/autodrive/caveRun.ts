import * as THREE from 'three'
import { create } from 'zustand'
import { mouthFrame } from '../../experience/cave/CaveMouth'

/**
 * The cave run (Y): autodrive straight to the cave mouth in the hidden crater (experience/cave/CaveMouth.tsx)
 * at 60 km/h and in through the arch, where the lift takes over (CaveDirector.tsx). The route guide leads to
 * a point on the arch's centreline in front of it (APPROACH m south); from there the pilot follows the
 * centreline in, easing to ENTRY_SPEED. Any driving key, Q, or Y again hands control back.
 */
export const useCaveRun = create<{ on: boolean; set: (on: boolean) => void }>((set) => ({ on: false, set: (on) => set({ on }) }))

export const CAVE_RUN_SPEED = 60 / 3.6 // m/s
/** How fast it goes in through the arch (m/s). */
export const ENTRY_SPEED = 6
const APPROACH = 26 // m south of the arch, on its centreline

let frame: ReturnType<typeof mouthFrame> | null = null
const inv = new THREE.Quaternion()
const mf = () => {
  if (!frame) {
    frame = mouthFrame()
    inv.copy(frame.q).invert()
  }
  return frame
}

/** A point in the mouth's frame (x east, y up, z south) to world. */
export function mouthToWorld(x: number, y: number, z: number, out = new THREE.Vector3()) {
  const m = mf()
  return out.set(x, y, z).applyQuaternion(m.q).add(m.origin)
}
/** A world point to the mouth's frame. */
export function worldToMouth(p: THREE.Vector3, out = new THREE.Vector3()) {
  mf()
  return out.copy(p).sub(frame!.origin).applyQuaternion(inv)
}

let approach: THREE.Vector3 | null = null
/** Where the route leads: in front of the arch. */
export const caveApproach = () => approach ?? (approach = mouthToWorld(0, 0, APPROACH))
