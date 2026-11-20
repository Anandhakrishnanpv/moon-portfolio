import * as THREE from 'three'
import { EARTH_DIR, SUN_DIR } from './constants'
import { frameAt, frameQuaternion, newFrame } from './planet'

/**
 * The sky over the rover. On a moon 1.2 km round, the real Sun would set as you drove: here it is always
 * daytime instead — the whole sky (Sun, Earth, stars) turns with the rover's position, so wherever it is,
 * the Sun stands 13° over the same point of its horizon and Earth over another, as at the landing point.
 *
 * `q` turns the sky as defined at the landing point (world/constants.ts) to the rover's local frame;
 * `sun` and `earth` are the world directions toward them now. Updated each frame (Lighting.tsx).
 */
export const skyFrame = {
  q: new THREE.Quaternion(),
  frame: newFrame(),
  sun: SUN_DIR.clone(),
  earth: EARTH_DIR.clone(),
}

export function updateSkyFrame(p: THREE.Vector3) {
  frameAt(p, skyFrame.frame)
  frameQuaternion(skyFrame.frame, skyFrame.q)
  skyFrame.sun.copy(SUN_DIR).applyQuaternion(skyFrame.q)
  skyFrame.earth.copy(EARTH_DIR).applyQuaternion(skyFrame.q)
}
