import { describe, expect, it } from 'vitest'
import { SHARD_LEVELS } from '../src/content/shards'
import {
  angleError,
  buildLevel,
  closeness,
  isAligned,
  pointTowards,
  posOf,
  project,
  rangeError,
  rotate,
  sampleLines,
  starsFor,
  toLocal,
  toWorld,
  type View,
} from '../src/systems/shards/shards'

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
const meanOff = (pts: [number, number][], lines: [number, number][][]) => pts.reduce((a, p) => a + toLines(p, lines), 0) / pts.length

describe('Moon Shards', () => {
  it('has ten levels that get harder, the last two with two shapes', () => {
    expect(SHARD_LEVELS).toHaveLength(10)
    for (let i = 1; i < SHARD_LEVELS.length; i++) {
      expect(SHARD_LEVELS[i].tolerance).toBeLessThanOrEqual(SHARD_LEVELS[i - 1].tolerance)
      expect(SHARD_LEVELS[i].rangeTol).toBeLessThanOrEqual(SHARD_LEVELS[i - 1].rangeTol)
      expect(SHARD_LEVELS[i].drift).toBeGreaterThanOrEqual(SHARD_LEVELS[i - 1].drift)
    }
    expect(SHARD_LEVELS[8].shapes).toHaveLength(2)
    expect(SHARD_LEVELS[9].shapes).toHaveLength(2)
  })

  it('samples the requested number of points on the lines', () => {
    for (const l of SHARD_LEVELS)
      for (const s of l.shapes) {
        const pts = sampleLines(s.lines, l.shards, () => 0.5)
        expect(pts).toHaveLength(l.shards)
        for (const p of pts) expect(toLines(p, s.lines)).toBeLessThan(1e-9)
      }
  })

  for (const [i, level] of SHARD_LEVELS.entries())
    it(`level ${i + 1} (${level.name}): each shape draws itself from its answer only`, () => {
      for (const seed of [1, 7, 42]) {
        const b = buildLevel(level, seed * 1000 + i)
        expect(b.targets).toHaveLength(level.shapes.length)
        if (b.targets.length === 2) expect(angleError(b.targets[0], b.targets[1])).toBeGreaterThanOrEqual(60)
        level.shapes.forEach((shape, k) => {
          const T = b.targets[k]
          const mine = b.shards.filter((s) => s.target === k)
          expect(mine).toHaveLength(level.shards)
          // From the answer: every fragment on the drawing.
          for (const s of mine) expect(toLines(project(s.p, T), shape.lines)).toBeLessThan(1e-6)
          // From the start: scattered.
          expect(angleError(b.start, T)).toBeGreaterThanOrEqual(70)
          expect(meanOff(mine.map((s) => project(s.p, b.start)), shape.lines)).toBeGreaterThan(0.06)
          // Just past the angle tolerance: visibly off.
          const near: View = { ...T, yaw: T.yaw + level.tolerance * 2.5 }
          expect(meanOff(mine.map((s) => project(s.p, near)), shape.lines)).toBeGreaterThan(0.01)
          // Where distance counts: the right angle at twice the distance tolerance is visibly off too.
          if (level.rangeTol < 1) {
            const far: View = { ...T, dist: T.dist * (1 + level.rangeTol * 2) }
            expect(meanOff(mine.map((s) => project(s.p, far)), shape.lines)).toBeGreaterThan(0.01)
          }
        })
        // Boulders stay behind every shape.
        for (const s of b.shards.filter((x) => x.big))
          for (const T of b.targets) {
            const d = posOf({ ...T, dist: 1 })
            expect(s.p[0] * d[0] + s.p[1] * d[1] + s.p[2] * d[2]).toBeLessThan(0)
          }
      }
    })

  it('a drifting field turns its answers with it', () => {
    const axis: [number, number, number] = [0.2, 0.96, 0.18]
    const l = Math.hypot(...axis)
    const a = axis.map((x) => x / l) as [number, number, number]
    const v: View = { yaw: 40, pitch: 12, dist: 9 }
    const w = toWorld(v, a, 37)
    const back = toLocal(w, a, 37)
    expect(angleError(back, v)).toBeLessThan(1e-6)
    expect(Math.abs(back.dist - v.dist)).toBeLessThan(1e-9)
    expect(Math.hypot(...rotate([1, 0, 0], a, 360).map((x, i) => x - [1, 0, 0][i]))).toBeLessThan(1e-9)
  })

  it('needs the angle and the distance', () => {
    const level = SHARD_LEVELS[4]
    const T: View = { yaw: 10, pitch: 5, dist: 10 }
    expect(isAligned(level, 0.5, 0.01)).toBe(true)
    expect(isAligned(level, 0.5, level.rangeTol * 1.5)).toBe(false)
    expect(isAligned(level, level.tolerance * 1.5, 0)).toBe(false)
    expect(closeness(level, 0, 0)).toBe(1)
    expect(closeness(level, 0, 0.3)).toBeLessThan(closeness(level, 0, 0.05))
    expect(closeness(level, 60, 0)).toBe(0)
    expect(rangeError({ ...T, dist: 11 }, T)).toBeCloseTo(0.1)
  })

  it('the scanner points the way to drag and says closer or back', () => {
    const from: View = { yaw: 0, pitch: 0, dist: 12 }
    // the answer to the eye's right (higher yaw): drag left turns the field so the eye goes right
    const p = pointTowards(from, { yaw: 30, pitch: 0, dist: 8 })
    expect(p.x).toBeLessThan(-0.9)
    expect(p.range).toBe(-1)
    // above: drag down
    expect(pointTowards(from, { yaw: 0, pitch: 30, dist: 12 }).y).toBeGreaterThan(0.9)
    expect(pointTowards(from, { yaw: 0, pitch: 30, dist: 12 }).range).toBe(0)
  })

  it('stars: three for a quick solve without the scanner', () => {
    const l = SHARD_LEVELS[0]
    expect(starsFor(l, 10, 0)).toBe(3)
    expect(starsFor(l, 10, 1)).toBe(2)
    expect(starsFor(l, l.time, 2)).toBe(1)
  })
})
