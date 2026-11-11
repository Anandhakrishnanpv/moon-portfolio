/** The physics world's fixed step (s). <Physics> draws bodies interpolated between steps; anything else
 * drawn from the simulation (the rover's wheels) interpolates with the same step. */
export const PHYSICS_STEP = 1 / 60
