import { describe, expect, it } from 'vitest'
import { simulate } from './sim/driveSim'
import { scatter } from '../src/experience/terrain/rockScatter'

/**
 * The rover's handling, driven headlessly with the app's own ground, chassis and vehicle code. These
 * pin the behaviour tuned in Phase 4 (docs/PHYSICS.md) so later changes can't quietly break it.
 */
const idle = { throttle: 0, steer: 0, turbo: false, brake: false }

describe('rover handling', () => {
  it('settles upright on its wheels on the far side of the moon too (gravity toward the centre)', async () => {
    const log = await simulate(() => idle, 6, [1300, 200], 1)
    const end = log[log.length - 1]
    expect(end.y).toBeLessThan(-800) // (the far side: "below" the moon's centre in world terms)
    expect(end.up).toBeGreaterThan(0.95)
    expect(end.contacts).toBeGreaterThanOrEqual(5)
    expect(Math.abs(end.clear)).toBeLessThan(1)
  })

  it('settles on its wheels and holds still', async () => {
    const log = await simulate(() => idle, 6, [0, 0], 1)
    const [a, b] = [log[2], log[6]]
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.05)
    expect(b.up).toBeGreaterThan(0.98)
    expect(b.contacts).toBeGreaterThanOrEqual(5)
  })

  it('reaches its 7 m/s top speed and brakes to a firm stop without nosing over', async () => {
    const log = await simulate((t) => (t < 10 ? { ...idle, throttle: 1 } : { ...idle, brake: true }), 18, [0, 0], 0.5)
    const top = log.find((r) => r.t === 9.5)!
    expect(top.v).toBeGreaterThan(6.3)
    expect(top.v).toBeLessThan(7.4)
    const stop = log.find((r) => r.t > 10 && Math.abs(r.v) < 0.2)!
    const start = log.find((r) => r.t === 10)!
    const dist = Math.hypot(stop.x - start.x, stop.z - start.z)
    // From 7 m/s at ~4 m/s² a stop takes ~6 m.
    expect(dist).toBeGreaterThan(3)
    expect(dist).toBeLessThan(14)
    expect(Math.min(...log.map((r) => r.up))).toBeGreaterThan(0.9)
  })

  it('takes a full-lock turn at turbo speed without spinning out or rolling', async () => {
    for (const at of [
      [0, 0],
      [300, -200],
      [-500, 700],
    ] as [number, number][]) {
      const log = await simulate((t) => ({ ...idle, throttle: 1, turbo: true, steer: t > 8 ? 1 : 0 }), 20, at, 0.5, false)
      const turning = log.filter((r) => r.t > 8)
      expect(Math.min(...turning.map((r) => r.v))).toBeGreaterThan(0) // never facing backwards
      expect(Math.min(...turning.map((r) => r.up))).toBeGreaterThan(0.5)
    }
  })

  it('keeps physics ground under it on a long drive (the patch follows)', async () => {
    const log = await simulate(() => ({ ...idle, throttle: 1, turbo: true, steer: 0.3 }), 40, [120, 60], 1, false)
    expect(Math.min(...log.map((r) => r.clear))).toBeGreaterThan(-0.5)
    const end = log[log.length - 1]
    expect(Math.hypot(end.x - log[0].x, end.y - log[0].y, end.z - log[0].z)).toBeGreaterThan(30)
  })

  it('is stopped by a boulder in its path', async () => {
    // The biggest boulder near the landing point; start 9 m west of it and drive east into it. (Near the
    // top of the moon, chart and world x, z agree to well under a metre.)
    const b = scatter({ x: 0, y: 0, z: 0 }, [])
      .flat()
      .filter((r) => r.d > 1.6)
      .sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))[0]
    const log = await simulate(() => ({ ...idle, throttle: 1 }), 12, [b.x - 9, b.z], 1)
    const end = log[log.length - 1]
    expect(end.x).toBeGreaterThan(b.x - 6) // it did drive up to it
    expect(end.x).toBeLessThan(b.x) // and never got past it
  })
}, 120_000)

describe('autodrive', () => {
  it('drives round the moon on its own, round boulders, staying near the route', async () => {
    const { Autopilot } = await import('../src/systems/autodrive/autopilot')
    const { roadDistance, ringAngle, ORBIT_RADIUS } = await import('../src/content/orbit')
    const { frameAt, headingAt } = await import('../src/experience/world/planet')
    const THREE = await import('three')
    const pilot = new Autopilot()
    let heading = 0.35,
      speed = 0
    const pos = new THREE.Vector3()
    const log = await simulate(
      () => pilot.drive(pos, heading, speed, 1 / 60),
      240,
      [0, 0],
      1,
      true,
      (_t, vc) => {
        const b = vc.chassis(),
          p = b.translation(),
          q = b.rotation()
        pos.set(p.x, p.y, p.z)
        const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w))
        heading = headingAt(frameAt(pos), fwd)
        speed = vc.currentVehicleSpeed()
      },
      0.35,
    )
    const end = log[log.length - 1]
    // In 4 minutes it gets well round the moon (a lap is 3 km), round boulders and craters, staying near
    // its route and upright.
    expect(ringAngle(end) * ORBIT_RADIUS).toBeGreaterThan(500)
    expect(Math.max(...log.slice(5).map((r) => roadDistance(r)))).toBeLessThan(25)
    expect(Math.min(...log.map((r) => r.up))).toBeGreaterThan(0.5)
  }, 120_000)
})
