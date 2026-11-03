import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Servo } from '../src/experience/rover/rig/servo'
import { DishBrain, HandsBrain, MastBrain, fromAim, toAim, type PointOfInterest } from '../src/experience/rover/rig/behaviours'

/** A repeatable random source. */
const rng =
  (seed = 1) =>
  () =>
    ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const run = (seconds: number, step: (dt: number) => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60)
}

describe('servo', () => {
  it('reaches its target without exceeding its speed or overshooting', () => {
    const s = new Servo(0, 1, 2)
    let peak = 0,
      max = 0
    run(4, (dt) => {
      s.update(1.5, dt)
      peak = Math.max(peak, Math.abs(s.velocity))
      max = Math.max(max, s.value)
    })
    expect(s.value).toBeCloseTo(1.5, 4)
    expect(peak).toBeLessThanOrEqual(1 + 1e-9)
    expect(max).toBeLessThan(1.5 + 0.01)
  })
})

describe('high-gain dish', () => {
  const earth = fromAim({ az: 0.9, el: 0.55 })
  it('searches, then acquires and holds Earth once the rover has stopped', () => {
    const d = new DishBrain({ az: 0, el: 1.3 }, rng(7))
    let aim = { az: 0, el: 0 }
    run(25, (dt) => (aim = d.update(dt, earth, 0)))
    expect(d.mode).toBe('track')
    const err = fromAim(aim).angleTo(earth)
    expect(THREE.MathUtils.radToDeg(err)).toBeLessThan(0.5)
  })
  it('drops the lock and searches while driving', () => {
    const d = new DishBrain({ az: 0, el: 1.3 }, rng(3))
    run(25, (dt) => d.update(dt, earth, 0))
    run(1, (dt) => d.update(dt, earth, 2))
    expect(d.mode).toBe('search')
  })
  it('never aims below the deck', () => {
    const d = new DishBrain({ az: 0, el: 1.3 }, rng(11))
    let lowest = Infinity
    run(60, (dt) => (lowest = Math.min(lowest, d.update(dt, earth, 0).el)))
    expect(lowest).toBeGreaterThan(THREE.MathUtils.degToRad(7))
  })
})

describe('camera mast', () => {
  const pois: PointOfInterest[] = [
    { key: 'a', at: new THREE.Vector3(6, -1, 4) },
    { key: 'b', at: new THREE.Vector3(-3, -1, -9) },
  ]
  it('studies each nearby boulder at most once, pointing at it', () => {
    const m = new MastBrain(rng(5))
    const seen = new Map<string, number>()
    let last: string | null = null
    let look = { pan: 0, tilt: 0 }
    run(120, (dt) => {
      look = m.update(dt, 0, 0, () => pois)
      if (m.studying && m.studying !== last) seen.set(m.studying, (seen.get(m.studying) ?? 0) + 1)
      last = m.studying
      if (m.studying === 'a' && m.pan.settled(Math.atan2(-4, 6), 0.02)) expect(look.pan).toBeCloseTo(Math.atan2(-4, 6), 1)
    })
    expect(seen.size).toBe(2)
    for (const n of seen.values()) expect(n).toBe(1)
  })
  it('watches the way ahead while driving', () => {
    const m = new MastBrain(rng(9))
    let maxPan = 0
    run(5, (dt) => m.update(dt, 3, 0, () => pois))
    run(20, (dt) => (maxPan = Math.max(maxPan, Math.abs(m.update(dt, 3, 0, () => pois).pan))))
    expect(maxPan).toBeLessThan(0.8)
  })
})

describe('hands', () => {
  it('follow the steering and throttle, within a natural range', () => {
    const h = new HandsBrain()
    let w = { yaw: 0, roll: 0, pitch: 0 }
    run(1, (dt) => (w = h.update(dt, 1, 1)))
    expect(w.yaw).toBeGreaterThan(0.15)
    expect(w.pitch).toBeLessThan(-0.1)
    run(1, (dt) => (w = h.update(dt, -1, 0)))
    expect(w.yaw).toBeLessThan(-0.15)
    expect(Math.abs(w.yaw)).toBeLessThan(THREE.MathUtils.degToRad(12))
  })
})

describe('aims', () => {
  it('round-trip between vectors and azimuth/elevation', () => {
    const v = new THREE.Vector3(0.3, 0.5, -0.8).normalize()
    expect(fromAim(toAim(v)).distanceTo(v)).toBeLessThan(1e-9)
  })
})
