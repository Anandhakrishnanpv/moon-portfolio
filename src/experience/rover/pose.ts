import * as THREE from 'three'
import { newFrame, type Frame } from '../world/planet'

/** Where the rover is, for the camera, the light, the HUD and the effects (RoverVehicle.tsx writes it). */
export interface RoverPose {
  position: THREE.Vector3 // the rover's origin (ground under its middle), interpolated for rendering
  heading: number // yaw (rad) in the local frame: 0 = facing east, counter-clockwise seen from above
  speed: number // m/s along its heading
  ready: boolean // the rover is in the world (its pose is real)
  frame: Frame // the local frame where it is (up, east, south: world/planet.ts)
  forward: THREE.Vector3 // its heading as a world direction along the ground
}

export const newPose = (x = 0, z = 0, heading = 0): RoverPose => ({
  position: new THREE.Vector3(x, 0, z),
  heading,
  speed: 0,
  ready: false,
  frame: newFrame(),
  forward: new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)),
})
