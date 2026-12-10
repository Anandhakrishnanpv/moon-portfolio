import type RAPIER from '@dimforge/rapier3d-compat'
import type { RockerBogie } from './rockerBogie'
import { heightAtDir, PLANET_R } from '../terrain/heightfield'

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
 *    ground (GRIP_GRAVITY), growing with speed (downforce) and still pressing while the wheels are just
 *    off the ground over a small crest (terrain following), so it stays planted and can brake at speed.
 *    In the air it's lunar gravity alone, so real jumps still float.
 *  - Anti-roll bars link each axle's left and right springs: flat through turns, still free over rocks.
 *  - Long-travel suspension (13 cm droop, 27 cm bump) with soft compression that soaks up bumps at speed
 *    and firmer rebound so it doesn't pogo.
 *  - Quick, speed-sensitive steering: front and rear corners (the rear counter-steering at walking pace),
 *    and the middle wheels joining in by the turn's geometry at turbo speeds (steering.middle); drive
 *    force fades in near top speed.
 *  - The moon is a little sphere: gravity pulls toward its centre (applied here each step; the physics
 *    world itself has none), and "level" means square to the local vertical.
 */
export const GRIP_GRAVITY = 4.2 // m/s²: effective gravity while the wheels are on the ground
const AIR = { level: 6, damp: 3 }
const MOON_G = 1.62 // m/s² // air control: rad/s² per unit tilt toward level, 1/s damping of roll and pitch

export const VEHICLE = {
  mass: 620, // kg: the rover (drawn 3.6 m long) with its payload and a suited astronaut
  wheelRadius: 0.28, // m (the model's wheels, 0.56 m across)
  // The ray-cast wheel only finds the ground within its rest length, so a wheel can droop just as far as
  // the spring sags (Rapier's springs have no preload): with a stiff spring (8, 9 cm of droop) the wheels
  // left the ground over every 10 cm dip at speed, and with them went the grip force and the brakes. A
  // softer spring droops 13 cm; the longer rest length and travel keep the full bump stroke.
  restLength: 0.5, // m: suspension rest length (the spring top sits higher; the wheel is where modelled)
  maxTravel: 0.4, // m: long travel, so the wheels follow the ground and the body stays level
  stiffness: 5.5, // suspension spring, per unit chassis mass (Rapier/Bullet convention): sag ≈ 13 cm
  compression: 1.2, // damping while compressing: soft, so a bump at speed is soaked up, not a launch
  relaxation: 3.2, // damping while extending (firmer: no pogoing, and the spring can't throw it up)
  frictionSlip: 1.5, // longitudinal grip
  sideStiffness: 1.3,
  maxSteer: 0.55, // rad, corner wheels
  steerRate: 3.2, // rad/s the steering can move
  engine: 315, // N per wheel: ~3 m/s²
  turboEngine: 440, // (410 to 36 km/h; a little more for 40)
  topSpeed: 7, // m/s (25 km/h)
  turboSpeed: 40 / 3.6, // m/s: 40 km/h (36 until 2026-12-10, at the owner's request)
  reverseSpeed: 3,
  // Braking goes through the wheels' drive force, which Rapier limits by traction like any wheel force
  // (its own wheel brake isn't traction-limited: it stopped the rover abruptly and flipped it).
  brake: 450, // N per wheel (Space): ~4.4 m/s²
  rolling: 30, // N per wheel when coasting: wheel and drive losses (no air drag on the Moon)
  hold: 190, // Rapier wheel brake at a standstill: the motors hold the rover on a slope
  // The sideways acceleration the steering lock is limited to at speed, under the tipping point (with
  // the grip force and the anti-roll bars, ~3.4 m/s²).
  lateralGrip: 2.8,
  antiRoll: 4800, // N per m of left/right spring difference, per axle
  wheelbase: 3.07, // m, front to rear axle
  // Terrain following: the grip force keeps pressing while the chassis is within this height over the
  // ground with its wheels just off it (a small crest at speed), fading out above it. A real jump (the
  // ground falling away) leaves the band within a moment and floats in lunar gravity.
  followBand: 0.5, // m
  // Speed-sensitive grip force, like a racing car's downforce: m/s² per (m/s)² of ground speed, added
  // while the wheels touch or the chassis is in the band. 1.5 m/s² at 7 m/s, 3 m/s² at turbo 10 m/s.
  downforce: 0.03,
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
  /** Set by the reset button (O / D-pad down): righted on the next step, wherever it is (stuck, rolled). */
  reset?: boolean
  /** The rocker-bogie linkage (rockerBogie.ts): sets each wheel's reach from the ground under it. */
  rb?: RockerBogie
}

