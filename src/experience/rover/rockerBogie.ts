import RAPIER from '@dimforge/rapier3d-compat'
import { staticSag, VEHICLE, type WheelDef } from './vehicle'

/**
 * Rocker-bogie suspension, as on the Mars rovers this six-wheeled rover is modelled on.
 *
 * On each side a **rocker** pivots on the body: its front end carries the front wheel, its rear end the
 * **bogie**, which pivots there and carries the middle and rear wheels. The two rockers are joined across
 * the body by a **differential**, so when one side's rocker turns one way the other turns the other way and
 * the body takes the average: it stays level while the wheels climb. With no springs between them, all six
 * wheels stay on the ground over rocks and dips, each carrying a share of the weight.
 *
 * How it drives the physics: the rover is still Rapier's ray-cast vehicle (its tyres, grip and drive are
 * tuned and tested), but the wheels no longer hang on independent springs. Each step every wheel measures
 * the ground under it (a ray down the chassis from its mounting point); a small exact solve splits those
 * six heights into the body's own pose over the ground (height, pitch, roll: carried by the springs as
 * before) and the linkage's three angles (the differential and the two bogies). The linkage's share sets
 * each wheel's suspension rest length, so the wheel sits where the rocker and bogie put it: down into a
 * dip, up over a rock. The angles stop at the linkage's limits. The measurement doesn't depend on the
 * linkage (it's taken from the chassis), so there is no feedback loop to oscillate.
 *
 * Wheels in chassis space: +x forward, +z right; front wheels steer +1, rear −1, middle 0 (vehicle.ts).
 */

const DIFF_LIMIT = 0.38 // rad (±22°): the rockers' swing either way about level
const BOGIE_LIMIT = 0.5 // rad (±29°)
const RESPONSE = 0.035 // s: the linkage follows the ground this quickly (a steel linkage: nearly at once)
const RAY = 3 // m: ground further below a wheel than this is "in the air"

export interface RockerBogie {
  /** Sets the wheels' rest lengths from the ground under them; call before vc.updateVehicle. */
  step(vc: RAPIER.DynamicRayCastVehicleController, dt: number): void
  /** The linkage's angles now (rad): the differential (left rocker; the right is its negative) and the bogies. */
  angles: { diff: number; bogieL: number; bogieR: number }
}

export function createRockerBogie(world: RAPIER.World, wheels: WheelDef[], gravity: number): RockerBogie {
  const n = wheels.length
  const sag = staticSag(gravity)
  const rest = VEHICLE.restLength
  const D0 = rest - sag + VEHICLE.wheelRadius // from a wheel's mounting point to the ground, at rest on the flat
  const front = wheels.filter((w) => w.steer > 0)
  const mid = wheels.filter((w) => w.steer === 0)
  const rear = wheels.filter((w) => w.steer < 0)
  const avg = (ws: WheelDef[]) => ws.reduce((a, w) => a + w.x, 0) / Math.max(1, ws.length)
  const xF = avg(front),
    xM = avg(mid),
    xR = avg(rear)
  // Pivots: the bogie's halfway between the middle and rear axles (equal loads on them); the rocker's on
  // the body a quarter of the way from the middle axle to the front one.
  const xB = (xM + xR) / 2
  const xP = xM + (xF - xM) * 0.25

  // Each wheel's height (up, m) as a function of [h, pitch, roll, diff, bogieL, bogieR], small angles:
  //   h + pitch·x + roll·z                     — the body's pose over the ground (the springs carry it)
  //   + side·diff·(x − xP)  (front)            — the rocker turning about its pivot
  //   + side·diff·(xB − xP) + bogie·(x − xB)   — the bogie riding on the rocker's end and turning
  // (side +1 on the left, −1 on the right: the differential turns them opposite ways).
  const rows: number[][] = wheels.map((w) => {
    const side = w.z < 0 ? 1 : -1
    const onBogie = w.steer <= 0
    const rocker = side * (onBogie ? xB - xP : w.x - xP)
    return [1, w.x, w.z, rocker, onBogie && side > 0 ? w.x - xB : 0, onBogie && side < 0 ? w.x - xB : 0]
  })
  const inv = invert(rows)

  const e = new Float64Array(n)
  const angles = { diff: 0, bogieL: 0, bogieR: 0 }
  const dirCs = { x: 0, y: -1, z: 0 }
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })

  return {
    angles,
    step(vc, dt) {
      const body = vc.chassis()
      const t = body.translation(),
        q = body.rotation()
      // Chassis down in the world, tilted a hair (Rapier's heightfield can miss a ray exactly along its axis).
      const down = rotate(q, 0.0013, -1, 0.0009)
      dirCs.x = down.x
      dirCs.y = down.y
      dirCs.z = down.z
      let airborne = 0
      for (let i = 0; i < n; i++) {
        // (The mounting point's height in the chassis is fixed: rest − sag above the modelled wheel.)
        const w = rotate(q, wheels[i].x, wheels[i].y + rest - sag, wheels[i].z)
        ray.origin = { x: t.x + w.x, y: t.y + w.y, z: t.z + w.z }
        ray.dir = dirCs
        const hit = world.castRay(ray, RAY, true, undefined, undefined, undefined, body)
        if (!hit) airborne++
        e[i] = hit ? D0 - hit.timeOfImpact : D0 - RAY // + = the ground is higher than on the flat
      }
      // In the air the linkage hangs level (gravity on its links, the differential centred).
      let diff = 0,
        bL = 0,
        bR = 0
      if (airborne < n - 1) {
        // Solve the six heights for the pose and the linkage; keep only the linkage's part.
        diff = clamp(dot(inv[3], e), DIFF_LIMIT)
        bL = clamp(dot(inv[4], e), BOGIE_LIMIT)
        bR = clamp(dot(inv[5], e), BOGIE_LIMIT)
      }
      const k = 1 - Math.exp(-dt / RESPONSE)
      angles.diff += (diff - angles.diff) * k
      angles.bogieL += (bL - angles.bogieL) * k
      angles.bogieR += (bR - angles.bogieR) * k
      for (let i = 0; i < n; i++) {
        const r = rows[i]
        const lift = r[3] * angles.diff + r[4] * angles.bogieL + r[5] * angles.bogieR
        // Lifted by the linkage: a shorter reach to the ground; dropped: a longer one.
        vc.setWheelSuspensionRestLength(i, Math.max(0.12, rest - lift))
      }
    },
  }
}

const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v))
const dot = (a: number[], b: Float64Array) => a.reduce((s, v, i) => s + v * b[i], 0)

/** Rotates chassis-space (x, y, z) by quaternion q into world space. */
function rotate(q: { x: number; y: number; z: number; w: number }, x: number, y: number, z: number) {
  const ix = q.w * x + q.y * z - q.z * y,
    iy = q.w * y + q.z * x - q.x * z,
    iz = q.w * z + q.x * y - q.y * x,
    iw = -q.x * x - q.y * y - q.z * z
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  }
}

/** Inverse of a small square matrix (Gauss–Jordan with partial pivoting). */
function invert(m: number[][]): number[][] {
  const n = m.length
  const a = m.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r
    ;[a[c], a[p]] = [a[p], a[c]]
    const d = a[c][c]
    if (Math.abs(d) < 1e-9) throw new Error('rocker-bogie: wheel layout gives a singular linkage')
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = a[r][c]
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j]
    }
  }
  return a.map((r) => r.slice(n))
}
