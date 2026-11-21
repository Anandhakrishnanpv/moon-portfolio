import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { setSiteOffsets } from '../src/systems/npc/npcDriver'
import { opti, percy, stepTwins, story, useRadio } from '../src/systems/npc/twins'

// The twins' story (systems/npc/twins.ts), stepped at 30 Hz without rendering.
const AT: Record<number, [number, number]> = { 1: [-10, 5], 2: [-8, -6], 3: [9, 6], 4: [-9, -4], 5: [9, -5], 6: [-9, 6], 7: [8, -7] }
setSiteOffsets((i) => AT[i])

describe('the twins', () => {
  it('meet when their routes cross, face each other, and talk over the radio (heard nearby)', () => {
    // Put them close, the player nearby to hear; let the story run.
    percy.pos.copy(opti.pos).addScaledVector(opti.fwd, 16)
    story.meetCool = 0
    const player = opti.pos.clone().addScaledVector(opti.fwd, -30)
    const lines: string[] = []
    let met = false,
      closest = Infinity,
      facing = -1
    for (let t = 0; t < 45; t += 1 / 30) {
      stepTwins(1 / 30, player)
      if (story.beat.kind === 'meet') met = true
      const r = useRadio.getState()
      if (r.who && lines[lines.length - 1] !== `${r.who}: ${r.text}`) lines.push(`${r.who}: ${r.text}`)
      closest = Math.min(closest, percy.pos.distanceTo(opti.pos))
      // (how squarely they face each other while they talk)
      if (r.who) facing = Math.max(facing, Math.min(percy.fwd.dot(opti.pos.clone().sub(percy.pos).normalize()), opti.fwd.dot(percy.pos.clone().sub(opti.pos).normalize())))
    }
    console.log('twins: met', met, '| closest', closest.toFixed(1), 'm | facing', facing.toFixed(2), '\n  ' + lines.join('\n  '))
    expect(met).toBe(true)
    expect(lines.length).toBeGreaterThanOrEqual(3)
    expect(closest).toBeGreaterThan(3.5) // (they stop short of each other)
    expect(closest).toBeLessThan(9)
    expect(facing).toBeGreaterThan(0.9) // (nose to nose while they talk)
  }, 60000)

  it('react to the player: Percy greets, Opti shows off or tags along', () => {
    story.playerCool.percy = story.playerCool.opti = 0
    story.beat = { kind: 'none' }
    story.meetCool = 999
    percy.override = opti.override = null
    const lines: string[] = []
    // The player beside Percy, then beside Opti.
    for (const n of [percy, opti]) {
      const player = n.pos.clone().addScaledVector(new THREE.Vector3().crossVectors(n.up, n.fwd), 10)
      for (let t = 0; t < 6; t += 1 / 30) {
        stepTwins(1 / 30, player)
        const r = useRadio.getState()
        if (r.who && lines[lines.length - 1] !== `${r.who}: ${r.text}`) lines.push(`${r.who}: ${r.text}`)
      }
    }
    console.log('twins and the player:\n  ' + lines.join('\n  '))
    expect(lines.some((l) => l.startsWith('percy'))).toBe(true)
    expect(lines.some((l) => l.startsWith('opti'))).toBe(true)
  }, 60000)
})
