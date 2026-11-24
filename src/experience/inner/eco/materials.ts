import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import { CENTRE } from '../../world/planet'
import { R_CEIL } from '../plan'

/**
 * The ecosystem's own materials (lit by the hollow's sun and fill; emissive only for the small lamps of
 * the trees and the faint light far under the Black Lake). World-space noise on merged world geometry.
 */
export type EcoUniforms = { uT: { value: number }; uCentre: { value: THREE.Vector3 } }
export const ecoU: EcoUniforms = { uT: { value: 0 }, uCentre: { value: CENTRE.clone() } }

function worldShaded(m: THREE.MeshStandardMaterial, key: string, color: string, emissive = '', vertex = '') {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ecoU)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEW; varying vec3 vEN; uniform float uT; uniform vec3 uCentre;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${vertex}
#ifdef USE_INSTANCING
vEW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
vEN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
vEW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vEN = normalize(mat3(modelMatrix) * objectNormal);
#endif`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEW; varying vec3 vEN; uniform float uT; uniform vec3 uCentre;\n' + NOISE_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 eUp = normalize(vEW - uCentre);\n' + color)
    if (emissive) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emissive)
  }
  m.customProgramCacheKey = () => key
  return m
}

export function createEcoMats() {
  // Lunar rock: grey, fractured, regolith dust settled on every upward face.
  const rock = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0x8a8782, roughness: 0.95, metalness: 0.02 }),
    'eco-rock-1',
    `float rn = vnoise3(vEW * 0.35) * 0.55 + vnoise3(vEW * 1.9) * 0.3 + vnoise3(vEW * 7.0) * 0.15;
diffuseColor.rgb *= 0.62 + 0.55 * rn;
float strata = 0.5 + 0.5 * sin(dot(vEW, eUp) * 2.2 + vnoise3(vEW * 0.25) * 5.0);
diffuseColor.rgb *= 0.92 + 0.12 * strata;
float dust = smoothstep(0.35, 0.8, dot(normalize(vEN), eUp) + (vnoise3(vEW * 1.3) - 0.5) * 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.585, 0.56) * (0.85 + 0.2 * vnoise3(vEW * 5.0)), dust * 0.85);`,
  )
  // Bark: grey-olive, fibrous, darker in the grooves.
  const bark = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0x5e6056, roughness: 0.85, metalness: 0.0 }),
    'eco-bark-1',
    `float bn = vnoise3(vEW * vec3(3.0, 0.7, 3.0)) * 0.6 + vnoise3(vEW * 9.0) * 0.4;
diffuseColor.rgb *= 0.55 + 0.6 * bn;
float bd = smoothstep(0.55, 0.9, dot(normalize(vEN), eUp));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.49, 0.46), bd * 0.4);`,
  )
  // Membranes: pale, thin; the light comes through a little (a faint self-light), both sides.
  const frond = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0x9aa79a, roughness: 0.6, metalness: 0, side: THREE.DoubleSide }),
    'eco-frond-1',
    `float fv = vnoise3(vEW * 2.5);
diffuseColor.rgb *= 0.7 + 0.45 * fv;`,
    `totalEmissiveRadiance += vec3(0.05, 0.075, 0.07) * (0.6 + 0.4 * fv);`,
  )
  // Fungal flesh: pale grey-violet, soft, wet.
  const flesh = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0xa49ea0, roughness: 0.55, metalness: 0 }),
    'eco-flesh-1',
    `float fn2 = vnoise3(vEW * 1.4) * 0.6 + vnoise3(vEW * 6.0) * 0.4;
diffuseColor.rgb *= 0.65 + 0.5 * fn2;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.36), smoothstep(0.6, 0.9, vnoise3(vEW * 0.8 + 3.0)) * 0.5);`,
  )
  // Gills: dark, faintly lit from inside (bioluminescence, a breath).
  const gill = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0x3a3b40, roughness: 0.7, metalness: 0, side: THREE.DoubleSide }),
    'eco-gill-1',
    ``,
    `float gl = vnoise3(vEW * 5.0);
totalEmissiveRadiance += vec3(0.07, 0.16, 0.17) * (0.5 + 0.5 * gl) * (0.75 + 0.25 * sin(uT * 0.6 + vEW.x * 0.3));`,
  )
  // Underground grass: pale, colourless (it never saw a sun), swaying slightly.
  const grass = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0xa5ab9f, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }),
    'eco-grass-1',
    `diffuseColor.rgb *= 0.75 + 0.35 * vnoise3(vEW * 0.6);`,
    '',
    `float sw = position.y * position.y * 0.35;
vec3 iw = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
transformed.x += sin(uT * 0.9 + iw.x * 0.21 + iw.z * 0.13) * sw * 0.3;
transformed.z += cos(uT * 0.7 + iw.y * 0.17) * sw * 0.2;`,
  )
  // Petals: translucent, pale, faintly lit at the heart.
  const petal = new THREE.MeshStandardMaterial({ color: 0xd8e2e0, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, emissive: new THREE.Color(0.05, 0.08, 0.09) })
  const stem = new THREE.MeshStandardMaterial({ color: 0x6f7568, roughness: 0.8, metalness: 0, side: THREE.DoubleSide })
  // The giant crystals: smoky quartz, glossy; a faint cold light deep in their bases, a slow shimmer.
  const crystal = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0x3e4c52, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.88 }),
    'eco-crystal-1',
    `float cn = vnoise3(vEW * 0.4);
diffuseColor.rgb *= 0.7 + 0.5 * cn;`,
    `float ch = clamp(1.0 - (length(vEW - uCentre) - 110.0) / 9.0, 0.0, 1.0);
float cv = smoothstep(0.62, 0.85, vnoise3(vEW * vec3(0.5, 0.15, 0.5) + vec3(0.0, uT * 0.05, 0.0)));
totalEmissiveRadiance += vec3(0.22, 0.42, 0.5) * (ch * ch * 0.35 + cv * 0.12);`,
  )
  // Hanging roots: dark, dry, swaying very slowly by how far they hang (radius below the ceiling).
  const root = worldShaded(
    new THREE.MeshStandardMaterial({ color: 0x4d4a44, roughness: 0.9, metalness: 0 }),
    'eco-root-1',
    `diffuseColor.rgb *= 0.6 + 0.6 * vnoise3(vEW * vec3(4.0, 1.0, 4.0));`,
    '',
    `vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
float hang = max(0.0, ${R_CEIL.toFixed(1)} - length(wp0 - uCentre));
transformed.x += sin(uT * 0.35 + wp0.y * 0.05 + wp0.x * 0.11) * hang * hang * 0.0016;
transformed.z += cos(uT * 0.29 + wp0.x * 0.07) * hang * hang * 0.0012;`,
  )
  const lamp = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false })
  return {
    rock,
    bark,
    frond,
    flesh,
    gill,
    grass,
    petal,
    stem,
    crystal,
    root,
    /** the trees' crown lamps: a dim green and a pale blue */
    lampG: lamp(0.42, 0.78, 0.5),
    lampB: lamp(0.42, 0.6, 0.78),
    pistil: lamp(0.5, 0.75, 0.7),
  }
}
export type EcoMats = ReturnType<typeof createEcoMats>
