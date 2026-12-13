/**
 * The surface of the little moon as a pure, deterministic function: height (m) above its datum sphere,
 * the regolith's maturity (fresh ejecta is brighter) and how rocky the ground is. Used by the terrain
 * worker (meshes, baked sun shadows), the rock scatter, and the rover physics — so what you see is what
 * you drive on.
 *
 * The moon is a sphere 1.2 km round (PLANET_R ≈ 191 m), centred straight below the landing point. Its
 * surface is laid out on the six faces of a cube (equal-angle face coordinates in metres: `faceCoords`),
 * each face carrying a 2D field of craters (`height2D`); near a face's edge the neighbouring faces'
 * fields are blended in (`heightAtDir`), so there is no seam. The landing point is the middle of the top
 * face, where face coordinates are just metres east (x) and south (z).
 *
 * The landscape is cratered regolith: gentle undulation and craters from 0.7 m to ~120 m.
 *
 * Science it follows (sources in docs/TERRAIN.md):
 *  - Crater numbers: the equilibrium size-frequency distribution of small mare craters,
 *    N(≥D) ≈ 0.079 · D⁻² per m² (D in metres).
 *  - Fresh simple craters: depth ≈ 0.2 D, rim ≈ 0.04 D above the plain, ejecta thinning as (r/R)⁻³ out
 *    to ~2.5 radii. Older craters are shallower and softer (diffusive degradation).
 *  - Craters wider than ~4× the regolith depth (~6 m on the maria) dig into bedrock and are blocky.
 *  - The Moon is curved: the ground falls away by d²/2R, so from a rover the horizon is close.
 *
 * x is east, z is south (three.js: y up, the camera looks along −z by default), heights in metres.
 */

import { CLEARING_RADIUS, STATIONS } from '../../content/stations'
import { L, PLANET_CIRCUMFERENCE } from '../../content/scale'
import { CAVE_OPEN, CAVE_UP, caveShape, dirOfLocal, insideOnTube, localOf, MOUTH, TUBE } from '../world/cavePlace'

// ── The real ground: NASA's elevation model of Tranquility Base ──
// LRO's narrow-angle camera stereo model of the Apollo 11 site (NAC_DTM_APOLLO11, NASA/GSFC/Arizona State
// University, 2 m per post): six 360 m squares of it, one per cube face, each with its regional tilt removed
// (apollo11-dtm.bin: 6 × 305 × 305 signed 16-bit millimetres, predicted: see unpredict(); scripts/terrain/dtm_bake2.py). The top face —
// where the rover lands — is centred on the Lunar Module's own spot, Little West crater ~60 m to the east;
// the other five are the most cratered squares of the strip with no more than ~20 m of relief (deeper ones
// would dent a moon 191 m round). Craters finer than the model resolves (under ~6 m) are added on top.
const DTM_N = 305 // (181 on the 1.2 km moon: ±304 m now covers a face of the 2.2 km one and its blend)
/** The model was baked for the 2.2 km moon; on a bigger one it is stretched with it, across and up alike (its
 * craters the same shape, only bigger: stretched across alone, the ground would flatten). */
const DTM_K = PLANET_CIRCUMFERENCE / 2200
const DTM_STEP = 2 * DTM_K // m between posts
const DTM_HALF = ((DTM_N - 1) * DTM_STEP) / 2 // 304 m: the squares overlap the face edges, where faces blend
const DTM_URL = new URL('./apollo11-dtm.bin', import.meta.url)
let dtm: Int16Array | null = null
async function loadDtm(): Promise<void> {
  try {
    if (DTM_URL.protocol === 'file:') {
      // (tests in Node: read it from the disk)
      const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (u: URL) => Uint8Array }
      const b = fs.readFileSync(DTM_URL)
      dtm = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
    } else {
      const r = await fetch(DTM_URL)
      if (!r.ok) throw new Error(`DTM ${r.status}`)
      dtm = new Int16Array(await r.arrayBuffer())
    }
    if (dtm.length !== 6 * DTM_N * DTM_N) dtm = null
    else unpredict(dtm)
  } catch (e) {
    // (unreachable: the procedural ground stands in — the game still plays)
    console.warn('terrain: the NASA elevation model did not load; using the procedural ground', e)
    dtm = null
  }
}
/**
 * The file holds each post's difference from a planar prediction (left + up − up-left: smooth ground predicts
 * well, so gzip halves it; scripts/terrain/dtm_bake2.py). Rebuilt in place, face by face, row by row.
 */