/**
 * A boost on top of the driver's input (the Moon Rally's power-ups, experience/race/Race.tsx): `top` m/s
 * added to the top speed, `force` × the drive force, while `until` (performance.now(), ms) is ahead; `slow`
 * caps the top speed while it lasts (hit by a rival's pulse or a mine).
 */
export const driveBoost = { top: 0, force: 1, until: 0, slow: 0, slowUntil: 0 }

/** How the middle wheels steer (see drive()). */
export const steering = { middle: 'ackermann' as 'fixed' | 'front' | 'ackermann' | 'speed', lockScale: 1 }

/** Applies the driver's input to the wheels for one physics step, then steps the vehicle. */
export function drive(vc: RAPIER.DynamicRayCastVehicleController, wheels: WheelDef[], input: DriveInput, state: DriveState, dt: number) {
  const v = vc.currentVehicleSpeed()
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0
  const boosted = driveBoost.until > nowMs
  const slowed = driveBoost.slowUntil > nowMs
  let top = (input.turbo ? VEHICLE.turboSpeed : VEHICLE.topSpeed) + (boosted ? driveBoost.top : 0)
  if (slowed) top = Math.min(top, driveBoost.slow)
  // Steering: rate-limited, and at speed limited to the lock whose turn the regolith can hold. The rear
  // corners counter-steer for tight turns at walking pace and straighten out by 3.5 m/s (rear steer at
  // speed makes a vehicle oversteer). The turn radius is R ≈ L / ((1 + r) tan δ), r the rear share;
  // keeping v²/R under the lateral grip gives δ ≤ atan(L·a / ((1 + r)·v²)). Past that it would slide.
  const rear = 1 - Math.max(0, Math.min(1, (Math.abs(v) - 1.5) / 2))
  const grip = Math.atan((VEHICLE.wheelbase * VEHICLE.lateralGrip) / ((1 + rear) * Math.max(v * v, 1e-3)))
  // ('speed' mode: the middle wheels join in at turbo speeds — see below — and with less scrub the rover
  // holds a tighter line there, so the grip-limited lock is allowed to grow with them.)
  // (The middle wheels steer by the turn's geometry at every speed — 'ackermann', the default; 'speed'
  // blended them in only at turbo, where they looked fixed in ordinary driving.)
  const turboBlend = Math.max(0, Math.min(1, (Math.abs(v) - 6) / 2.5))
  const midBlend = steering.middle === 'speed' ? turboBlend : steering.middle === 'fixed' ? 0 : 1
  const lockScale = steering.middle === 'speed' || steering.middle === 'ackermann' ? 1 + 1.2 * turboBlend : steering.lockScale
  const lock = Math.min(VEHICLE.maxSteer, Math.max(0.06, grip * lockScale))
  // Counter-steer into a slide, as a driver would: steer toward where the rover is actually going when
  // its velocity swings off its heading (a landing from a hop, a turn taken too fast).
  const body = vc.chassis()
  const q = body.rotation(),
    lv = body.linvel(),
    bp = body.translation()
  // The local vertical, and the chassis forward and velocity along the ground (square to it).
  const ul = Math.hypot(bp.x, bp.y + PLANET_R, bp.z)
  const ux = bp.x / ul,
    uy = (bp.y + PLANET_R) / ul,
    uz = bp.z / ul
  let fx = 1 - 2 * (q.y * q.y + q.z * q.z),
    fy = 2 * (q.x * q.y + q.w * q.z),
    fz = 2 * (q.x * q.z - q.w * q.y) // chassis forward (world)
  const fu = fx * ux + fy * uy + fz * uz
  fx -= fu * ux
  fy -= fu * uy
  fz -= fu * uz
  const vu = lv.x * ux + lv.y * uy + lv.z * uz
  const gx = lv.x - vu * ux,
    gy = lv.y - vu * uy,
    gz = lv.z - vu * uz
  const speed = Math.hypot(gx, gy, gz)
  let slip = 0
  if (speed > 1.5 && Math.abs(v) > 0.5) {
    // Signed angle from heading to velocity, positive when the velocity points to the rover's left
    // (counter-clockwise about the local vertical).
    const cx = fy * gz - fz * gy,
      cy = fz * gx - fx * gz,
      cz = fx * gy - fy * gx
    slip = Math.atan2(cx * ux + cy * uy + cz * uz, fx * gx + fy * gy + fz * gz) * Math.sign(v)
    if (v < 0) slip = Math.atan2(Math.sin(slip + Math.PI), Math.cos(slip + Math.PI))
  }
  // The assist is added to the driver's steering, never in place of it (taking the wheel away mid-slide
  // was what made the rover feel uncontrollable at speed), and gives way as the driver steers harder.
  const assist = Math.abs(slip) > 0.06 ? Math.max(-0.3, Math.min(0.3, slip * 0.9)) * (1 - 0.6 * Math.abs(input.steer)) : 0
  const target = Math.max(-VEHICLE.maxSteer, Math.min(VEHICLE.maxSteer, input.steer * lock + assist))
  // Speed-sensitive steering speed: quick at walking pace, smooth at turbo (a key tap doesn't jerk it).
  const rate = VEHICLE.steerRate / (1 + 0.14 * Math.abs(v))
  // (returning toward centre is always quick: letting go straightens the wheels at once)
  const centring = Math.abs(target) < Math.abs(state.steer) && Math.sign(target - state.steer) === -Math.sign(state.steer)
  const maxStep = (assist !== 0 || centring ? 2.4 : 1) * rate * dt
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
      force = t * (input.turbo || boosted ? VEHICLE.turboEngine : VEHICLE.engine) * fade * (boosted ? driveBoost.force : 1)
    }
  }
  if (input.brake) force = against(VEHICLE.brake)
  if (slowed && Math.abs(v) > top + 0.3) force = against(VEHICLE.brake * 0.6) // (stunned: the motors drag it down)
  if ((input.brake || t === 0) && Math.abs(v) < 0.3) {
    // Parked: the motors hold it (no coasting drag, which flips sign about zero and rocks it).
    brake = VEHICLE.hold
    force = 0
  }
  // The middle wheels (steering.middle): fixed, as on the Mars rovers; or steered like the front ones; or
  // at the angle the turn's geometry asks of them (Ackermann: the turning centre lies on the line through
  // xc, between the axles as the rear share r goes from 1 to 0; each wheel's angle is proportional to its
  // distance ahead of that line).
  let xf = 0,
    xr = 0,
    nf = 0,
    nr = 0
  for (const w of wheels)
    if (w.steer > 0) {
      xf += w.x
      nf++
    } else if (w.steer < 0) {
      xr += w.x
      nr++
    }
  xf /= Math.max(1, nf)
  xr /= Math.max(1, nr)
  const xc = (xr + rear * xf) / (1 + rear)
  for (const [i, w] of wheels.entries()) {
    const mid = steering.middle === 'front' ? 1 : ((w.x - xc) / (xf - xc)) * midBlend
    vc.setWheelSteering(i, (w.steer < 0 ? -rear : w.steer > 0 ? 1 : mid) * state.steer)
    vc.setWheelEngineForce(i, force)
    vc.setWheelBrake(i, brake)
  }
  state.rb?.step(vc, dt)
  groundForces(vc, wheels, dt)
  stability(vc, wheels, state.steer, input.steer, (1 + rear) / VEHICLE.wheelbase, dt)
  vc.updateVehicle(dt)
  recover(vc.chassis(), state, dt)
}

