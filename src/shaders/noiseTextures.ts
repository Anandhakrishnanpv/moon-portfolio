import * as THREE from 'three'

/**
 * Value noise from textures instead of arithmetic: a random lattice in a small tiling texture, read with
 * the hardware's (bi/tri)linear filtering at smoothstep-remapped coordinates — the same smooth value
 * noise as `vnoise2` / `vnoise3` (shaders/common.ts), for one texture read instead of 4 or 8 hashes and
 * their mixing. On integrated graphics the terrain's detail noise alone cost ~7 ms a frame computed
 * (docs/PERFORMANCE.md). The lattice tiles every 64 cells; the octaves' different scales hide it.
 */
const N3 = 64,
  N2 = 256

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function make3D() {
  const r = rand(1234)
  const data = new Uint8Array(N3 * N3 * N3)
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(r() * 256)
  const t = new THREE.Data3DTexture(data, N3, N3, N3)
  t.format = THREE.RedFormat
  t.type = THREE.UnsignedByteType
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

function make2D() {
  const r = rand(5678)
  const data = new Uint8Array(N2 * N2)
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(r() * 256)
  const t = new THREE.DataTexture(data, N2, N2, THREE.RedFormat, THREE.UnsignedByteType)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** Shared by every material that uses the texture noise (add to the shader's uniforms). */
export const noiseUniforms = {
  uNoise3: { value: make3D() },
  uNoise2: { value: make2D() },
}

/** GLSL: tnoise3(x) and tnoise2(x), 0…1, like vnoise3 / vnoise2. */
export const TNOISE_GLSL = /* glsl */ `
uniform highp sampler3D uNoise3;
uniform sampler2D uNoise2;
float tnoise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return texture(uNoise3, (i + f + 0.5) / ${N3.toFixed(1)}).r;
}
float tnoise2(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return texture2D(uNoise2, (i + f + 0.5) / ${N2.toFixed(1)}).r;
}
`
