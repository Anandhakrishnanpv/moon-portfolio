import type * as THREE from 'three'

/**
 * Hooks for the story to act on the rover (world/story.ts): set it down somewhere else, still and level
 * (waking outside the cave). RoverVehicle.tsx fills them in while it is in the world.
 */
export const roverControl = {
  teleport: null as null | ((p: THREE.Vector3, q: THREE.Quaternion) => void),
  /** Set: the rover is carried (the caves' lift: cave/CaveDirector.tsx) — held to this pose each physics step as a
   * kinematic body, its wheels on the platform under it (`jump`: moved there at once, not swept); null: it drives
   * itself again. */
  carry: null as null | { p: THREE.Vector3; q: THREE.Quaternion; jump?: boolean },
  /** Draws the carried rover at `carry` now. (The physics steps at its own 60 Hz and draws between its steps: left to
   * that, the rover jittered against the deck and the camera, which move every frame — owner's recording, 2026-12-15.) */
  place: null as null | (() => void),
}
