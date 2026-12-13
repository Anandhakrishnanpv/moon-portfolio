import * as THREE from 'three'
import { SITE, SUN_DIR } from './constants'

/**
 * The moon's clock: a day of 10 minutes and a night of 10 (docs/MINI-WORKERS.md, Phase 1). The Sun moves on its real
 * path through this sky. The moon turns about its axis, so the Sun wheels round the celestial pole: rising in the east,
 * climbing to ~47° in the north at noon (the site is at 42.9° S), setting in the west. Earth stays where it is (the
 * moon keeps one face to it); the stars are held (their figures were placed for this view: docs/SKY.md).
 *
 * The sky still turns with the rover (world/skyFrame.ts), so every place on the moon has the same hour at once: the
 * local Sun below is the Sun in the landing site's frame (x east, y up, z south), and `SUN_NOW` is it now.
 *
 * Time `t` runs 0…CYCLE seconds from sunrise: the Sun is up for the first DAY seconds. A visit starts at the
 * moment the sky was designed for (the epoch's Sun, 13° up in the morning: `T_EPOCH`, ~1 minute after sunrise).
 */
export const DAY = 600
export const CYCLE = 1200

const DEG = Math.PI / 180
/** The moon's north pole in the local frame (below the northern horizon, from the southern site). */
export const POLE = new THREE.Vector3(0, Math.sin(SITE.lat * DEG), -Math.cos(SITE.lat * DEG)).normalize()

// The Sun's hour angle at the epoch: how far it is from the meridian, measured round the pole (negative: morning).
const sunEpoch = SUN_DIR.clone().normalize()
const noonRef = (() => {
  // Noon: the Sun's circle round the pole at its highest, i.e. towards the up vector, projected off the pole.
  const up = new THREE.Vector3(0, 1, 0)
  return up.addScaledVector(POLE, -up.dot(POLE)).normalize()
})()
const westRef = new THREE.Vector3().crossVectors(noonRef, POLE).normalize()
const sunPerp = sunEpoch.clone().addScaledVector(POLE, -sunEpoch.dot(POLE))
const H_EPOCH = Math.atan2(sunPerp.dot(westRef), sunPerp.dot(noonRef)) // (radians; + toward the west, afternoon)
const DEC = Math.asin(sunEpoch.dot(POLE)) // (the Sun's offset from the equator: tiny)

/** The local direction toward the Sun at hour angle h (radians: 0 at noon, −π/2 near sunrise, +π/2 near sunset). */
export function sunAtHour(h: number, out = new THREE.Vector3()) {
  const c = Math.cos(DEC)
  return out
    .copy(noonRef)
    .multiplyScalar(c * Math.cos(h))
    .addScaledVector(westRef, c * Math.sin(h))
    .addScaledVector(POLE, Math.sin(DEC))
    .normalize()
}

/** Hour angle at clock time t: sunrise (−π/2) at 0, noon at DAY/2, sunset at DAY, midnight at DAY + (CYCLE − DAY)/2. */
export const hourAt = (t: number) => -Math.PI / 2 + (t / CYCLE) * Math.PI * 2
/** The clock time of the epoch's Sun (where a visit starts). */
export const T_EPOCH = (((H_EPOCH + Math.PI / 2) / (Math.PI * 2)) * CYCLE + CYCLE) % CYCLE

/**
 * The terrain's baked shadows (terrain/chunk.ts) are horizons measured toward the Sun at these hour angles, from
 * sunrise to sunset; the ground's shader interpolates between the two either side of the Sun now.
 */
export const KEY_HOURS = [-90, -60, -30, 0, 30, 60, 90].map((d) => d * DEG)
export const KEY_DIRS = KEY_HOURS.map((h) => sunAtHour(h).toArray() as [number, number, number])

/** The Sun now (local frame), its elevation (radians), and the uniforms the ground reads. */
export const SUN_NOW = sunEpoch.clone()
export const sunUniforms = {
  /** tan of the Sun's elevation. */
  uSunAng: { value: Math.asin(sunEpoch.y) },
  /** Where the Sun is among KEY_HOURS (0…6, fractional). */
  uSunKey: { value: 0 },
  /** The Sun's direction in the world (for picking it out from the other lights in the ground's shader). */
  uSunWorld: { value: new THREE.Vector3() },
}

/** Sets SUN_NOW and the uniforms for clock time t. */
export function placeSun(t: number) {
  const h = hourAt(t)
  sunAtHour(h, SUN_NOW)
  const el = Math.asin(THREE.MathUtils.clamp(SUN_NOW.y, -1, 1))
  sunUniforms.uSunAng.value = el
  // (past sunset the hour angle runs on round the back of the moon: hold the nearer end key)
  const wrapped = Math.atan2(Math.sin(h), Math.cos(h))
  const k = (wrapped - KEY_HOURS[0]) / (KEY_HOURS[1] - KEY_HOURS[0])
  sunUniforms.uSunKey.value = THREE.MathUtils.clamp(k, 0, KEY_HOURS.length - 1)
  return el
}
placeSun(T_EPOCH)
