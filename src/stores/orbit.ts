/**
 * The opening from orbit, shared between the launch page (components/StartScreen.tsx: no three.js there) and the
 * camera (experience/camera/CameraShot.tsx): how far the visitor has scrolled down toward the surface (`dive`, 0…1),
 * whether the moon is there to be seen yet (`ready`), and where each station sits on screen (for its label).
 * Plain numbers, written each frame by the scene, read on the page's own animation frame.
 */
export const orbit = {
  dive: 0,
  ready: false,
  /** the stations on screen: x, y in px; shown (in front of the moon, on screen) */
  labels: [] as { x: number; y: number; on: boolean }[],
}
