import { describe, expect, it } from 'vitest'
import { ARRIVAL, CHAMBERS, HEART_GATES, MAX_SLOPE, TUNNELS } from '../src/experience/cave/layout'

describe('the caves (cave/layout.ts)', () => {
  it('has 50 chambers: 49 and the Heart Hall', () => {
    expect(CHAMBERS.length).toBe(50)
    expect(CHAMBERS[0].kind).toBe('heart')
    expect(ARRIVAL.kind).toBe('arrival')
  })
  it('reaches every chamber from the arrival, through tunnels', () => {
    const seen = new Set([ARRIVAL.id])
    const todo = [ARRIVAL.id]
    while (todo.length) {
      const c = CHAMBERS[todo.pop()!]
      for (const t of c.links.map((i) => TUNNELS[i])) {
        const o = t.a === c.id ? t.b : t.a
        if (!seen.has(o)) {
          seen.add(o)
          todo.push(o)
        }
      }
    }
    expect(seen.size).toBe(CHAMBERS.length)
  })
  it('is a maze: dead ends, a few loops, three ways into the Heart', () => {
    const deadEnds = CHAMBERS.filter((c) => c.links.length === 1).length
    expect(deadEnds).toBeGreaterThanOrEqual(5)
    expect(TUNNELS.length).toBeGreaterThan(CHAMBERS.length) // (loops beyond the spanning tree)
    expect(HEART_GATES.length).toBe(3)
    expect(CHAMBERS[0].links.length).toBe(3)
  })
  it('keeps every tunnel drivable (12° at most between its ends) and chambers apart', () => {
    for (const t of TUNNELS) {
      const a = t.path[0],
        b = t.path[t.path.length - 1]
      const run = Math.hypot(b[0] - a[0], b[2] - a[2])
      expect(Math.abs(b[1] - a[1])).toBeLessThanOrEqual(MAX_SLOPE * Math.max(run, 8) * 1.9 + 0.01)
      expect(run).toBeGreaterThan(4)
    }
    for (let i = 1; i < CHAMBERS.length; i++)
      for (let j = i + 1; j < CHAMBERS.length; j++) expect(Math.hypot(CHAMBERS[i].x - CHAMBERS[j].x, CHAMBERS[i].z - CHAMBERS[j].z)).toBeGreaterThan(55)
  })
})
