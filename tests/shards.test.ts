import { describe, expect, it } from 'vitest'
import { SHARD_LEVELS } from '../src/content/shards'
import { buildLevel, closeness, project, sampleLines, viewError } from '../src/systems/shards/shards'

/** Distance from a point to the nearest line of a drawing. */
function toLines(p: [number, number], lines: [number, number][][]) {
  let best = Infinity
  for (const l of lines)
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1]
      const [bx, by] = l[i]
      const dx = bx - ax
      const dy = by - ay
      const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, Math.hypot(p[0] - ax - dx * t, p[1] - ay - dy * t))
    }
  return best
}

describe('Moon Shards', () => {
  it('has ten levels, each harder than the last', () => {
    expect(SHARD_LEVELS).toHaveLength(10)
    for (let i = 1; i < SHARD_LEVELS.length; i++) {
      expect(SHARD_LEVELS[i].tolerance).toBeLessThanOrEqual(SHARD_LEVELS[i - 1].tolerance)
      expect(SHARD_LEVELS[i].depth).toBeGreaterThanOrEqual(SHARD_LEVELS[i - 1].depth)
    }
  })

  it('samples the requested number of points on the lines', () => {
    for (const l of SHARD_LEVELS) {
      const pts = sampleLines(l.lines, l.shards, () => 0.5)
      expect(pts).toHaveLength(l.shards)
      for (const p of pts) expect(toLines(p, l.lines)).toBeLessThan(1e-9)
    }
  })

  for (const [i, level] of SHARD_LEVELS.entries())
    it(`level ${i + 1} (${level.name}): the fragments draw the shape from the answer only`, () => {
      for (const seed of [1, 7, 42]) {
        const b = buildLevel(level, seed * 1000 + i)
        const real = b.shards.filter((s) => s.real)
        expect(real).toHaveLength(level.shards)
        // From the answer: every real fragment sits on the drawing.
        for (const s of real) expect(toLines(project(s.p, b.secret.yaw, b.secret.pitch), level.lines)).toBeLessThan(1e-6)
        // From the start: far from it, and scattered off the drawing.
        expect(viewError(b.start, b.secret)).toBeGreaterThanOrEqual(70)
        const off = real.map((s) => toLines(project(s.p, b.start.yaw, b.start.pitch), level.lines))
        expect(off.reduce((a, d) => a + d, 0) / off.length).toBeGreaterThan(0.08)
        // Just outside the tolerance it doesn't read yet: the fragments sit visibly off the lines.
        const near = { yaw: b.secret.yaw + level.tolerance * 2.5, pitch: b.secret.pitch }
        const nearOff = real.map((s) => toLines(project(s.p, near.yaw, near.pitch), level.lines))
        expect(nearOff.reduce((a, d) => a + d, 0) / nearOff.length).toBeGreaterThan(0.01)
      }
    })

  it('closeness runs from 0 far away to 1 on the answer', () => {
    expect(closeness(0)).toBe(1)
    expect(closeness(90)).toBe(0)
    expect(closeness(5)).toBeGreaterThan(closeness(15))
  })
})
