import * as THREE from 'three'
import { julianDate, skyAt, type Site } from '../sky/ephemeris'

/**
 * The world's fixed facts (metres, seconds, radians).
 *
 * The landing site is a massif-walled valley in the style of Apollo 17's Taurus-Littrow, placed in the
 * southern highlands by the crater Fabricius (42.9° S, 42.0° E). The moment is real: 14 November 2026,
 * 21:41 UT, a lunar morning there, chosen (docs/SKY.md) so that the Sun stands 13° up — long raking
 * shadows — and Earth, 28.6° up in the north-west and 74% lit, shares a view with the ground. Every
 * direction in the sky (Sun, Earth, planets, stars) is computed for that moment (sky/ephemeris.ts).
 *
 * Axes: +x east, +y up, −z north (so +z is south).
 */
export const MOON_GRAVITY = 1.62 // m/s²
export const SITE: Site = { lat: -42.9, lon: 42.0 }
export const EPOCH = Date.parse('2026-11-14T21:41:00Z')
export const EPOCH_JD = julianDate(EPOCH)

/**
 * The sky at the epoch. The Sun crosses the lunar sky at 0.5° an hour; it is held where it is, its
 * shadows baked into the terrain. Earth turns in real time (sky/Sky.tsx).
 */
export const SKY = skyAt(SITE, EPOCH_JD)
export const SUN_DIR = new THREE.Vector3(...SKY.sun)
export const EARTH_DIR = new THREE.Vector3(...SKY.earth)
export const SUN_ANGULAR_DIAMETER = 2 * Math.atan(696000 / (SKY.sunDistanceAu * 149597870.7)) // 0.54°
export const EARTH_ANGULAR_DIAMETER = 2 * Math.atan(6371 / SKY.earthDistanceKm) // 1.81° at the epoch

/** Unit vector toward a sky direction (elevation, azimuth from north toward east). */
export function skyDir(elev: number, az: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(Math.cos(elev) * Math.sin(az), Math.sin(elev), -Math.cos(elev) * Math.cos(az))
}

/** Distance at which the sky objects are drawn (inside the far plane; they keep their true angular size). */
export const SKY_DISTANCE = 16000 // (beyond the massifs, world/Massifs.tsx, which reach 14.5 km)
