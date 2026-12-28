import * as THREE from 'three'
import { BAKE_SCALE } from './consts'
import { asset } from '../../utils/asset'
import { ANISO } from '../../app/gpu'

/**
 * The caves' rock: a standard (PBR) material, so the rover's lamps light it properly, with:
 *  - its albedo and relief from a small tiling noise texture, mapped three ways (triplanar: no stretching on
 *    any wall) at two scales; dark basalt with paler, iron-stained strata, pale dust settled on what faces up;
 *  - a bump from the same noise (the surface's own detail, below the 1 m mesh);
 *  - the light baked into its vertices (the glows: build.ts) added as emission, times its own colour.
 * One texture (256², made here), three fetches per scale: cheap enough for integrated graphics.
 */
/** A real rock face, scanned (Poly Haven rock_face_03, CC0; scripts/surfaces-bake.py): its relief, and its tone in blue. */
let scanTex: THREE.Texture | null = null
function scanTexture() {
  if (scanTex) return scanTex
  scanTex = new THREE.TextureLoader().load(asset('textures/moon/cave-rock.jpg'))
  scanTex.wrapS = scanTex.wrapT = THREE.RepeatWrapping
  scanTex.colorSpace = THREE.NoColorSpace
  scanTex.anisotropy = ANISO
  return scanTex
}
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
  // (fractal, and ridged for the fractures: thin, branching, of every size — no single cell size showing)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N
      const f = (k: number) => o[k](u * [8, 16, 32, 64, 128][k], v * [8, 16, 32, 64, 128][k])
      const f0 = f(0),
        f1 = f(1),
        f2 = f(2),
        f3 = f(3),
        f4 = f(4)
      const low = f0 * 0.5 + f1 * 0.25 + f2 * 0.15 + f3 * 0.1
      const mid = f1 * 0.35 + f2 * 0.35 + f3 * 0.2 + f4 * 0.1
      const grain = f3 * 0.35 + f4 * 0.65
      // fractures: ridges of two octaves, warped by a third, kept thin
      const r = (n: number) => 1 - Math.abs(n * 2 - 1)
      const crack = Math.max(Math.pow(r(o[1](u * 16 + f3 * 0.6, v * 16 + f2 * 0.6)), 14), Math.pow(r(o[2](u * 32 + f4 * 0.5, v * 32 - f3 * 0.5)), 18) * 0.7)
      const i = (y * N + x) * 4
      data[i] = low * 255
      data[i + 1] = mid * 255
      data[i + 2] = grain * 255
      data[i + 3] = crack * 255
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
  const uniforms = { tNoise: { value: tNoise }, tNrm: { value: normalTex }, tScan: { value: scanTexture() }, uBakeK: { value: BAKE_SCALE }, uBump: { value: 0.9 } }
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
uniform sampler2D tScan;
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
// the scanned rock face, three ways: its slopes (into n, the mesh's frame) and its tone
float triScan(vec3 p, vec3 n, vec3 w, float k, float s, out vec3 bent) {
  vec3 x = texture2D(tScan, p.zy * k).xyz, y = texture2D(tScan, p.xz * k + 0.37).xyz, z = texture2D(tScan, p.xy * k + 0.71).xyz;
  vec2 a = (x.xy * 2.0 - 1.0) * s, b = (y.xy * 2.0 - 1.0) * s, c = (z.xy * 2.0 - 1.0) * s;
  bent = normalize(n + vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c, 0.0) * w.z);
  return (x.z * w.x + y.z * w.y + z.z * w.z) * 2.0;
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
vec4 tM = tri(vCavePos, cw, 0.011); // (macro: big patches of tone, so no wall repeats)
vec4 tA = tri(vCavePos, cw, 0.045);
vec4 tB = tri(vCavePos, cw, 0.21);
float hgt = tA.r * 0.55 + tB.g * 0.45;
// basalt and breccia: dark grey-brown, varied in big patches, thin strata a little paler and iron-stained
float band = sin(vCavePos.y * 0.9 + tA.r * 3.0 + tM.g * 4.0) * 0.5 + 0.5;
vec3 dark = mix(vec3(0.07, 0.066, 0.062), vec3(0.085, 0.074, 0.062), tM.r);
vec3 pale = mix(vec3(0.19, 0.18, 0.17), vec3(0.22, 0.19, 0.16), tM.b);
vec3 rockCol = mix(dark, pale, smoothstep(0.3, 0.85, hgt * 0.75 + tM.g * 0.35));
rockCol = mix(rockCol, rockCol * vec3(1.18, 1.0, 0.82), smoothstep(0.7, 1.0, band) * 0.45);
// fractures: thin and dark, at both scales; a fine grain over all
rockCol *= 1.0 - 0.45 * tA.a - 0.3 * tB.a;
rockCol *= 0.82 + 0.36 * tB.b;
vec3 scanN;
float scanT = triScan(vCavePos, normalize(vCaveNrm), cw, 0.3, 1.15, scanN);
rockCol *= mix(1.0, scanT, 0.85);
// fine dust where it faces up (floors, ledges), patchy
float dusty = smoothstep(0.55, 0.92, normalize(vCaveNrm).y) * smoothstep(0.25, 0.6, tM.r * 0.6 + tB.b * 0.4);
rockCol = mix(rockCol, vec3(0.2, 0.195, 0.185) * (0.8 + 0.3 * tB.b), dusty * 0.7);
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
  nb = normalize(nb + (scanN - n0) * (1.0 - 0.5 * dusty));
  normal = normalize(mat3(vNm0, vNm1, vNm2) * nb) * faceDirection;
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vBake * uBakeK * 4.0;`,
      )
  }
  m.customProgramCacheKey = () => 'cave-rock-4'
  return m
}

/** The glowing things (crystals, moss, the marks): unlit, their HDR colour in their vertices (bloom does the rest). */
export function caveGlowMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(BAKE_SCALE, BAKE_SCALE, BAKE_SCALE) })
}
