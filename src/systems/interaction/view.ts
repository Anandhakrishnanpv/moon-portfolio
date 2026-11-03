/**
 * Where the player is looking from, for the HUD (compass): the camera's heading (° from north through
 * east) and the rover's position. Written every frame by InteractionSystem; read by the HUD on its own
 * animation frame, outside React (no re-render per frame).
 */
export const view = { heading: 0, x: 0, z: 0, ready: false }

/** Bearing (° from north through east) from (x, z) to (tx, tz), in the scene's frame (x east, z south). */
export const bearing = (x: number, z: number, tx: number, tz: number) => ((Math.atan2(tx - x, -(tz - z)) * 180) / Math.PI + 360) % 360

export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toFixed(1)} km`)
