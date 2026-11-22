/**
 * The hidden crater and its cave, on the far side of the moon from the landing point — and where the
 * alien ship sets down beside it. Pure math, no three.js: the terrain worker shapes the ground with it
 * (terrain/heightfield.ts), the game places the cave, the ship and the footprints with it.
 *
 * Laid out in the crater's own flat frame (gnomonic: metres east `e` and south `s` of its centre, along
 * the ground). The crater is 60 m across and 8 m deep, with a raised rim. A lava tube opens at the foot of
 * its north wall: you drive in off the crater floor, under the wall and the rim through a chamber, and
 * climb out up an open cutting beyond. The ground itself is cut (a trench, `caveShape`); the tube's rock
 * walls and roof are a mesh laid in it (world/Cave.tsx), so the rover drives on the real terrain.
 */
const R = 1200 / (2 * Math.PI) // (terrain/heightfield.ts PLANET_R; not imported: it imports this)

/** The crater's centre, in chart metres from the landing point (x east, z south, along the ground). */
export const CAVE_CHART = { x: 300, z: -60 }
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
export const CAVE_UP = chartDir(CAVE_CHART.x, CAVE_CHART.z)
const e1 = chartDir(CAVE_CHART.x + 0.01, CAVE_CHART.z)
export const CAVE_EAST = norm(cross(CAVE_UP, cross([e1[0] - CAVE_UP[0], e1[1] - CAVE_UP[1], e1[2] - CAVE_UP[2]], CAVE_UP)))
export const CAVE_SOUTH = cross(CAVE_EAST, CAVE_UP)

/** Crater-local (e, s) of a unit direction, or null if it's far away. */
const REACH = Math.cos(110 / R)
export function localOf(dx: number, dy: number, dz: number): [number, number] | null {
  const k = dx * CAVE_UP[0] + dy * CAVE_UP[1] + dz * CAVE_UP[2]
  if (k < REACH) return null
  return [(R * (dx * CAVE_EAST[0] + dy * CAVE_EAST[1] + dz * CAVE_EAST[2])) / k, (R * (dx * CAVE_SOUTH[0] + dy * CAVE_SOUTH[1] + dz * CAVE_SOUTH[2])) / k]
}
/** The unit direction at crater-local (e, s). */
export function dirOfLocal(e: number, s: number): V3 {
  return norm([
    CAVE_UP[0] + (e / R) * CAVE_EAST[0] + (s / R) * CAVE_SOUTH[0],
    CAVE_UP[1] + (e / R) * CAVE_EAST[1] + (s / R) * CAVE_SOUTH[1],
    CAVE_UP[2] + (e / R) * CAVE_EAST[2] + (s / R) * CAVE_SOUTH[2],
  ])
}

/**
 * The tube's path: e, s (m), floor (m relative to the plain at the crater's centre), half-width and
 * height of the passage (m). From the mouth on the crater floor, north under the wall, a chamber under
 * the rim, then east and up an open cutting to the plain.
 */
export const TUBE: [number, number, number, number, number][] = [
  [0, -13, -8, 3.6, 5.0],
  [1, -22, -8.2, 3.9, 5.3],
  [3, -31, -8.4, 5.6, 6.6], // (the chamber)
  [7, -38, -8.4, 5.9, 6.8],
  [13, -43, -8.0, 4.0, 5.3],
  [21, -48, -6.2, 3.6, 5.0],
  [30, -52, -3.8, 3.6, 5.0],
  [40, -55, -1.2, 3.6, 5.0],
  [52, -57, 1.5, 3.6, 5.0],
]
/** How far along the path (index, fractional) the roofed tube runs; beyond it, the open cutting. */
export const ROOF_END = 6.15
/** Where the eyes watch from: the chamber's far wall (on the outside of the bend), local e, s, height over the floor. */
export const EYES_AT: V3 = [11.5, -36.5, 2.2]
/** The alien ship's landing pad (local e, s) and its radius: beside the crater, ~40 m from the cutting. */
export const PAD = { e: 72, s: -24, r: 10 }

/** Nearest point on the tube's path to (e, s): distance, the fractional index, floor, half-width, height. */
export function nearestOnTube(e: number, s: number) {
  let best = { d: Infinity, i: 0, floor: 0, w: 0, h: 0 }
  for (let i = 0; i < TUBE.length - 1; i++) {
    const a = TUBE[i],
      b = TUBE[i + 1]
    const vx = b[0] - a[0],
      vz = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((e - a[0]) * vx + (s - a[1]) * vz) / (vx * vx + vz * vz)))
    const px = a[0] + vx * t,
      pz = a[1] + vz * t
    const d = Math.hypot(e - px, s - pz)
    if (d < best.d) best = { d, i: i + t, floor: a[2] + (b[2] - a[2]) * t, w: a[3] + (b[3] - a[3]) * t, h: a[4] + (b[4] - a[4]) * t }
  }
  return best
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * The ground shaped by the crater, the tube's trench and the ship's pad: h is the natural height (m above
 * the datum) at direction d, h0 the natural height at the crater's centre (the plain's level there).
 */
export function caveShape(dx: number, dy: number, dz: number, h: number, h0: number): number {
  const l = localOf(dx, dy, dz)
  if (!l) return h
  const [e, s] = l
  // The crater: a flat-floored bowl, steep walls up to a raised rim, its ejecta falling away outside;
  // a quarter of the natural relief kept inside (it isn't a machined dish).
  const r = Math.hypot(e, s) / CRATER.r
  if (r < 1.9) {
    const inside = h0 - CRATER.depth + (CRATER.depth + CRATER.rim) * Math.pow(smooth(0.35, 1, r), 1.6) + (h - h0) * 0.25
    const outside = h + CRATER.rim * Math.exp(-Math.pow(((r - 1) * CRATER.r) / 7, 2))
    const t = smooth(0.92, 1.08, r)
    h = inside + (outside - inside) * t
  }
  // The tube's trench: the floor along the path, its walls steep.
  const n = nearestOnTube(e, s)
  if (n.d < n.w + 1) {
    const w = 1 - smooth(n.w - 0.1, n.w + 0.9, n.d)
    h += (Math.min(h, h0 + n.floor) - h) * w
  }
  // The pad: levelled where the ship stands.
  const dp = Math.hypot(e - PAD.e, s - PAD.s)
  if (dp < PAD.r + 8) {
    const w = 1 - smooth(PAD.r, PAD.r + 8, dp)
    const padH = h0 + 0.3
    h += (padH - h) * w
  }
  return h
}

/** Ground kept clear of rocks (crater-local e, s, radius): along the passage, and the pad. */
export const CAVE_CLEARINGS: [number, number, number][] = [
  ...TUBE.flatMap((a, i) => {
    if (i === TUBE.length - 1) return []
    const b = TUBE[i + 1]
    return [0, 0.5].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.max(a[3], b[3]) + 2] as [number, number, number])
  }),
  [PAD.e, PAD.s, PAD.r + 2],
]
