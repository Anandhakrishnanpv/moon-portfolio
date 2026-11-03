import type * as THREE from 'three'

/** The render pipeline's live state (app/RenderPipeline.tsx), shared with whatever needs its buffer. */
export const pipeline = {
  rt: null as THREE.WebGLRenderTarget | null,
  scale: 1, // share of the full resolution being rendered
  msaa: 0, // samples
  tier: 0, // quality fallbacks taken
}