function unpredict(h: Int16Array) {
  const n = DTM_N
  for (let f = 0; f < 6; f++) {
    const o = f * n * n
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = o + y * n + x
        const pred = y === 0 ? (x === 0 ? 0 : h[i - 1]) : x === 0 ? h[i - n] : h[i - 1] + h[i - n] - h[i - n - 1]
        h[i] = h[i] + pred
      }
  }
}
// Everything that samples the ground waits for it (the game's bundle and the workers; ~0.4 MB, fetched while
// the start page plays).
await loadDtm()
/** Whether the ground is NASA's elevation model (false only if it failed to load). */
export const realGround = () => dtm !== null

const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
/** The model's height (m) on face f at face coordinates (u, v): bicubic (Catmull–Rom), smooth across posts. */
function dtmAt(f: number, u: number, v: number): number {
  const D = dtm!
  const gx = Math.min(DTM_N - 1.001, Math.max(0, (u + DTM_HALF) / DTM_STEP))
  const gy = Math.min(DTM_N - 1.001, Math.max(0, (v + DTM_HALF) / DTM_STEP))
  const ix = Math.floor(gx),
    iy = Math.floor(gy)
  const tx = gx - ix,
    ty = gy - iy
  const base = f * DTM_N * DTM_N
  const row = (j: number) => {
    const y = Math.min(DTM_N - 1, Math.max(0, j))
    const o = base + y * DTM_N
    const at = (i: number) => D[o + Math.min(DTM_N - 1, Math.max(0, i))]
    return cr(at(ix - 1), at(ix), at(ix + 1), at(ix + 2), tx)
  }
  return cr(row(iy - 1), row(iy), row(iy + 1), row(iy + 2), ty) * 0.001 * DTM_K
}
/** The model's slope (degrees) on face f at (u, v). */
function dtmSlope(f: number, u: number, v: number): number {
  const e = 1.5
  const sx = (dtmAt(f, u + e, v) - dtmAt(f, u - e, v)) / (2 * e)
  const sz = (dtmAt(f, u, v + e) - dtmAt(f, u, v - e)) / (2 * e)
  return (Math.atan(Math.hypot(sx, sz)) * 180) / Math.PI
}

export const MOON_RADIUS = 1737.4e3
/** The little moon: 1.2 km round (3 km until 2026-11-11, then 1.5 km until 2026-11-20). Its centre is (0, −PLANET_R, 0): the landing point is on top. */
export { PLANET_CIRCUMFERENCE }
export const PLANET_R = PLANET_CIRCUMFERENCE / (2 * Math.PI)

