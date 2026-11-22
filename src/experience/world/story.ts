import * as THREE from 'three'

/**
 * The visit — the game's one directed story, told in the world while you roam:
 *  1. ~1 min in, the camera's eye is drawn up to the mothership; a light detaches from it (`launch`), and
 *     the eye follows the ship across the sky (`flight`) as it heads for the far side and sets down by the
 *     hidden crater (`landed`). Footprints walk from it into the cave.
 *  2. Whoever drives in finds a passage going down into the dark, the headlamp on, and at its end, in the
 *     chamber, something standing (`encounter`). It looks at you. The world bends (`trip`, a hallucination),
 *     goes white, and you come to outside the cave's mouth (`wake`).
 *  3. The ship lifts off and climbs back to the mothership (`depart`), and it's over (`done`): only the
 *     footprints are left.
 * Each part reads and writes this object: world/AlienShip.tsx (the ship), world/Cave.tsx (the encounter),
 * camera/CameraRig.tsx (where the eye is drawn: `look`), app/RenderPipeline.tsx (`trip`, `flash`),
 * systems/audio/worldAudio.ts (the sound of all of it).
 */
export type Phase = 'quiet' | 'launch' | 'flight' | 'landed' | 'encounter' | 'trip' | 'wake' | 'depart' | 'done'
export const story = {
  phase: 'quiet' as Phase,
  /** Seconds since the phase began. */
  t: 0,
  /** The hallucination (0…1) and the white-out (0…1), for the final pass. */
  trip: 0,
  flash: 0,
  /** Where the camera's eye is drawn: a world point, how strongly (0…1), the lens (fov, degrees). */
  look: { at: new THREE.Vector3(), w: 0, fov: 34 },
  /** The ship, for the sound: where, how fast, how hard its jets work (0…1); visible at all. */
  ship: { pos: new THREE.Vector3(), vel: new THREE.Vector3(), jet: 0, on: false },
  /** The creature, for the sound: how near (m) and whether it is in the light. */
  creature: { dist: 99, lit: 0 },
}
export function setPhase(p: Phase) {
  if (story.phase === p) return
  story.phase = p
  story.t = 0
}
