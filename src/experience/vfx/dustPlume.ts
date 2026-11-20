import * as THREE from 'three'
import { MOON_GRAVITY, SUN_DIR } from '../world/constants'

const STRIDE = 10 // position 3, velocity 3, birth + landing 2, size + seed 2
const COPIES = 3

/**
 * The rooster tails: the sheets of fine dust a wheel throws on the Moon, as in the Apollo rover films.
 * Each particle is a soft, translucent sprite stretched along its velocity (the streak a grain draws in a
 * frame), so thousands of them read as continuous fans of dust curving up and back down — not dots. In
 * vacuum nothing billows: every particle flies a clean parabola under 1.62 m/s² and vanishes as it lands.
 *
 * Built like the grain system (dust.ts): one particle is fully set by its launch and the GPU computes the
 * flight; the CPU writes new particles into a ring buffer uploaded to three GPU copies in turn. Particles
 * are instanced quads oriented on screen along their projected velocity.
 */
export class DustPlume {
  readonly mesh: THREE.Mesh
  private data: Float32Array
  private buffers: THREE.InstancedInterleavedBuffer[] = []
  private geos: THREE.InstancedBufferGeometry[] = []
  private emitted = 0
  private synced: number[] = []
  private frame = 0
  readonly uniforms = {
    uTime: { value: 0 },
    uGravity: { value: MOON_GRAVITY },
    uSun: { value: SUN_DIR.clone() },
    uUp: { value: new THREE.Vector3(0, 1, 0) }, // the local vertical (gravity pulls the other way)
    uAspect: { value: 1 },
  }

  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * STRIDE)
    for (let i = 0; i < capacity; i++) this.data[i * STRIDE + 6] = -1e6
    const quad = new THREE.PlaneGeometry(1, 1)
    for (let k = 0; k < COPIES; k++) {
      const ib = new THREE.InstancedInterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage)
      const g = new THREE.InstancedBufferGeometry()
      g.index = quad.index
      g.setAttribute('position', quad.getAttribute('position'))
      g.setAttribute('uv', quad.getAttribute('uv'))
      g.setAttribute('aP0', new THREE.InterleavedBufferAttribute(ib, 3, 0))
      g.setAttribute('aV0', new THREE.InterleavedBufferAttribute(ib, 3, 3))
      g.setAttribute('aTime', new THREE.InterleavedBufferAttribute(ib, 2, 6))
      g.setAttribute('aShape', new THREE.InterleavedBufferAttribute(ib, 2, 8))
      g.instanceCount = capacity
      this.buffers.push(ib)
      this.geos.push(g)
      this.synced.push(0)
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
uniform float uTime, uGravity, uAspect;
uniform vec3 uUp;
attribute vec3 aP0, aV0;
attribute vec2 aTime, aShape;
varying vec2 vUv;
varying float vAlpha;
varying vec3 vWorld;
varying float vSeed;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  float age = uTime - aTime.x;
  float land = aTime.y;
  vUv = uv;
  vSeed = aShape.y;
  if (age < 0.0 || age > land + 0.25) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlpha = 0.0; return; }
  float t = min(age, land);
  vec3 p = aP0 + aV0 * t - uUp * (0.5 * uGravity * t * t);
  vec3 vel = aV0 - uUp * (uGravity * t);
  vWorld = p;
  // The streak: the distance flown in ~1/30 s, at least the particle's own size.
  float size = aShape.x * (1.0 + 0.6 * t); // the fan spreads as it flies
  vec4 c0 = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 c1 = projectionMatrix * viewMatrix * vec4(p + vel * 0.033, 1.0);
  vec2 s0 = c0.xy / c0.w, s1 = c1.xy / c1.w;
  vec2 dir = (s1 - s0) * vec2(uAspect, 1.0);
  float dl = length(dir);
  dir = dl > 1e-5 ? dir / dl : vec2(1.0, 0.0);
  vec2 side = vec2(-dir.y, dir.x);
  // Size in clip units at this depth: world size × projection scale / w.
  float px = size * projectionMatrix[1][1] / c0.w;
  float len = max(px, dl * 0.5 + px * 0.5);
  vec2 off = (dir * position.x * len * 2.0 + side * position.y * px) / vec2(uAspect, 1.0);
  gl_Position = vec4(c0.xy + off * c0.w, c0.z, c0.w);
  // Fades in as it leaves the wheel, thins as the sheet spreads, gone as it lands — and fades out close
  // to the lens (as game cameras do with particles): with the camera low behind the rover, the dust it
  // throws back passed right by the lens as big soft smudges across the sky.
  vAlpha = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(land, land + 0.25, age)) / (1.0 + 1.2 * t) * smoothstep(1.5, 4.5, c0.w);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uSun;
varying vec2 vUv;
varying float vAlpha;
varying vec3 vWorld;
varying float vSeed;
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vUv * 2.0 - 1.0;
  // Soft, slightly uneven puff: a gaussian broken up by a little seeded ripple.
  float r2 = dot(q, q);
  float soft = exp(-r2 * 3.2) * (0.8 + 0.2 * sin((q.x * 3.1 + q.y * 2.3) * 3.0 + vSeed * 40.0));
  if (soft < 0.01) discard;
  vec3 toP = normalize(vWorld - cameraPosition);
  // Sunlit fine dust: grey-white, much brighter looking toward the Sun (strong forward scattering).
  float fwd = pow(max(dot(toP, uSun), 0.0), 5.0);
  vec3 col = vec3(1.0, 0.97, 0.93) * (0.26 + 1.1 * fwd);
  gl_FragColor = vec4(col, soft * vAlpha * 0.13);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    })
    this.mesh = new THREE.Mesh(this.geos[0], mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
  }

  /** Launches a particle from `p` with velocity `v`, `above` m over the ground (along the local vertical). */
  emit(time: number, p: THREE.Vector3, v: THREE.Vector3, above: number, size: number) {
    const i = (this.emitted++ % this.capacity) * STRIDE
    const g = MOON_GRAVITY,
      h = Math.max(0, above),
      vu = v.dot(this.uniforms.uUp.value)
    const d = this.data
    d[i] = p.x
    d[i + 1] = p.y
    d[i + 2] = p.z
    d[i + 3] = v.x
    d[i + 4] = v.y
    d[i + 5] = v.z
    d[i + 6] = time
    d[i + 7] = (vu + Math.sqrt(vu * vu + 2 * g * h)) / g
    d[i + 8] = size
    d[i + 9] = Math.random()
  }

  update(time: number, aspect: number) {
    this.uniforms.uTime.value = time
    this.uniforms.uAspect.value = aspect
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
    this.mesh.geometry = this.geos[k]
  }

  dispose() {
    for (const g of this.geos) g.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
