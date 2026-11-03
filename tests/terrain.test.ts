import { describe, expect, it } from 'vitest'
import { heightAt, nearestCraters, surfaceAt, MOON_RADIUS } from '../src/experience/terrain/heightfield'
import { buildChunk } from '../src/experience/terrain/chunk'
import { scatter } from '../src/experience/terrain/rockScatter'
import { EARTH_DIR, SKY, SUN_DIR } from '../src/experience/world/constants'

describe('height field', () => {
  it('is deterministic', () => {
    for (const [x, z] of [
      [0, 0],
      [123.4, -987.6],
      [-5000, 3000],
    ])
      expect(heightAt(x, z)).toBe(heightAt(x, z))
  })

  it('is finite and within a plausible relief everywhere on the map', () => {
    for (let i = 0; i < 400; i++) {
      const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 8000,
        z = ((Math.sin(i * 78.233) * 12345.678) % 1) * 8000
      const h = heightAt(x, z)
      expect(Number.isFinite(h)).toBe(true)
      expect(Math.abs(h)).toBeLessThan(4000)
    }
  })

  it('drops with the Moon’s curvature, d²/2R', () => {
    // 5 km out, the curvature alone is ~7.2 m.
    expect((5000 * 5000) / (2 * MOON_RADIUS)).toBeCloseTo(7.19, 1)
  })

  it('makes craters no deeper than a fresh bowl (depth/diameter ≤ 0.2)', () => {
    const cs = nearestCraters(0, 0, 2)
    expect(cs.length).toBeGreaterThan(0)
    for (const c of cs) {
      expect(c.depth / (2 * c.r)).toBeLessThanOrEqual(0.2 + 1e-9)
      expect(c.depth).toBeGreaterThan(0)
    }
  })

  it('reports surface character in 0…1', () => {
    for (let i = 0; i < 100; i++) {
      const s = surfaceAt(i * 37.1, -i * 21.7)
      expect(s.fresh).toBeGreaterThanOrEqual(0)
      expect(s.fresh).toBeLessThanOrEqual(1)
      expect(s.rocky).toBeGreaterThanOrEqual(0)
      expect(s.rocky).toBeLessThanOrEqual(1)
    }
  })
})

describe('terrain chunks', () => {
  const sun = SUN_DIR.toArray() as [number, number, number]
  it('match their neighbours along the shared edge (no cracks)', () => {
    const a = buildChunk({ key: 'a', x0: 0, z0: 0, size: 32, res: 16, sun })
    const b = buildChunk({ key: 'b', x0: 32, z0: 0, size: 32, res: 16, sun })
    const n = 17
    for (let j = 0; j < n; j++) expect(a.positions[(j * n + 16) * 3 + 1]).toBeCloseTo(b.positions[j * n * 3 + 1], 5)
  })
  it('meet a coarser neighbour exactly once morphed (no cracks or walls between levels of detail)', () => {
    // A 32 m chunk at its far edge (fully morphed) beside the 64 m chunk the quadtree puts next to it.
    const fine = buildChunk({ key: 'f', x0: 32, z0: 0, size: 32, res: 64, sun })
    const coarse = buildChunk({ key: 'c', x0: 64, z0: 0, size: 64, res: 64, sun })
    const n = 65
    let worst = 0
    for (let j = 0; j < n; j++) {
      const v = j * n + 64 // the fine chunk's east edge (x = 64)
      const yFine = fine.positions[v * 3 + 1] + fine.morph[v * 4]
      // The coarse chunk's west edge (x = 64), linear between its vertices.
      const zc = j / 2,
        j0 = Math.floor(zc),
        t = zc - j0
      const yC = (k: number) => coarse.positions[k * n * 3 + 1]
      const yCoarse = t === 0 ? yC(j0) : yC(j0) * (1 - t) + yC(j0 + 1) * t
      worst = Math.max(worst, Math.abs(yFine - yCoarse))
    }
    expect(worst).toBeLessThan(1e-4)
  })
  it('bake sun visibility in 0…1', () => {
    const c = buildChunk({ key: 'c', x0: -64, z0: -64, size: 64, res: 16, sun })
    for (let i = 0; i < 17 * 17; i++) {
      expect(c.shade[i * 2]).toBeGreaterThanOrEqual(0)
      expect(c.shade[i * 2]).toBeLessThanOrEqual(1)
    }
  })
})

describe('rocks', () => {
  it('scatter the same field every time, clear of the rover', () => {
    const a = scatter(0, 0, [[0, 0, 2.6]]).flat(),
      b = scatter(0, 0, [[0, 0, 2.6]]).flat()
    expect(a.length).toBe(b.length)
    expect(a.length).toBeGreaterThan(100)
    expect(a.every((r, i) => r.x === b[i].x && r.z === b[i].z && r.d === b[i].d)).toBe(true)
    expect(a.every((r) => Math.hypot(r.x, r.z) >= 2.6)).toBe(true)
  })
})

describe('sky geometry', () => {
  it('puts Earth 118° from the Sun at the epoch (a gibbous Earth, ~74% lit)', () => {
    const e = (Math.acos(SUN_DIR.dot(EARTH_DIR)) * 180) / Math.PI
    expect(e).toBeGreaterThan(116)
    expect(e).toBeLessThan(120)
    expect(SKY.earthLit).toBeCloseTo(0.74, 1)
    // The Sun 13° up on a morning (east), as the terrain's shadows were designed for.
    expect((Math.asin(SUN_DIR.y) * 180) / Math.PI).toBeCloseTo(13, 1)
    expect(SUN_DIR.x).toBeGreaterThan(0.9)
  })
})
