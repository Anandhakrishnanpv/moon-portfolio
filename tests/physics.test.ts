import { beforeAll, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { buildGroundPatch, PATCH_SIZE } from '../src/experience/physics/groundPatch'
import { heightAtDir, PLANET_R } from '../src/experience/terrain/heightfield'
import { chartPoint } from '../src/experience/world/planet'

beforeAll(async () => {
  await RAPIER.init()
})

describe('physics ground', () => {
  // On top of the moon, and partway round it (where the patch is tilted to the local vertical).
  for (const [name, at] of [
    ['on top', chartPoint(13, -21)],
    ['a third of the way round', chartPoint(350, 150)],
  ] as const)
    it(`matches the drawn terrain ${name}: a ray toward the centre hits the ground within a few cm`, () => {
      const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
      const patch = buildGroundPatch(RAPIER, world, at, false)
      world.step()
      const errs: number[] = []
      const c = new THREE.Vector3(0, -PLANET_R, 0)
      for (let k = 0; k < 200; k++) {
        // Points across the patch, away from its edges.
        const s = Math.sin(k * 12.9898) * 0.5 * (PATCH_SIZE - 6),
          t = Math.cos(k * 78.233) * 0.5 * (PATCH_SIZE - 6)
        const dir = patch.c.clone().sub(c).normalize().multiplyScalar(PLANET_R).addScaledVector(patch.f.east, s).addScaledVector(patch.f.south, t).normalize()
        const from = c.clone().addScaledVector(dir, PLANET_R + 200)
        const ray = new RAPIER.Ray(from, { x: -dir.x, y: -dir.y, z: -dir.z })
        const hit = world.castRay(ray, 400, true, undefined, undefined, undefined, undefined, (cl) => cl.handle === patch.colliders[0].handle)
        expect(hit).not.toBeNull()
        const r = PLANET_R + 200 - hit!.timeOfImpact
        errs.push(Math.abs(r - (PLANET_R + heightAtDir(dir.x, dir.y, dir.z, 0.45))))
      }
      // Between its 0.5 m samples the physics ground is flat while the drawn one has small craters (down to
      // 0.7 m): almost everywhere it's within a few cm, worst on a crater between samples. Measured over
      // eight spots (2026-11-11): 99% within 4 cm on both the 3 km and the 1.5 km moon, worst 11 / 14 cm.
      // Here (200 samples per spot) 95% must be within 4 cm and none over 18 cm. (The drawn wheels close
      // the remaining gap: rover/RoverVehicle.tsx.)
      errs.sort((a, b) => a - b)
      expect(errs[Math.floor(errs.length * 0.95)]).toBeLessThan(0.04)
      expect(errs[errs.length - 1]).toBeLessThan(0.18)
      world.free()
    })
})
