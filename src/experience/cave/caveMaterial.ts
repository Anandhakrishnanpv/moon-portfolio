import * as THREE from 'three'
import { BAKE_SCALE } from './consts'

/**
 * The caves' rock: a standard (PBR) material, so the rover's lamps light it properly, with:
 *  - its albedo and relief from a small tiling noise texture, mapped three ways (triplanar: no stretching on
 *    any wall) at two scales; dark basalt with paler, iron-stained strata, pale dust settled on what faces up;
 *  - a bump from the same noise (the surface's own detail, below the 1 m mesh);
 *  - the light baked into its vertices (the glows: build.ts) added as emission, times its own colour.
 * One texture (256², made here), three fetches per scale: cheap enough for integrated graphics.
 */
let noiseTex: THREE.DataTexture | null = null
let normalTex: THREE.DataTexture | null = null
function noiseTexture() {
  if (noiseTex) return noiseTex
  const N = 256
  const data = new Uint8Array(N * N * 4)
  // tiling value noise: lattice of period P (wraps), several octaves per channel
  const lattice = (P: number, seed: number) => {
    const a = new Float32Array(P * P)
    let s = seed
    for (let i = 0; i < a.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0
      a[i] = s / 4294967296
    }
    return (x: number, y: number) => {
      const ix = Math.floor(x),
        iy = Math.floor(y)
      const fx = x - ix,
        fy = y - iy
      const u = fx * fx * (3 - 2 * fx),
        v = fy * fy * (3 - 2 * fy)
      const g = (i: number, j: number) => a[(((j % P) + P) % P) * P + (((i % P) + P) % P)]
      return (g(ix, iy) * (1 - u) + g(ix + 1, iy) * u) * (1 - v) + (g(ix, iy + 1) * (1 - u) + g(ix + 1, iy + 1) * u) * v
    }
  }
  const o = [lattice(8, 11), lattice(16, 23), lattice(32, 37), lattice(64, 53), lattice(128, 71)]
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N
      const f = (k: number) => o[k](u * [8, 16, 32, 64, 128][k], v * [8, 16, 32, 64, 128][k])
      const low = f(0) * 0.55 + f(1) * 0.3 + f(2) * 0.15
      const mid = f(1) * 0.4 + f(2) * 0.35 + f(3) * 0.25
      const grain = f(3) * 0.4 + f(4) * 0.6
      const crack = 1 - Math.abs(f(2) * 2 - 1) // (ridges: thin dark seams where it's near 1)
      const i = (y * N + x) * 4
      data[i] = low * 255
      data[i + 1] = mid * 255
      data[i + 2] = grain * 255
      data[i + 3] = Math.pow(crack, 6) * 255
    }
  // a normal map from the relief (low + mid), wrapping, for the bump (no screen-space derivatives: they
  // shimmered in 2×2 blocks)
  const nd = new Uint8Array(N * N * 4)
  const hgt = (x: number, y: number) => {
    const i = ((((y % N) + N) % N) * N + (((x % N) + N) % N)) * 4
    return (data[i] * 0.55 + data[i + 1] * 0.45 - data[i + 3] * 0.25) / 255
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (hgt(x + 1, y) - hgt(x - 1, y)) * 6,
        dy = (hgt(x, y + 1) - hgt(x, y - 1)) * 6
      const l = Math.hypot(dx, dy, 1)
      const i = (y * N + x) * 4
      nd[i] = (-dx / l) * 127.5 + 127.5
      nd[i + 1] = (-dy / l) * 127.5 + 127.5
      nd[i + 2] = (1 / l) * 127.5 + 127.5
      nd[i + 3] = 255
    }
  normalTex = new THREE.DataTexture(nd, N, N, THREE.RGBAFormat)
  normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping
  normalTex.magFilter = THREE.LinearFilter
  normalTex.minFilter = THREE.LinearMipmapLinearFilter
  normalTex.generateMipmaps = true
  normalTex.needsUpdate = true
  noiseTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping
  noiseTex.magFilter = THREE.LinearFilter
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter
  noiseTex.generateMipmaps = true
  noiseTex.needsUpdate = true
  return noiseTex
}

