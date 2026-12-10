/**
 * The twelve lost mission patches (experience/collect/Patches.tsx): hidden round the little moon in
 * hollows — crater floors and dips lower than the ground round them, so they're seen only up close — each
 * still reachable (no wall right at it). Picked by a search of the terrain, at least 75 m apart and clear
 * of the stations and ramps. Chart metres from the landing point (x east, z south).
 */
import { L } from './scale'

const SPOTS: [number, number][] = [
  [-68, 180],
  [204, 244],
  [212, -276],
  [-220, 84],
  [-28, -68],
  [44, 124],
  [12, 324],
  [380, 28],
  [-12, -252],
  [92, 396],
  [-116, -228],
  [364, -52],
]
/** (spread out with the moon: content/scale.ts) */
export const PATCHES: [number, number][] = SPOTS.map(([x, z]) => [L(x), L(z)])
