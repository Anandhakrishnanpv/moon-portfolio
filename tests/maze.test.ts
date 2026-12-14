import { describe, expect, test } from 'vitest'
import { KEY_CHAMBERS, VEILS, trail } from '../src/experience/cave/maze'
import { ARRIVAL, CHAMBERS, HEART, isTemple } from '../src/experience/cave/layout'

describe('the maze puzzle', () => {
  test('three keystones, in dead ends, apart from each other and the lift', () => {
    expect(KEY_CHAMBERS).toHaveLength(3)
    for (const c of KEY_CHAMBERS) {
      expect(c.links).toHaveLength(1)
      expect(c.id).not.toBe(ARRIVAL.id)
    }
    expect(new Set(KEY_CHAMBERS.map((c) => c.id)).size).toBe(3)
  })
  test('each trail runs from its keystone to the Heart Hall', () => {
    for (const c of KEY_CHAMBERS) {
      const t = trail(c)
      expect(t.length).toBeGreaterThan(10)
      const end = t[t.length - 1]
      expect(Math.hypot(end[0], end[2])).toBeLessThan(HEART.r + 10)
      for (let i = 1; i < t.length; i++) expect(Math.hypot(t[i][0] - t[i - 1][0], t[i][2] - t[i - 1][2])).toBeLessThan(6)
    }
  })
  test('a veil in each of the three ways in, past the hall wall', () => {
    expect(VEILS).toHaveLength(3)
    for (const v of VEILS) expect(Math.hypot(v.p[0], v.p[2])).toBeGreaterThan(HEART.r)
    expect(CHAMBERS.filter((c) => !isTemple(c)).length).toBe(50)
  })
})
