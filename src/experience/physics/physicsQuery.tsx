import { useEffect } from 'react'
import { useRapier } from '@react-three/rapier'
import { useThree } from '@react-three/fiber'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'

/**
 * The physics world, for things outside <Physics> that need to ask it what's solid: the camera (so it
 * never ends up inside a model: camera/CameraRig.tsx) and the walking astronaut (so it can't walk through
 * one: astronaut/Astronaut.tsx). <PhysicsQuery /> inside <Physics> fills it in.
 */
const ref: { world: RAPIER.World | null; rapier: typeof RAPIER | null; rover: RAPIER.RigidBody | null } = { world: null, rapier: null, rover: null }
export const physicsQuery = ref

export function PhysicsQuery() {
  const { world, rapier } = useRapier()
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    ref.world = world
    ref.rapier = rapier
    // (dev: for the collision audit, scripts/qa/collide.js)
    if (import.meta.env.DEV) Object.assign(window, { __phys: ref, __scene: scene })
    return () => {
      ref.world = null
      ref.rapier = null
    }
  }, [world, rapier, scene])
  return null
}

/** Solid things only: not the ground's heightfield (the camera and walker keep above it themselves), not sensors. */
const notGround = (c: RAPIER.Collider) => !c.isSensor() && c.shape.type !== (ref.rapier?.ShapeType.HeightField ?? -1)

const tmpDir = new THREE.Vector3()
/**
 * The first solid thing along the segment from `a` to `b` (world): its distance from `a` and its surface
 * normal, or null. `skipRover` leaves out the player's rover (the camera looks at it, not through it).
 */
export function firstHit(a: THREE.Vector3, b: THREE.Vector3, skipRover = true, ground = false) {
  const { world, rapier } = ref
  if (!world || !rapier) return null
  tmpDir.copy(b).sub(a)
  const len = tmpDir.length()
  if (len < 1e-4) return null
  tmpDir.divideScalar(len)
  const ray = new rapier.Ray({ x: a.x, y: a.y, z: a.z }, { x: tmpDir.x, y: tmpDir.y, z: tmpDir.z })
  const hit = world.castRayAndGetNormal(
    ray,
    len,
    true,
    undefined,
    undefined,
    undefined,
    skipRover ? (ref.rover ?? undefined) : undefined,
    ground ? (c) => !c.isSensor() : notGround,
  )
  if (!hit) return null
  return { toi: hit.timeOfImpact, normal: new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z) }
}
