import * as THREE from 'three'
import { PLANET_CIRCUMFERENCE } from '../../content/scale'

/**
 * The Moon Rally circuit's shape (track.ts has the rest): where it lies on the sphere and its centreline in
 * metres about its centre, sampled every metre along it. Pure math with no heights, so the ground itself
 * (terrain/heightfield.ts) can grade the road from it without a circular import.
 */
const PLANET_R = PLANET_CIRCUMFERENCE / (2 * Math.PI)
/** The circuit's centre: chart metres from the landing point (along the ground), on the far side. */
export const TRACK_CENTRE_CHART: [number, number] = [-560, 620]
export const TRACK_WIDTH = 16 // m
export const HALF_W = TRACK_WIDTH / 2

/** Control points (e, s metres about the centre), driven in this order; the first is on the start straight. */
const CTRL: [number, number][] = [
  [-40, -170],
  [60, -172],
  [150, -160],
  [205, -115], // the sweeper
  [222, -45],
  [190, 5], // the chicane: left…
  [215, 55], // …right
  [205, 120],
  [160, 165], // the hairpin
  [105, 150],
  [90, 95],
  [45, 70], // the esses
  [15, 115],
  [-30, 135],
  [-85, 160],
  [-150, 150],
  [-200, 95], // the long left-hander
  [-215, 20],
  [-190, -50],
  [-200, -110], // a kink onto the back of the loop
  [-150, -160],
]

// The centre's frame on the sphere: up (from the moon's centre), east and south along the ground.
export const C = (() => {
  const [x, z] = TRACK_CENTRE_CHART
  const d = Math.hypot(x, z),
    a = d / PLANET_R
  return new THREE.Vector3((x / d) * Math.sin(a), Math.cos(a), (z / d) * Math.sin(a))
})()
// (as world/planet.ts frameAt: east = pole × up, south = east × up; the pole is −z)
export const CE = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, -1), C).normalize()
export const CS = new THREE.Vector3().crossVectors(CE, C).normalize()

/** The unit direction at (e, s) metres about the centre (azimuthal equidistant). */
export function trackDir(e: number, s: number, out = new THREE.Vector3()) {
  const d = Math.hypot(e, s)
  if (d < 1e-6) return out.copy(C)
  const a = d / PLANET_R
  return out
    .copy(CE)
    .multiplyScalar(e / d)
    .addScaledVector(CS, s / d)
    .multiplyScalar(Math.sin(a))
    .addScaledVector(C, Math.cos(a))
}
// ── The centreline, sampled every metre ──
function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t,
    t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}
const SCALE = 0.85 // (1.46 km at 1: three laps took seven minutes)
const fine: [number, number][] = []
for (let i = 0; i < CTRL.length; i++) {
  const p0 = CTRL[(i - 1 + CTRL.length) % CTRL.length],
    p1 = CTRL[i],
    p2 = CTRL[(i + 1) % CTRL.length],
    p3 = CTRL[(i + 2) % CTRL.length]
  for (let k = 0; k < 40; k++) {
    const t = k / 40
    fine.push([catmull(p0[0], p1[0], p2[0], p3[0], t) * SCALE, catmull(p0[1], p1[1], p2[1], p3[1], t) * SCALE])
  }
}
// Resampled at 1 m along its length.
const cum = [0]
for (let i = 1; i <= fine.length; i++) {
  const a = fine[i - 1],
    b = fine[i % fine.length]
  cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
}
/** The lap's length (m). */
export const TRACK_LENGTH = cum[fine.length]
export const N = Math.round(TRACK_LENGTH)
export const STEP = TRACK_LENGTH / N
/** The centreline's samples: e, s (m about the centre), and unit directions. */
export const SHAPE = { e: new Float32Array(N), s: new Float32Array(N), d: [] as THREE.Vector3[] }
{
  let j = 0
  for (let i = 0; i < N; i++) {
    const want = i * STEP
    while (cum[j + 1] < want) j++
    const a = fine[j],
      b = fine[(j + 1) % fine.length]
    const f = (want - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j])
    SHAPE.e[i] = a[0] + (b[0] - a[0]) * f
    SHAPE.s[i] = a[1] + (b[1] - a[1]) * f
    SHAPE.d.push(trackDir(SHAPE.e[i], SHAPE.s[i]))
  }
}
// A grid over the circuit (8 m cells, in e/s metres) for the nearest centreline sample to any point.
const CELL = 8
const grid = new Map<number, number[]>()
const key = (i: number, j: number) => i * 4096 + j
for (let i = 0; i < N; i++) {
  const ci = Math.floor(SHAPE.e[i] / CELL),
    cj = Math.floor(SHAPE.s[i] / CELL)
  const k = key(ci, cj)
  const l = grid.get(k)
  if (l) l.push(i)
  else grid.set(k, [i])
}
const EXTENT = (() => {
  let r = 0
  for (let i = 0; i < N; i++) r = Math.max(r, Math.hypot(SHAPE.e[i], SHAPE.s[i]))
  return r
})()
const cosReach = Math.cos((EXTENT + 40) / PLANET_R)
/**
 * The nearest centreline sample to unit direction (dx, dy, dz) and the distance to it along the ground
 * (m), within `reach` m; null when the point is further from the circuit than that.
 */
const near = { i: 0, dist: 0 }
export function nearestSample(dx: number, dy: number, dz: number, reach: number): { i: number; dist: number } | null {
  const c = dx * C.x + dy * C.y + dz * C.z
  if (c < cosReach) return null
  const a = Math.acos(Math.min(1, c)) * PLANET_R
  const ex = dx * CE.x + dy * CE.y + dz * CE.z,
    sx = dx * CS.x + dy * CS.y + dz * CS.z
  const l = Math.hypot(ex, sx) || 1
  const e = (ex / l) * a,
    s = (sx / l) * a
  const ci = Math.floor(e / CELL),
    cj = Math.floor(s / CELL)
  const span = Math.ceil(reach / CELL)
  let best = -1,
    bd = reach * reach
  for (let i = ci - span; i <= ci + span; i++)
    for (let j = cj - span; j <= cj + span; j++) {
      const list = grid.get(key(i, j))
      if (!list) continue
      for (const k of list) {
        const d2 = (SHAPE.e[k] - e) ** 2 + (SHAPE.s[k] - s) ** 2
        if (d2 < bd) {
          bd = d2
          best = k
        }
      }
    }
  if (best < 0) return null
  near.i = best
  near.dist = Math.sqrt(bd)
  return near
}
