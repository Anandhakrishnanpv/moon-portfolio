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

import { turnRing, ringsSolved, RING_STEPS, CIRCUITS, circuitSolvable, extendPath, circuitSolved, codebookFits, GLYPH_KEY, WORDS, type Word, traceBeam, beamStart, BEAM_SOLUTION, BEAM_TURN, flipMirror } from './logic'

describe('the inspired puzzles', () => {
  it('ring lock: every start can be opened', () => {
    // from every one of the 216 starts, some sequence of turns opens it
    const seen = new Set<string>(['0,0,0'])
    const q = [[0, 0, 0]]
    // (search backwards is the same as forwards here: the moves form a group, so reachability from the solved state covers all)
    while (q.length) {
      const a = q.shift()!
      for (let i = 0; i < 3; i++) {
        let b = a
        for (let k = 0; k < RING_STEPS - 1; k++) b = turnRing(b, i) // (the inverse of one turn)
        const key = b.join(',')
        if (!seen.has(key)) {
          seen.add(key)
          q.push(b)
        }
      }
    }
    expect(seen.size).toBe(RING_STEPS ** 3)
    expect(ringsSolved([0, 0, 0])).toBe(true)
  })
  it('circuit panels each have a solution, and lines step, back up and stop on cuts', () => {
    for (const p of CIRCUITS) expect(circuitSolvable(p)).toBe(true)
    const p = CIRCUITS[1]
    let path = extendPath(p, [], p.start)
    path = extendPath(p, path, [0, 3])
    expect(path.length).toBe(2)
    path = extendPath(p, path, [0, 4]) // back
    expect(path.length).toBe(1)
    expect(extendPath(p, [[1, 0]], [2, 0]).length).toBe(1) // (a cut)
    expect(circuitSolved(p, [p.start])).toBe(false)
  })
  it('the codebook has exactly one reading', () => {
    const perms = (a: Word[]): Word[][] => (a.length <= 1 ? [a] : a.flatMap((w, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [w, ...r])))
    const fits = perms([...WORDS]).filter((b) => codebookFits(b))
    expect(fits).toEqual([GLYPH_KEY])
  })
  it('beam: the start fails, the solution lights both receivers', () => {
    expect(traceBeam(BEAM_SOLUTION).done).toBe(true)
    expect(traceBeam(beamStart()).done).toBe(false)
    // and the solution is reachable by turning the turnable mirrors
    let g = beamStart()
    for (const [x, y] of BEAM_TURN) g = flipMirror(g, x, y)
    expect(traceBeam(g).done).toBe(true)
  })
})
