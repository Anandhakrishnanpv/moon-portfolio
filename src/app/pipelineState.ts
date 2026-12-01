import type * as THREE from 'three'

/** The render pipeline's live state (app/RenderPipeline.tsx), shared with whatever needs its buffer. */
export const pipeline = {
  rt: null as THREE.WebGLRenderTarget | null,
  scale: 1, // share of the full resolution being rendered
  msaa: 0, // samples
  tier: 0, // quality fallbacks taken
  /** the screen's refresh rate (Hz), measured as the page starts; the frame rate aimed for, up to 144 */
  hz: 60,
  /** seconds left of a capped resolution (`holdScale`): set ahead of a heavy moment the controller can't see coming
   *  (the dive from orbit, where the whole world comes into view at once: camera/CameraShot.tsx) */
  hold: 0,
  holdScale: 0.5,
  /** the player's picture setting (systems/settings/prefs.ts): the most of the full resolution drawn */
  userMax: 1,
}
/** Measures the screen's refresh: the median frame time over a second of idle frames (the start page). */
if (typeof requestAnimationFrame !== 'undefined') {
  const t: number[] = []
  let last = 0
  const tick = (n: number) => {
    if (last) t.push(n - last)
    last = n
    if (t.length < 70) return void requestAnimationFrame(tick)
    t.sort((a, b) => a - b)
    const hz = 1000 / t[t.length >> 1]
    // (rounded to a common rate; never above 144: past that it's heat, not smoothness)
    const forced = Number(new URLSearchParams(location.search).get('hz')) // (testing: ?hz=144)
    if (forced > 0) return void (pipeline.hz = forced)
    pipeline.hz = Math.min(144, [60, 75, 90, 120, 144, 165, 240].reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a)))
  }
  requestAnimationFrame(tick)
}