/**
 * Stability control, as a modern car's (and a racing game's) has: from ~3 m/s, with wheels on the ground,
 *  - yaw: the rover's turn rate is pulled toward the one its steering asks for (v·tan δ·k, k = (1 + r)/L
 *    for the rear share r), capped by what the grip can hold (a/v). Wheel straight, that's no turn at all:
 *    the yaw wobble after a lane change dies out instead of swinging on; turned in too far, a spin is caught.
 *  - sideslip: the sideways slide over the ground is bled off a little each step (the grip the tyres would
 *    find), so the rover goes where it points.
 * Both act on the chassis directly, in proportion to the share of wheels on the ground, and fade in with
 * speed so manoeuvring at walking pace is untouched. In the air there's no correction (jumps stay free).
 */
export const STABILITY = { yaw: 5, slip: 1.6, on: true }
function stability(vc: RAPIER.DynamicRayCastVehicleController, wheels: WheelDef[], steer: number, driver: number, k: number, dt: number) {
  if (!STABILITY.on) return
  let on = 0
  for (let i = 0; i < wheels.length; i++) if (vc.wheelIsInContact(i)) on++
  const body = vc.chassis()
  const v = vc.currentVehicleSpeed()
  const bp = body.translation()
  const ul = Math.hypot(bp.x, bp.y + PLANET_R, bp.z)
  const ux = bp.x / ul,
    uy = (bp.y + PLANET_R) / ul,
    uz = bp.z / ul
  const m = body.mass()
  const w = body.angvel()
  const yaw = w.x * ux + w.y * uy + w.z * uz
  const inertia0 = (m * (3.6 * 3.6 + 1.9 * 1.9)) / 12
  // In the air (or on one wheel, launched off a crater's rim): the spin is damped gently (1.2/s), so the
  // rover lands pointing roughly where it took off instead of spinning broadside into a skid (owner's
  // recording, 2026-12-10). Tumbling end over end stays free.
  if (on < 2) {
    const tj = -inertia0 * Math.min(1, 1.2 * dt) * yaw
    body.applyTorqueImpulse({ x: ux * tj, y: uy * tj, z: uz * tj }, true)
    return
  }
  // (faded in by the speed over the ground, not along the rover's axis: sliding broadside the forward speed
  // is near zero, and the correction switched itself off just when it was needed)
  const lv0 = body.linvel()
  const vu = lv0.x * ux + lv0.y * uy + lv0.z * uz
  const ground = Math.hypot(lv0.x - vu * ux, lv0.y - vu * uy, lv0.z - vu * uz)
  const fade = Math.max(0, Math.min(1, (Math.max(Math.abs(v), ground) - 2) / 2.5)) * Math.min(1, (on + 1) / wheels.length)
  if (fade <= 0) return
  // Yaw.
  const cap = (VEHICLE.lateralGrip * 1.6) / Math.max(Math.abs(v), 0.5)
  const want = Math.max(-cap, Math.min(cap, v * Math.tan(steer) * k))
  const inertia = inertia0 // about the vertical, as a 3.6 × 1.9 m slab
  // (holding a straight line, wheel centred, the heading is held harder: bumps don't twitch it)
  const gain = STABILITY.yaw * (Math.abs(driver) < 0.1 ? 2.2 : 1)
  const tj = inertia * Math.min(1 / dt, gain) * (want - yaw) * fade * dt
  body.applyTorqueImpulse({ x: ux * tj, y: uy * tj, z: uz * tj }, true)
  // Sideslip.
  const q = body.rotation()
  let rx = 2 * (q.x * q.z + q.w * q.y),
    ry = 2 * (q.y * q.z - q.w * q.x),
    rz = 1 - 2 * (q.x * q.x + q.y * q.y) // chassis right (+z), world
  const ru = rx * ux + ry * uy + rz * uz
  rx -= ru * ux
  ry -= ru * uy
  rz -= ru * uz
  const rl = Math.hypot(rx, ry, rz) || 1
  const lv = body.linvel()
  const side = (lv.x * rx + lv.y * ry + lv.z * rz) / rl
  const sj = -m * side * Math.min(1, STABILITY.slip * fade * dt)
  body.applyImpulse({ x: (rx / rl) * sj, y: (ry / rl) * sj, z: (rz / rl) * sj }, true)
}

