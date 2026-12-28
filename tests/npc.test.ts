import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createNpc, obstacles, setSiteOffsets, stepNpc, type Npc } from '../src/systems/npc/npcDriver'

// The NPC rovers' routine (systems/npc/npcDriver.ts), stepped at 30 Hz without rendering. The stations'
// mission sites where they really are (experience/stations/Sites.tsx: SITES).
const AT: Record<number, [number, number]> = { 1: [-10, 5], 2: [-8, -6], 3: [9, 6], 4: [-9, -4], 5: [9, -5], 6: [-9, 6], 7: [8, -7] }
setSiteOffsets((i) => AT[i])
const make = () => createNpc({ id: 'test', order: [3, 5, 1, 6, 2, 7, 4], start: [0, -26, 18], cruise: 2.0, science: 14 })
const run = (n: Npc, seconds: number, player: THREE.Vector3 | null = null, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    stepNpc(n, 1 / 30, { player, others: [n] })
    each?.()
  }
}

describe('NPC rover', () => {
  it('plans, drives to its first site, does science there (arm out, laser) and sets off for the next', () => {
    const n = make()
    const start = n.pos.clone()
    const seen = new Set<string>()
    let maxSpeed = 0,
      armOut = false,
      lased = false,
      steered = 0
    run(n, 480, null, () => { // (4.2 km moon: the first site is ~2× as far as on the 2.2 km one)
      seen.add(n.mode)
      maxSpeed = Math.max(maxSpeed, Math.abs(n.speed))
      armOut ||= n.arm > 0.5
      lased ||= n.laser > 0.5
      steered = Math.max(steered, Math.abs(n.steer))
    })
    console.log('npc: modes', [...seen].join(' → '), '| stop', n.stop, '| from start', n.pos.distanceTo(start).toFixed(0), 'm | max steer', steered.toFixed(2))
    expect(seen.has('driving')).toBe(true)
    expect(seen.has('science')).toBe(true)
    expect(n.stop).toBeGreaterThanOrEqual(1)
    expect(maxSpeed).toBeLessThanOrEqual(2.05)
    expect(armOut && lased).toBe(true)
    expect(steered).toBeGreaterThan(0.05) // (the corner wheels steer)
  }, 120000)

  it('goes round the player on its road (or backs off and re-plans), never into them', () => {
    const n = make()
    for (let k = 0; k < 40 && n.mode !== 'driving'; k++) run(n, 0.5)
    expect(n.mode).toBe('driving')
    const start = n.pos.clone()
    const blocker = n.pos.clone().addScaledVector(n.fwd, 8)
    let minD = Infinity
    const modes = new Set<string>()
    run(n, 14, blocker, () => {
      modes.add(n.mode)
      minD = Math.min(minD, n.pos.distanceTo(blocker))
    })
    console.log('npc round the player: closest', minD.toFixed(2), 'm; moved', n.pos.distanceTo(start).toFixed(1), 'm; modes', [...modes].join(' → '))
    expect(minD).toBeGreaterThan(2.5) // (never into the player)
    // it carried on: past them, or backed off and re-planned a new way
    expect(n.pos.distanceTo(start) > 10 || modes.has('reversing')).toBe(true)
  })

  it('keeps out of the stations, their mission sites and the lander on a long survey', () => {
    const n = make()
    let worst = Infinity,
      which = -1
    const d = new THREE.Vector3()
    run(n, 1800, null, () => {
      for (const [i, o] of obstacles.entries()) {
        const gap = d.copy(n.pos).sub(o.p).length() - o.r
        if (gap < worst) [worst, which] = [gap, i]
      }
    })
    console.log('npc: closest to an obstacle edge over 15 min', worst.toFixed(2), 'm, obstacle', which, 'of', obstacles.length, obstacles[which].p.toArray().map(Math.round).join(' '), 'r', obstacles[which].r, '; sites visited', n.stop)
    expect(worst).toBeGreaterThan(-0.5)
    expect(n.stop).toBeGreaterThanOrEqual(3)
  }, 120000)

  it('turns on the spot when told to face behind it', () => {
    const n = make()
    run(n, 3)
    const behind = n.pos.clone().addScaledVector(n.fwd, -20)
    const before = n.pos.clone()
    let pivot = 0
    n.override = { kind: 'face', target: behind }
    run(n, 9, null, () => (pivot = Math.max(pivot, n.pivot)))
    const facing = behind.clone().sub(n.pos).normalize().dot(n.fwd)
    console.log('npc: facing behind after 9 s', facing.toFixed(2), '| moved', n.pos.distanceTo(before).toFixed(2), 'm | wheels angled in', pivot.toFixed(2))
    expect(facing).toBeGreaterThan(0.95)
    expect(n.pos.distanceTo(before)).toBeLessThan(2.5)
    expect(pivot).toBeGreaterThan(0.8)
  })
})