export function caveRockMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 })
  const tNoise = noiseTexture()
  const uniforms = { tNoise: { value: tNoise }, tNrm: { value: normalTex }, uBakeK: { value: BAKE_SCALE }, uBump: { value: 0.9 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 bake;
varying vec3 vBake;
varying vec3 vCavePos;
varying vec3 vCaveNrm;
varying vec3 vNm0;
varying vec3 vNm1;
varying vec3 vNm2;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vBake = bake;
vCavePos = position; // (the mesh's own frame: the textures stay put on the rock)
vCaveNrm = normal;
vNm0 = normalMatrix[0]; vNm1 = normalMatrix[1]; vNm2 = normalMatrix[2];`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D tNoise;
uniform sampler2D tNrm;
uniform float uBakeK;
varying vec3 vNm0;
varying vec3 vNm1;
varying vec3 vNm2;
uniform float uBump;
varying vec3 vBake;
varying vec3 vCavePos;
varying vec3 vCaveNrm;
vec4 tri(vec3 p, vec3 w, float k) {
  return texture2D(tNoise, p.zy * k) * w.x + texture2D(tNoise, p.xz * k) * w.y + texture2D(tNoise, p.xy * k) * w.z;
}
// triplanar normal mapping (whiteout blend), in the mesh's frame
vec3 triNormal(vec3 p, vec3 n, vec3 w, float k, float s) {
  vec3 tx = texture2D(tNrm, p.zy * k).xyz * 2.0 - 1.0;
  vec3 ty = texture2D(tNrm, p.xz * k).xyz * 2.0 - 1.0;
  vec3 tz = texture2D(tNrm, p.xy * k).xyz * 2.0 - 1.0;
  tx.xy *= s; ty.xy *= s; tz.xy *= s;
  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
  ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
  tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 cw = pow(abs(normalize(vCaveNrm)), vec3(4.0));
cw /= dot(cw, vec3(1.0));
vec4 tA = tri(vCavePos, cw, 0.045);
vec4 tB = tri(vCavePos, cw, 0.21);
float hgt = tA.r * 0.55 + tB.g * 0.45;
// basalt, with paler iron-stained strata and darker seams
float band = sin(vCavePos.y * 1.25 + tA.r * 5.0) * 0.5 + 0.5;
vec3 rockCol = mix(vec3(0.085, 0.082, 0.08), vec3(0.2, 0.19, 0.18), smoothstep(0.25, 0.8, hgt));
rockCol = mix(rockCol, rockCol * vec3(1.25, 1.0, 0.78), smoothstep(0.55, 1.0, band) * 0.6);
rockCol *= 1.0 - 0.55 * tB.a;
rockCol *= 0.85 + 0.3 * tB.b;
// pale dust where it faces up (floors, ledges)
float dusty = smoothstep(0.55, 0.9, normalize(vCaveNrm).y);
rockCol = mix(rockCol, vec3(0.24, 0.235, 0.225) * (0.8 + 0.35 * tB.b), dusty * 0.75);
diffuseColor.rgb *= rockCol;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(0.97, 0.62, smoothstep(0.62, 0.85, tA.g) * (1.0 - dusty)); // (a damp sheen here and there)`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 n0 = normalize(vCaveNrm);
  vec3 nb = triNormal(vCavePos, n0, cw, 0.045, uBump);
  nb = normalize(nb + (triNormal(vCavePos, n0, cw, 0.21, uBump * 0.7) - n0));
  normal = normalize(mat3(vNm0, vNm1, vNm2) * nb) * faceDirection;
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vBake * uBakeK * 4.0;`,
      )
  }
  m.customProgramCacheKey = () => 'cave-rock-2'
  return m
}

/** The glowing things (crystals, moss, the marks): unlit, their HDR colour in their vertices (bloom does the rest). */
export function caveGlowMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(BAKE_SCALE, BAKE_SCALE, BAKE_SCALE) })
}
