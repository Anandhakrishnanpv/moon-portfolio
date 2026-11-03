import * as THREE from 'three'
import { STATIONS, INTERACT_RADIUS } from '../../content/stations'

/**
 * How much each station is lit up right now, set every frame from the rover's distance
 * (InteractionSystem): `beam` fades the beam out as the rover arrives; the terrain draws a ring at the
 * interaction radius (`uStations`: x, z, radius, glow), brightening as the rover nears and pulsing once
 * it's in reach.
 */
export const stationGlow = {
  beam: STATIONS.map(() => 1),
}
export const stationUniforms = {
  uStations: { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector4(STATIONS[i]?.x ?? 0, STATIONS[i]?.z ?? 0, INTERACT_RADIUS, 0)) },
}
