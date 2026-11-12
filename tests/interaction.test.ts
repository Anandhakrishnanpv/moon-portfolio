import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { useInteraction, INTERACTABLES } from '../src/systems/interaction/interaction'
import { controls } from '../src/systems/input/controls'
import { STATIONS, INTERACT_RADIUS, DISCOVER_RADIUS } from '../src/content/stations'
import { STATION_FRAME, STATION_POS, stationLocal } from '../src/experience/stations/stationPlace'
import { bearingTo, chartPoint, frameAt, groundPoint } from '../src/experience/world/planet'
import { scatter } from '../src/experience/terrain/rockScatter'

const at = (east: number, south = 0) => stationLocal(1, east, 0, south) // near About (station 1; 0 is the lander's start)

describe('interaction', () => {
  beforeEach(() => useInteraction.setState({ nearby: null, open: null, discovered: [] }))

  it('knows which station is in reach, and only within its radius', () => {
    const s = useInteraction.getState()
    s.update(at(INTERACT_RADIUS - 0.5))
    expect(useInteraction.getState().nearby).toBe('about')
    s.update(at(INTERACT_RADIUS + 0.5))
    expect(useInteraction.getState().nearby).toBe(null)
  })

  it('discovers a station on approach, once', () => {
    const s = useInteraction.getState()
    s.update(at(DISCOVER_RADIUS + 5))
    expect(useInteraction.getState().discovered).not.toContain('about')
    s.update(at(DISCOVER_RADIUS - 5))
    s.update(at(1))
    expect(useInteraction.getState().discovered.filter((d) => d === 'about')).toHaveLength(1)
  })

  it('opens the station in reach and closes it; nothing opens out of reach', () => {
    const s = useInteraction.getState()
    s.update(chartPoint(1000, 1000))
    s.interact()
    expect(useInteraction.getState().open).toBe(null)
    s.update(at(0, 2))
    useInteraction.getState().interact()
    expect(useInteraction.getState().open).toBe('about')
    useInteraction.getState().close()
    expect(useInteraction.getState().open).toBe(null)
  })

  it('holds the rover while a lock is held', () => {
    controls.setLock('panel', true)
    expect(controls.throttle()).toBe(0)
    expect(controls.brake()).toBe(false)
    controls.setLock('panel', false)
  })
})

describe('stations', () => {
  it('stand upright on level ground clear of rocks, each with an interactable', () => {
    expect(INTERACTABLES).toHaveLength(STATIONS.length)
    const g = new THREE.Vector3()
    STATIONS.forEach((_, i) => {
      const f = STATION_FRAME[i]
      // Upright: the station's up is the moon's vertical there.
      expect(f.up.dot(frameAt(STATION_POS[i]).up)).toBeCloseTo(1, 6)
      let relief = 0
      for (let a = 0; a < 12; a++) {
        groundPoint(stationLocal(i, 4 * Math.cos(a), 0, 4 * Math.sin(a)), g)
        relief = Math.max(relief, Math.abs(g.sub(STATION_POS[i]).dot(f.up)))
      }
      expect(relief).toBeLessThan(0.6)
      const rocks = scatter(STATION_POS[i])
        .flat()
        .filter((r) => STATION_POS[i].distanceTo(new THREE.Vector3(r.x, r.y, r.z)) < 8)
      expect(rocks).toHaveLength(0)
    })
  }, 20000) // (scatters every tier, gravel included, round all eight stations: ~5 s on a loaded machine)
  it('compass bearings run clockwise from north at the landing point', () => {
    const o = new THREE.Vector3(0, 0, 0),
      f = frameAt(o)
    expect(bearingTo(f, o, new THREE.Vector3(0, 0, -10))).toBeCloseTo(0) // north is −z
    expect(bearingTo(f, o, new THREE.Vector3(10, 0, 0))).toBeCloseTo(90) // east
    expect(bearingTo(f, o, new THREE.Vector3(0, 0, 10))).toBeCloseTo(180)
    expect(bearingTo(f, o, new THREE.Vector3(-10, 0, 0))).toBeCloseTo(270)
  })
})
