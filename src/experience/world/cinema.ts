import * as THREE from 'three'

/**
 * The art direction — "lunar noir" — and the cinematic state the scene shares with the final pass.
 *
 * Colour, by theory, not taste:
 *  - Complementary pair for the world: cold teal-indigo for space, shadow and the unknown; warm amber for
 *    the Sun and everything human (the rover, its lamps, the starship's windows, the UI's accent). The grade
 *    pushes shadows toward the first and highlights toward the second, so every frame carries the contrast.
 *  - One accent outside that axis for what is alien: chartreuse. It sits a third of the wheel from both,
 *    so the eye reads it at once as "not ours": the alien ship's engines and the glow in
 *    their footprints. Nothing else in the game uses it.
 *  - Values low and blacks lifted a touch toward indigo (night, not void), the brightest light kept rare.
 */
export const PALETTE = {
  void: new THREE.Color('#05070d'),
  shadow: new THREE.Color('#0f2a33'),
  nebula: new THREE.Color('#1b2140'),
  amber: new THREE.Color('#ffb35c'),
  alien: new THREE.Color('#b6ff4a'),
}
/** The alien accent as emitted light (HDR, for bloom). */
export const ALIEN_GLOW = new THREE.Color(0.75, 1.6, 0.28)

/** Shared each frame: the letterbox (0…1), the shake, and who asks for what. */
export const cinema = {
  /** The hollow moon (inner/zone.ts): 1 past the research hall's door (the Throat, the Void, the inner world). */
  inner: 0,
  /** 1 under the crust's underside (the Void and the inner world): its own light. */
  innerOpen: 0,
  /** The hollow's light level (inner/Director.tsx): dim while the Power Core is stalled, full once it's
   * restarted, stuttering in a failure. */
  innerLight: 1,
  bars: 0,
  /** A shake of the camera (m), for the ground's tremors (world/MoonEvents.tsx). */
  shake: 0,
  /** A shot that takes the camera whole (inner/hunt.ts): null when it's yours. */
  cut: null as null | { pos: THREE.Vector3; at: THREE.Vector3; up: THREE.Vector3; fov: number; light?: { pos: THREE.Vector3; at: THREE.Vector3; k: number } },
  /** Set when a cut hands the camera back: the chase starts from this yaw (rad, the rover's local frame), behind it. */
  camYaw: null as null | number,
  /** The lamp taken for a moment, to show something (inner/Scares.tsx). */
  spot: null as null | { pos: THREE.Vector3; at: THREE.Vector3; k: number },
  /** The dread (0…1): the picture closes in and drains (app/RenderPipeline.tsx). */
  dread: 0,
  /** Who wants the letterbox this frame: each sets its own wish; the strongest wins. */
  wants: { eyes: 0, landing: 0 } as Record<string, number>,
}
export function updateBars(dt: number) {
  const want = Math.max(...Object.values(cinema.wants))
  cinema.bars += (want - cinema.bars) * (1 - Math.exp(-dt * 1.6))
}
