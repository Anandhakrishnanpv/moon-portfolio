import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { VEHICLE } from './vehicle'

/**
 * What each wheel is doing to the ground, after every physics step: where it touches, how hard it
 * presses, and how much of its grip it is using to drive or brake (along the wheel) and to turn (across
 * it). The dust and the tracks read this.
 */
export interface WheelContact {
  contact: boolean
  point: THREE.Vector3 // world
  forward: THREE.Vector3 // the wheel's rolling direction (world, horizontal-ish)
  right: THREE.Vector3
  load: number // N, pressing on the ground
  drive: number // N along `forward` on the rover: + drives forward, − brakes
  side: number // N along `right` on the rover (the ground turning it)
  grip: number // 0…1+: share of the available traction in use (≥ 1: slipping)
  speed: number // m/s of the rover along its heading
  susp: number // m: current spring length (the sounds read how fast it changes)
}

export const wheelContacts: WheelContact[] = Array.from({ length: 6 }, () => ({
  contact: false,
  point: new THREE.Vector3(),
  forward: new THREE.Vector3(1, 0, 0),
  right: new THREE.Vector3(0, 0, 1),
  load: 0,
  drive: 0,
  side: 0,
  grip: 0,
  speed: 0,
  susp: 0,
}))

/** What the driver (or the autopilot) asked for this step: the sounds read it. */
export const roverInput = { throttle: 0, brake: false, turbo: false }

const q = new THREE.Quaternion()
const up = new THREE.Vector3()

/** Reads the vehicle's wheels after a step of `dt` seconds. */
export function readWheels(vc: RAPIER.DynamicRayCastVehicleController, dt: number) {
  const r = vc.chassis().rotation()
  q.set(r.x, r.y, r.z, r.w)
  const v = vc.currentVehicleSpeed()
  for (let i = 0; i < wheelContacts.length; i++) {
    const w = wheelContacts[i]
    const load = vc.wheelSuspensionForce(i) ?? 0
    w.contact = vc.wheelIsInContact(i) && load > 1
    w.speed = v
    w.susp = vc.wheelSuspensionLength(i) ?? w.susp
    if (!w.contact) {
      w.load = w.drive = w.side = w.grip = 0
      continue
    }
    const cp = vc.wheelContactPoint(i)
    if (cp) w.point.set(cp.x, cp.y, cp.z)
    const steer = vc.wheelSteering(i) ?? 0
    w.forward.set(Math.cos(steer), 0, -Math.sin(steer)).applyQuaternion(q)
    w.right.crossVectors(w.forward, up.set(0, 1, 0).applyQuaternion(q)).normalize() // (square to the chassis)
    w.load = load
    // Rapier reports impulses per step; forces are impulse / dt.
    w.drive = (vc.wheelForwardImpulse(i) ?? 0) / dt
    w.side = (vc.wheelSideImpulse(i) ?? 0) / dt
    w.grip = Math.hypot(w.drive, w.side) / Math.max(1, VEHICLE.frictionSlip * load)
  }
}