/** The grip force (pressing the chassis down in proportion to the wheels on the ground) and the anti-roll bars. */
function groundForces(vc: RAPIER.DynamicRayCastVehicleController, wheels: WheelDef[], dt: number) {
  const body = vc.chassis()
  const m = body.mass()
  let on = 0
  for (let i = 0; i < wheels.length; i++) if (vc.wheelIsInContact(i)) on++
  const q = body.rotation()
  // Gravity, toward the moon's centre (the physics world has none of its own).
  const bp = body.translation()
  const gl = Math.hypot(bp.x, bp.y + PLANET_R, bp.z)
  const lx = bp.x / gl,
    ly = (bp.y + PLANET_R) / gl,
    lz = bp.z / gl
  const gj = -m * MOON_G * dt
  body.applyImpulse({ x: lx * gj, y: ly * gj, z: lz * gj }, true)
  // Chassis up (the grip force acts along it, as a ground-normal load would).
  const ux = 2 * (q.x * q.y - q.w * q.z),
    uy = 1 - 2 * (q.x * q.x + q.z * q.z),
    uz = 2 * (q.y * q.z + q.w * q.x)
  if (on < 3) {
    // Air control: off the ground (a jump off a crest), roll and pitch are damped and eased back toward
    // level (square to the local vertical), as a driver balances a jump; spin about the vertical is left
    // alone. Lands on its wheels instead of tumbling.
    const w = body.angvel()
    // chassis up × local up: the axis that levels it (|·| = sin of the tilt)
    const ax = uy * lz - uz * ly,
      ay = uz * lx - ux * lz,
      az = ux * ly - uy * lx
    const k = on === 0 ? 1 : 0.5
    const damp = Math.max(0, 1 - AIR.damp * k * dt)
    const wv = w.x * lx + w.y * ly + w.z * lz // (the spin about the vertical is kept)
    const s = AIR.level * k * dt
    body.setAngvel(
      {
        x: lx * wv + (w.x - lx * wv) * damp + ax * s,
        y: ly * wv + (w.y - ly * wv) * damp + ay * s,
        z: lz * wv + (w.z - lz * wv) * damp + az * s,
      },
      true,
    )
  }
  // The grip force: in proportion to the wheels on the ground, or in full while the chassis is still
  // close over the ground (terrain following: its height over the drawn surface; the chassis origin
  // rests ~0.02 m up, and the band starts 0.1 m up), plus downforce growing with the square of the ground speed.
  const gap = gl - PLANET_R - heightAtDir(lx, ly, lz, 0.45)
  const near = Math.max(0, Math.min(1, 1 - (gap - 0.1) / VEHICLE.followBand))
  const share = Math.max(on / wheels.length, near)
  if (share === 0) return
  const lv = body.linvel()
  const vu = lv.x * lx + lv.y * ly + lv.z * lz
  const ground2 = Math.max(0, lv.x * lv.x + lv.y * lv.y + lv.z * lv.z - vu * vu)
  const j = -m * (GRIP_GRAVITY - MOON_G + VEHICLE.downforce * ground2) * share * dt
  if (on === 0) {
    // (wheels just off the ground: toward it, along the local vertical)
    body.applyImpulse({ x: lx * j, y: ly * j, z: lz * j }, true)
    return
  }
  if (ux * lx + uy * ly + uz * lz > 0.3) body.applyImpulse({ x: ux * j, y: uy * j, z: uz * j }, true)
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
    for (const [w, sgn] of [
      [wi, 1],
      [wheels[k], -1],
    ] as const) {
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
 * where it lies, facing the way it was heading — the one concession to playability. The reset button
 * (state.reset) does the same at once, upright or not: stuck in a hole, wedged, slid down a wall.
 */
function recover(body: RAPIER.RigidBody, state: DriveState, dt: number) {
  const q = body.rotation()
  const p = body.translation()
  const l = Math.hypot(p.x, p.y + PLANET_R, p.z)
  const ux = p.x / l,
    uy = (p.y + PLANET_R) / l,
    uz = p.z / l // the local vertical
  // chassis up · local up
  const up = 2 * (q.x * q.y - q.w * q.z) * ux + (1 - 2 * (q.x * q.x + q.z * q.z)) * uy + 2 * (q.y * q.z + q.w * q.x) * uz
  const lv = body.linvel()
  state.flipped = up < 0.35 && Math.hypot(lv.x, lv.y, lv.z) < 1 ? state.flipped + dt : 0
  if (state.flipped < 2.5 && !state.reset) return
  state.reset = false
  // Stand it up square to the local vertical, facing the way its forward (+x) points along the ground.
  let fx = 1 - 2 * (q.y * q.y + q.z * q.z),
    fy = 2 * (q.x * q.y + q.w * q.z),
    fz = 2 * (q.x * q.z - q.w * q.y)
  const fu = fx * ux + fy * uy + fz * uz
  fx -= fu * ux
  fy -= fu * uy
  fz -= fu * uz
  let fl = Math.hypot(fx, fy, fz)
  if (fl < 1e-3) {
    // (pointing straight up or down: any heading)
    fx = uy
    fy = -ux
    fz = 0
    fl = Math.hypot(fx, fy) || 1
  }
  fx /= fl
  fy /= fl
  fz /= fl
  // The chassis axes: x forward, y the local vertical, z = x × y.
  let rx = fy * uz - fz * uy,
    ry = fz * ux - fx * uz,
    rz = fx * uy - fy * ux
  // Deep inside the hollow moon (inner/plan.ts), the surface's ground means nothing: stood upright where it
  // is, a little above, to settle onto whatever it lay on.
  if (l < PLANET_R - 22) {
    body.setTranslation({ x: p.x + ux * 1.2, y: p.y + uy * 1.2, z: p.z + uz * 1.2 }, true)
    body.setRotation(quatFromBasis(fx, fy, fz, ux, uy, uz, rx, ry, rz), true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    state.flipped = 0
    return
  }
  // Set down on the ground itself, not just lifted from where the body lay: rolled on a slope or a crater
  // wall, the ground under the wheels stood higher than that, and the rover came back sunk into the hill.
  // The ground is sampled under its footprint; it's laid on the slope's plane (tilted at most 25°) and
  // placed just clear of the highest sample, to settle onto its wheels.
  const g = (a: number, b: number) => {
    const qx = p.x + fx * a + rx * b,
      qy = p.y + PLANET_R + fy * a + ry * b,
      qz = p.z + fz * a + rz * b
    const ql = Math.hypot(qx, qy, qz)
    const dx = qx / ql,
      dy = qy / ql,
      dz = qz / ql
    // (the higher of the ground as drawn and as the physics may cut it: never set down inside either)
    const r = PLANET_R + Math.max(heightAtDir(dx, dy, dz, 0.25), heightAtDir(dx, dy, dz, 0.25, 'render'))
    return [dx * r, dy * r - PLANET_R, dz * r]
  }
  const F = g(1.7, 0),
    B = g(-1.7, 0),
    L = g(0, -1.4),
    Rt = g(0, 1.4)
  // The slope's normal: (front − back) × (right − left), turned to point up.
  const ax = F[0] - B[0],
    ay = F[1] - B[1],
    az = F[2] - B[2]
  const bx = Rt[0] - L[0],
    by = Rt[1] - L[1],
    bz = Rt[2] - L[2]
  let nx = ay * bz - az * by,
    ny = az * bx - ax * bz,
    nz = ax * by - ay * bx
  let nl = Math.hypot(nx, ny, nz) || 1
  if (nx * ux + ny * uy + nz * uz < 0) nl = -nl
  nx /= nl
  ny /= nl
  nz /= nl
  // On a steep slope, turned to face straight up or down it (whichever is nearer its heading): set across
  // a crater wall it toppled sideways again at once; along it, it rolls down on its wheels.
  {
    const un = ux * nx + uy * ny + uz * nz
    let hx = ux - un * nx,
      hy = uy - un * ny,
      hz = uz - un * nz // uphill, in the slope
    const hl = Math.hypot(hx, hy, hz)
    if (hl > Math.sin((15 * Math.PI) / 180)) {
      const sgn = hx * fx + hy * fy + hz * fz >= 0 ? 1 : -1
      hx *= sgn / hl
      hy *= sgn / hl
      hz *= sgn / hl
      fx = hx
      fy = hy
      fz = hz
    }
  }
  const cosMax = Math.cos((25 * Math.PI) / 180)
  const c = nx * ux + ny * uy + nz * uz
  if (!(c >= cosMax)) {
    // (steeper than that, or degenerate: blend toward the vertical until it's 25° off it)
    const k = c > -0.99 ? Math.min(1, Math.max(0, (cosMax - c) / (1 - c + 1e-6))) : 1
    nx += (ux - nx) * k
    ny += (uy - ny) * k
    nz += (uz - nz) * k
    const l2 = Math.hypot(nx, ny, nz) || 1
    nx /= l2
    ny /= l2
    nz /= l2
  }
  // Forward along the slope, and the side axis again.
  const fn = fx * nx + fy * ny + fz * nz
  fx -= fn * nx
  fy -= fn * ny
  fz -= fn * nz
  fl = Math.hypot(fx, fy, fz) || 1
  fx /= fl
  fy /= fl
  fz /= fl
  rx = fy * nz - fz * ny
  ry = fz * nx - fx * nz
  rz = fx * ny - fy * nx
  // How high over the body's spot the highest ground under the footprint stands (along the new up).
  let top = -Infinity
  for (const s of [F, B, L, Rt, g(0, 0), g(1.7, -1.4), g(1.7, 1.4), g(-1.7, -1.4), g(-1.7, 1.4)])
    top = Math.max(top, (s[0] - p.x) * nx + (s[1] - p.y) * ny + (s[2] - p.z) * nz)
  const lift = top + 0.9 // (the spawn stands 0.35 over the ground; a little more, to settle onto the wheels)
  const rot = quatFromBasis(fx, fy, fz, nx, ny, nz, rx, ry, rz)
  body.setTranslation({ x: p.x + nx * lift, y: p.y + ny * lift, z: p.z + nz * lift }, true)
  body.setRotation(rot, true)
  body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  state.flipped = 0
}

/** The rotation whose x, y, z axes are the given (orthonormal) vectors. */
function quatFromBasis(xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, zx: number, zy: number, zz: number) {
  // Rotation matrix with the axes as columns: m00 = xx, m10 = xy, m20 = xz, m01 = yx, …
  const m00 = xx,
    m10 = xy,
    m20 = xz,
    m01 = yx,
    m11 = yy,
    m21 = yz,
    m02 = zx,
    m12 = zy,
    m22 = zz
  const tr = m00 + m11 + m22
  if (tr > 0) {
    const S = Math.sqrt(tr + 1) * 2
    return { w: 0.25 * S, x: (m21 - m12) / S, y: (m02 - m20) / S, z: (m10 - m01) / S }
  }
  if (m00 > m11 && m00 > m22) {
    const S = Math.sqrt(1 + m00 - m11 - m22) * 2
    return { w: (m21 - m12) / S, x: 0.25 * S, y: (m01 + m10) / S, z: (m02 + m20) / S }
  }
  if (m11 > m22) {
    const S = Math.sqrt(1 + m11 - m00 - m22) * 2
    return { w: (m02 - m20) / S, x: (m01 + m10) / S, y: 0.25 * S, z: (m12 + m21) / S }
  }
  const S = Math.sqrt(1 + m22 - m00 - m11) * 2
  return { w: (m10 - m01) / S, x: (m02 + m20) / S, y: (m12 + m21) / S, z: 0.25 * S }
}
