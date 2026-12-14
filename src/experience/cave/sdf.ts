import { CHAMBERS, CRACK_PAD, LIFT_PAD, TUNNELS, type Chamber } from './layout'
import { SHAFT_R } from './consts'

/**
 * The caves as a signed distance field: negative in the air of the chambers and tunnels, positive in the
 * rock (metres, near enough). The builder (build.ts) samples it on a 1 m grid and draws its zero surface.
 *
 * Each opening is a primitive — a chamber (an ellipsoid cut by a flat floor), a tunnel's stretch (an
 * elliptic tube cut by its sloping floor), the lift's shaft — and they are joined with a smooth minimum, so
 * a tunnel flares into a chamber as water-worn rock does. The walls and roofs are roughened by noise
 * (lumps, and horizontal strata: ledges and undercuts); the floors only a little, so they stay drivable.
 */

// ── noise ──
function hash3(x: number, y: number, z: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Value noise in 3D, 0…1. */
export function vnoise3(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz)
  const a = hash3(ix, iy, iz),
    b = hash3(ix + 1, iy, iz),
    c = hash3(ix, iy + 1, iz),
    d = hash3(ix + 1, iy + 1, iz)
  const e = hash3(ix, iy, iz + 1),
    f = hash3(ix + 1, iy, iz + 1),
    g = hash3(ix, iy + 1, iz + 1),
    h = hash3(ix + 1, iy + 1, iz + 1)
  const x1 = a + (b - a) * u,
    x2 = c + (d - c) * u,
    x3 = e + (f - e) * u,
    x4 = g + (h - g) * u
  const y1 = x1 + (x2 - x1) * v,
    y2 = x3 + (x4 - x3) * v
  return y1 + (y2 - y1) * w
}
export { hash3 }

/** The rock's roughness at p: metres added to the walls (+ pushes rock out into the air). */
function wallNoise(x: number, y: number, z: number) {
  const n1 = vnoise3(x * 0.07, y * 0.09, z * 0.07)
  const n2 = vnoise3(x * 0.19 + 31, y * 0.21, z * 0.19 + 7)
  // strata: soft horizontal ledges, their level wandering a little
  const strata = Math.sin(y * 1.25 + n1 * 5)
  return (n1 - 0.5) * 3.4 + (n2 - 0.5) * 1.3 + strata * 0.38
}
export function floorNoise(x: number, z: number) {
  return (vnoise3(x * 0.11, 0.5, z * 0.11) - 0.5) * 0.3
}

// ── primitives ──
export interface Prim {
  /** 0 chamber, 1 tunnel stretch, 2 vertical shaft */
  t: 0 | 1 | 2
  min: [number, number, number]
  max: [number, number, number]
  // chamber: centre, radii, rotation, floor; tunnel: ends (centre line), floors, w, h; shaft: x, z, r, y0, y1
  a: number[]
  /** Whose (chamber or tunnel id: for the builder's bookkeeping). */
  of: number
}
const PAD = 4.5 // (the noise reaches this far out of a primitive's own shape)

function chamberPrim(c: Chamber): Prim {
  const heart = c.kind === 'heart'
  // An ellipsoid: centre over the floor (low for a dome, the Heart Hall's lower still), cut by the floor.
  const yc = c.floor + (heart ? 0.12 : 0.3) * c.h
  const ry = c.h - (yc - c.floor)
  const reach = Math.max(c.rx, c.rz) + PAD
  return {
    t: 0,
    min: [c.x - reach, c.floor - 3, c.z - reach],
    max: [c.x + reach, c.floor + c.h + PAD, c.z + reach],
    a: [c.x, yc, c.z, c.rx, ry, c.rz, Math.cos(c.rot), Math.sin(c.rot), c.floor],
    of: c.id,
  }
}