// ── Deterministic hashing and value noise ──
export function hash2(i: number, j: number, s: number): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function vnoise(x: number, z: number, s: number): number {
  const xi = Math.floor(x),
    zi = Math.floor(z)
  const xf = x - xi,
    zf = z - zi
  const u = xf * xf * (3 - 2 * xf),
    v = zf * zf * (3 - 2 * zf)
  const a = hash2(xi, zi, s),
    b = hash2(xi + 1, zi, s),
    c = hash2(xi, zi + 1, s),
    d = hash2(xi + 1, zi + 1, s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, z: number, oct: number, s: number): number {
  let sum = 0,
    amp = 0.5,
    f = 1
  for (let i = 0; i < oct; i++) {
    sum += amp * (vnoise(x * f, z * f, s + i) - 0.5)
    f *= 2.03
    amp *= 0.5
  }
  return sum
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ── Craters ──
// Size bands (m). Each band lives on its own hashed grid of cells ~3× the band's largest crater.
const BANDS = [
  [40, 96], // the moon's great craters (a few; a third of a face across)
  [32, 40], // (the two largest bands scale with the moon; the rest keep their sizes and seeds)
  [15, 40],
  [6, 15],
  [2.2, 6],
  [0.7, 2.2],
] as const
/** The first band finer than the elevation model resolves: with the model, only these are procedural. */
const FINE_BAND = 4 // [2.2, 6] m and [0.7, 2.2] m
const K_SFD = 0.079 // N(≥D) per m², D in metres (equilibrium, small mare craters)

interface Band {
  dmin: number
  dmax: number
  cell: number
  expect: number
  seed: number
}
const BAND: Band[] = BANDS.map(([dmin, dmax], i) => {
  const cell = dmax * 3
  // Expected craters per cell from the cumulative distribution, thinned for the largest bands (a valley
  // floor isn't saturated at hundreds of metres).
  const perM2 = K_SFD * (1 / (dmin * dmin) - 1 / (dmax * dmax)) * (dmin >= 40 ? 0.5 : 1)
  return { dmin, dmax, cell, expect: perM2 * cell * cell, seed: 7919 * (i + 1) }
})

export interface Crater {
  x: number
  z: number
  r: number
  depth: number
  rim: number
  age: number
  blocky: boolean
}

/** The craters of one cell of one band (deterministic). */
function cellCraters(b: Band, ci: number, cj: number, out: Crater[]): void {
  // How many: a Poisson draw (impacts are independent), so neighbouring cells differ the way a real
  // crater field does instead of tiling evenly.
  let n = 0
  {
    const u = hash2(ci, cj, b.seed)
    let p = Math.exp(-b.expect),
      F = p
    while (u > F && n < 4 * b.expect + 12) {
      n++
      p *= b.expect / n
      F += p
    }
  }
  for (let k = 0; k < n; k++) {
    const s = b.seed + k * 97
    const u = hash2(ci, cj, s + 1)
    // Within the band, sizes follow the same power law (more small ones): inverse-CDF of D⁻³ density.
    const d2 = 1 / (1 / (b.dmin * b.dmin) - u * (1 / (b.dmin * b.dmin) - 1 / (b.dmax * b.dmax)))
    const D = Math.sqrt(d2)
    // State of degradation. In equilibrium a crater is equally likely to be at any point of its life, but
    // diffusive erosion softens it fastest when young: depth halves within the first fraction of its
    // life. So few craters are fresh: freshness = (1 − t)⁵ for a uniform life fraction t (13% are
    // still sharp enough, freshness > 0.5, to hold a shadow at a low Sun).
    const fresh = Math.pow(1 - hash2(ci, cj, s + 5), 5)
    const age = 1 - fresh
    // The largest are shallow basins, not pits: on a moon 191 m round, a 96 m crater at the usual 0.2 D
    // would be 19 m deep and dent the moon's outline (seen from above it read lumpy, not round). Past
    // 24 m across, depth and rim grow more slowly than the width: 0.33× at 96 m.
    const flat = D > 24 ? Math.pow(24 / D, 0.8) : 1
    out.push({
      x: (ci + hash2(ci, cj, s + 2)) * b.cell,
      z: (cj + hash2(ci, cj, s + 3)) * b.cell,
      r: D / 2,
      depth: D * (0.05 + 0.15 * fresh * fresh) * flat, // 0.2 D fresh → 0.05 D old (less for the largest)
      rim: D * (0.006 + 0.034 * fresh * fresh) * flat, // 0.04 D fresh → 0.006 D old
      age,
      blocky: D > 24 && fresh > 0.45,
    })
  }
}

/** Height change (m) from one crater at distance² d2 (and its contribution to maturity/rockiness). */
function craterProfile(c: Crater, d2: number): number {
  const R = c.r
  const r2 = d2 / (R * R)
  if (r2 > 9) return 0
  const r = Math.sqrt(r2)
  // Bowl: parabolic, rising to the rim; wide old craters get flat floors.
  const bowl = (c.depth + c.rim) * r2 - c.depth
  // Ejecta blanket outside the rim: thins as (r/R)^-3, fading to nothing by 3 R.
  const ejecta = c.rim * Math.pow(Math.max(r, 1), -3) * (1 - smooth(2.2, 3, r))
  // Rim: blend the two (softer with age).
  const w = 0.08 + 0.35 * c.age
  const t = smooth(1 - w, 1 + w, r)
  return bowl * (1 - t) + ejecta * t
}

// ── Landscape ──
// The real lunar surface: no mountain walls, just the long, low undulation of the highland plains (tens
// of metres over kilometres) under the craters of every size.
function macro(x: number, z: number): number {
  return fbm(x / 130, z / 130, 4, 19) * 5 + fbm(x / 60, z / 60, 3, 23) * 1.4
}

// Cell → craters, cached: height samples never allocate (a chunk takes tens of thousands of samples).
const cellCache = new Map<number, Crater[]>()
function craters(bi: number, b: Band, ci: number, cj: number): Crater[] {
  // An exact key (cell indices are far inside ±32768): a hashed one could give two cells the same key, and
  // then whichever was asked for first answered for both — the ground depended on what had been sampled
  // before (found 2026-11-12: a driving test passed alone and failed after others).
  const key = (bi * 65536 + (ci + 32768)) * 65536 + (cj + 32768)
  let list = cellCache.get(key)
  if (!list) {
    if (cellCache.size > 60000) cellCache.clear()
    list = []
    cellCraters(b, ci, cj, list)
    cellCache.set(key, list)
  }
  return list
}
/**
 * Height (m) of one face's field at face coordinates (x, z). minFeature (m): skip craters and noise finer
 * than this (the mesh can't show them there anyway) — the near ground passes ~0.25, far chunks metres.
 */
export function height2D(x: number, z: number, minFeature = 0.25): number {
  return naturalHeight(x, z, minFeature)
}

function naturalHeight(x: number, z: number, minFeature: number, fromBand = 0): number {
  let h = fromBand === 0 ? macro(x, z) : 0
  for (let bi = fromBand; bi < BAND.length; bi++) {
    const b = BAND[bi]
    if (b.dmax < minFeature * 3) break
    const ci = Math.floor(x / b.cell),
      cj = Math.floor(z / b.cell)
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const c of craters(bi, b, ci + di, cj + dj)) {
          if (c.r * 2 < minFeature * 2) continue
          const dx = x - c.x,
            dz = z - c.z
          h += craterProfile(c, dx * dx + dz * dz)
        }
      }
    }
  }
  // Regolith micro-relief: decimetre bumps and ripples (only where the mesh is fine enough to show them).
  if (minFeature < 1) h += fbm(x / 3, z / 3, 3, 41) * 0.18 + fbm(x / 0.8, z / 0.8, 2, 43) * 0.05
  return h
}

