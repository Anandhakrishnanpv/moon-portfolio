import { beforeAll, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { buildGroundPatch, PATCH_SIZE } from '../src/experience/physics/groundPatch'
import { heightAt } from '../src/experience/terrain/heightfield'

beforeAll(async () => {
  await RAPIER.init()
})

describe('physics ground', () => {
  it('matches the drawn terrain: a ray down hits heightAt within a few centimetres', () => {
    const world = new RAPIER.World({ x: 0, y: -1.62, z: 0 })
    const patch = buildGroundPatch(RAPIER, world, 13, -21)
    world.step()
    let worst = 0
    for (let k = 0; k < 200; k++) {
      // Points across the patch, away from its edges, avoiding rock colliders by using the heightfield only.
      const x = patch.cx + Math.sin(k * 12.9898) * 0.5 * (PATCH_SIZE - 4)
      const z = patch.cz + Math.cos(k * 78.233) * 0.5 * (PATCH_SIZE - 4)
      const ray = new RAPIER.Ray({ x, y: 500, z }, { x: 0, y: -1, z: 0 })
      const hit = world.castRay(ray, 1000, true, undefined, undefined, undefined, undefined, (c) => c.handle === patch.colliders[0].handle)
      expect(hit).not.toBeNull()
      const y = 500 - hit!.timeOfImpact
      worst = Math.max(worst, Math.abs(y - heightAt(x, z, 0.45)))
    }
    // Between samples the field is linear while heightAt is curved: allow a few cm.
    expect(worst).toBeLessThan(0.06)
    world.free()
  })
})
