import { PLANET_CIRCUMFERENCE } from '../../content/scale'

/**
 * Deep inside the moon (the caves under the hidden crater: experience/cave/), gravity is level: straight
 * down world −y everywhere, as a flat world's. The story has it that the Heart at the moon's core holds the
 * caves in its own field (docs/CAVES.md); in practice it lets the cave be built as level chambers and
 * tunnels round the core, where the moon's own pull toward its centre would point every which way.
 *
 * Pure math, no three.js: the rover's physics (rover/vehicle.ts) and the local frame (world/planet.ts)
 * both ask it. Every point on or over the surface is ~670 m from the centre, far outside DEEP_R.
 */
const R = PLANET_CIRCUMFERENCE / (2 * Math.PI)
export const DEEP_R = 0.75 * R

/** Whether world point (x, y, z) is deep in the moon (the moon's centre is at (0, −R, 0)). */
export function isDeep(x: number, y: number, z: number) {
  const dy = y + R
  return x * x + dy * dy + z * z < DEEP_R * DEEP_R
}

const UP: [number, number, number, number] = [0, 1, 0, 0]
/** The local vertical at world point (x, y, z) — away from the moon's centre, or straight up when deep —
 * and the distance from the centre. (One shared array: copy what you keep.) */
export function upAt(x: number, y: number, z: number): readonly [number, number, number, number] {
  const dy = y + R
  const l = Math.hypot(x, dy, z)
  if (l < DEEP_R) {
    UP[0] = 0
    UP[1] = 1
    UP[2] = 0
  } else {
    UP[0] = x / l
    UP[1] = dy / l
    UP[2] = z / l
  }
  UP[3] = l
  return UP
}
