import type * as THREE from 'three'

/**
 * Hooks for the story to act on the rover (world/story.ts): set it down somewhere else, still and level
 * (waking outside the cave). RoverVehicle.tsx fills them in while it is in the world.
 */
export const roverControl = {
  teleport: null as null | ((p: THREE.Vector3, q: THREE.Quaternion) => void),
}
