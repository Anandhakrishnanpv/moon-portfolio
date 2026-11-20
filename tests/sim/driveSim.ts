import RAPIER from '@dimforge/rapier3d-compat'
import { createRockerBogie } from '../../src/experience/rover/rockerBogie'
import * as THREE from 'three'
import { GroundTracker } from '../../src/experience/physics/groundPatch'
import { createVehicle, drive, steering, type DriveInput, type WheelDef } from '../../src/experience/rover/vehicle'
import { CHASSIS_COLLIDERS } from '../../src/experience/rover/chassis'
import { MOON_GRAVITY } from '../../src/experience/world/constants'
import { ROVER_LENGTH_M } from '../../src/experience/rover/roverParts'
import { altitude, chartPoint, frameAt, frameQuaternion } from '../../src/experience/world/planet'

/** The rocker-bogie linkage on (the game's setup); `SIM_RB=0` drives the old independent springs for comparison. */
export const ROCKER_BOGIE = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SIM_RB !== '0'
// (Experiments: SIM_MID=fixed|front|ackermann sets how the middle wheels steer: vehicle.ts steering.middle.)
const SIM_MID = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SIM_MID
if (SIM_MID === 'fixed' || SIM_MID === 'front' || SIM_MID === 'ackermann' || SIM_MID === 'speed') steering.middle = SIM_MID
const SIM_LOCK = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SIM_LOCK)
if (SIM_LOCK > 0) steering.lockScale = SIM_LOCK

/** A headless drive on the little moon: the same ground, chassis and vehicle code as the app, at 60 Hz. */
const S = ROVER_LENGTH_M / 0.98
export const SIM_WHEELS: WheelDef[] = [
  { x: 0.413 * S, y: 0.074 * S, z: -0.15 * S, steer: 1 },
  { x: 0.413 * S, y: 0.074 * S, z: 0.15 * S, steer: 1 },
  { x: -0.035 * S, y: 0.076 * S, z: -0.15 * S, steer: 0 },
  { x: -0.035 * S, y: 0.076 * S, z: 0.15 * S, steer: 0 },
  { x: -0.411 * S, y: 0.076 * S, z: -0.15 * S, steer: -1 },
  { x: -0.411 * S, y: 0.076 * S, z: 0.15 * S, steer: -1 },
]

export interface SimRow {
  t: number
  x: number
  y: number
  z: number
  v: number
  up: number // chassis up · the local vertical
  clear: number // height above the ground
  contacts: number
}

/**
 * Drives `script` for `seconds` from chart position `at` (metres east and south of the landing point,
 * along the ground), facing `heading` (rad in the local frame, counter-clockwise from east).
 */
export async function simulate(
  script: (t: number) => DriveInput,
  seconds: number,
  at: [number, number] = [0, 0],
  sample = 0.5,
  rocks = true,
  probe?: (t: number, vc: RAPIER.DynamicRayCastVehicleController) => void,
  heading = 0,
) {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 }) // (gravity toward the moon's centre: vehicle.ts)
  world.timestep = 1 / 60
  const ground = new GroundTracker(RAPIER, world, rocks)
  const start = chartPoint(at[0], at[1], 0.4)
  ground.update(start)
  const q = frameQuaternion(frameAt(start)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading))
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, start.y, start.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setCcdEnabled(true),
  )
  for (const c of CHASSIS_COLLIDERS)
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(...c.half)
        .setTranslation(...c.at)
        .setMass(c.mass),
      body,
    )
  const vc = createVehicle(world, body, SIM_WHEELS, MOON_GRAVITY)
  const state = { steer: 0, flipped: 0, rb: ROCKER_BOGIE ? createRockerBogie(world, SIM_WHEELS, MOON_GRAVITY) : undefined }
  const log: SimRow[] = []
  const p = new THREE.Vector3(),
    cu = new THREE.Vector3(),
    qq = new THREE.Quaternion()
  let next = 0
  for (let k = 0; k <= seconds * 60; k++) {
    const t = k / 60
    const b = body.translation()
    ground.update(b)
    drive(vc, SIM_WHEELS, script(t), state, 1 / 60)
    world.step()
    probe?.(t, vc)
    if (t >= next) {
      next += sample
      const bt = body.translation(),
        r = body.rotation()
      p.set(bt.x, bt.y, bt.z)
      cu.set(0, 1, 0).applyQuaternion(qq.set(r.x, r.y, r.z, r.w))
      let contacts = 0
      for (let i = 0; i < 6; i++) if (vc.wheelIsInContact(i)) contacts++
      log.push({ t, x: p.x, y: p.y, z: p.z, v: vc.currentVehicleSpeed(), up: cu.dot(frameAt(p).up), clear: altitude(p), contacts })
    }
  }
  world.free()
  return log
}
