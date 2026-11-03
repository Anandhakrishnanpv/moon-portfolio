import type RAPIER from '@dimforge/rapier3d-compat'

/**
 * The rover as a six-wheel ray-cast vehicle (Rapier's DynamicRayCastVehicleController): a rigid chassis
 * on six sprung wheels whose rays find the ground, with traction, braking and four-wheel steering.
 *
 * Chassis space is the model's: +x forward, +y up, +z right, origin on the ground under the middle.
 *
 * Tuned to drive like an off-road game, on the Moon:
 *  - True lunar physics gives a sixth of Earth's grip (the wheels press with a sixth of the force), so it
 *    could only accelerate, brake and corner at ~1.4 m/s², and the narrow rover tipped at about the same.
 *    As in arcade off-road games, extra grip force presses the chassis down while its wheels are on the
 *    ground (GRIP_GRAVITY): firm traction and steering. In the air it's lunar gravity alone, so jumps
 *    still float.
 *  - Anti-roll bars link each axle's left and right springs: flat through turns, still free over rocks.
 *  - Long-travel suspension (22 cm) that soaks up bumps, firmer on rebound so it doesn't pogo.
 *  - Quick, speed-sensitive four-wheel steering; drive force fades in near top speed.
 */
export const GRIP_GRAVITY = 4.2 // m/s²: effective gravity while the wheels are on the ground
const AIR = { level: 6, damp: 3 } // air control: rad/s² per unit tilt toward level, 1/s damping of roll and pitch

export const VEHICLE = {
  mass: 450, // kg: the rover with its payload and a suited astronaut
  wheelRadius: 0.215, // m (the model's wheels, 0.43 m across)
  restLength: 0.3, // m: suspension rest length
  maxTravel: 0.22, // m: long travel, so the wheels follow the ground and the body stays level
  stiffness: 10, // suspension spring, per unit chassis mass (Rapier/Bullet convention): sag ≈ 7 cm
  compression: 2.4, // damping while compressing (takes the hit)
  relaxation: 3.4, // damping while extending (firmer: no pogoing)
  frictionSlip: 1.5, // longitudinal grip
  sideStiffness: 1.3,
  maxSteer: 0.55, // rad, corner wheels
  steerRate: 3.2, // rad/s the steering can move
  engine: 230, // N per wheel: ~3 m/s²
  turboEngine: 300,
  topSpeed: 7, // m/s (25 km/h)
  turboSpeed: 10, // m/s (36 km/h)
  reverseSpeed: 3,
  // Braking goes through the wheels' drive force, which Rapier limits by traction like any wheel force
  // (its own wheel brake isn't traction-limited: it stopped the rover abruptly and flipped it).
  brake: 330, // N per wheel (Space): ~4.4 m/s²
  rolling: 22, // N per wheel when coasting: wheel and drive losses (no air drag on the Moon)
  hold: 140, // Rapier wheel brake at a standstill: the motors hold the rover on a slope
  // The sideways acceleration the steering lock is limited to at speed, under the tipping point (with
  // the grip force and the anti-roll bars, ~3.4 m/s²).
  lateralGrip: 2.8,
  antiRoll: 3500, // N per m of left/right spring difference, per axle
  wheelbase: 2.36, // m, front to rear axle
}

export interface WheelDef {
  /** Wheel centre in chassis space (m), as modelled. */
  x: number
  y: number
  z: number
  /** +1 front corner (steers with the input), −1 rear corner (counter-steers at low speed), 0 fixed. */
  steer: 1 | -1 | 0
}

/** Static sag of the springs under the rover's weight (m): where the wheels sit at rest. */
export function staticSag(gravity = GRIP_GRAVITY) {
  // Each of the six springs carries a sixth of the weight: k·m·sag = m·g/6 (with the grip force: the
  // rover stands on the ground).
  return Math.max(gravity, GRIP_GRAVITY) / (6 * VEHICLE.stiffness)
}

export function createVehicle(world: RAPIER.World, chassis: RAPIER.RigidBody, wheels: WheelDef[], gravity: number) {
  const vc = world.createVehicleController(chassis)
  vc.indexUpAxis = 1
  vc.setIndexForwardAxis = 0
  const sag = staticSag(gravity)
  for (const [i, w] of wheels.entries()) {
    // The spring's top sits so that, sagged under the rover's weight, the wheel is where it was modelled.
    vc.addWheel({ x: w.x, y: w.y + VEHICLE.restLength - sag, z: w.z }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, VEHICLE.restLength, VEHICLE.wheelRadius)
    vc.setWheelMaxSuspensionTravel(i, VEHICLE.maxTravel)
    vc.setWheelSuspensionStiffness(i, VEHICLE.stiffness)
    vc.setWheelSuspensionCompression(i, VEHICLE.compression)
    vc.setWheelSuspensionRelaxation(i, VEHICLE.relaxation)
    vc.setWheelFrictionSlip(i, VEHICLE.frictionSlip)
    vc.setWheelSideFrictionStiffness(i, VEHICLE.sideStiffness)
  }
  return vc
}

