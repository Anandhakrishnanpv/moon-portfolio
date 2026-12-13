import * as THREE from 'three'
import { EARTH_DIR } from './constants'
import { SUN_NOW, sunUniforms } from './sunClock'
import { frameAt, frameQuaternion, newFrame } from './planet'

/**
 * The sky over the rover. On a moon 1.2 km round the real Sun would rise and set as you drove: here the whole sky
 * (Sun, Earth, stars) turns with the rover's position instead, so wherever it is, the sky stands over it as over
 * the landing point, and every place has the same hour. The hour is the clock's (world/daynight.ts): the Sun moves
 * through this sky on its path (SUN_NOW, world/sunClock.ts); Earth and the stars are held.
 *
 * `q` turns the sky as defined at the landing point (world/constants.ts) to the rover's local frame;
 * `sun` and `earth` are the world directions toward them now. Updated each frame (Lighting.tsx).
 */
export const skyFrame = {
  q: new THREE.Quaternion(),
  frame: newFrame(),
  sun: SUN_NOW.clone(),
  earth: EARTH_DIR.clone(),
}

export function updateSkyFrame(p: THREE.Vector3) {
  frameAt(p, skyFrame.frame)
  frameQuaternion(skyFrame.frame, skyFrame.q)
  skyFrame.sun.copy(SUN_NOW).applyQuaternion(skyFrame.q)
  sunUniforms.uSunWorld.value.copy(skyFrame.sun)
  skyFrame.earth.copy(EARTH_DIR).applyQuaternion(skyFrame.q)
}
