import * as THREE from 'three'

/**
 * The visit — told in the world while you roam:
 *  1. ~1 min in, the camera's eye is drawn up to the mothership; a light detaches from it (`launch`), and
 *     the eye follows the ship across the sky (`flight`) as it heads for the far side and sets down by the
 *     hidden crater (`landed`). Footprints walk from it down into the crater.
 * Each part reads and writes this object: world/AlienShip.tsx (the ship),
 * camera/CameraRig.tsx (where the eye is drawn: `look`), app/RenderPipeline.tsx (`trip`, `flash`),
 * systems/audio/worldAudio.ts (the sound of all of it).
 */
export type Phase = 'quiet' | 'launch' | 'flight' | 'landed'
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
}
export function setPhase(p: Phase) {
  if (story.phase === p) return
  story.phase = p
  story.t = 0
}
