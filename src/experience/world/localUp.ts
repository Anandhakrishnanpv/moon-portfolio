import { PLANET_CIRCUMFERENCE } from '../../content/scale'

/**
 * The local vertical on the moon, in pure math (no three.js): the rover's physics (rover/vehicle.ts) asks it several
 * times a step.
 */
const R = PLANET_CIRCUMFERENCE / (2 * Math.PI)
const UP: [number, number, number, number] = [0, 1, 0, 0]
/** The local vertical at world point (x, y, z) — away from the moon's centre, at (0, −R, 0) — and the distance from
 * the centre. (One shared array: copy what you keep.) */
export function upAt(x: number, y: number, z: number): readonly [number, number, number, number] {
  const dy = y + R
  const l = Math.hypot(x, dy, z)
  UP[0] = x / l
  UP[1] = dy / l
  UP[2] = z / l
  UP[3] = l
  return UP
}
