import RAPIER from '@dimforge/rapier3d-compat'
import { GroundTracker } from '../../src/experience/physics/groundPatch'
import { heightAt } from '../../src/experience/terrain/heightfield'
import { createVehicle, drive, type DriveInput, type WheelDef } from '../../src/experience/rover/vehicle'
import { CHASSIS_COLLIDERS } from '../../src/experience/rover/chassis'
import { MOON_GRAVITY } from '../../src/experience/world/constants'

/** A headless drive: the same ground, chassis and vehicle code as the app, stepped at 60 Hz. */
const S = 2.8 / 0.98
export const SIM_WHEELS: WheelDef[] = [
  { x: 0.413 * S, y: 0.074 * S, z: -0.15 * S, steer: 1 },
  { x: 0.413 * S, y: 0.074 * S, z: 0.15 * S, steer: 1 },
  { x: -0.035 * S, y: 0.076 * S, z: -0.15 * S, steer: 0 },
  { x: -0.035 * S, y: 0.076 * S, z: 0.15 * S, steer: 0 },
  { x: -0.411 * S, y: 0.076 * S, z: -0.15 * S, steer: -1 },
  { x: -0.411 * S, y: 0.076 * S, z: 0.15 * S, steer: -1 },
]

export async function simulate(
  script: (t: number) => DriveInput,
  seconds: number,
  at: [number, number] = [0, 0],
  sample = 0.5,
  rocks = true,
  probe?: (t: number, vc: RAPIER.DynamicRayCastVehicleController) => void,
  heading = 0, // rad, counter-clockwise from +x seen from above
) {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -MOON_GRAVITY, z: 0 })
  world.timestep = 1 / 60
  const ground = new GroundTracker(RAPIER, world, rocks)
  ground.update(at[0], at[1])
  const y0 = heightAt(at[0], at[1], 0.45)
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(at[0], y0 + 0.3, at[1])
      .setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) })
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
  const state = { steer: 0, flipped: 0 }
  const log: { t: number; x: number; y: number; z: number; v: number; up: number; clear: number; contacts: number }[] = []
  let next = 0
  for (let k = 0; k <= seconds * 60; k++) {
    const t = k / 60
    const b = body.translation()
    ground.update(b.x, b.z)
    drive(vc, SIM_WHEELS, script(t), state, 1 / 60)
    world.step()
    probe?.(t, vc)
    if (t >= next) {
      next += sample
      const p = body.translation(),
        q = body.rotation()
      const up = 1 - 2 * (q.x * q.x + q.z * q.z) // chassis up · world up
      let contacts = 0
      for (let i = 0; i < 6; i++) if (vc.wheelIsInContact(i)) contacts++
      log.push({ t, x: p.x, y: p.y, z: p.z, v: vc.currentVehicleSpeed(), up, clear: p.y - heightAt(p.x, p.z, 0.45), contacts })
    }
  }
  world.free()
  return log
}
