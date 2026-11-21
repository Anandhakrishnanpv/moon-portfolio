import * as THREE from 'three'
import type { AstroFinish } from './astroModel'

/**
 * The astronaut's finishes, after the EMU spacesuit: the white outer layer (a woven fabric — a fine weave
 * catches the light; lunar dust worked into it from the boots up, heaviest on the shins and boots, by the
 * skin's `aDust`), the glossy white helmet shell and life-support pack, the gold-mirrored sun visor, grey
 * gloves, the boots, the chest's control box and fittings in dark anodizing, blue hoses, a red patch.
 * The weave is in the model's own coordinates, so it rides with the suit as it moves.
 */
export function makeAstroFinishes(): Record<AstroFinish, THREE.Material> {
  const make = (f: AstroFinish, color: string, roughness: number, metalness: number, weave: number, dust: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDust;\nvarying float vDust;\nvarying vec3 vAP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDust = aDust;\nvAP = position;')
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vDust; varying vec3 vAP;
float aHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float aNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(aHash(i), aHash(i + vec3(1,0,0)), f.x), mix(aHash(i + vec3(0,1,0)), aHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(aHash(i + vec3(0,0,1)), aHash(i + vec3(1,0,1)), f.x), mix(aHash(i + vec3(0,1,1)), aHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
{
  // The weave: two fine crossing ribs (~2 mm), and a soft mottle.
  vec3 p = vAP * 180.0;
  float weave = (sin(p.x + p.y * 0.3) * sin(p.z - p.y * 0.3)) * 0.5 + 0.5;
  float mott = aNoise(vAP * 40.0) * 0.6 + aNoise(vAP * 140.0) * 0.4;
  diffuseColor.rgb *= 1.0 - ${weave.toFixed(2)} * (0.06 * weave + 0.05 * (mott - 0.5));
  // Dust: grey-brown regolith, in blotches, where the skin says (the legs, the boots).
  float d = clamp(vDust * (0.55 + 0.6 * aNoise(vAP * 60.0)) * ${dust.toFixed(2)}, 0.0, 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.37), d);
  roughnessFactor = mix(roughnessFactor, 1.0, d);
}`,
        )
    }
    m.customProgramCacheKey = () => `astro-${f}-v1`
    return m
  }
  return {
    fabric: make('fabric', '#ecebe5', 0.88, 0, 1, 1),
    shell: make('shell', '#f1f0eb', 0.32, 0.05, 0, 0.4),
    pack: make('pack', '#e6e5df', 0.5, 0.05, 0.3, 0.5),
    visor: make('visor', '#d6a24a', 0.06, 1, 0, 0, { envMapIntensity: 1.6 }),
    glove: make('glove', '#9da2ab', 0.75, 0.05, 0.6, 0.8),
    boot: make('boot', '#d9d8d2', 0.8, 0, 0.5, 1.3),
    detail: make('detail', '#3c3f45', 0.55, 0.35, 0, 0.3),
    hose: make('hose', '#3d5f9e', 0.5, 0.1, 0, 0.3),
    patch: make('patch', '#b8372e', 0.7, 0, 0.4, 0.3),
  }
}

/**
 * The station guide's finish: the same astronaut drawn in light — glowing at its edges, scan lines running
 * up it, a faint flicker — skinned like the suit (the guide waves, turns, opens its arms). `uOn` builds it
 * from the feet up as it powers on (uBase: its feet, uUp: its up, world).
 */
export function makeHoloFinish(color = new THREE.Color(0.52, 0.72, 1.0)) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uGain: { value: 2.2 }, uColor: { value: color }, uTop: { value: 1.9 }, uBase: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform vec3 uBase, uUp;
varying vec3 vN; varying vec3 vV; varying float vH;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vV = normalize(cameraPosition - w.xyz);
  vH = dot(w.xyz - uBase, uUp); // (metres above the guide's feet, for the build-up)
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
uniform float uTime, uOn, uGain, uTop; uniform vec3 uColor;
varying vec3 vN; varying vec3 vV; varying float vH;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
  float scan = 0.6 + 0.4 * sin(gl_FragCoord.y * 0.9 - uTime * 14.0);
  float band = smoothstep(0.0, 0.08, fract(gl_FragCoord.y * 0.004 - uTime * 0.35)) * 0.35 + 0.65;
  float flicker = 0.9 + 0.1 * sin(uTime * 37.0) * sin(uTime * 23.0);
  // Built from the feet up as it powers on: a bright edge where it's being drawn.
  float front = uOn * uTop * 1.1;
  float built = step(vH, front);
  float edge = (1.0 - smoothstep(0.0, 0.06, abs(vH - front))) * (1.0 - step(1.0, uOn));
  float a = ((0.16 + 0.84 * rim) * scan * band * flicker * built + edge * 2.0) * min(1.0, uOn * 3.0);
  gl_FragColor = vec4(uColor * a * uGain, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}
