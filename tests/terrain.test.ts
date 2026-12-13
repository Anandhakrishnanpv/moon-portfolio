import { describe, expect, it } from 'vitest'
import { dirFromFace, faceCoords, faceOf, heightAtDir, nearestCraters, PLANET_R, surfaceAt } from '../src/experience/terrain/heightfield'
import { buildChunk, SHADE_STRIDE } from '../src/experience/terrain/chunk'
import { KEY_DIRS } from '../src/experience/world/sunClock'
import { FACE_SIZE, selectLeaves } from '../src/experience/terrain/quadtree'
import { scatter } from '../src/experience/terrain/rockScatter'
import { EARTH_DIR, SKY, SUN_DIR } from '../src/experience/world/constants'

const randDir = (i: number) => {
  const z = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1
  const a = (((Math.sin(i * 78.233) * 12345.678) % 1) + 1) % 1
  const zz = z * 2 - 1,
    r = Math.sqrt(1 - zz * zz)
  return [r * Math.cos(a * 6.283), zz, r * Math.sin(a * 6.283)]
}

describe('the little moon', () => {
  it('is 4.2 km round', () => {
    expect(2 * Math.PI * PLANET_R).toBeCloseTo(4200, 6)
  })

  it('has a deterministic, finite surface with plausible relief everywhere', () => {
    for (let i = 0; i < 400; i++) {
      const [x, y, z] = randDir(i)
      const h = heightAtDir(x, y, z)
      expect(h).toBe(heightAtDir(x, y, z))
      expect(Number.isFinite(h)).toBe(true)
      expect(Math.abs(h)).toBeLessThan(60)
    }
  })

  it('has no seams between cube faces (heights are continuous across every edge)', () => {
    let worst = 0
    for (let i = 0; i < 300; i++) {
      // A point just inside a face edge, and one 2 cm away across it (in the neighbouring face).
      const f = i % 6
      const u = FACE_SIZE / 2 - 0.01,
        v = (((Math.sin(i * 3.7) * 999) % 1) * FACE_SIZE) / 2.2
      const a = dirFromFace(f, u, v),
        b = dirFromFace(f, u + 0.02, v)
      worst = Math.max(worst, Math.abs(heightAtDir(a[0], a[1], a[2]) - heightAtDir(b[0], b[1], b[2])))
    }
    expect(worst).toBeLessThan(0.05)
  })

  it("keeps the landing ground as it was: the top face's coordinates are metres east and south", () => {
    // (A point clear of the levelled station pads.)
    const d = dirFromFace(2, 60, 40)
    expect(faceOf(d[0], d[1], d[2])).toBe(2)
    const [u, v] = faceCoords(2, d)
    expect(u).toBeCloseTo(60, 6)
    expect(v).toBeCloseTo(40, 6)
    // (The height there is the real ground since 2026-12-08 — the Apollo 11 elevation model, heightfield.ts —
    // not the procedural field: only the coordinates are checked.)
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
  const keys = KEY_DIRS
  const world = (c: ReturnType<typeof buildChunk>, v: number) => [0, 1, 2].map((k) => c.positions[v * 3 + k] + c.origin[k])
  it('match their neighbours along the shared edge (no cracks)', () => {
    const n = 17
    const a = buildChunk({ key: 'a', face: 2, u0: 0, v0: 0, size: 24, res: 16, keys })
    const b = buildChunk({ key: 'b', face: 2, u0: 24, v0: 0, size: 24, res: 16, keys })
    let worst = 0
    for (let j = 0; j < n; j++) {
      const pa = world(a, j * n + 16),
        pb = world(b, j * n)
      worst = Math.max(worst, Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]))
    }
    expect(worst).toBeLessThan(1e-3)
  })
  it('stand on the sphere, normals pointing out', () => {
    const c = buildChunk({ key: 'c', face: 0, u0: -40, v0: -40, size: 80, res: 16, keys })
    for (let v = 0; v < 17 * 17; v++) {
      const [x, y, z] = world(c, v)
      const r = Math.hypot(x, y + PLANET_R, z)
      expect(Math.abs(r - PLANET_R)).toBeLessThan(60)
      const out = c.normals[v * 3] * x + c.normals[v * 3 + 1] * (y + PLANET_R) + c.normals[v * 3 + 2] * z
      expect(out).toBeGreaterThan(0)
    }
  })
  it('bake horizons toward the Sun at each key hour, mostly below a Sun 20° up', () => {
    const c = buildChunk({ key: 'c', face: 2, u0: -64, v0: -64, size: 64, res: 16, keys })
    let lit = 0
    for (let i = 0; i < 17 * 17; i++) {
      for (let k = 0; k < 7; k++) {
        const h = c.shade[i * SHADE_STRIDE + k]
        expect(Number.isFinite(h)).toBe(true)
        expect(h).toBeGreaterThan(-0.5)
        expect(h).toBeLessThan(2)
        if (k === 1 || k === 5) lit += h < Math.tan((20 * Math.PI) / 180) ? 1 : 0
      }
      expect(c.shade[i * SHADE_STRIDE + 7]).toBeLessThan(1.5) // (freshness; the skirts carry +2)
    }
    expect(lit / (2 * 17 * 17)).toBeGreaterThan(0.8)
  })
  it('cover the whole moon, finely near the camera and coarsely beyond its horizon', () => {
    const leaves = selectLeaves(0, 3, 0)
    // The six faces are covered exactly: leaf areas (in face coordinates) add up to six faces.
    const area = leaves.reduce((a, n) => a + n.size * n.size, 0)
    expect(area / (6 * FACE_SIZE * FACE_SIZE)).toBeCloseTo(1, 6)
    const near = leaves.filter((n) => n.face === 2 && Math.abs(n.u0 + n.size / 2) < 30 && Math.abs(n.v0 + n.size / 2) < 30)
    expect(Math.min(...near.map((n) => n.size))).toBeLessThan(25)
    expect(Math.max(...leaves.filter((n) => n.face === 3).map((n) => n.size))).toBe(FACE_SIZE) // the far side: one chunk
    expect(leaves.length).toBeLessThan(260)
  })
})

