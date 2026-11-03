import * as THREE from 'three'
import { MOON_GRAVITY, SUN_DIR } from '../world/constants'

/**
 * Lunar dust thrown by the wheels. There is no air on the Moon, so a grain kicked up by a wheel doesn't
 * drift or billow: it flies a clean parabola under 1.62 m/s² and drops back onto the ground (the "rooster
 * tails" filmed behind the Apollo rovers), then lies there. So each grain is fully described by its
 * launch — position, velocity, time — and the GPU computes its whole flight; the CPU only writes newly
 * launched grains into a ring buffer.
 *
 * Grains are lit by the Sun, a little brighter than the ground they came from, and much brighter seen
 * against the Sun (dust scatters light strongly forward).
 */
const STRIDE = 10 // floats per grain: position 3, velocity 3, birth + landing time 2, size + seed 2
const COPIES = 3 // GPU copies of the buffer, used in turn (see update())

export class DustSystem {
  readonly points: THREE.Points
  private data: Float32Array
  private geos: THREE.BufferGeometry[] = []
  private buffers: THREE.InterleavedBuffer[] = []
  private emitted = 0 // grains launched so far
  private synced: number[] = [] // `emitted` when each copy was last uploaded
  private frame = 0
  readonly uniforms = {
    uTime: { value: 0 },
    uGravity: { value: MOON_GRAVITY },
    uSun: { value: SUN_DIR.clone() },
    uUp: { value: new THREE.Vector3(0, 1, 0) }, // the local vertical (gravity pulls the other way)
    uPixels: { value: 500 }, // pixels per unit of size/distance (viewport height / 2·tan(fov/2))
  }

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * STRIDE)
    for (let i = 0; i < capacity; i++) this.data[i * STRIDE + 6] = -1e6 // all dead
    // All grain data in one interleaved buffer, in three GPU copies used in turn: updating a buffer the
    // GPU may still be drawing from stalls the pipeline (it cost ~4 ms a frame on the reference GPU).
    for (let k = 0; k < COPIES; k++) {
      const ib = new THREE.InterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0))
      g.setAttribute('aVel', new THREE.InterleavedBufferAttribute(ib, 3, 3))
      g.setAttribute('aTime', new THREE.InterleavedBufferAttribute(ib, 2, 6))
      g.setAttribute('aShape', new THREE.InterleavedBufferAttribute(ib, 2, 8))
      this.buffers.push(ib)
      this.geos.push(g)
      this.synced.push(0)
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
uniform float uTime, uGravity, uPixels;
uniform vec3 uUp;
attribute vec3 aVel;
attribute vec2 aTime, aShape;
varying float vAlpha;
varying vec3 vWorld;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  float age = uTime - aTime.x;
  float land = aTime.y;
  float settle = 1.6; // s: a landed grain fades into the ground it fell on
  if (age < 0.0 || age > land + settle) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
  float t = min(age, land);
  vec3 p = position + aVel * t - uUp * (0.5 * uGravity * t * t);
  vWorld = p;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = aShape.x * uPixels / max(-mv.z, 0.05);
  // Grains smaller than a pixel still dim the view a little: keep 1.4 px and fade by area instead.
  float cover = clamp(px * px / (1.4 * 1.4), 0.0, 1.0);
  gl_PointSize = clamp(px, 1.4, 3.5); // up close a clump is still a speck, not a disc
  vAlpha = cover * (1.0 - smoothstep(land, land + settle, age)) * smoothstep(0.0, 0.05, age);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uSun;
varying float vAlpha;
varying vec3 vWorld;
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float r = dot(c, c);
  if (r > 0.25) discard;
  vec3 toGrain = normalize(vWorld - cameraPosition);
  // A grain in the air faces the Sun square on, while the ground takes it at 13°: lit grains are
  // brighter than the surface they came from. Looking toward the Sun through the spray, it glows
  // (forward scattering).
  float fwd = pow(max(dot(toGrain, uSun), 0.0), 6.0);
  vec3 col = vec3(1.0, 0.975, 0.94) * (0.24 + 0.6 * fwd);
  gl_FragColor = vec4(col, vAlpha * 0.5 * (1.0 - smoothstep(0.05, 0.25, r)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    })
    this.points = new THREE.Points(this.geos[0], mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 2
  }

  /** Launches one grain from `p` with velocity `v`, `above` m over the ground (along the local vertical). */
  emit(time: number, p: THREE.Vector3, v: THREE.Vector3, above: number, size: number) {
    const i = (this.emitted++ % this.capacity) * STRIDE
    // Flight time to come back down to the ground: h + vu·t − g·t²/2 = 0 (vu: up the local vertical).
    const g = MOON_GRAVITY,
      h = Math.max(0, above),
      vu = v.dot(this.uniforms.uUp.value)
    const land = (vu + Math.sqrt(vu * vu + 2 * g * h)) / g
    const d = this.data
    d[i] = p.x
    d[i + 1] = p.y
    d[i + 2] = p.z
    d[i + 3] = v.x
    d[i + 4] = v.y
    d[i + 5] = v.z
    d[i + 6] = time
    d[i + 7] = land
    d[i + 8] = size
    d[i + 9] = Math.random()
  }

  /** Advances the clock and draws from the next copy, uploading only the grains it hasn't got yet. */
  update(time: number, camera: THREE.PerspectiveCamera, viewportHeight: number) {
    this.uniforms.uTime.value = time
    this.uniforms.uPixels.value = viewportHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    const k = this.frame++ % COPIES
    const ib = this.buffers[k]
    const pending = this.emitted - this.synced[k]
    if (pending > 0) {
      ib.clearUpdateRanges()
      if (pending < this.capacity) {
        const start = this.synced[k] % this.capacity
        const first = Math.min(pending, this.capacity - start)
        ib.addUpdateRange(start * STRIDE, first * STRIDE)
        if (pending > first) ib.addUpdateRange(0, (pending - first) * STRIDE)
      }
      ib.needsUpdate = true
      this.synced[k] = this.emitted
    }
    this.points.geometry = this.geos[k]
  }

  dispose() {
    for (const g of this.geos) g.dispose()
    ;(this.points.material as THREE.Material).dispose()
  }
}
