import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { FINDS } from '../src/content/finds'
import { CRACK, VILLAGES } from '../src/content/villages'
import { STATIONS } from '../src/content/stations'
import { STUNT_JUMPS } from '../src/content/stunts'
import { roadDistance } from '../src/content/orbit'
import { CAVE_CHART } from '../src/experience/world/cavePlace'
import { chartPoint, groundPoint, frameAt } from '../src/experience/world/planet'
import { STATION_POS } from '../src/experience/stations/stationPlace'
import { network, planNetworkNow } from '../src/systems/workers/network'
import { initLayout } from '../src/systems/workers/layout'

describe('the places to find', () => {
  const at = FINDS.map((f) => chartPoint(f.x, f.z))
  it('stand on level, open ground, clear of everything', () => {
    initLayout(() => [8, -6])
    planNetworkNow()
    expect(network.lanes.length).toBeGreaterThan(0)
    at.forEach((p, i) => {
      for (const s of STATION_POS) expect(p.distanceTo(s)).toBeGreaterThan(55)
      for (const v of [...VILLAGES, CRACK]) expect(p.distanceTo(chartPoint(v.x, v.z))).toBeGreaterThan(60)
      for (const j of STUNT_JUMPS) expect(p.distanceTo(chartPoint(j.x, j.z)), FINDS[i].id + ' / ' + j.id).toBeGreaterThan(40)
      expect(p.distanceTo(chartPoint(CAVE_CHART.x, CAVE_CHART.z))).toBeGreaterThan(110)
      expect(roadDistance(p)).toBeGreaterThan(18)
      for (const l of network.lanes) for (let k = 0; k < l.points.length; k++) expect(p.distanceTo(l.points[k] as THREE.Vector3)).toBeGreaterThan(18)
      const f = frameAt(p)
      const h = Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2
        return groundPoint(p.clone().addScaledVector(f.east, Math.cos(a) * 10).addScaledVector(f.south, Math.sin(a) * 10)).sub(p).dot(f.up)
      })
      expect(Math.max(...h) - Math.min(...h)).toBeLessThan(2)
    })
  })
  it('have their models', () => {
    const files = Object.keys(import.meta.glob('../public/models/space/*.glb'))
    for (const m of [...FINDS.flatMap((f) => f.models), ...STATIONS.flatMap((s) => s.real ?? []), STATIONS[0].landmark!]) expect(files, m.model).toContain(`../public/models/space/${m.model}.glb`)
  })
})