/**
 * Surface character at (x, z): maturity 0…1 (1 = mature dark regolith, low = fresh bright ejecta) and
 * rockiness 0…1 (boulder fields around fresh blocky craters).
 */
export function surfaceAt(x: number, z: number, minFeature = 1, rays = true): { fresh: number; rocky: number } {
  let fresh = 0,
    rocky = 0
  for (let bi = 0; bi < BAND.length; bi++) {
    const b = BAND[bi]
    if (b.dmax < Math.max(6, minFeature * 3)) break
    const ci = Math.floor(x / b.cell),
      cj = Math.floor(z / b.cell)
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const c of craters(bi, b, ci + di, cj + dj)) {
          const dx = x - c.x,
            dz = z - c.z
          const r = Math.sqrt(dx * dx + dz * dz) / c.r
          if (r > (rays && c.age < 0.6 ? 5.5 : 3.2)) continue
          let f = Math.pow(1 - c.age, 3) * (1 - smooth(1.2, 3.2, r))
          // Rays: young craters throw bright streaks of immature ejecta radially, much farther than the
          // continuous blanket (Tycho, Copernicus, and the small fresh craters on LROC images). A few
          // hundred narrow lobes of three crater-seeded frequencies, thinning outward. (Within 5.5 R: the
          // neighbouring cells searched reach at least 6 R of this band's largest crater.)
          if (rays && c.age < 0.6 && r > 1) {
            const th = Math.atan2(dz, dx)
            const sd = c.x * 12.9898 + c.z * 78.233
            const lobe = (k: number, p: number, e: number) => Math.pow(0.5 + 0.5 * Math.sin(th * k + p), e)
            const ray = lobe(7, sd % 6.28, 14) + lobe(11, (sd * 1.7) % 6.28, 20) + 0.7 * lobe(19, (sd * 2.3) % 6.28, 26)
            const rf =
              Math.pow(1 - c.age, 3) * 0.9 * Math.min(1, ray) * (0.75 + 0.25 * Math.sin(r * 2.3 + sd)) * smooth(1.0, 1.5, r) * (1 - smooth(2.2, 5.5, r))
            if (rf > f) f = rf
          }
          if (f > fresh) fresh = f
          if (c.blocky) rocky = Math.max(rocky, (1 - c.age) * (1 - smooth(0.6, 2.4, r)))
        }
      }
    }
  }
  return { fresh: Math.min(1, fresh), rocky }
}

/** Craters at least minD across near (x, z) — for points of interest and the rover's camera to look at. */
export function nearestCraters(x: number, z: number, minD: number): Crater[] {
  const out: Crater[] = []
  BAND.forEach((b, bi) => {
    if (b.dmax < minD) return
    const ci = Math.floor(x / b.cell),
      cj = Math.floor(z / b.cell)
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) out.push(...craters(bi, b, ci + di, cj + dj))
  })
  return out.filter((c) => c.r * 2 >= minD)
}