describe('rocks', () => {
  it('scatter the same field every time, clear of the rover, sitting on the ground', () => {
    const at = { x: 0, y: 0, z: 0 }
    const a = scatter(at, [[0, 0, 0, 2.6]]).flat(),
      b = scatter(at, [[0, 0, 0, 2.6]]).flat()
    expect(a.length).toBe(b.length)
    expect(a.length).toBeGreaterThan(100)
    expect(a.every((r, i) => r.x === b[i].x && r.z === b[i].z && r.d === b[i].d)).toBe(true)
    expect(a.every((r) => Math.hypot(r.x, r.y, r.z) >= 2.6)).toBe(true)
    for (const r of a.slice(0, 50)) {
      const h = heightAtDir(r.up.x, r.up.y, r.up.z, 0.45)
      const above = Math.hypot(r.x, r.y + PLANET_R, r.z) - PLANET_R - h
      expect(Math.abs(above)).toBeLessThan(r.d) // partly buried, never floating
    }
  })
  it('lie on every face of the moon (no gaps at the edges)', () => {
    const corner = dirFromFace(0, FACE_SIZE / 2 - 2, FACE_SIZE / 2 - 2)
    const p = { x: corner[0] * PLANET_R, y: corner[1] * PLANET_R - PLANET_R, z: corner[2] * PLANET_R }
    const rocks = scatter(p).flat()
    const faces = new Set(rocks.map((r) => faceOf(r.up.x, r.up.y, r.up.z)))
    expect(faces.size).toBeGreaterThanOrEqual(3) // a cube corner: three faces meet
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

describe('massifs', async () => {
  const { MASSIF_SITES } = await import('../src/experience/terrain/heightfield')
  const { SUN_DIR } = await import('../src/experience/world/constants')
  const { STATIONS } = await import('../src/content/stations')
  // The Sun stands 13° up, almost due east: a massif's shadow runs ~300 m west. None may reach a station
  // (a station in a mountain's shadow went dark: 2026-11-13).
  it('cast no shadow on any station, and stand clear of them', () => {
    const sl = Math.hypot(SUN_DIR.x, SUN_DIR.z),
      ux = SUN_DIR.x / sl,
      uz = SUN_DIR.z / sl
    const tanE = Math.tan(Math.asin(SUN_DIR.y))
    for (const m of MASSIF_SITES)
      for (const st of STATIONS) {
        const dx = m.x - st.x,
          dz = m.z - st.z
        const along = dx * ux + dz * uz,
          across = Math.abs(dx * uz - dz * ux)
        const shaded = along > 0 && along < m.h / tanE + m.r && across < m.r * 1.15
        expect(shaded, `massif at ${m.x},${m.z} shades ${st.id}`).toBe(false)
        expect(Math.hypot(dx, dz), `massif at ${m.x},${m.z} too near ${st.id}`).toBeGreaterThan(m.r + 25)
      }
  })
})
