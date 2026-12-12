import { describe, expect, it } from 'vitest'
import { buildChunk, chunkList } from '../src/experience/cave/build'

describe('the caves’ rock (cave/build.ts)', () => {
  it('is one closed surface: every edge of it shared by two triangles, across all the chunks', () => {
    const edges = new Map<string, number>()
    const key = (p: Float32Array, i: number) => `${p[i * 3].toFixed(3)},${p[i * 3 + 1].toFixed(3)},${p[i * 3 + 2].toFixed(3)}`
    let tris = 0
    for (const k of chunkList()) {
      const c = buildChunk(k)
      if (!c) continue
      const P = c.rock.pos,
        I = c.rock.idx
      // (the rock's own surface: the props grown on it are open at their roots, by design)
      for (let t = 0; t < c.rock.surf; t += 3) {
        tris++
        const ks = [key(P, I[t]), key(P, I[t + 1]), key(P, I[t + 2])]
        for (let e = 0; e < 3; e++) {
          const a = ks[e],
            b = ks[(e + 1) % 3]
          const kk = a < b ? a + '|' + b : b + '|' + a
          edges.set(kk, (edges.get(kk) ?? 0) + 1)
        }
      }
    }
    let open = 0
    for (const v of edges.values()) if (v === 1) open++
    expect(tris).toBeGreaterThan(300000)
    expect(open).toBe(0)
  }, 120000)
})
