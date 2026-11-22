import * as THREE from 'three'
import { chartPoint, frameAt, groundPoint } from './planet'
import { STATIONS } from '../../content/stations'

/**
 * Where the starship stands (world/Starship.tsx): landed beside the Skills station, 38 m east-south-east of
 * it, its long axis square to the line from the station so its whole length is seen side-on from there
 * (and its nearest end keeps ~30 m from the station and its mission site). Also the circles along its
 * length that the NPC rovers and the astronaut keep out of.
 */
const SKILLS = STATIONS.findIndex((s) => s.id === 'skills')
const OFFSET: [number, number] = [34, 18] // east, south of the station (m)
export const SHIP_LENGTH = 64 // m

const st = STATIONS[SKILLS]
/** The ship's centre on the ground, its frame (up; forward = toward the nose; right). */
export const SHIP_AT = groundPoint(chartPoint(st.x + OFFSET[0], st.z + OFFSET[1]))
const f = frameAt(SHIP_AT)
const away = f.east.clone().multiplyScalar(OFFSET[0]).addScaledVector(f.south, OFFSET[1]).normalize()
export const SHIP_UP = f.up.clone()
export const SHIP_FWD = new THREE.Vector3().crossVectors(SHIP_UP, away).normalize() // (square to the station)
// (up × forward: x = y × z, a right-handed basis — forward × up was a mirror image, the ship built nose-for-tail)
export const SHIP_RIGHT = new THREE.Vector3().crossVectors(SHIP_UP, SHIP_FWD).normalize()
export const SHIP_QUAT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(SHIP_RIGHT, SHIP_UP, SHIP_FWD))

/**
 * Circles (on the ground) covering the ship and its legs: for the NPC rovers and the autopilot to keep out
 * of. (11 m until 2026-11-22: the feet stand 11.6 m out from the keel and their pads reach ~13 m — the
 * autodrive ran into a leg and stalled there.)
 */
export const SHIP_KEEP_OUT = [-24, -8, 8, 24].map((z) => ({ c: SHIP_AT.clone().addScaledVector(SHIP_FWD, z), r: 14.5 }))