export interface DriveInput {
  throttle: number // −1…1
  steer: number // −1…1, positive = left
  turbo: boolean
  brake: boolean
}
export interface DriveState {
  steer: number // current corner-wheel angle (rad)
  flipped: number // seconds spent on its side or roof
}

/** Applies the driver's input to the wheels for one physics step, then steps the vehicle. */
export function drive(vc: RAPIER.DynamicRayCastVehicleController, wheels: WheelDef[], input: DriveInput, state: DriveState, dt: number) {
  const v = vc.currentVehicleSpeed()
  const top = input.turbo ? VEHICLE.turboSpeed : VEHICLE.topSpeed
  // Steering: rate-limited, and at speed limited to the lock whose turn the regolith can hold. The rear
  // corners counter-steer for tight turns at walking pace and straighten out by 3.5 m/s (rear steer at
  // speed makes a vehicle oversteer). The turn radius is R ≈ L / ((1 + r) tan δ), r the rear share;
  // keeping v²/R under the lateral grip gives δ ≤ atan(L·a / ((1 + r)·v²)). Past that it would slide.
  const rear = 1 - Math.max(0, Math.min(1, (Math.abs(v) - 1.5) / 2))
  const grip = Math.atan((VEHICLE.wheelbase * VEHICLE.lateralGrip) / ((1 + rear) * Math.max(v * v, 1e-3)))
  const lock = Math.min(VEHICLE.maxSteer, Math.max(0.06, grip))
  // Counter-steer into a slide, as a driver would: steer toward where the rover is actually going when
  // its velocity swings off its heading (a landing from a hop, a turn taken too fast).
  const body = vc.chassis()
  const q = body.rotation(),
    lv = body.linvel()
  const fx = 1 - 2 * (q.y * q.y + q.z * q.z),
    fz = 2 * (q.x * q.z - q.w * q.y) // chassis forward, on the ground
  const speed = Math.hypot(lv.x, lv.z)
  let slip = 0
  if (speed > 1.5 && Math.abs(v) > 0.5) {
    // Signed angle from heading to velocity, positive when the velocity points to the rover's left.
    slip = Math.atan2(fx * -lv.z + fz * lv.x, fx * lv.x + fz * lv.z) * Math.sign(v)
    if (v < 0) slip = Math.atan2(Math.sin(slip + Math.PI), Math.cos(slip + Math.PI))
  }
  const assist = Math.abs(slip) > 0.08 ? Math.max(-VEHICLE.maxSteer, Math.min(VEHICLE.maxSteer, slip * 1.2)) : 0
  const target = assist !== 0 ? assist : input.steer * lock
  const maxStep = (assist !== 0 ? 3 : 1) * VEHICLE.steerRate * dt
  state.steer += Math.max(-maxStep, Math.min(maxStep, target - state.steer))

  // Drive: push toward the speed limit and fade the force out as it's reached. Throttle against the
  // motion brakes first, and only reverses once nearly stopped.
  const t = input.throttle
  const against = (dir: number) => -Math.sign(v) * dir * Math.min(1, Math.abs(v) / 0.4) // a force opposing the motion
  let force = against(VEHICLE.rolling),
    brake = 0
  if (t !== 0) {
    if (Math.sign(v) !== Math.sign(t) && Math.abs(v) > 0.25) force = against(VEHICLE.brake)
    else {
      const limit = t > 0 ? top : VEHICLE.reverseSpeed
      const fade = Math.max(0, Math.min(1, (limit - Math.abs(v)) / 0.6))
      force = t * (input.turbo ? VEHICLE.turboEngine : VEHICLE.engine) * fade
    }
  }
  if (input.brake) force = against(VEHICLE.brake)
  if ((input.brake || t === 0) && Math.abs(v) < 0.3) {
    // Parked: the motors hold it (no coasting drag, which flips sign about zero and rocks it).
    brake = VEHICLE.hold
    force = 0
  }
  for (const [i, w] of wheels.entries()) {
    vc.setWheelSteering(i, (w.steer < 0 ? -rear : w.steer) * state.steer)
    vc.setWheelEngineForce(i, force)
    vc.setWheelBrake(i, brake)
  }
  groundForces(vc, wheels, dt)
  vc.updateVehicle(dt)
  recover(vc.chassis(), state, dt)
}

