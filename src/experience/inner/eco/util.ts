import * as THREE from 'three'
import { CENTRE } from '../../world/planet'
import { CHAMBERS, chartToDir, dirToChart, LANDMARKS, R_IN, RHO_MAX, RINGS, ROADS } from '../plan'

/**
 * The ecosystem's placement helpers: a seeded random, a little value noise, the local frame at a chart
 * point (x across, y up = radial, z outward = increasing rho), and how much room there is at a chart point
 * (clear of the roads, the chambers and their ramps, the plaza, the Rift, the far pole's pit).
 */
export function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export type Rng = () => number
export const range = (r: Rng, a: number, b: number) => a + (b - a) * r()

function h3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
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
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
    l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  )
}

const v3 = (a: [number, number, number]) => new THREE.Vector3(a[0], a[1], a[2])
/** The local basis at a chart point: up (radial), out (toward larger rho), side (up × out). */
export function basisAt(rho: number, th: number) {
  const up = v3(chartToDir(rho, th))
  const out = v3(chartToDir(rho + 0.5, th)).sub(up)
  out.addScaledVector(up, -out.dot(up)).normalize()
  const side = new THREE.Vector3().crossVectors(up, out).normalize()
  return { up, out, side }
}
/** World matrix of the local frame at (rho, th), `lift` m above radius `radius`, turned `yaw` about up. */
export function frameAt(rho: number, th: number, lift = 0, yaw = 0, scale: number | THREE.Vector3 = 1, radius = R_IN) {
  const { up, out, side } = basisAt(rho, th)
  const m = new THREE.Matrix4().makeBasis(side, up, out)
  m.setPosition(up.clone().multiplyScalar(radius + lift).add(CENTRE))
  if (yaw) m.multiply(new THREE.Matrix4().makeRotationY(yaw))
  if (typeof scale === 'number') {
    if (scale !== 1) m.multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
  } else m.multiply(new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z))
  return m
}
/** World point at chart (rho, th), `lift` above radius. */
export function worldAt(rho: number, th: number, lift = 0, radius = R_IN) {
  return v3(chartToDir(rho, th)).multiplyScalar(radius + lift).add(CENTRE)
}
/** The chart point `dx` across and `dz` outward (metres over the ground) from (rho, th). */
export function chartOff(rho: number, th: number, dx: number, dz: number): [number, number] {
  const { up, out, side } = basisAt(rho, th)
  const p = up.multiplyScalar(R_IN).addScaledVector(side, dx).addScaledVector(out, dz).normalize()
  return dirToChart([p.x, p.y, p.z])
}
export const chartOfWorld = (p: THREE.Vector3) => {
  const d = p.clone().sub(CENTRE).normalize()
  return dirToChart([d.x, d.y, d.z])
}

// ── Room: the distance (m) from a chart point to the nearest thing to keep clear of ──
type Seg = { p: THREE.Vector3; hw: number }
const CELL = 30
let grid: Map<string, Seg[]> | null = null
const keyOf = (x: number, y: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`
function roadGrid() {
  if (grid) return grid
  grid = new Map()
  const push = (p: THREE.Vector3, hw: number) => {
    const k = keyOf(p.x, p.y, p.z)
    const l = grid!.get(k) ?? []
    l.push({ p, hw })
    grid!.set(k, l)
  }
  for (const r of ROADS) {
    if (!r.drivable) continue
    const hw = r.w / 2 + 2
    if (r.ring !== undefined) {
      const circ = 2 * Math.PI * R_IN * Math.sin(r.ring / R_IN)
      const n = Math.ceil(circ / 2)
      for (let i = 0; i < n; i++) push(worldAt(r.ring, (i / n) * 360), hw)
    } else if (r.path && r.path.length > 1) {
      for (let k = 0; k < r.path.length - 1; k++) {
        const [a, b] = [r.path[k], r.path[k + 1]]
        const len = Math.abs(b[0] - a[0]) + (Math.abs(b[1] - a[1]) * Math.PI * R_IN) / 180
        const n = Math.max(2, Math.ceil(len / 2))
        for (let i = 0; i <= n; i++) push(worldAt(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n), hw)
      }
    }
  }
  // the chambers' ramps (12 m from the plinth's edge toward the plaza, 10 m wide), and a forecourt
  for (const c of CHAMBERS) {
    const R = c.r + 2
    for (let d = R - 1; d < R + 18; d += 2) push(worldAt(Math.max(0, c.rho - d), c.theta), 7)
  }
  return grid
}
const KEEP = [
  ...CHAMBERS.map((c) => ({ p: worldAt(c.rho, c.theta), r: c.r + 4 })),
  ...LANDMARKS.filter((l) => ['observatory', 'fallen', 'forbidden'].includes(l.key)).map((l) => ({ p: worldAt(l.rho, l.theta), r: l.r + 4 })),
]
/** Metres of room at (rho, th): > 0 is clear by that much. (Capped at 30.) */
export function room(rho: number, th: number, roads = true) {
  let best = 30
  best = Math.min(best, rho - RINGS.plaza - 2)
  best = Math.min(best, Math.max(RINGS.rift[0] - 3 - rho, rho - RINGS.rift[1] - 3))
  best = Math.min(best, RHO_MAX - 24 - rho)
  const p = worldAt(rho, th)
  for (const k of KEEP) best = Math.min(best, p.distanceTo(k.p) - k.r)
  if (!roads) return best
  const g = roadGrid()
  const ix = Math.floor(p.x / CELL),
    iy = Math.floor(p.y / CELL),
    iz = Math.floor(p.z / CELL)
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const l = g.get(`${ix + a},${iy + b},${iz + c}`)
        if (!l) continue
        for (const s of l) best = Math.min(best, p.distanceTo(s.p) - s.hw)
      }
  return best
}
/** Metres to the nearest drivable road's band (its centre line less its half-width), at (rho, th). */
export function roadRoom(rho: number, th: number) {
  const p = worldAt(rho, th)
  const g = roadGrid()
  let best = 30
  const ix = Math.floor(p.x / CELL),
    iy = Math.floor(p.y / CELL),
    iz = Math.floor(p.z / CELL)
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const l = g.get(`${ix + a},${iy + b},${iz + c}`)
        if (l) for (const s of l) best = Math.min(best, p.distanceTo(s.p) - (s.hw - 2))
      }
  return best
}
/** The nearest chamber's footprint (for the ceiling's formations: how long they may hang). */
export function chamberUnder(rho: number, th: number) {
  const p = worldAt(rho, th)
  let h = 0
  for (const c of CHAMBERS) if (p.distanceTo(worldAt(c.rho, c.theta)) < c.r + 8) h = Math.max(h, c.h)
  return h
}
/** The nearest point on a drivable road's centre line (world), or null if none within ~30 m. */
export function nearestRoad(rho: number, th: number) {
  const p = worldAt(rho, th)
  const g = roadGrid()
  let best: THREE.Vector3 | null = null,
    bd = Infinity
  const ix = Math.floor(p.x / CELL),
    iy = Math.floor(p.y / CELL),
    iz = Math.floor(p.z / CELL)
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const l = g.get(`${ix + a},${iy + b},${iz + c}`)
        if (l)
          for (const s of l) {
            const d = p.distanceTo(s.p)
            if (d < bd) {
              bd = d
              best = s.p
            }
          }
      }
  return best
}
