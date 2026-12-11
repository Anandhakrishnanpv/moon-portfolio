import { describe, expect, it } from 'vitest'
import { breakerStart, throwBreaker, flow, routeGrid, rot, turnPanel, panelStart, PANEL_STEPS, LEFT, RIGHT, UP, DOWN } from './logic'

describe('station puzzles', () => {
  it('breakers start unsolved and can be solved', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = breakerStart(5, seed)
      expect(s.every(Boolean)).toBe(false)
      // brute force: some set of throws turns every breaker on
      let ok = false
      for (let m = 0; m < 32 && !ok; m++) {
        let t = s
        for (let i = 0; i < 5; i++) if (m & (1 << i)) t = throwBreaker(t, i)
        ok = t.every(Boolean)
      }
      expect(ok).toBe(true)
    }
  })
  it('panels start off the Sun and gears turn partners', () => {
    const gears = [[1], [], [3], []]
    expect(turnPanel([0, 0, 0, 0], 0, gears)).toEqual([1, 1, 0, 0])
    for (let seed = 1; seed < 20; seed++) {
      const a = panelStart(4, gears, seed)
      expect(a.every((v) => v === 0)).toBe(false)
      expect(a.every((v) => v >= 0 && v < PANEL_STEPS)).toBe(true)
    }
  })
  it('a quarter turn moves the openings clockwise', () => {
    expect(rot(UP)).toBe(RIGHT)
    expect(rot(LEFT)).toBe(UP)
    expect(rot(UP | DOWN)).toBe(RIGHT | LEFT)
  })
  it('routing grids are scrambled but their solution carries the signal through', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { grid, solved } = routeGrid(4, 5, 1, 2, seed)
      expect(flow(solved, 1, 2).through).toBe(true)
      expect(flow(grid, 1, 2).through).toBe(false)
      // each scrambled tile is a turn of the solved one
      grid.forEach((row, y) => row.forEach((t, x) => expect([0, 1, 2, 3].some((k) => { let v = t; for (let i = 0; i < k; i++) v = rot(v); return v === solved[y][x] })).toBe(true)))
    }
  })
})
