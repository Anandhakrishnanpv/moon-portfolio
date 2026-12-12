import { describe, expect, it } from 'vitest'
import { simulate } from './sim/driveSim'
import { scatter } from '../src/experience/terrain/rockScatter'
import { PLANET_R } from '../src/experience/terrain/heightfield'

/**
 * The rover's handling, driven headlessly with the app's own ground, chassis and vehicle code. These
 * pin the behaviour tuned in Phase 4 (docs/PHYSICS.md) so later changes can't quietly break it.
 */
const idle = { throttle: 0, steer: 0, turbo: false, brake: false }

describe('rover handling', () => {
  it('settles upright on its wheels on the far side of the moon too (gravity toward the centre)', async () => {
    // (~86° round from the landing point, whatever the moon's size)
    const log = await simulate(() => idle, 6, [Math.round(1.49 * PLANET_R), Math.round(0.23 * PLANET_R)], 1)
    const end = log[log.length - 1]
    expect(end.y).toBeLessThan(-0.91 * PLANET_R) // (the far side: past the moon's equator, y < −R, in world terms)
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
      [120, -80],
      [-200, 280],
    ] as [number, number][]) {
      const log = await simulate((t) => ({ ...idle, throttle: 1, turbo: true, steer: t > 8 ? 1 : 0 }), 20, at, 0.5, false)
      const turning = log.filter((r) => r.t > 8)
      expect(Math.min(...turning.map((r) => r.v))).toBeGreaterThan(0) // never facing backwards
      expect(Math.min(...turning.map((r) => r.up))).toBeGreaterThan(0.5)
    }
  })

  // Middle wheels (vehicle.ts steering.middle 'speed', 2026-11-20): fixed up to ~6 m/s (tightest there),
  // steering in by the turn's geometry at turbo, with more lock. Measured at [0, 0], turbo, full lock:
  // fixed middle wheels turned a 30 m circle, sliding 5.7° and scrubbing down to 1.3 m/s; now an 18 m
  // circle, 4.2°, never below ~9 m/s. (Steering them exactly as the front ones was worse: 11°, near stall.)
  it('holds a tight turn at turbo without scrubbing off its speed (middle wheels steer in)', async () => {
    const pts: { x: number; y: number; z: number }[] = []
    let vmin = 99
    await simulate(
      (t) => ({ ...idle, throttle: 1, turbo: true, steer: t > 4 ? 1 : 0 }),
      16,
      [0, 0],
      0.5,
      true,
      (t, vc) => {
        if (t < 6) return
        pts.push({ ...vc.chassis().translation() })
        vmin = Math.min(vmin, Math.abs(vc.currentVehicleSpeed()))
      },
    )
    let d = 0
    for (let i = 0; i < pts.length; i += 3)
      for (let j = i + 1; j < pts.length; j += 3) d = Math.max(d, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z))
    expect(d / 2).toBeLessThan(25)
    expect(vmin).toBeGreaterThan(6)
  })

  it('keeps physics ground under it on a long drive (the patch follows)', async () => {
    const log = await simulate(() => ({ ...idle, throttle: 1, turbo: true, steer: 0.3 }), 40, [96, 48], 1, false)
    expect(Math.min(...log.map((r) => r.clear))).toBeGreaterThan(-0.5)
    // (it drives a wide circle: how far it got from where it began, not where it stopped)
    const far = Math.max(...log.map((r) => Math.hypot(r.x - log[0].x, r.y - log[0].y, r.z - log[0].z)))
    expect(far).toBeGreaterThan(30)
  })

  // At turbo the rover used to hop off every small crest (only ~9 cm of wheel droop, and the grip force
  // let go the moment the wheels did), so it was airborne half the time and its brakes had nothing to
  // push on. With the softer, longer-drooping springs, terrain following and downforce it stays planted.
  it('keeps its wheels on rough ground at turbo, and brakes from turbo to a stop within ~3 s', async () => {
    // (Re-picked on the 1.2 km moon, 2026-11-20, from twelve spots: four or more wheels down a median 98%
    // of the time at turbo, 50–100%; the low ones start on crater rims. These three: 99%, 99%, 91%.)
    const runs: [number, number, number][] = [
      [0, 0, 0],
      [60, 30, 0],
      [90, 150, 2],
    ]
    for (const [x, z, heading] of runs) {
      // Turbo over the ground with its rocks for 12 s, then brake.
      let steps = 0,
        planted = 0,
        t0 = -1,
        v0 = 0,
        stopped = -1,
        dist = 0
      let from = { x: 0, y: 0, z: 0 }
      const log = await simulate(
        (t) => (t < 12 ? { ...idle, throttle: 1, turbo: true } : { ...idle, brake: true }),
        18,
        [x, z],
        0.5,
        true,
        (t, vc) => {
          const p = vc.chassis().translation()
          if (t >= 5 && t < 12) {
            let c = 0
            for (let i = 0; i < 6; i++) if (vc.wheelIsInContact(i)) c++
            steps++
            if (c >= 4) planted++
          }
          if (t >= 12 && t0 < 0) {
            t0 = t
            v0 = vc.currentVehicleSpeed()
            from = { ...p }
          }
          if (t0 >= 0 && stopped < 0 && Math.abs(vc.currentVehicleSpeed()) < 0.3) {
            stopped = t - t0
            dist = Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z)
          }
        },
        heading,
      )
      // (before: 46%, 70% and 42% of the time with four or more wheels down; now 93–99%)
      expect(planted / steps).toBeGreaterThan(0.8)
      expect(v0).toBeGreaterThan(9)
      // (before: 4.4 s / 29 m, 3.0 s / 16 m, 5.4 s / 39 m; now 2.6–2.9 s, 13–15 m)
      expect(stopped).toBeGreaterThan(0)
      expect(stopped).toBeLessThan(3.5)
      expect(dist).toBeLessThan(19)
      expect(Math.min(...log.map((r) => r.up))).toBeGreaterThan(0.75)
    }
  })

  it('still floats off a big crest at speed and lands on its wheels', async () => {
    // Off a massif's shoulder near [770, 770] heading west: ~1.5 s in the air (found 2026-12-12 by simulating
    // 320 starts round the massifs on the 4.2 km moon: its ground curves away slower, so the longest flights
    // are shorter). Before: [213, -381] heading east, ~1.8 s, on the 2.2 km moon. Before that: a steep drop
    // near [-62, 220] heading north on the 1.2 km moon (~4.6 s: its ground curved away faster). Re-found 2026-11-22 by simulating 54 starts round the old one (rocks now sit
    // half-buried, rockScatter.ts; before, [-68, 220] with the stability control, and [-80, 220]), [140, 220]
    // heading east on the 1.5 km moon, [-500, 700] on the 3 km one.
    let run = 0,
      longest = 0,
      landed = -1
    const log = await simulate(
      () => ({ ...idle, throttle: 1, turbo: true }),
      20,
      [770, 770],
      0.5,
      true,
      (t, vc) => {
        let c = 0
        for (let i = 0; i < 6; i++) if (vc.wheelIsInContact(i)) c++
        if (c === 0) run += 1 / 60
        else {
          if (run > 1.3 && landed < 0) landed = t
          run = 0
        }
        longest = Math.max(longest, run)
      },
      Math.PI, // (west)
    )
    expect(longest).toBeGreaterThan(1.3)
    expect(Math.min(...log.map((r) => r.up))).toBeGreaterThan(0.5)
    // On its wheels again within a second of landing.
    expect(log.some((r) => r.t > landed && r.t < landed + 1 && r.contacts >= 5 && r.up > 0.8)).toBe(true)
  })

  // Rocker-bogie (rover/rockerBogie.ts): crawling over rocky ground, the linkage keeps all six wheels on
  // it. (Measured 2026-11-12 on five routes: all six down 79–96% of the time, 88.7% on average; the
  // independent springs it replaced: 77–94%, 85.2%. On these two: 95.5% and 93.6%, springs 94.4% and 83.2%.)
  it('keeps all six wheels on rocky ground at a crawl (rocker-bogie)', async () => {
    for (const [x, z, heading] of [
      // (1.2 km moon, 2026-11-20: all six down a median 95% over twelve spots, 79–100%; these two 93.7%
      // and 98.6%.)
      [48, 24, 0],
      [-60, 60, 1],
    ] as [number, number, number][]) {
      let steps = 0,
        all = 0
      await simulate(
        () => ({ ...idle, throttle: 0.5 }),
        25,
        [x, z],
        1,
        true,
        (t, vc) => {
          if (t < 3) return
          let c = 0
          for (let i = 0; i < 6; i++) if (vc.wheelIsInContact(i)) c++
          steps++
          if (c === 6) all++
        },
        heading,
      )
      expect(all / steps).toBeGreaterThan(0.9) // (91–96% with the middle wheels steering, 2026-11-21)
    }
  })

  it('cannot drive through a boulder in its path', async () => {
    // The biggest boulder near the landing point; start 9 m west of it and drive east into it. Its chart
    // position is found by correcting a guess a few times (on the 1.2 km moon chart and world x, z drift
    // apart by over a metre this far out: the rover only grazed it).
    const b = scatter({ x: 0, y: 0, z: 0 }, [])
      .flat()
      .filter((r) => r.d > 1.6)
      .sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))[0]
    const { chartPoint } = await import('../src/experience/world/planet')
    let cx = b.x,
      cz = b.z
    for (let k = 0; k < 8; k++) {
      const p = chartPoint(cx, cz)
      cx += b.x - p.x
      cz += b.z - p.z
    }
    // Pushing into it, it may stop or slide off round it (the middle wheels steering, 2026-11-21), but not
    // carry on through as if it weren't there: near it the rover is slowed hard or turned aside.
    let minNear = Infinity,
      lateral = 0
    const log = await simulate(
      () => ({ ...idle, throttle: 1 }),
      12,
      [cx - 9, cz],
      1 / 60,
      true,
      (_t, vc) => {
        const p = vc.chassis().translation()
        if (Math.hypot(p.x - b.x, p.z - b.z) < 4) minNear = Math.min(minNear, Math.abs(vc.currentVehicleSpeed()))
        lateral = Math.max(lateral, Math.abs(p.z - b.z))
      },
    )
    console.log(
      `boulder: slowest near it ${minNear.toFixed(2)} m/s, widest ${lateral.toFixed(2)} m off its line, end x ${(log[log.length - 1].x - b.x).toFixed(1)} m`,
    )
    expect(minNear).toBeLessThan(Infinity) // it did drive up to it
    expect(minNear < 1 || lateral > 1.5).toBe(true) // and was stopped by it or turned aside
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
      150,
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
    // In 2.5 minutes it gets well round the moon (a lap is 1.2 km; it covers ~0.8 km — 4 minutes would
    // take it past the start again, where the lap angle wraps), round boulders and craters, staying near
    // its route and upright. (On the 1.5 km moon a crater wall ~880 m round makes it
    // back off and detour up to ~35 m before rejoining, so the limit is 40 m; it was 25 on the 3 km moon.)
    expect(ringAngle(end) * ORBIT_RADIUS).toBeGreaterThan(500)
    expect(Math.max(...log.slice(5).map((r) => roadDistance(r)))).toBeLessThan(40)
    expect(Math.min(...log.map((r) => r.up))).toBeGreaterThan(0.5)
  }, 120_000)
})
