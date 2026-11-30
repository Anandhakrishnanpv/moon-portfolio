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
  /** back from the game: `dive` falls on its own, the camera climbing back out (scrolling takes over) */
  rise: false,
  /** the camera has come all the way down: the page hands over to the game */
  landed: false,
  /** the moon from orbit is made (OrbitMoon's cube maps) and the camera is holding it: it can be shown */
  ready: false,
  baked: false,
  /** shaders being compiled in the background (reveal/RevealDirector.tsx): the world isn't drawn meanwhile */
  compiling: false,
  culling: false,
  /** before the start: the world below is drawn (the camera low on its dive, or the warm-up frames); else only the
   *  sky, the globe and the rings (camera/OrbitCull.tsx) */
  showWorld: false,
  /** a background compile pass asked for (time), and the start time of the last one finished */
  passWanted: 0,
  passDone: -1,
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
