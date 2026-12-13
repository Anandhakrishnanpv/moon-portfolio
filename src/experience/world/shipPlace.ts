import * as THREE from 'three'
import { chartPoint, frameAt, groundPoint } from './planet'
import { STATIONS } from '../../content/stations'

/**
 * Where the starship stands (world/Starship.tsx): hovering beside the Skills station, ~70 m east-south-east of
 * it (38 m for the 64 m KESTREL, until 2026-12-12), its long axis square to the line from the station so its
 * whole length is seen side-on from there (its near flank ~50 m from the station). Also the circles along its
 * length that the NPC rovers and the astronaut keep out of.
 */
const SKILLS = STATIONS.findIndex((s) => s.id === 'skills')
const OFFSET: [number, number] = [62, 33] // east, south of the station (m)
export const SHIP_LENGTH = 140 // m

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
 * Where its giant rider's skull lies (world/Skull.tsx): just past the craft's tail on the station's side (+right is
 * toward the station), a third buried, in view as you come from the station. On the ground.
 */
export const SKULL_AT = groundPoint(SHIP_AT.clone().addScaledVector(SHIP_RIGHT, 45).addScaledVector(SHIP_FWD, -88))

/**
 * Circles (on the ground) under the ship, nose to tail and out past its wings, and round the skull: for the NPC
 * rovers and the autopilot to keep out of (it hovers 8 m up, but nothing is meant to drive under it).
 */
export const SHIP_KEEP_OUT = [
  ...[-56, -28, 0, 28, 56].map((z) => ({ c: SHIP_AT.clone().addScaledVector(SHIP_FWD, z), r: 24 })),
  { c: SKULL_AT.clone(), r: 13 }, // (and the skull)
]
