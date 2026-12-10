import { L } from './scale'
/**
 * The stunt jumps: ramps on open ground (experience/stunts/Ramps.tsx), each with a long flat run-up and
 * a clear landing ahead — picked by a search of the terrain for the flattest 75 m stretches away from the
 * stations. Chart metres from the landing point (x east, z south), and the heading the ramp faces (rad,
 * 0 = east, counter-clockwise from above, as the rover's).
 */
export interface StuntJump {
  id: string
  name: string
  x: number
  z: number
  heading: number
}

const JUMPS: StuntJump[] = [
  { id: 'mare', name: 'Mare Leap', x: -90, z: 70, heading: 5.498 },
  { id: 'ridge', name: 'Ridge Runner', x: 180, z: 20, heading: 5.498 },
  { id: 'far-east', name: 'Far East Flight', x: 240, z: -100, heading: 2.356 },
  { id: 'crater-field', name: 'Crater Field Hop', x: -110, z: -160, heading: 0.785 },
  { id: 'west-rim', name: 'West Rim Launch', x: -260, z: 70, heading: 4.712 },
]
/** (spread out with the moon: content/scale.ts) */
export const STUNT_JUMPS: StuntJump[] = JUMPS.map((j) => ({ ...j, x: L(j.x), z: L(j.z) }))
