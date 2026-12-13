import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { STATIONS } from '../src/content/stations'
import { STATION_POS } from '../src/experience/stations/stationPlace'
import { initLayout, KEEP, YARDS } from '../src/systems/workers/layout'
import { LINKS, network, planNetworkNow, trip, tripLength } from '../src/systems/workers/network'
import { createFleet, fleet, fleetSummary, PER_STATION, stepFleet, VISITORS, type FleetWorld } from '../src/systems/workers/fleet'

describe('worker rovers', () => {
  it('lays out the yards and plans the lanes, clear of every keep-out circle', () => {
    initLayout(() => [8, -6])
    expect(YARDS.length).toBe(STATIONS.length)
    for (const y of YARDS) expect(y.length).toBeGreaterThanOrEqual(10)
    const t = performance.now()
    planNetworkNow()
    console.log('network planned in', (performance.now() - t).toFixed(0), 'ms')
    expect(network.lanes.length).toBe(LINKS.length)
    for (const l of network.lanes) {
      let worst = Infinity
      for (const p of l.points) for (const k of KEEP) worst = Math.min(worst, p.distanceTo(k.p) - k.r)
      console.log(STATIONS[l.a].id, '→', STATIONS[l.b].id, l.length.toFixed(0), 'm, closest keep-out', worst.toFixed(1), 'm')
      expect(worst).toBeGreaterThan(0.5)
    }
    for (let a = 0; a < STATIONS.length; a++) for (let b = 0; b < STATIONS.length; b++) if (a !== b) expect(trip(a, b).length).toBeGreaterThan(0)
    console.log('contact → certifications', tripLength(trip(7, 6)).toFixed(0), 'm')
  }, 60000)

  it('works every yard, sends about half of each crew visiting, keeps out of everything', () => {
    createFleet()
    expect(fleet.length).toBe(PER_STATION * STATIONS.length)
    // a player parked at the landing station's yard, the camera there
    const player = STATION_POS[0].clone().add(new THREE.Vector3(14, 0, 4))
    const world: FleetWorld = { cam: STATION_POS[0].clone(), player, ahead: player.clone(), movers: [] }
    let minPlayer = Infinity,
      minKeep = Infinity,
      minEach = Infinity,
      maxAway = 0
    const visited = new Set<string>()
    const start = fleet.map((w) => w.pos.clone())
    for (let f = 0; f < 60 * 240; f++) {
      stepFleet(1 / 60, world)
      if (f % 30) continue
      for (const w of fleet) {
        for (const k of KEEP) minKeep = Math.min(minKeep, w.pos.distanceTo(k.p) - k.r)
        if (w.near) {
          minPlayer = Math.min(minPlayer, w.pos.distanceTo(player))
          for (const o of fleet) if (o !== w && o.near) minEach = Math.min(minEach, w.pos.distanceTo(o.pos))
        }
        if (w.visit === 'there') visited.add(`${w.home}>${w.at}`)
      }
      for (let st = 0; st < STATIONS.length; st++) maxAway = Math.max(maxAway, fleet.filter((w) => w.home === st && w.visit !== 'none').length)
    }
    const s = fleetSummary()
    console.log(JSON.stringify(s.acts), 'on lanes', s.onLanes, 'visits seen', visited.size, 'min to player', minPlayer.toFixed(2), 'min keep', minKeep.toFixed(2), 'min apart', minEach.toFixed(2))
    console.log(s.per.map((p) => `${p.away} away, ${p.here} here`).join(' | '))
    const moved = fleet.filter((w, i) => w.pos.distanceTo(start[i]) > 3).length
    expect(moved).toBeGreaterThan(60)
    expect(minKeep).toBeGreaterThan(-0.05)
    expect(minPlayer).toBeGreaterThan(2.4)
    expect(minEach).toBeGreaterThan(0.9)
    expect(maxAway).toBeLessThanOrEqual(VISITORS)
    expect(s.onLanes).toBeGreaterThan(15)
    expect(visited.size).toBeGreaterThan(8)
    for (const p of s.per) expect(p.here).toBeGreaterThanOrEqual(3)
  }, 120000)
})