export const PRIMS: Prim[] = (() => {
  const out: Prim[] = CHAMBERS.map(chamberPrim)
  for (const t of TUNNELS) {
    for (let i = 0; i < t.path.length - 1; i++) {
      const a = t.path[i],
        b = t.path[i + 1]
      const yc = 0.35 * t.h
      const reach = t.w + PAD
      out.push({
        t: 1,
        min: [Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - 3, Math.min(a[2], b[2]) - reach],
        max: [Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + t.h + PAD, Math.max(a[2], b[2]) + reach],
        a: [a[0], a[1] + yc, a[2], b[0], b[1] + yc, b[2], a[1], b[1], t.w, t.w / (0.65 * t.h), 1000 + t.id],
        of: 1000 + t.id,
      })
    }
  }
  // The lift's shaft, up from the Shaft Foot's roof into the dark (where the lift comes down).
  const top = LIFT_PAD.y + 70
  out.push({
    t: 2,
    min: [LIFT_PAD.x - 10, LIFT_PAD.y, LIFT_PAD.z - 10],
    max: [LIFT_PAD.x + 10, top, LIFT_PAD.z + 10],
    a: [LIFT_PAD.x, LIFT_PAD.z, SHAFT_R + 0.3, LIFT_PAD.y + 4, top], // (the lift's own shaft under the mouth matches it: cave/LiftShaft.tsx)
    of: -1,
  })
  // and the Crack's, up from the Crack Foot (the mini workers' way down from the surface: cave/lift.ts)
  const top2 = CRACK_PAD.y + 70
  out.push({
    t: 2,
    min: [CRACK_PAD.x - 10, CRACK_PAD.y, CRACK_PAD.z - 10],
    max: [CRACK_PAD.x + 10, top2, CRACK_PAD.z + 10],
    a: [CRACK_PAD.x, CRACK_PAD.z, SHAFT_R + 0.3, CRACK_PAD.y + 4, top2],
    of: -2,
  })
  return out
})()

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** One primitive's distance (negative inside its air), with the wall noise `wn` and floor noise `fn`. */
export function primDist(p: Prim, x: number, y: number, z: number, wn: number, fn: number) {
  const a = p.a
  if (p.t === 0) {
    const dx = x - a[0],
      dz = z - a[2]
    const u = (dx * a[6] + dz * a[7]) / a[3],
      v = (y - a[1]) / a[4],
      w = (-dx * a[7] + dz * a[6]) / a[5]
    const k0 = Math.sqrt(u * u + v * v + w * w)
    const k1 = Math.sqrt((u * u) / (a[3] * a[3]) + (v * v) / (a[4] * a[4]) + (w * w) / (a[5] * a[5]))
    const d = k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(a[3], a[4], a[5])
    return Math.max(d + wn, a[8] + fn - y)
  }
  if (p.t === 1) {
    const vx = a[3] - a[0],
      vy = a[4] - a[1],
      vz = a[5] - a[2]
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / (vx * vx + vy * vy + vz * vz)))
    const qx = x - a[0] - vx * t,
      qy = (y - a[1] - vy * t) * a[9],
      qz = z - a[2] - vz * t
    const d = Math.sqrt(qx * qx + qy * qy + qz * qz) - a[8]
    const floor = a[6] + (a[7] - a[6]) * t
    return Math.max(d + wn * 0.6, floor + fn - y)
  }
  // shaft: an upright tube, open below into the chamber's roof
  const d = Math.hypot(x - a[0], z - a[1]) - a[2]
  return Math.max(d + wn * 0.4, a[3] - y, y - a[4])
}

const M = 3 // (m past a primitive's bounds it still counts)
/** The field at (x, y, z) over a list of primitives (those near: build.ts picks them per chunk). */
export function field(prims: readonly Prim[], x: number, y: number, z: number) {
  const wn = wallNoise(x, y, z)
  const fn = floorNoise(x, z)
  let d = 1e9
  let lastOf = -2
  for (const p of prims) {
    // (each point's own set of primitives — those whose bounds it is in — never the caller's list as such: two
    // chunks pass different lists, and a sample on their seam must come out the same in both, or the surface
    // there has holes)
    if (x < p.min[0] - M || x > p.max[0] + M || y < p.min[1] - M || y > p.max[1] + M || z < p.min[2] - M || z > p.max[2] + M) continue
    const pd = primDist(p, x, y, z, wn, fn)
    // (the stretches of one tunnel join plainly; different openings blend)
    d = p.of === lastOf ? Math.min(d, pd) : smin(d, pd, 3.5)
    lastOf = p.of
  }
  return d
}
