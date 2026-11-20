import * as THREE from 'three'
import { STATIONS, INTERACT_RADIUS } from '../../content/stations'
import { STATION_POS } from './stationPlace'

/**
 * How much each station is lit up right now, set every frame from the rover's distance
 * (InteractionSystem): `beam` fades the beam out as the rover arrives, `holo` brings the holographic
 * astronaut up as it nears; the terrain draws a ring at the interaction radius (`uStationPos`: world
 * x, y, z and radius; `uStationGlow`), brightening as the rover nears and pulsing once it's in reach.
 */
export const stationGlow = {
  beam: STATIONS.map(() => 1),
  holo: STATIONS.map(() => 0),
}
export const stationUniforms = {
  uStationPos: {
    value: Array.from({ length: 8 }, (_, i) => new THREE.Vector4(STATION_POS[i]?.x ?? 0, STATION_POS[i]?.y ?? -1e5, STATION_POS[i]?.z ?? 0, INTERACT_RADIUS)),
  },
  uStationGlow: { value: Array.from({ length: 8 }, () => 0) },
}
