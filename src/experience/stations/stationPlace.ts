import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { chartPoint, frameAt, frameQuaternion } from '../world/planet'

/**
 * Where each station stands on the moon: its chart position (content/stations.ts: metres east and south
 * of the landing point, along the ground) as a world point on the ground, and the rotation that stands it
 * upright there (its local frame).
 */
export const STATION_POS = STATIONS.map((s) => chartPoint(s.x, s.z))
export const STATION_QUAT = STATION_POS.map((p) => frameQuaternion(frameAt(p)))
export const STATION_FRAME = STATION_POS.map((p) => frameAt(p))

/** A point `east, up, south` metres from station i, in its frame (world). */
export function stationLocal(i: number, east: number, up: number, south: number, out = new THREE.Vector3()) {
  const f = STATION_FRAME[i]
  return out.copy(STATION_POS[i]).addScaledVector(f.east, east).addScaledVector(f.up, up).addScaledVector(f.south, south)
}