/** The grip force (pressing the chassis down in proportion to the wheels on the ground) and the anti-roll bars. */
function groundForces(vc: RAPIER.DynamicRayCastVehicleController, wheels: WheelDef[], dt: number) {
  const body = vc.chassis()
  const m = body.mass()
  let on = 0
  for (let i = 0; i < wheels.length; i++) if (vc.wheelIsInContact(i)) on++
  const q = body.rotation()
  // Chassis up (the grip force acts along it, as a ground-normal load would).
  const ux = 2 * (q.x * q.y - q.w * q.z),
    uy = 1 - 2 * (q.x * q.x + q.z * q.z),
    uz = 2 * (q.y * q.z + q.w * q.x)
  if (on < 3) {
    // Air control: off the ground (a jump off a crest), roll and pitch are damped and eased back toward
    // level, as a driver balances a jump; yaw is left alone. Lands on its wheels instead of tumbling.
    const w = body.angvel()
    const ax = -uz, // chassis up × world up: the axis that levels it (|·| = sin of the tilt)
      az = ux
    const k = on === 0 ? 1 : 0.5
    const damp = Math.max(0, 1 - AIR.damp * k * dt)
    body.setAngvel({ x: w.x * damp + ax * AIR.level * k * dt, y: w.y, z: w.z * damp + az * AIR.level * k * dt }, true)
  }
  if (on === 0) return
  if (uy > 0.3) {
    const j = -m * (GRIP_GRAVITY - 1.62) * (on / wheels.length) * dt
    body.applyImpulse({ x: ux * j, y: uy * j, z: uz * j }, true)
  }
  // Anti-roll: for each left/right pair, push the more compressed side's corner up and the other down.
  const p = body.translation()
  for (let i = 0; i < wheels.length; i++) {
    const wi = wheels[i]
    if (wi.z >= 0) continue // left wheels (−z) find their right partner
    let k = -1
    for (let j = 0; j < wheels.length; j++) if (wheels[j].z > 0 && (k < 0 || Math.abs(wheels[j].x - wi.x) < Math.abs(wheels[k].x - wi.x))) k = j
    if (k < 0 || !vc.wheelIsInContact(i) || !vc.wheelIsInContact(k)) continue
    const li = vc.wheelSuspensionLength(i) ?? 0,
      lk = vc.wheelSuspensionLength(k) ?? 0
    const f = VEHICLE.antiRoll * (lk - li) * dt // > 0: the left is more compressed
    for (const [w, sgn] of [[wi, 1], [wheels[k], -1]] as const) {
      // The wheel's mount, in world space (rotate the chassis-space offset).
      const lx = w.x,
        ly = w.y,
        lz = w.z
      const ix = q.w * lx + q.y * lz - q.z * ly,
        iy = q.w * ly + q.z * lx - q.x * lz,
        iz = q.w * lz + q.x * ly - q.y * lx,
        iw = -q.x * lx - q.y * ly - q.z * lz
      const wx = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
        wy = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
        wz = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x
      const j = sgn * f
      body.applyImpulseAtPoint({ x: ux * j, y: uy * j, z: uz * j }, { x: p.x + wx, y: p.y + wy, z: p.z + wz }, true)
    }
  }
}

/**
 * Rolled over: after 2.5 s on its side or roof (and nearly still), the rover is set back on its wheels
 * where it lies, facing the way it was heading — the one concession to playability.
 */
function recover(body: RAPIER.RigidBody, state: DriveState, dt: number) {
  const q = body.rotation()
  const up = 1 - 2 * (q.x * q.x + q.z * q.z) // chassis up · world up
  const lv = body.linvel()
  state.flipped = up < 0.35 && Math.hypot(lv.x, lv.y, lv.z) < 1 ? state.flipped + dt : 0
  if (state.flipped < 2.5) return
  // Heading: the chassis forward (+x) projected on the ground.
  const fx = 1 - 2 * (q.y * q.y + q.z * q.z),
    fz = 2 * (q.x * q.z - q.w * q.y)
  const yaw = Math.atan2(-fz, fx)
  const p = body.translation()
  body.setTranslation({ x: p.x, y: p.y + 1.2, z: p.z }, true)
  body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true)
  body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  state.flipped = 0
}
