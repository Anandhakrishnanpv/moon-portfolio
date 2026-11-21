/**
 * How fast it feels, for the picture (app/RenderPipeline.tsx: the radial motion blur and colour fringe at
 * the screen's edges): 0 at cruising speed and below, 1 at turbo top speed. Written by the camera rig
 * every frame (camera/CameraRig.tsx), smoothed.
 */
export const speedFx = { amount: 0 }
