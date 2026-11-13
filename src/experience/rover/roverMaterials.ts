import * as THREE from 'three'
import { NOISE_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
import { REVEAL_GLSL, revealUniforms } from '../reveal/reveal'
import type { Finish } from './roverParts'

/**
 * Physically based finishes for the rover (the model has no UVs, so every detail is projected in the
 * model's own space — triplanar — instead of from textures):
 *  - base PBR values per finish (painted aluminium, anodised metal, polished steel, gold, steel-mesh
 *    tyres, suit fabric, the gold-coated helmet visor),
 *  - micro-variation of roughness (handling marks, brushing),
 *  - lunar dust: regolith clings to everything; it settles on upward faces and coats the wheels and the
 *    lower chassis most, where the wheels throw it.
 */

interface Spec {
  color: string
  roughness: number
  metalness: number
  dust: number // dust on upward faces
  low: number // dust thrown up on the lower parts
  sheen?: number
  clearcoat?: number
}

const SPECS: Record<Finish, Spec> = {
  paint: { color: '#e7e5df', roughness: 0.42, metalness: 0, dust: 0.45, low: 0.6, clearcoat: 0.25 },
  gunmetal: { color: '#3a3d43', roughness: 0.36, metalness: 0.85, dust: 0.3, low: 0.2 }, // (rims and arms: kept clean too)
  steel: { color: '#c9cdd3', roughness: 0.2, metalness: 1, dust: 0.3, low: 0.5 },
  gold: { color: '#c99a3e', roughness: 0.26, metalness: 1, dust: 0.25, low: 0.5 },
  tyre: { color: '#5c5f65', roughness: 0.58, metalness: 0.75, dust: 0, low: 0 }, // clean steel mesh (no regolith tint)
  dish: { color: '#d6d9de', roughness: 0.3, metalness: 0.7, dust: 0.35, low: 0 },
  suit: { color: '#ecebe5', roughness: 0.84, metalness: 0, dust: 0.25, low: 0.6, sheen: 0.5 },
  helmet: { color: '#f2f2ef', roughness: 0.22, metalness: 0, dust: 0.1, low: 0, clearcoat: 0.8 },
  glove: { color: '#2c2e33', roughness: 0.7, metalness: 0, dust: 0.3, low: 0 },
  seat: { color: '#2a2c30', roughness: 0.62, metalness: 0, dust: 0.3, low: 0 },
  black: { color: '#17181b', roughness: 0.42, metalness: 0.1, dust: 0.2, low: 0 },
}

/**
 * How dusty the rover is overall (shared by every finish): it arrives a little dusty and gathers more as
 * it drives — with no fenders, the wheels throw regolith over it (RoverVehicle.tsx raises this).
 */
export const roverDust = { value: 0.8 }

/** One material per finish (shared by every part with that finish). */
export function createRoverMaterials(groundY: number, scale: number): Record<Finish, THREE.MeshStandardMaterial> {
  const out = {} as Record<Finish, THREE.MeshStandardMaterial>
  for (const [finish, s] of Object.entries(SPECS) as [Finish, Spec][]) {
    // Standard rather than physical: clearcoat and sheen cost a lot per pixel for little at this scale
    // (the rover alone was ~10 ms a frame on the reference GPU; docs/PERFORMANCE.md).
    const m = new THREE.MeshStandardMaterial({
      color: s.color,
      roughness: s.roughness * (s.clearcoat ? 0.85 : 1),
      metalness: s.metalness,
      envMapIntensity: 1,
    })
    const tyre = finish === 'tyre'
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uDust = { value: s.dust }
      shader.uniforms.uDustLevel = roverDust
      Object.assign(shader.uniforms, revealUniforms, noiseUniforms)
      shader.uniforms.uLow = { value: s.low }
      shader.uniforms.uScale = { value: scale }
      shader.uniforms.uGround = { value: groundY }
      shader.uniforms.uTyre = { value: tyre ? 1 : 0 }
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;\nvarying vec3 vObjM;\nattribute float aVisor;\nvarying float vVisor;`,
        )
        // (vObjM: the part's own coordinates in true metres — each part is stored normalised at its own scale)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvObj = position;\nvObjN = normal;\nvObjM = position * length(modelMatrix[0].xyz);\nvVisor = aVisor; // (0 on every part but the helmet: an absent attribute reads 0)`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vObj; varying vec3 vObjN; varying vec3 vObjM;
varying float vVisor;
uniform float uDust, uLow, uScale, uGround, uDustLevel, uTyre;
${NOISE_GLSL}
${TNOISE_GLSL}
${REVEAL_GLSL}
// Triplanar value noise in model space (metres = model units × uScale).
float tri(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);
  return tnoise2(p.yz) * w.x + tnoise2(p.xz) * w.y + tnoise2(p.xy) * w.z;
}`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
vec3 pm = vObj * uScale; vec3 nObj = normalize(vObjN);
float micro = tri(pm * 38.0, nObj) * 0.6 + tri(pm * 140.0, nObj) * 0.4;
roughnessFactor = clamp(roughnessFactor * (0.82 + 0.36 * micro), 0.04, 1.0);
// Lunar dust: on upward faces, and on everything low down near the wheels.
float up = smoothstep(0.35, 0.95, nObj.y);
float lowK = 1.0 - smoothstep(0.0, 0.55, (vObj.y - uGround) * uScale);
float blot = smoothstep(0.35, 0.75, tri(pm * 6.0, nObj) * 0.7 + tri(pm * 25.0, nObj) * 0.3);
float dust = clamp((uDust * up * (0.35 + 0.65 * blot) + uLow * lowK * (0.4 + 0.6 * blot)) * uDustLevel, 0.0, 0.92);
vec3 dustCol = vec3(0.30, 0.295, 0.285);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
// The gold-coated sun visor: a thin gold film, mirror-smooth (vVisor is 0 off the helmet's visor).
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.62, 0.24), vVisor);
metalnessFactor = mix(metalnessFactor, 1.0, vVisor);
roughnessFactor = mix(roughnessFactor, 0.05, vVisor);
// The tyres: woven steel wire, as on the Apollo rover's wheels — two diagonal sets of bright wires over
// dark gaps, in the tyre's own space (so the weave turns with the wheel), ~2.5 cm pitch. It fades to its
// average where the pattern would be finer than the pixels (no shimmer at a distance). Only on the tyre
// finish (uTyre: a per-material uniform, so every finish shares one program).
if (uTyre > 0.5) {
  vec3 wq = vObjM * 40.0;
  vec3 wn = pow(abs(nObj), vec3(4.0)); wn /= (wn.x + wn.y + wn.z);
  vec2 uvs[3]; uvs[0] = wq.yz; uvs[1] = wq.xz; uvs[2] = wq.xy;
  float wire = 0.0;
  for (int k = 0; k < 3; k++) {
    float a = abs(fract(uvs[k].x + uvs[k].y) - 0.5), b = abs(fract(uvs[k].x - uvs[k].y) - 0.5);
    wire += smoothstep(0.3, 0.44, max(a, b)) * (k == 0 ? wn.x : k == 1 ? wn.y : wn.z);
  }
  float far = smoothstep(0.35, 0.8, length(fwidth(wq)));
  wire = mix(wire, 0.5, far);
  diffuseColor.rgb *= mix(0.42, 1.3, wire);
  roughnessFactor = mix(0.78, 0.32, wire);
}
diffuseColor.rgb = mix(diffuseColor.rgb, dustCol, dust);
metalnessFactor = mix(metalnessFactor, 0.0, dust);
roughnessFactor = mix(roughnessFactor, 1.0, dust);`,
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
// The opening: scanned into being from the ground up (reveal/reveal.ts).
if (uRevealOn > 0.5) {
  vec3 pm = vObj * uScale; // metres, model frame
  if (pm.y > uRevealRoverH) discard;
  float edge = uRevealRoverH - pm.y;
  float holo = 1.0 - smoothstep(0.0, 0.4, edge);
  float g = revealGridLocal(pm, 0.12, length(fwidth(pm)));
  // At the scan line: wireframe only, the solid filling in just below it (a soft, dithered edge).
  if (g < 0.4 && revealDither() < smoothstep(0.35, 0.7, holo)) discard;
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - 0.9 * smoothstep(0.2, 0.6, holo)) + REVEAL_HOLO * (g * holo + exp(-edge / 0.03) * 1.2);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.75, 0.95, 1.1) + REVEAL_HOLO * g * 0.15, uRevealTint * 0.6);
}`,
        )
    }
    // One program for every finish (they differ only in uniforms): 11 programs were compiled before, one
    // per finish, a large share of the loading stall on Direct3D.
    m.customProgramCacheKey = () => 'rover-v9'
    out[finish] = m
  }
  return out
}
