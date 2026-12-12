import { describe, expect, it } from 'vitest'
import { clearAt, clearWay, HOMES, nextSpot, startSpot } from './roam'
import { FIGURE_AT } from './figurePlace'

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

describe('the void creatures', () => {
  it('are ten: three in the Heart Hall, seven in other chambers, none in the old marks or the Shaft Foot', () => {
    expect(HOMES).toHaveLength(10)
    expect(HOMES.filter((h) => h.chamber.kind === 'heart')).toHaveLength(3)
    expect(new Set(HOMES.filter((h) => h.chamber.kind !== 'heart').map((h) => h.chamber.id)).size).toBe(7)
    for (const h of HOMES) expect(['ruin', 'arrival']).not.toContain(h.chamber.kind)
  })
  it('start, and walk, only where the rock leaves room for all of them', () => {
    HOMES.forEach((h, i) => {
      const r = rng(11 + i)
      let [x, z] = startSpot(h, r)
      expect(clearAt(h, x, z)).toBe(true)
      let moves = 0
      for (let k = 0; k < 25; k++) {
        const s = nextSpot(h, x, z, r)
        if (!s) continue
        expect(clearAt(h, s[0], s[1])).toBe(true)
        expect(clearWay(h, x, z, s[0], s[1])).toBe(true)
        if (h.chamber.kind === 'heart') expect(Math.hypot(s[0] - FIGURE_AT[0], s[1] - FIGURE_AT[2])).toBeGreaterThan(14)
        ;[x, z] = s
        moves++
      }
      expect(moves).toBeGreaterThan(15) // (they do get about)
    })
  })
  it('keep away from the rover', () => {
    const h = HOMES[0]
    const r = rng(5)
    for (let k = 0; k < 20; k++) {
      const s = nextSpot(h, 25, 0, r, [[20, 5, 18]])
      if (s) expect(Math.hypot(s[0] - 20, s[1] - 5)).toBeGreaterThanOrEqual(18)
    }
  })
})
