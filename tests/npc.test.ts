import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initNpc, npc, obstacles, setSiteOffsets, stepNpc } from '../src/systems/npc/npcDriver'

// The NPC rover's routine (systems/npc/npcDriver.ts), stepped at 30 Hz without rendering. The stations'
// mission sites where they really are (experience/stations/Sites.tsx: SITES).
const AT: Record<number, [number, number]> = { 1: [-10, 5], 2: [-8, -6], 3: [9, 6], 4: [-9, -4], 5: [9, -5], 6: [-9, 6], 7: [8, -7] }
setSiteOffsets((i) => AT[i])
const run = (seconds: number, player: THREE.Vector3 | null = null, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    stepNpc(1 / 30, player)
    each?.()
  }
}

describe('NPC rover', () => {
  it('plans, drives to its first site, does science there and sets off for the next', () => {
    initNpc()
    const start = npc.pos.clone()
    const seen = new Set<string>()
    let maxSpeed = 0
    run(240, null, () => {
      seen.add(npc.mode)
      maxSpeed = Math.max(maxSpeed, Math.abs(npc.speed))
    })
    console.log('npc: modes', [...seen].join(' → '), '| stop', npc.stop, '| from start', npc.pos.distanceTo(start).toFixed(0), 'm')
    expect(seen.has('driving')).toBe(true)
    expect(seen.has('science')).toBe(true)
    expect(npc.stop).toBeGreaterThanOrEqual(1)
    expect(maxSpeed).toBeLessThanOrEqual(2.25)
  }, 120000)

  it('stops for the player close ahead, and backs off and re-plans if they stay', () => {
    initNpc()
    run(10) // (planned and under way)
    expect(npc.mode).toBe('driving')
    const blocker = npc.pos.clone().addScaledVector(npc.fwd, 8)
    let stoppedBy = -1,
      t = 0
    const modes = new Set<string>()
    run(12, blocker, () => {
      t += 1 / 30
      modes.add(npc.mode)
      if (stoppedBy < 0 && Math.abs(npc.speed) < 0.05) stoppedBy = t
    })
    console.log('npc yield: stopped after', stoppedBy.toFixed(2), 's; modes', [...modes].join(' → '))
    expect(stoppedBy).toBeGreaterThan(0)
    expect(stoppedBy).toBeLessThan(2)
    expect(modes.has('reversing')).toBe(true)
  })

  it('keeps out of the stations, their mission sites and the lander on a long survey', () => {
    initNpc()
    let worst = Infinity
    const d = new THREE.Vector3()
    run(900, null, () => {
      for (const o of obstacles) worst = Math.min(worst, d.copy(npc.pos).sub(o.p).length() - o.r)
    })
    console.log('npc: closest to an obstacle edge over 15 min', worst.toFixed(2), 'm; sites visited', npc.stop)
    expect(worst).toBeGreaterThan(-0.5)
    expect(npc.stop).toBeGreaterThanOrEqual(3)
  }, 120000)
})
