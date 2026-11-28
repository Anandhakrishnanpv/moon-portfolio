import * as THREE from 'three'

let rt: THREE.WebGLRenderTarget | null = null
/**
 * Hands `root`'s shaders to the driver now (it compiles them in the background), as they'll be drawn — into
 * the pipeline's half-float target (app/RenderPipeline.tsx), lit by the scene's lights — so the first time
 * they're seen they're ready. Works on hidden objects.
 */
export function precompile(gl: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
  rt ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  const prev = gl.getRenderTarget()
  gl.setRenderTarget(rt)
  gl.compile(root, camera, scene)
  gl.setRenderTarget(prev)
}
