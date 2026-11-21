import { describe, expect, test } from 'vitest'
import * as THREE from 'three'
import { planNow } from '../src/systems/route/route'
import { chartDir } from '../src/experience/world/planet'
import { heightAtDir, PLANET_R } from '../src/experience/terrain/heightfield'
import { STATIONS } from '../src/content/stations'

/** Steepest grade (rise/run) along a route, over 3 m stretches. */
function steepest(dirs: THREE.Vector3[]) {
  let worst = 0
  for (let i = 2; i < dirs.length; i += 2) {
    const a = dirs[i - 2],
      b = dirs[i]
    const run = a.distanceTo(b) * PLANET_R
    const g = Math.abs(heightAtDir(b.x, b.y, b.z, 1.5) - heightAtDir(a.x, a.y, a.z, 1.5)) / run
    worst = Math.max(worst, g)
  }
  return worst
}

describe('route planner', () => {
  test('plans each mission leg: ends at the station, never much longer than straight, no wall', () => {
    for (let i = 1; i < STATIONS.length; i++) {
      const a = chartDir(STATIONS[i - 1].x, STATIONS[i - 1].z),
        b = chartDir(STATIONS[i].x, STATIONS[i].z)
      const t = performance.now()
      const r = planNow(a, b)
      const ms = performance.now() - t
      const straight = PLANET_R * Math.acos(a.dot(b))
      console.log(
        STATIONS[i].id,
        'straight',
        straight.toFixed(0),
        'route',
        r.length.toFixed(0),
        'pts',
        r.dirs.length,
        'steepest',
        steepest(r.dirs).toFixed(2),
        'ms',
        ms.toFixed(0),
      )
      expect(r.dirs[0].distanceTo(a) * PLANET_R).toBeLessThan(0.5)
      expect(r.dirs[r.dirs.length - 1].distanceTo(b) * PLANET_R).toBeLessThan(0.5)
      expect(r.length).toBeLessThan(straight * 1.6 + 20)
      expect(steepest(r.dirs)).toBeLessThan(0.45)
    }
  })
  test('takes a massif no steeper or higher than the straight line', () => {
    // Either side of the massif at chart (264, 264).
    const a = chartDir(264, 150),
      b = chartDir(264, 380)
    const r = planNow(a, b)
    let peak = -Infinity
    for (const d of r.dirs) peak = Math.max(peak, heightAtDir(d.x, d.y, d.z, 1.5))
    const straight = PLANET_R * Math.acos(a.dot(b))
    let straightPeak = -Infinity
    for (let t = 0; t <= 1; t += 0.01) {
      const d = a.clone().lerp(b, t).normalize()
      straightPeak = Math.max(straightPeak, heightAtDir(d.x, d.y, d.z, 1.5))
    }
    console.log(
      'massif: straight',
      straight.toFixed(0),
      'peak',
      straightPeak.toFixed(1),
      '| route',
      r.length.toFixed(0),
      'peak',
      peak.toFixed(1),
      'steepest',
      steepest(r.dirs).toFixed(2),
    )
    // (Since the massifs became rolling highlands, 10 m high, 2026-11-22, going over one is often the
    // sensible way: the route must just never climb higher, nor steeper, than the straight line would.)
    expect(peak).toBeLessThanOrEqual(straightPeak + 0.5)
    expect(steepest(r.dirs)).toBeLessThan(0.45)
  })
})