// ── The sphere: cube faces and their blend ──
// Face f: axis a (0 x, 1 y, 2 z), sign, and the two axes its coordinates run along. Face 2 (+y) is the
// top, where the landing point is: its coordinates are metres east (x) and south (z) of it.
const FACES = [
  { a: 0, s: 1, u: 2, v: 1 },
  { a: 0, s: -1, u: 2, v: 1 },
  { a: 1, s: 1, u: 0, v: 2 },
  { a: 1, s: -1, u: 0, v: 2 },
  { a: 2, s: 1, u: 0, v: 1 },
  { a: 2, s: -1, u: 0, v: 1 },
] as const
export const TOP_FACE = 2
// Each face's field is offset (a different patch of craters on every face; none on the top one).
const OFFSET = FACES.map((_, f) => (f === TOP_FACE ? [0, 0] : [f * 5003.7, f * 3001.3]))
const BLEND = 40 // sharpness of the blend between faces near their edges (±~3° of each edge)

/** The face a unit direction lies in (its largest component). */
export function faceOf(dx: number, dy: number, dz: number): number {
  const ax = Math.abs(dx),
    ay = Math.abs(dy),
    az = Math.abs(dz)
  if (ax >= ay && ax >= az) return dx >= 0 ? 0 : 1
  if (ay >= az) return dy >= 0 ? 2 : 3
  return dz >= 0 ? 4 : 5
}

/** Face coordinates (m, equal-angle) of a unit direction on face f. */
export function faceCoords(f: number, d: [number, number, number] | number[]): [number, number] {
  const F = FACES[f]
  const n = d[F.a] * F.s
  return [PLANET_R * Math.atan2(d[F.u], n), PLANET_R * Math.atan2(d[F.v], n)]
}

/** The unit direction at face coordinates (u, v) (m) on face f. */
export function dirFromFace(f: number, u: number, v: number, out: number[] = [0, 0, 0]): number[] {
  const F = FACES[f]
  out[F.a] = F.s
  out[F.u] = Math.tan(u / PLANET_R)
  out[F.v] = Math.tan(v / PLANET_R)
  const l = Math.hypot(out[0], out[1], out[2])
  out[0] /= l
  out[1] /= l
  out[2] /= l
  return out
}

const dir3: number[] = [0, 0, 0]
/** Height (m) above the datum sphere along the unit direction (dx, dy, dz): the cratered ground, levelled
 * under the stations (a pad each, blended into the ground around). */
export function heightAtDir(dx: number, dy: number, dz: number, minFeature = 0.25, carve: boolean | 'render' = true): number {
  let h = groundAtDir(dx, dy, dz, minFeature)
  // Every pad in reach blends in, one after another (where two overlap — a station and its lander — taking
  // only the first left a step of up to ~1.2 m in the ground where the second's reach began).
  for (const p of PADS) {
    const c = dx * p.d[0] + dy * p.d[1] + dz * p.d[2]
    if (c < p.cosOuter) continue
    const dist = PLANET_R * Math.acos(Math.min(1, c))
    const w = 1 - smooth(p.r, p.r + 9, dist)
    h += (p.h - h) * w
  }
  // The hidden crater, its cave and the alien ship's pad (world/cavePlace.ts).
  // (cut at every level of detail alike: cut only on the fine chunks, a fine chunk's edge met a coarse
  // neighbour's uncut one — cracks along the chunk seams showed the cave's dark through the ground and
  // drew pale ribbons and dotted lines over the hill; the lid over the passage covers the cut everywhere)
  return hallFloor(dx, dy, dz, caveShape(dx, dy, dz, h, caveBase(), carve))
}
let caveH0: number | null = null

