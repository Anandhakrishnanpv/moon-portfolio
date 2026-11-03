import { beforeEach, describe, expect, it } from 'vitest'
import { useInteraction, INTERACTABLES } from '../src/systems/interaction/interaction'
import { controls } from '../src/systems/input/controls'
import { STATIONS, INTERACT_RADIUS, DISCOVER_RADIUS } from '../src/content/stations'
import { bearing } from '../src/systems/interaction/view'
import { heightAt } from '../src/experience/terrain/heightfield'
import { scatter } from '../src/experience/terrain/rockScatter'

const about = STATIONS[0]

describe('interaction', () => {
  beforeEach(() => useInteraction.setState({ nearby: null, open: null, discovered: [] }))

  it('knows which station is in reach, and only within its radius', () => {
    const s = useInteraction.getState()
    s.update(about.x + INTERACT_RADIUS - 0.5, about.z)
    expect(useInteraction.getState().nearby).toBe('about')
    s.update(about.x + INTERACT_RADIUS + 0.5, about.z)
    expect(useInteraction.getState().nearby).toBe(null)
  })

  it('discovers a station on approach, once', () => {
    const s = useInteraction.getState()
    s.update(about.x + DISCOVER_RADIUS + 5, about.z)
    expect(useInteraction.getState().discovered).not.toContain('about')
    s.update(about.x + DISCOVER_RADIUS - 5, about.z)
    s.update(about.x + 1, about.z)
    expect(useInteraction.getState().discovered.filter((d) => d === 'about')).toHaveLength(1)
  })

  it('opens the station in reach and closes it; nothing opens out of reach', () => {
    const s = useInteraction.getState()
    s.update(1000, 1000)
    s.interact()
    expect(useInteraction.getState().open).toBe(null)
    s.update(about.x, about.z + 2)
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
  it('stand on level ground clear of rocks, each with an interactable', () => {
    expect(INTERACTABLES).toHaveLength(STATIONS.length)
    for (const s of STATIONS) {
      const h = heightAt(s.x, s.z, 0.45)
      let relief = 0
      for (let a = 0; a < 12; a++) relief = Math.max(relief, Math.abs(heightAt(s.x + 4 * Math.cos(a), s.z + 4 * Math.sin(a), 0.45) - h))
      expect(relief).toBeLessThan(0.5)
      const rocks = scatter(s.x, s.z)
        .flat()
        .filter((r) => Math.hypot(r.x - s.x, r.z - s.z) < 8)
      expect(rocks).toHaveLength(0)
    }
  })
  it('compass bearings run clockwise from north', () => {
    expect(bearing(0, 0, 0, -10)).toBeCloseTo(0) // north is −z
    expect(bearing(0, 0, 10, 0)).toBeCloseTo(90) // east
    expect(bearing(0, 0, 0, 10)).toBeCloseTo(180)
    expect(bearing(0, 0, -10, 0)).toBeCloseTo(270)
  })
})
