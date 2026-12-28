import * as THREE from 'three'
import { dirFromFace, faceCoords, faceOf, hash2, heightAtDir, PLANET_R, surfaceAtDir } from './heightfield'
import { CLEARING_RADIUS, STATIONS } from '../../content/stations'
import { roadDistance } from '../../content/orbit'
import { STATION_POS, stationLocal } from '../stations/stationPlace'
import { FINDS } from '../../content/finds'
import { chartPoint } from '../world/planet'
import { CAVE_CLEARINGS, dirOfLocal } from '../world/cavePlace'

/**
 * Where the rocks lie: the cobbles and boulders that litter the regolith, thickest on the ejecta of young
 * craters that dug into bedrock (surfaceAtDir().rocky) and sparse elsewhere. Sizes follow a power law
 * (many small, few large, cumulative N(≥D) ∝ D⁻²). Every rock is fixed by a hash of its ground cell, so
 * the field is the same every visit.
 *
 * On the little moon, rocks are laid out on each cube face's own grid of cells (face coordinates in
 * metres: heightfield.ts) and kept only where they fall within that face, so the faces' fields meet
 * without gaps or doubles. Positions are world points; `up` is the local vertical a rock sits on.
 */

// (Half the density of a real lunar field since 2026-11-03, at the owner's request: fewer rocks.)
export const TIERS = [
  // cobbles: everywhere near the viewer (a light mesh: they're small; past ~35 m they'd be ~1 px)
  { dmin: 0.08, dmax: 0.7, base: 0.12, rocky: 0.75, radius: 35, seed: 101, detail: 2, cell: 8 },
  // boulders: mostly on blocky ejecta, visible from afar (coarser cells: few rocks, a wide field)
  { dmin: 0.7, dmax: 3.2, base: 0.0004, rocky: 0.03, radius: 160, seed: 202, detail: 4, cell: 32 },
  // gravel: the stones the Apollo photographs show everywhere underfoot, 3–15 cm, close round the viewer
  // only (drawn, never collided: smaller than the wheels notice; Rocks.tsx draws them without shadows)
  { dmin: 0.03, dmax: 0.15, base: 0.7, rocky: 2.0, radius: 20, seed: 303, detail: 1, cell: 4 },
]
/** The gravel tier's index (visual only). */
export const GRAVEL = 2
export const VARIANTS = 4

export interface Rock {
  x: number
  y: number
  z: number
  up: THREE.Vector3 // the local vertical
  d: number
  rot: THREE.Euler // (relative to the local vertical)
  flat: number
  tone: number
  variant: number // which mesh (tier × shape) draws it
}

/** Ground always kept clear of rocks (world x, y, z, radius): the landing point and around every station. */
export const CLEARINGS: [number, number, number, number][] = [
  [0, 0, 0, 2.6],
  ...STATION_POS.map((p) => [p.x, p.y, p.z, CLEARING_RADIUS] as [number, number, number, number]),
  // Ground under a station's landmark model (content/stations.ts).
  ...STATIONS.flatMap((st, i) => {
    if (!st.landmark) return []
    const p = stationLocal(i, st.landmark.offset[0], 0, st.landmark.offset[1])
    return [[p.x, p.y, p.z, st.landmark.height * 1.2] as [number, number, number, number]]
  }),
  ...STATIONS.flatMap((st, i) =>
    (st.real ?? []).map((m) => {
      const p = stationLocal(i, m.offset[0], 0, m.offset[1])
      return [p.x, p.y, p.z, 6] as [number, number, number, number]
    }),
  ),
  // The places to find (content/finds.ts).
  ...FINDS.map((f) => {
    const p = chartPoint(f.x, f.z)
    return [p.x, p.y, p.z, 11] as [number, number, number, number]
  }),
  // The cave's passage and the alien ship's pad (world/cavePlace.ts).
  ...CAVE_CLEARINGS.map(([e, s, r]) => {
    const [dx, dy, dz] = dirOfLocal(e, s)
    const k = PLANET_R + heightAtDir(dx, dy, dz, 0.45)
    return [dx * k, dy * k - PLANET_R, dz * k, r] as [number, number, number, number]
  }),
]

/**
 * The rocks of one ground cell of one tier on one face (before clearings), cached: a cell's rocks never
 * change, so moving the rover only computes the cells newly in reach. Shared by the drawn rocks, the
 * physics colliders and the camera mast.
 */
