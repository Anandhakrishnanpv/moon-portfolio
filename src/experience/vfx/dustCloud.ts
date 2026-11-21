import * as THREE from 'three'
import { SUN_DIR } from '../world/constants'

const STRIDE = 12 // position 3, velocity 3, birth + life 2, size + seed 2, height above the ground 1, strength 1
const COPIES = 3

/** A tileable cloud-noise texture (fbm of value noise, 4 octaves), made once. */
function cloudNoise(size = 128) {
  const lattice = (n: number, s: number) => {
    const g = new Float32Array(n * n)
    let x = s
    for (let i = 0; i < g.length; i++) {
      x = (x * 16807) % 2147483647
      g[i] = x / 2147483647
    }
    return g
  }
  const data = new Uint8Array(size * size * 4)
  const octaves = [4, 8, 16, 32].map((n, k) => ({ n, g: lattice(n, 1234 + k * 99), w: 0.5 ** k }))
  const smooth = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0,
        wsum = 0
      for (const { n, g, w } of octaves) {
        const fx = (x / size) * n,
          fy = (y / size) * n
        const x0 = Math.floor(fx),
          y0 = Math.floor(fy)
        const tx = smooth(fx - x0),
          ty = smooth(fy - y0)
        const at = (i: number, j: number) => g[((j + n) % n) * n + ((i + n) % n)]
        const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx
        const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx
        v += (a + (b - a) * ty) * w
        wsum += w
      }
      const o = (y * size + x) * 4
      data[o] = data[o + 1] = data[o + 2] = Math.round((v / wsum) * 255)
      data[o + 3] = 255
    }
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

/**
 * The dust clouds the rover kicks up, as in an open-world driving game: soft, billowing, sunlit puffs of
 * regolith that bloom out behind the wheels, drift on with the momentum they were thrown with (slowing
 * as they spread), swell and thin out over two or three seconds. Each puff is a camera-facing quad shaded
 * as a little volume: two scrolling layers of cloud noise give it a broken, billowy edge and inner
 * density, a sphere-like normal lights it from the Sun (wrapped, so the shadow side is still soft),
 * looking toward the Sun it glows (forward scattering), and it fades toward the ground it rose from — no
 * hard line where the flat quad meets the terrain. It fades out close to the lens, too.
 *
 * Built like the other particle systems (dustPlume.ts): a puff is fully set by its launch, the GPU works
 * out its flight; new puffs go into a ring buffer uploaded to three GPU copies in turn.
 */
export class DustCloud {
  readonly mesh: THREE.Mesh
  private data: Float32Array
  private buffers: THREE.InstancedInterleavedBuffer[] = []
  private geos: THREE.InstancedBufferGeometry[] = []
  private emitted = 0
  private synced: number[] = []
  private frame = 0
  readonly uniforms = {
    uTime: { value: 0 },
    uSun: { value: SUN_DIR.clone() },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uNoise: { value: cloudNoise() },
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
      g.setAttribute('aGround', new THREE.InterleavedBufferAttribute(ib, 2, 10))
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
uniform float uTime;
uniform vec3 uUp;
attribute vec3 aP0, aV0;
attribute vec2 aTime, aShape, aGround;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
varying float vAge;
varying float vAbove; // this corner's height over the ground the puff rose from, in puff sizes
varying vec3 vView; // view-space direction to the puff
void main() {
  float age = uTime - aTime.x;
  float life = aTime.y;
  vUv = uv;
  vSeed = aShape.y;
  vAge = age;
  if (age < 0.0 || age > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlpha = 0.0; return; }
  // Thrown, then slowed as it spreads (drag), and a slow lift as it billows.
  float k = 1.7;
  vec3 p = aP0 + aV0 * (1.0 - exp(-k * age)) / k + uUp * (0.12 * age);
  // Swells fast, then slowly.
  float size = aShape.x * (0.55 + 1.9 * (1.0 - exp(-1.3 * age)) + 0.12 * age);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float a = aShape.y * 6.2832 + age * (aShape.y - 0.5) * 0.5; // a slow turn
  vec2 c = vec2(cos(a), sin(a));
  vec2 q = position.xy;
  vec2 r = vec2(q.x * c.x - q.y * c.y, q.x * c.y + q.y * c.x);
  mv.xy += r * size;
  vView = normalize(mv.xyz);
  // Height over the ground of this corner: from the puff's own height, plus how far up the corner sits.
  vec3 upV = normalize((viewMatrix * vec4(uUp, 0.0)).xyz);
  float h = aGround.x + dot(uUp, p - aP0) + dot(vec3(r * size, 0.0), upV);
  vAbove = h / max(size, 0.05);
  // In over 0.12 s, thinning as it swells, gone at the end of its life — and faded close to the lens.
  float u = age / life;
  vAlpha = aGround.y * smoothstep(0.0, 0.12, age) * pow(1.0 - u, 1.6) * smoothstep(1.2, 4.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uSun;
uniform float uTime;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
varying float vAge;
varying float vAbove;
varying vec3 vView;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0 || vAlpha < 0.004) discard;
  // Two layers of cloud noise, drifting apart as the puff billows.
  vec2 o = vec2(vSeed * 7.13, vSeed * 3.71);
  float n1 = texture2D(uNoise, q * 0.42 + o + vec2(0.03, 0.02) * vAge).r;
  float n2 = texture2D(uNoise, q * 0.9 - o * 1.7 - vec2(0.02, 0.05) * vAge).r;
  float n = n1 * 0.65 + n2 * 0.35;
  // Billowy edge: the noise eats into the round falloff.
  float edge = (1.0 - smoothstep(0.25, 1.0, r + (0.5 - n) * 0.75)) * (1.0 - smoothstep(0.7, 1.0, r)); // (and always gone by the quad's rim)
  float density = edge * (0.55 + 0.9 * n);
  if (density < 0.01) discard;
  // A sphere-like normal (view space), bent by the noise: lumps facing the Sun are bright.
  vec3 nrm = normalize(vec3(q * 1.1 + (vec2(n1, n2) - 0.5) * 0.9, sqrt(max(0.0, 1.0 - r * r)) + 0.2));
  vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  float lit = clamp(dot(nrm, sunV) * 0.5 + 0.5, 0.0, 1.0); // wrapped: the shadow side stays soft
  lit = lit * lit;
  float fwd = pow(max(dot(vView, sunV), 0.0), 6.0); // looking toward the Sun: the dust glows
  vec3 regolith = vec3(0.6, 0.57, 0.52);
  vec3 col = regolith * (0.16 + 1.05 * lit) + vec3(1.0, 0.95, 0.85) * fwd * 0.9 * density;
  // Thicker in the middle, broken at the edge, faded to nothing at the ground it rose from.
  float ground = smoothstep(-0.15, 0.45, vAbove);
  gl_FragColor = vec4(col, density * vAlpha * ground * 0.6); // (halved overall with the rates: the owner, 2026-11-21)
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    })
    this.mesh = new THREE.Mesh(this.geos[0], mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
  }

  /**
   * A puff at `p` thrown with velocity `v`, `above` m over the ground (along the local vertical), `size` m
   * across at first, living `life` s; `strength` 0…1 its opacity.
   */
  emit(time: number, p: THREE.Vector3, v: THREE.Vector3, above: number, size: number, life: number, strength: number) {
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
    d[i + 8] = size
    d[i + 9] = Math.random()
    d[i + 10] = above
    d[i + 11] = strength
  }

  update(time: number) {
    this.uniforms.uTime.value = time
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
    this.uniforms.uNoise.value.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
