/**
 * The opening from orbit, shared between the launch page (components/StartScreen.tsx: no three.js there) and the
 * camera (experience/camera/CameraShot.tsx, OrbitMoon.tsx). Plain numbers, written each frame by the scene, read on
 * the page's own animation frame.
 */
export const orbit = {
  /** how far the visitor has scrolled down toward the surface (0…1): the target */
  dive: 0,
  /** where the camera is along the way (0…1): `dive`, followed smoothly */
  k: 0,
  /** the camera carries itself down (the Explore button, Enter): `dive` rises on its own */
  auto: false,
  /** the camera has come all the way down: the page hands over to the game */
  landed: false,
  /** the moon from orbit is made (OrbitMoon's cube maps) and the camera is holding it: it can be shown */
  ready: false,
  baked: false,
  /** how much of the globe is shown (1 before the start, fading to 0 once landed) */
  globe: 1,
  /** the pointer, -1…1 (the camera leans with it a little) */
  px: 0,
  py: 0,
  /** the stations on screen: x, y in px; shown (in front of the moon, on screen) */
  labels: [] as { x: number; y: number; on: boolean }[],
}

// (for the QA scripts: scripts/qa/orbit.js)
;(globalThis as unknown as { __orbit: typeof orbit }).__orbit = orbit
