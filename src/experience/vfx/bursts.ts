import * as THREE from 'three'
import { MOON_GRAVITY } from '../world/constants'

const STRIDE = 12 // position 3, velocity 3, birth 1, life 1, colour 3, size 1
const COPIES = 3

/**
 * Sparks and debris: explosions, bolt impacts, muzzle flashes. In vacuum nothing billows or smokes — a
 * burst is a white-hot flash and fragments flying straight out (bending down under lunar gravity), each
 * glowing and dimming as it cools from white through orange to dark red. Each particle is fully set by
 * its launch, so the GPU computes its flight; the CPU writes only new ones (as dust.ts).
 */
export class BurstSystem {
  readonly points: THREE.Points
  private data: Float32Array
  private buffers: THREE.InterleavedBuffer[] = []
  private geos: THREE.BufferGeometry[] = []
  private emitted = 0
  private synced: number[] = []
  private frame = 0
  readonly uniforms = { uTime: { value: 0 }, uGravity: { value: MOON_GRAVITY }, uPixels: { value: 500 } }

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * STRIDE)
    for (let i = 0; i < capacity; i++) this.data[i * STRIDE + 6] = -1e6
    for (let k = 0; k < COPIES; k++) {
      const ib = new THREE.InterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0))
      g.setAttribute('aVel', new THREE.InterleavedBufferAttribute(ib, 3, 3))
      g.setAttribute('aTime', new THREE.InterleavedBufferAttribute(ib, 2, 6))
      g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(ib, 3, 8))
      g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(ib, 1, 11))
      this.buffers.push(ib)
      this.geos.push(g)
      this.synced.push(0)
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
uniform float uTime, uGravity, uPixels;
attribute vec3 aVel, aCol;
attribute vec2 aTime;
attribute float aSize;
varying vec3 vCol;
void main() {
  float age = uTime - aTime.x;
  if (age < 0.0 || age > aTime.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); return; }
  float k = age / aTime.y;
  vec3 p = position + aVel * age + vec3(0.0, -0.5 * uGravity * age * age, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uPixels / max(-mv.z, 0.1), 1.5, 48.0);
  // Cooling: white-hot → orange → dark red, dimming.
  vec3 heat = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.45, 0.12), smoothstep(0.0, 0.35, k));
  heat = mix(heat, vec3(0.35, 0.05, 0.02), smoothstep(0.35, 1.0, k));
  vCol = aCol * heat * (1.0 - k) * 2.5;
}`,
      fragmentShader: /* glsl */ `
varying vec3 vCol;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vCol * exp(-d * d * 10.0), 1.0);
}`,
    })
    this.points = new THREE.Points(this.geos[0], mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
  }

  /** One particle. `colour`: a tint (1,1,1 for the natural heat colours). */
  emit(time: number, p: THREE.Vector3, v: THREE.Vector3, life: number, size: number, colour: [number, number, number] = [1, 1, 1]) {
    const i = (this.emitted++ % this.capacity) * STRIDE
    const d = this.data
    d[i] = p.x
    d[i + 1] = p.y
    d[i + 2] = p.z
    d[i + 3] = v.x
    d[i + 4] = v.y
    d[i + 5] = v.z
    d[i + 6] = time
    d[i + 7] = life
    d[i + 8] = colour[0]
    d[i + 9] = colour[1]
    d[i + 10] = colour[2]
    d[i + 11] = size
  }

  /** A burst of `n` fragments from `p`, flying out at up to `speed` m/s on top of `inherit`. */
  burst(time: number, p: THREE.Vector3, n: number, speed: number, life: number, size: number, inherit?: THREE.Vector3, colour?: [number, number, number]) {
    const v = new THREE.Vector3()
    for (let k = 0; k < n; k++) {
      v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
      if (v.lengthSq() > 1) {
        k--
        continue
      }
      v.multiplyScalar(speed)
      if (inherit) v.add(inherit)
      this.emit(time, p, v, life * (0.5 + Math.random() * 0.5), size * (0.5 + Math.random()), colour)
    }
  }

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