// The lift hall behind the cave's arch (cave/LiftHall.tsx, cave/CaveMouth.tsx: x east, z south from the crater-local
// point (0, −10)): its floor levelled, never raised, to the ground just inside the arch — else the crater's north
// wall, rising 7 m across it, filled the hall's back.
let hallH: number | null = null
let hallBusy = false
function hallFloor(dx: number, dy: number, dz: number, h: number) {
  const l = localOf(dx, dy, dz)
  if (!l) return h
  const x = l[0],
    z = l[1] + 10
  if (Math.abs(x) > 12 || z < -20 || z > 2) return h
  if (hallH === null) {
    if (hallBusy) return h
    hallBusy = true
    const d = dirOfLocal(0, -10 - 3.5)
    hallH = heightAtDir(d[0], d[1], d[2], 0.45)
    hallBusy = false
  }
  const w = (1 - smooth(8.6, 11.5, Math.abs(x))) * smooth(-19.5, -16.5, z) * (1 - smooth(-3.5, -1.5, z))
  return h > hallH ? h + (hallH - h) * w : h
}
/**
 * Whether the physics ground under world point (x, y, z) should have the cave's slot cut: near the mouth,
 * or down in the passage. Anywhere else it is the solid ground over it (the hill the lid draws), so a
 * rover crossing above the cave drives on ground, not into the slot (physics/groundPatch.ts).
 */
export function caveSlotWanted(x: number, y: number, z: number) {
  if (!CAVE_OPEN) return false
  const r = Math.hypot(x, y + PLANET_R, z)
  const dx = x / r,
    dy = (y + PLANET_R) / r,
    dz = z / r
  const l = localOf(dx, dy, dz)
  if (!l) return false
  // (past the hall's end wall, where the Throat leaves it for the hollow inside (inner/plan.ts), never: the
  // slot's rounded end there would stand as a wall of the ground across the Throat's corridor)
  {
    const a = TUBE[TUBE.length - 2],
      b = TUBE[TUBE.length - 1]
    const vx = b[0] - a[0],
      vz = b[1] - a[1],
      len = Math.hypot(vx, vz)
    if (((l[0] - b[0]) * vx + (l[1] - b[1]) * vz) / len > 3) return false
  }
  const n = insideOnTube(l[0], l[1])
  if (n.i < MOUTH + 0.7 && n.d < n.w + 14) return true
  return n.d < n.w + 0.8 && r - PLANET_R < caveBase() + n.floor + n.h
}
/** The plain's natural level at the hidden crater's centre (m above the datum). */
export function caveBase() {
  if (caveH0 === null) caveH0 = groundAtDir(CAVE_UP[0], CAVE_UP[1], CAVE_UP[2], 0.25)
  return caveH0
}

function groundAtDir(dx: number, dy: number, dz: number, minFeature: number): number {
  dir3[0] = dx
  dir3[1] = dy
  dir3[2] = dz
  const w0 = Math.abs(dx) ** BLEND,
    w1 = Math.abs(dy) ** BLEND,
    w2 = Math.abs(dz) ** BLEND
  const wmax = Math.max(w0, w1, w2)
  let h = 0,
    wsum = 0
  for (let a = 0; a < 3; a++) {
    const w = a === 0 ? w0 : a === 1 ? w1 : w2
    if (w < wmax * 0.002) continue
    const f = a * 2 + (dir3[a] >= 0 ? 0 : 1)
    const [u, v] = faceCoords(f, dir3)
    h += w * (dtm ? dtmAt(f, u, v) + naturalHeight(u + OFFSET[f][0], v + OFFSET[f][1], minFeature, FINE_BAND) : height2D(u + OFFSET[f][0], v + OFFSET[f][1], minFeature))
    wsum += w
  }
  return h / wsum + massifs(dx, dy, dz)
}

// ── Massifs ──
// The valley's walls, as in the Apollo 17 photographs of Taurus-Littrow: a few great rounded mountains,
// 26–36 m high and 160–210 m across, their slopes ~25–30° at the steepest, softened summits, long gentle
// shoulders, and broad spurs and gullies worn into them. On a moon this small the horizon is ~30 m
// away from the rover, so only mountains this size, this close, rise above it. Placed (chart metres, as
// the stations) clear of every station, the routes between them and the driving tests' sites — and out
// of the Sun's way: it stands 13° up, almost due east, so a 42 m massif's shadow runs ~300 m west, and
// none may fall on a station.
/** The massifs' sites: chart metres, foot radius r and height h (m). */
export const MASSIF_SITES = [
  // (scaled with the moon, ×0.8 on 2026-11-20: the same places in angle, the same slopes)
  // (×0.3 in height on 2026-11-22: at 26–36 m on a 191 m moon they bulged its outline into a potato
  // shape, seen from the tour's flights and from afar; now rolling highlands, the moon round)
  // (×11/6 with the moon on 2026-12-10, heights ×1.4 only: relative to the moon a little lower — rounder)
  { x: 264, z: 264, r: 104, h: 10 },
  { x: -240, z: -160, r: 104, h: 11 },
  { x: 72, z: -208, r: 80, h: 8 },
  { x: -48, z: 240, r: 104, h: 10 },
].map((m) => ({ x: L(m.x), z: L(m.z), r: L(m.r), h: Math.round(m.h * 1.4 * Math.pow(PLANET_CIRCUMFERENCE / 2200, 0.75)) })) // (taller with the moon: they stand over its farther horizon)
const MASSIFS = MASSIF_SITES.map((m, i) => {
  const d = chartDir(m.x, m.z)
  return { d, r: m.r, h: m.h, seed: 61 + i * 7, cosR: Math.cos(m.r / PLANET_R) }
})