const cellCache = new Map<string, Rock[]>()
const dd: number[] = [0, 0, 0]
function cellRocks(face: number, ti: number, i: number, j: number): Rock[] {
  const key = `${face}:${ti}:${i}:${j}`
  let list = cellCache.get(key)
  if (list) return list
  if (cellCache.size > 40000) cellCache.clear()
  const t = TIERS[ti],
    C = t.cell
  const umin = (t.dmin / t.dmax) ** 2
  list = []
  const seed = t.seed + face * 7717
  const rockiness = (u: number, v: number) => {
    dirFromFace(face, u, v, dd)
    return surfaceAtDir(dd[0], dd[1], dd[2], 2, false).rocky // (no rays: only the rockiness)
  }
  // Rockiness varies within a big cell (boulder fields hug young craters): draw for the rockiest corner,
  // then thin each rock by the rockiness where it actually lands.
  let rmax = 0
  for (const [a, b] of [
    [0.5, 0.5],
    [0.15, 0.15],
    [0.85, 0.15],
    [0.15, 0.85],
    [0.85, 0.85],
  ])
    rmax = Math.max(rmax, rockiness((i + a) * C, (j + b) * C))
  const expect = (t.base + t.rocky * rmax) * C * C
  const n = Math.floor(expect) + (hash2(i, j, seed) < expect % 1 ? 1 : 0)
  for (let k = 0; k < n; k++) {
    const h = (q: number) => hash2(i * 131 + k, j * 71 + q, seed + k)
    const u = (i + h(1)) * C,
      v = (j + h(2)) * C
    dirFromFace(face, u, v, dd)
    if (faceOf(dd[0], dd[1], dd[2]) !== face) continue // (another face's rock)
    if (C > 8 && rmax > 0) {
      const local = rockiness(u, v)
      if (h(11) > (t.base + t.rocky * local) / (t.base + t.rocky * rmax)) continue
    }
    const uu = umin + (1 - umin) * h(3)
    const d = t.dmin / Math.sqrt(uu) // inverse CDF of N(≥D) ∝ D⁻² between dmin and dmax
    const flat = 0.5 + 0.4 * h(4)
    // Partly buried, as rocks on the Moon sit (rolled in, half sunk in regolith that has crept round them):
    // the centre just above the ground, the flattened base (Rocks.tsx: 0.1 of the unit size below the centre)
    // a little below it. Ground as the nearest terrain chunks draw it (~0.45 m detail). (Lifted half a
    // height, as before the angular shapes, the rocks floated.)
    const r = PLANET_R + heightAtDir(dd[0], dd[1], dd[2], 0.45) + d * flat * (0.06 - 0.1 * h(5))
    list.push({
      x: dd[0] * r,
      y: dd[1] * r - PLANET_R,
      z: dd[2] * r,
      up: new THREE.Vector3(dd[0], dd[1], dd[2]),
      d,
      flat,
      rot: new THREE.Euler(h(7) * 0.5, h(8) * Math.PI * 2, h(9) * 0.5),
      tone: h(10),
      variant: ti * VARIANTS + Math.floor(h(6) * VARIANTS),
    })
  }
  cellCache.set(key, list)
  return list
}

type P3 = { x: number; y: number; z: number }
const cd: number[] = [0, 0, 0]
/** The cells (face, tier, i, j) within each tier's radius of world point c. */
function forCells(c: P3, fn: (face: number, ti: number, i: number, j: number) => boolean | void) {
  const l = Math.hypot(c.x, c.y + PLANET_R, c.z)
  cd[0] = c.x / l
  cd[1] = (c.y + PLANET_R) / l
  cd[2] = c.z / l
  for (const [ti, t] of TIERS.entries()) {
    const ang = t.radius / PLANET_R
    for (let f = 0; f < 6; f++) {
      // A face can hold rocks in reach only if the point is within reach of it.
      const ax = f >> 1,
        s = f & 1 ? -1 : 1
      if (cd[ax] * s < Math.cos(Math.PI / 4 + ang) * 0.9) continue
      const [cu, cv] = faceCoords(f, cd)
      const r = t.radius * 1.3, // (face coordinates stretch toward the corners)
        C = t.cell
      for (let i = Math.floor((cu - r) / C); i <= Math.floor((cu + r) / C); i++)
        for (let j = Math.floor((cv - r) / C); j <= Math.floor((cv + r) / C); j++) if (fn(f, ti, i, j) === false) return false
    }
  }
  return true
}

/** The rocks round c, by mesh variant. `minD`: only tiers that can hold rocks this big (m) — the physics,
 * the autopilot and the camera mast want only the big ones, and skip the gravel's thousands. */
export function scatter(c: P3, extraClear: [number, number, number, number][] = [], minD = 0): Rock[][] {
  const keepClear = [...CLEARINGS, ...extraClear]
  const out: Rock[][] = Array.from({ length: TIERS.length * VARIANTS }, () => [])
  forCells(c, (face, ti, i, j) => {
    if (TIERS[ti].dmax < minD) return
    const r = TIERS[ti].radius
    for (const rock of cellRocks(face, ti, i, j)) {
      if (Math.hypot(rock.x - c.x, rock.y - c.y, rock.z - c.z) > r) continue
      if (keepClear.some(([kx, ky, kz, kr]) => Math.hypot(rock.x - kx, rock.y - ky, rock.z - kz) < kr)) continue
      // The autodrive loop (content/orbit.ts) is kept free of boulders, 3 m either side: unseen, but the
      // rover can drive it unattended. (Small cobbles stay: they're driven over.)
      if (rock.d >= 0.3 && roadDistance(rock) < 3 + rock.d / 2) continue
      out[rock.variant].push(rock)
    }
  })
  return out
}

/**
 * Computes, within `budgetMs`, the not-yet-cached cells around world point c — called a little every
 * frame for where the rover is heading, so when it gets there the rocks are ready and scatter() is cheap.
 */
export function warmScatter(c: P3, budgetMs: number) {
  const t0 = performance.now()
  return forCells(c, (face, ti, i, j) => {
    if (cellCache.has(`${face}:${ti}:${i}:${j}`)) return
    cellRocks(face, ti, i, j)
    if (performance.now() - t0 > budgetMs) return false
  })
}
