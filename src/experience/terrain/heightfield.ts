/**
 * The lunar surface as a pure, deterministic function of position: height (m) at (x, z), the regolith's
 * maturity (fresh ejecta is brighter) and how rocky the ground is. Used by the terrain worker (meshes,
 * baked sun shadows), the rock scatter, and the rover physics — so what you see is what you drive on.
 *
 * The landscape is open, cratered lunar plain: no mountains, only gentle long-wavelength undulation and
 * craters from 0.8 m to 1.4 km.
 *
 * Science it follows (sources in docs/TERRAIN.md):
 *  - Crater numbers: the equilibrium size-frequency distribution of small mare craters,
 *    N(≥D) ≈ 0.079 · D⁻² per m² (D in metres).
 *  - Fresh simple craters: depth ≈ 0.2 D, rim ≈ 0.04 D above the plain, ejecta thinning as (r/R)⁻³ out
 *    to ~2.5 radii. Older craters are shallower and softer (diffusive degradation).
 *  - Craters wider than ~4× the regolith depth (~6 m on the maria) dig into bedrock and are blocky.
 *  - The Moon is curved: the ground falls away by d²/2R, so from a rover the horizon is ~2.4 km off.
 *
 * x is east, z is south (three.js: y up, the camera looks along −z by default), heights in metres.
 */

export const MOON_RADIUS = 1737.4e3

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
  [600, 1400], // the odd large crater on the valley floor
  [150, 600],
  [50, 150],
  [18, 50],
  [7, 18],
  [2.5, 7],
  [0.8, 2.5],
] as const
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
  const perM2 = K_SFD * (1 / (dmin * dmin) - 1 / (dmax * dmax)) * (dmin >= 150 ? 0.35 : 1)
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
    out.push({
      x: (ci + hash2(ci, cj, s + 2)) * b.cell,
      z: (cj + hash2(ci, cj, s + 3)) * b.cell,
      r: D / 2,
      depth: D * (0.05 + 0.15 * fresh * fresh), // 0.2 D fresh → 0.05 D old
      rim: D * (0.006 + 0.034 * fresh * fresh), // 0.04 D fresh → 0.006 D old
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
  return fbm(x / 1600, z / 1600, 4, 19) * 40 + fbm(x / 300, z / 300, 3, 23) * 4
}

// Cell → craters, cached: height samples never allocate (a chunk takes tens of thousands of samples).
const cellCache = new Map<number, Crater[]>()
function craters(bi: number, b: Band, ci: number, cj: number): Crater[] {
  const key = (bi * 73856093) ^ Math.imul(ci, 19349663) ^ Math.imul(cj, 83492791)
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
 * Height (m) at (x, z). minFeature (m): skip craters and noise finer than this (the mesh can't show them
 * there anyway) — the near ground passes ~0.25, distant chunks tens of metres.
 */
export function heightAt(x: number, z: number, minFeature = 0.25): number {
  return naturalHeight(x, z, minFeature)
}

function naturalHeight(x: number, z: number, minFeature: number): number {
  let h = macro(x, z)
  for (let bi = 0; bi < BAND.length; bi++) {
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
  // The Moon's curvature, from the origin.
  h -= (x * x + z * z) / (2 * MOON_RADIUS)
  return h
}

/**
 * Surface character at (x, z): maturity 0…1 (1 = mature dark regolith, low = fresh bright ejecta) and
 * rockiness 0…1 (boulder fields around fresh blocky craters).
 */
export function surfaceAt(x: number, z: number, minFeature = 1): { fresh: number; rocky: number } {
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
          if (r > 3.2) continue
          const f = Math.pow(1 - c.age, 3) * (1 - smooth(1.2, 3.2, r))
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
