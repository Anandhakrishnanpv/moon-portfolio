import { L, PLANET_CIRCUMFERENCE } from '../../content/scale'
/**
 * The hidden crater, on the far side of the moon from the landing point — and where the
 * alien ship sets down beside it. Pure math, no three.js: the terrain worker shapes the ground with it
 * (terrain/heightfield.ts), the game places the ship and the footprints with it.
 *
 * Laid out in the crater's own flat frame (gnomonic: metres east `e` and south `s` of its centre).
 *  - The crater: ~60 m across and 8 m deep, not a turned bowl: its rim wanders in and out and rises and
 *    falls, a slumped bench runs round the inside of the wall, the floor is hummocky.
 */
const R = PLANET_CIRCUMFERENCE / (2 * Math.PI) // (terrain/heightfield.ts PLANET_R; not imported: it imports this)

/** The crater's centre, in chart metres from the landing point (x east, z south, along the ground). */
export const CRATER_CHART = { x: L(300), z: L(-60) }
export const CRATER = { r: 30, depth: 8, rim: 2.6 }

type V3 = [number, number, number]
function chartDir(x: number, z: number): V3 {
  const d = Math.hypot(x, z)
  if (d < 1e-9) return [0, 1, 0]
  const a = d / R
  return [(x / d) * Math.sin(a), Math.cos(a), (z / d) * Math.sin(a)]
}
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** The crater's frame: up (its centre's direction), east, south (east × up = south, as planet.ts frames). */
export const CRATER_UP = chartDir(CRATER_CHART.x, CRATER_CHART.z)
const e1 = chartDir(CRATER_CHART.x + 0.01, CRATER_CHART.z)
const EAST = norm(cross(CRATER_UP, cross([e1[0] - CRATER_UP[0], e1[1] - CRATER_UP[1], e1[2] - CRATER_UP[2]], CRATER_UP)))
const SOUTH = cross(EAST, CRATER_UP)

/** Crater-local (e, s) of a unit direction, or null if it's far away. */
const REACH = Math.cos(110 / R)
export function localOf(dx: number, dy: number, dz: number): [number, number] | null {
  const k = dx * CRATER_UP[0] + dy * CRATER_UP[1] + dz * CRATER_UP[2]
  if (k < REACH) return null
  return [(R * (dx * EAST[0] + dy * EAST[1] + dz * EAST[2])) / k, (R * (dx * SOUTH[0] + dy * SOUTH[1] + dz * SOUTH[2])) / k]
}
/** The unit direction at crater-local (e, s). */
export function dirOfLocal(e: number, s: number): V3 {
  return norm([
    CRATER_UP[0] + (e / R) * EAST[0] + (s / R) * SOUTH[0],
    CRATER_UP[1] + (e / R) * EAST[1] + (s / R) * SOUTH[1],
    CRATER_UP[2] + (e / R) * EAST[2] + (s / R) * SOUTH[2],
  ])
}

/** The low point of the crater's floor (local e, s): the visitor faces it, and its footprints lead there. */
export const FLOOR: [number, number] = [0, -14.5]
/** The alien ship's pad (local e, s), radius: outside the east rim. */
export const PAD = { e: 50, s: 6, r: 10 }

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// A little value noise (2D) for the crater's irregularities.
const hh = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vn(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy)
  return hh(ix, iy) * (1 - u) * (1 - v) + hh(ix + 1, iy) * u * (1 - v) + hh(ix, iy + 1) * (1 - u) * v + hh(ix + 1, iy + 1) * u * v
}

/** The crater's ground (m above the datum), with h the natural height there and h0 the plain's level. */
function craterGround(e: number, s: number, h: number, h0: number) {
  const th = Math.atan2(s, e)
  // The rim wanders in and out, its height rises and falls (no impact makes a perfect circle).
  const wob = 1 + 0.06 * Math.sin(3 * th + 1.3) + 0.035 * Math.sin(5 * th + 0.4) + 0.02 * Math.sin(9 * th + 2.2)
  const r = Math.hypot(e, s) / (CRATER.r * wob)
  if (r >= 1.9) return h
  const rim = CRATER.rim * (0.65 + 0.55 * vn(th * 2.2 + 3, 1.7))
  // Bowl: flat-ish floor, steep upper wall, a slumped bench (a terrace) part way up.
  let bowl = h0 - CRATER.depth + (CRATER.depth + rim) * Math.pow(smooth(0.33, 1, r), 1.55)
  bowl += 0.9 * Math.exp(-Math.pow((r - 0.74) / 0.07, 2)) * (0.5 + 0.5 * Math.sin(th * 2 + 0.7))
  // Hummocks and slump debris on the floor; the natural relief, softened.
  bowl += (vn(e * 0.18, s * 0.18) - 0.5) * 1.1 * (1 - smooth(0.5, 0.95, r)) + (h - h0) * 0.25
  const outside = h + rim * Math.exp(-Math.pow(((r - 1) * CRATER.r) / 8, 2)) * (0.8 + 0.4 * vn(e * 0.1 + 9, s * 0.1))
  return bowl + (outside - bowl) * smooth(0.93, 1.1, r)
}

/** The ground shaped by the crater and the ship's pad: h is the natural height (m above the datum) at direction d, h0
 * the natural height at the crater's centre. */
export function craterShape(dx: number, dy: number, dz: number, h: number, h0: number): number {
  const l = localOf(dx, dy, dz)
  if (!l) return h
  const [e, s] = l
  h = craterGround(e, s, h, h0)
  const d = Math.hypot(e - PAD.e, s - PAD.s)
  if (d < PAD.r + 8) h += (h0 + 0.4 - h) * (1 - smooth(PAD.r, PAD.r + 8, d))
  return h
}
