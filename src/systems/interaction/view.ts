import * as THREE from 'three'
import { newFrame } from '../../experience/world/planet'

/**
 * Where the player is looking from, for the HUD (minimap, objective): the camera's heading and the
 * rover's (° from north through east, in the rover's local frame), the rover's position and its local
 * frame. Written every frame by InteractionSystem; read by the HUD on its own animation frame, outside
 * React (no re-render per frame).
 */
export const view = { heading: 0, roverHeading: 0, pos: new THREE.Vector3(), frame: newFrame(), ready: false }

export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toFixed(1)} km`)