function massifs(dx: number, dy: number, dz: number): number {
  let h = 0
  for (const m of MASSIFS) {
    const c = dx * m.d[0] + dy * m.d[1] + dz * m.d[2]
    if (c <= m.cosR) continue
    const t = 1 - (PLANET_R * Math.acos(Math.min(1, c))) / m.r // 0 at the foot, 1 at the summit
    const dome = 0.5 - 0.5 * Math.cos(Math.PI * t) // (steepest mid-slope: π/2 · h/r ≈ 27°)
    // Spurs and gullies: broad noise across the slopes, strongest mid-slope (none at the foot or summit).
    const n = fbm(dx * 5 + m.seed, dz * 5 - m.seed, 3, m.seed) * 2 // (−1…1)
    h += m.h * dome * (1 + 0.15 * n * Math.sin(Math.PI * t))
  }
  return h
}

/** Surface character along a unit direction (from the face it lies in). */
export function surfaceAtDir(dx: number, dy: number, dz: number, minFeature = 1, rays = true) {
  const f = faceOf(dx, dy, dz)
  dir3[0] = dx
  dir3[1] = dy
  dir3[2] = dz
  const [u, v] = faceCoords(f, dir3)
  if (dtm) {
    // From the real ground: steep crater walls are the fresh, bright, blocky ones (on the Moon a slope stays
    // steep only while young — erosion by micrometeorites rounds it off and darkens it within ~100 Myr).
    const s = dtmSlope(f, u, v)
    return { fresh: smooth(7, 20, s) * 0.85, rocky: smooth(13, 26, s) * 0.8 }
  }
  return surfaceAt(u + OFFSET[f][0], v + OFFSET[f][1], minFeature, rays)
}

/** A face's field offset (for things laid out in face coordinates, like the rocks). */
export const faceOffset = (f: number) => OFFSET[f]

/** Whether a face's grid (u right, v down) winds clockwise seen from outside: its triangles are flipped. */
export function faceFlipped(f: number): boolean {
  const F = FACES[f]
  const eu = [0, 0, 0],
    ev = [0, 0, 0]
  eu[F.u] = 1
  ev[F.v] = 1
  // The chunk's triangles face along ev × eu; outward is the face's axis, signed.
  const c = [ev[1] * eu[2] - ev[2] * eu[1], ev[2] * eu[0] - ev[0] * eu[2], ev[0] * eu[1] - ev[1] * eu[0]]
  return c[F.a] * F.s < 0
}

// ── Station pads ──
// A level pad under each station (and its landmark), at the ground's height at its centre, so stations
// and landers stand level wherever on the moon they are. (Station positions: chart metres east and south
// of the landing point, along the ground — as world/planet.ts chartDir.)
function chartDir(x: number, z: number): [number, number, number] {
  const d = Math.hypot(x, z)
  if (d < 1e-9) return [0, 1, 0]
  const a = d / PLANET_R
  return [(x / d) * Math.sin(a), Math.cos(a), (z / d) * Math.sin(a)]
}
const PADS = STATIONS.flatMap((st) => {
  const list: { x: number; z: number; r: number }[] = [{ x: st.x, z: st.z, r: CLEARING_RADIUS }]
  // (the landmark's offset is along the station's own east/south: near enough to chart offsets here)
  if (st.landmark) list.push({ x: st.x + st.landmark.offset[0], z: st.z + st.landmark.offset[1], r: st.landmark.height * 0.9 })
  return list
}).map(({ x, z, r }) => {
  const d = chartDir(x, z)
  return { d, r, h: groundAtDir(d[0], d[1], d[2], 0.25), cosOuter: Math.cos((r + 9) / PLANET_R) }
})
