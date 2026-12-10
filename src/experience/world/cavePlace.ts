import { L, PLANET_CIRCUMFERENCE } from '../../content/scale'
/**
 * The hidden crater and its cave, on the far side of the moon from the landing point — and where the
 * alien ship sets down beside it. Pure math, no three.js: the terrain worker shapes the ground with it
 * (terrain/heightfield.ts), the game places the cave, the ship and the footprints with it.
 *
 * Laid out in the crater's own flat frame (gnomonic: metres east `e` and south `s` of its centre).
 *  - The crater: ~60 m across and 8 m deep, not a turned bowl: its rim wanders in and out and rises and
 *    falls, a slumped bench runs round the inside of the wall, the floor is hummocky.
 *  - The cave: one opening, a dark mouth low in the north wall. The passage runs in under the wall and the
 *    rim, narrowing and dropping, to a closed chamber. The ground is cut away for it (a slot the terrain
 *    carries, so the rover drives on real ground), and covered again (world/Cave.tsx): a lid shaped as the
 *    ground was, and a rock outcrop round the mouth. From outside you see only the mouth.
 */
const R = PLANET_CIRCUMFERENCE / (2 * Math.PI) // (terrain/heightfield.ts PLANET_R; not imported: it imports this)

/** The crater's centre, in chart metres from the landing point (x east, z south, along the ground). */
export const CAVE_CHART = { x: L(300), z: L(-60) }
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
 * The passage: e, s (m), floor (m relative to the plain at the crater's centre), half-width and height
 * (m). [0] is the approach on the crater floor (graded, open), [1] the mouth; the last is the hall's end
 * wall. Winding a little, pinching once, then down a steeper passage (~13°) into the research hall — a vault
 * ~32 m across and 11 m high, ~4 m of rock over it at its thinnest (world/caveFacility.ts fits it out).
 */
export const TUBE: [number, number, number, number, number][] = [
  [0, -14.5, -6.9, 3.2, 4.2],
  [0, -19, -6.7, 3.1, 4.3],
  [-1.6, -25.5, -7.2, 3.3, 4.5],
  [0.2, -32, -7.9, 2.9, 4.0], // (the squeeze)
  [4.2, -38.5, -8.6, 3.6, 4.6],
  [5.5, -45, -9.4, 3.8, 4.8],
  [7, -52, -11.2, 4.2, 5.4], // (down into the hall)
  [8.5, -60, -13, 9, 8], // (it opens out)
  [9.5, -72, -13.6, 16, 11], // (the hall's middle)
  [9.5, -86, -13.6, 15, 10.5],
  [9, -92, -13.4, 8, 7], // (its end wall)
]
/** The research hall: from where the passage opens out to its end (fractional path indices). */
export const HALL = { i0: 7.15, i1: 9.75 }
export const MOUTH = 1
/** Where the creature waits: at the hall's far end under the mural (local e, s), facing back down the hall. */
export const CREATURE_AT: [number, number] = [9.3, -87]
/** The alien ship's pad (local e, s), radius: outside the east rim, ~50 m round from the mouth. */
export const PAD = { e: 50, s: 6, r: 10 }

/** Nearest point on the passage's path to (e, s): distance, the fractional index, floor, half-width, height. */
type OnTube = { d: number; i: number; floor: number; w: number; h: number }
const SEGS: OnTube[] = Array.from({ length: TUBE.length - 1 }, () => ({ d: 0, i: 0, floor: 0, w: 0, h: 0 }))
const RAW_T = new Float64Array(TUBE.length - 1)
/**
 * Each segment's nearest point to (e, s) — distance, fractional index, floor, half-width, height (reused
 * objects). A segment's rounded end (the point past its start or end) counts only where no other segment's
 * straight run covers the ground: the hall's first segment, 9 m wide, reached its round end back 8 m over
 * the 4 m passage and cut the floor there down to the hall's — a 1.8 m wall across the way in, the rover
 * couldn't climb. (Such a point is reported at distance Infinity: out of reach for every use.) The ends
 * still round off the outside of each bend, where no straight run reaches.
 */
export function tubeSegments(e: number, s: number): readonly OnTube[] {
  for (let i = 0; i < TUBE.length - 1; i++) {
    const a = TUBE[i],
      b = TUBE[i + 1]
    const vx = b[0] - a[0],
      vz = b[1] - a[1]
    const raw = ((e - a[0]) * vx + (s - a[1]) * vz) / (vx * vx + vz * vz)
    RAW_T[i] = raw
    const t = Math.max(0, Math.min(1, raw))
    const o = SEGS[i]
    o.d = Math.hypot(e - (a[0] + vx * t), s - (a[1] + vz * t))
    o.i = i + t
    o.floor = a[2] + (b[2] - a[2]) * t
    o.w = a[3] + (b[3] - a[3]) * t
    o.h = a[4] + (b[4] - a[4]) * t
  }
  const last = TUBE.length - 2
  for (let i = 0; i <= last; i++) {
    const raw = RAW_T[i]
    // (the passage's open start and closed far end keep their rounded ends: nothing continues past them)
    const past = (raw < 0 && i > 0) || (raw > 1 && i < last)
    if (!past) continue
    for (let j = 0; j <= last; j++)
      if (j !== i && RAW_T[j] >= 0 && RAW_T[j] <= 1 && SEGS[j].d < SEGS[j].w + 3) {
        SEGS[i].d = Infinity
        break
      }
  }
  return SEGS
}
/** The segment (e, s) lies deepest inside (the most width to spare): for "am I in the passage?" questions,
 * which mustn't flip where the nearest segment changes. */
export function insideOnTube(e: number, s: number): OnTube {
  let best = SEGS[0]
  let margin = -Infinity
  for (const n of tubeSegments(e, s))
    if (n.w - n.d > margin) {
      margin = n.w - n.d
      best = n
    }
  return { ...best }
}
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

/**
 * The ground shaped by the crater, the cave's slot and the ship's pad: h is the natural height (m above
 * the datum) at direction d, h0 the natural height at the crater's centre. `carve` false: the ground as it
 * was before the slot (the lid over the passage takes that shape: world/Cave.tsx).
 */
/**
 * `carve`: true — the slot cut all along (what the rover drives on: the physics patch near it, and where
 * the game asks how high the ground is); false — the ground as it was (the lid's shape); 'render' — as the
 * terrain is drawn: the slot cut only at the mouth, where the passage opens under the outcrop. Beyond it
 * the drawn ground is the hill as it was: from inside the passage it is seen from below and not drawn (its
 * faces look up), so it can't hide anything — and the drawn terrain has no 14 m-deep cut whose walls each
 * level of detail samples differently (that drew cracks and pale skirt ribbons along the chunks' seams,
 * in long lines over the hill).
 */
/** Whether the cave's mouth is dug into the crater (the underground: archived). */
export const CAVE_OPEN = false
export function caveShape(dx: number, dy: number, dz: number, h: number, h0: number, carve: boolean | 'render' = true): number {
  const l = localOf(dx, dy, dz)
  if (!l) return h
  const [e, s] = l
  h = craterGround(e, s, h, h0)
  // (the cave itself is archived with the underground: branch archive/hollow-moon. The crater and the ship's pad stay.)
  if (!CAVE_OPEN) {
    const dp0 = Math.hypot(e - PAD.e, s - PAD.s)
    if (dp0 < PAD.r + 8) h += (h0 + 0.4 - h) * (1 - smooth(PAD.r, PAD.r + 8, dp0))
    return h
  }
  // Every segment of the passage shapes the ground, and their effects are combined (the highest bank, the
  // deepest cut) — each fading to nothing at its edges, so the ground is continuous everywhere. (Taking
  // only the nearest segment's width and floor, the ground jumped where the nearest one changed — 4 m of
  // passage against 16 m of hall — and drew cracks and ridges in long polygonal lines over the hill.)
  const segs = tubeSegments(e, s)
  // The bank the mouth opens in: the wall built up round and over it (slumped regolith over rock), a steep
  // face at the mouth, so the cave is set into the slope and not stood out from it.
  let bank = h
  const noise = 0.6 * (vn(e * 0.4, s * 0.4) - 0.5)
  for (const n of segs) {
    if (n.i <= MOUTH - 1 || n.i >= MOUTH + 2.2 || n.d >= n.w + 13) continue
    const top = h0 + n.floor + n.h + 1.5 + noise
    const wa = Math.pow(smooth(MOUTH - 1, MOUTH + 0.05, n.i), 1.4) * (1 - smooth(MOUTH + 1.2, MOUTH + 2.2, n.i))
    const wl = Math.pow(1 - smooth(n.w + 2.5, n.w + 13, n.d), 1.3)
    bank = Math.max(bank, h + (top - h) * wa * wl)
  }
  h = bank
  // The approach (graded down to the mouth's floor — wide on the crater floor, narrowing to the mouth), and
  // past the mouth, the slot: straight down to the floor, its walls steep (behind the passage's own rock).
  let low = h
  for (const n of segs) {
    const lat = 4 - 3 * smooth(0.5, 1.0, n.i)
    const wApp = 1 - smooth(n.w - 0.5, n.w + lat, n.d)
    const wSlot = carve ? (1 - smooth(n.w + 0.2, n.w + 0.8, n.d)) * (carve === 'render' ? 1 - smooth(MOUTH + 0.3, MOUTH + 0.55, n.i) : 1) : 0
    // (one weight handed over from the approach's to the slot's at the mouth: two half-weights there left a
    // hump across the mouth, halfway down)
    const k = smooth(MOUTH - 0.05, MOUTH + 0.05, n.i)
    const w = wApp * (1 - k) + wSlot * k
    if (w > 0) low = Math.min(low, h + (Math.min(h, h0 + n.floor) - h) * w)
  }
  h = low
  const dp = Math.hypot(e - PAD.e, s - PAD.s)
  if (dp < PAD.r + 8) h += (h0 + 0.4 - h) * (1 - smooth(PAD.r, PAD.r + 8, dp))
  return h
}

/** Ground kept clear of rocks (crater-local e, s, radius): along the passage, round the mouth, the pad. */
export const CAVE_CLEARINGS: [number, number, number][] = [
  ...TUBE.flatMap((a, i) => {
    if (i === TUBE.length - 1) return [[a[0], a[1], a[3] + 2] as [number, number, number]]
    const b = TUBE[i + 1]
    return [0, 0.5].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.max(a[3], b[3]) + 2.5] as [number, number, number])
  }),
  [TUBE[0][0], TUBE[0][1] + 3, 6],
  [PAD.e, PAD.s, PAD.r + 2],
]
