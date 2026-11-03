import * as THREE from 'three'
import { hash2, heightAt, surfaceAt } from './heightfield'
import { CLEARING_RADIUS, STATIONS } from '../../content/stations'
import { roadDistance } from '../../content/orbit'

/**
 * Where the rocks lie: the cobbles and boulders that litter the regolith, thickest on the ejecta of young
 * craters that dug into bedrock (surfaceAt().rocky) and sparse elsewhere. Sizes follow a power law (many
 * small, few large, cumulative N(≥D) ∝ D⁻²). Every rock is fixed by a hash of its ground cell, so the
 * field is the same every visit.
 */

export const TIERS = [
  // cobbles: everywhere near the viewer (a light mesh: they're small; past ~35 m they'd be ~1 px)
  { dmin: 0.08, dmax: 0.7, base: 0.22, rocky: 1.5, radius: 35, seed: 101, detail: 1, cell: 8 },
  // boulders: mostly on blocky ejecta, visible from afar (coarser cells: few rocks, a wide field)
  { dmin: 0.7, dmax: 3.2, base: 0.0006, rocky: 0.06, radius: 260, seed: 202, detail: 2, cell: 32 },
]
export const VARIANTS = 4

export interface Rock {
  x: number
  y: number
  z: number
  d: number
  rot: THREE.Euler
  flat: number
  tone: number
  variant: number // which mesh (tier × shape) draws it
}

/** Ground always kept clear of rocks: the landing point and around every station (x, z, radius). */
export const CLEARINGS: [number, number, number][] = [
  [0, 0, 2.6],
  ...STATIONS.map((st) => [st.x, st.z, CLEARING_RADIUS] as [number, number, number]),
  // Ground under a station's landmark model (content/stations.ts).
  ...STATIONS.filter((st) => st.landmark).map(
    (st) => [st.x + st.landmark!.offset[0], st.z + st.landmark!.offset[1], st.landmark!.height * 1.2] as [number, number, number],
  ),
]

/**
 * The rocks of one ground cell of one tier (before clearings), cached: a cell's rocks never change,
 * so moving the rover only computes the cells newly in reach (a fresh 32 m step costs a few ms instead
 * of ~50 ms for the whole field). Shared by the drawn rocks, the physics colliders and the camera mast.
 */
const cellCache = new Map<string, Rock[]>()
function cellRocks(ti: number, i: number, j: number): Rock[] {
  const key = `${ti}:${i}:${j}`
  let list = cellCache.get(key)
  if (list) return list
  if (cellCache.size > 40000) cellCache.clear()
  const t = TIERS[ti],
    C = t.cell
  const umin = (t.dmin / t.dmax) ** 2
  list = []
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
    rmax = Math.max(rmax, surfaceAt((i + a) * C, (j + b) * C, 2).rocky)
  const expect = (t.base + t.rocky * rmax) * C * C
  const n = Math.floor(expect) + (hash2(i, j, t.seed) < expect % 1 ? 1 : 0)
  for (let k = 0; k < n; k++) {
    const h = (q: number) => hash2(i * 131 + k, j * 71 + q, t.seed + k)
    const x = (i + h(1)) * C,
      z = (j + h(2)) * C
    if (C > 8 && rmax > 0) {
      const local = surfaceAt(x, z, 2).rocky
      if (h(11) > (t.base + t.rocky * local) / (t.base + t.rocky * rmax)) continue
    }
    const u = umin + (1 - umin) * h(3)
    const d = t.dmin / Math.sqrt(u) // inverse CDF of N(≥D) ∝ D⁻² between dmin and dmax
    const flat = 0.5 + 0.4 * h(4)
    // Partly buried: the centre sits half a height above the ground (the mesh is a unit sphere), less
    // a sinking of 5–30% of the height. Ground as the nearest terrain chunks draw it (~0.45 m detail).
    const y = heightAt(x, z, 0.45) + d * flat * (0.5 - 0.05 - 0.25 * h(5))
    list.push({
      x,
      y,
      z,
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

export function scatter(cx: number, cz: number, extraClear: [number, number, number][] = []): Rock[][] {
  const keepClear = [...CLEARINGS, ...extraClear]
  const out: Rock[][] = Array.from({ length: TIERS.length * VARIANTS }, () => [])
  for (const [ti, t] of TIERS.entries()) {
    const r = t.radius,
      C = t.cell,
      c0 = Math.floor((cx - r) / C),
      c1 = Math.floor((cx + r) / C)
    const r0 = Math.floor((cz - r) / C),
      r1 = Math.floor((cz + r) / C)
    for (let i = c0; i <= c1; i++) {
      for (let j = r0; j <= r1; j++) {
        if (Math.hypot((i + 0.5) * C - cx, (j + 0.5) * C - cz) > r) continue
        for (const rock of cellRocks(ti, i, j)) {
          if (keepClear.some(([kx, kz, kr]) => Math.hypot(rock.x - kx, rock.z - kz) < kr)) continue
          // The autodrive loop (content/orbit.ts) is kept free of boulders, 3 m either side: unseen, but the
          // rover can drive it unattended. (Small cobbles stay: they're driven over.)
          if (rock.d >= 0.3 && roadDistance(rock.x, rock.z) < 3 + rock.d / 2) continue
          out[rock.variant].push(rock)
        }
      }
    }
  }
  return out
}

/**
 * Computes, within `budgetMs`, the not-yet-cached cells around (cx, cz) — called a little every frame
 * for where the rover is heading, so when it gets there the rocks are ready and scatter() is cheap.
 */
export function warmScatter(cx: number, cz: number, budgetMs: number) {
  const t0 = performance.now()
  for (const [ti, t] of TIERS.entries()) {
    const r = t.radius,
      C = t.cell
    for (let i = Math.floor((cx - r) / C); i <= Math.floor((cx + r) / C); i++) {
      for (let j = Math.floor((cz - r) / C); j <= Math.floor((cz + r) / C); j++) {
        if (cellCache.has(`${ti}:${i}:${j}`)) continue
        if (Math.hypot((i + 0.5) * C - cx, (j + 0.5) * C - cz) > r) continue
        cellRocks(ti, i, j)
        if (performance.now() - t0 > budgetMs) return false
      }
    }
  }
  return true
}
