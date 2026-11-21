import * as THREE from 'three'

/**
 * The NPC rover's model (public/models/npc/perseverance.glb, built by scripts/npc-rover-build.mjs from the
 * Perseverance-style "robotic rover" model): what each part is, by its number (tripo_part_N), found from
 * labelled renders (dev/model-parts.html). Model axes: +z forward (the arm), +y up, +x the rover's right;
 * 0.98 units long, scaled ×3 (Perseverance: 3 m long, 2.7 m wide, 2.2 m to the mast top).
 *
 * The finishes follow the real rover: a white-painted body and mast head, the remote sensing mast's dark
 * camera eyes; bare titanium rocker-bogie suspension; machined aluminium wheels; the charcoal-grey,
 * finned MMRTG (the power source) angled at the back; a steel-and-black instrument turret on the arm.
 */
export const NPC_SCALE = 3

/** The model's own six wheels (left front, middle, rear; right front, middle, rear). The generated model's
 * wheels and suspension are lopsided (the middle pair 0.1 units apart along the rover, the rear 0.055) and
 * rigid, so they are not drawn: the cleanest wheel (WHEEL_PART) is drawn six times on a rocker-bogie built
 * in code (NpcRover.tsx), symmetric and articulated. */
export const WHEELS = [3, 8, 2, 1, 4, 0]
export const WHEEL_PART = 1
/** Also not drawn: the model's suspension — every part low (centre under 0.2) and outboard (|x| over 0.12). */
export const isSuspension = (c: THREE.Vector3) => c.y < 0.2 && Math.abs(c.x) > 0.12
/** The rig, model units: wheel radius and track, the wheels along the rover, the pivots. */
export const RIG = {
  r: 0.061,
  x: 0.19, // wheel centres either side
  zF: 0.194,
  zM: -0.128,
  zR: -0.355,
  rocker: { x: 0.152, y: 0.178, z: -0.035 }, // the rocker's pivot on the body's side (the differential)
  bogie: { y: 0.148, z: -0.242 }, // the bogie's pivot on the rocker
}
/** The remote sensing mast's head: it pans about the mast's axis and tilts about its own. */
export const MAST_HEAD = [16, 92, 103, 105, 31]
export const MAST_PIVOT: [number, number] = [-0.1, 0.085] // (x, z, model units)
export const MAST_TILT_Y = 0.395 // the head's tilt axis
/** The robotic arm and its turret: it unstows about the shoulder to place the turret on a rock. */
export const ARM = [13, 10, 39, 38, 48, 58, 66, 69, 77, 80, 83, 85, 79, 45, 46, 49, 24, 27]
export const SHOULDER = { y: 0.255, z: 0.14 }

export type Finish = 'paint' | 'titanium' | 'wheel' | 'charcoal' | 'dark' | 'steel' | 'lens' | 'bronze'

const SETS: [Finish, number[]][] = [
  ['wheel', WHEELS],
  // Hubs, bogie pivots and the lower suspension.
  ['titanium', [41, 62, 36, 33, 53, 32, 26, 35, 42, 98, 60, 21, 106, 82, 6, 14, 17, 25, 18, 93, 90, 97, 94, 102, 64, 47, 65, 61, 89]],
  // The MMRTG's fins and housing at the back.
  ['charcoal', [7, 5, 11, 54, 74, 56]],
  // The arm's turret: drill, cameras, spectrometers.
  ['steel', [38, 48, 58, 66, 69, 77, 80, 83, 85, 79, 45, 46, 49, 24, 27, 39]],
  // Camera eyes on the mast head and the hazard cameras.
  ['lens', [103, 105, 72]],
  // Electronics boxes and sensors in black anodizing.
  ['dark', [68, 78, 75, 87, 63, 99, 34, 73, 43, 52, 88, 86, 57, 81, 67]],
  // A few warm metal details (calibration targets, sample caches).
  ['bronze', [70, 59, 104, 84, 20]],
]
const BY_PART = new Map<number, Finish>()
for (const [f, list] of SETS) for (const n of list) BY_PART.set(n, f)
/** A part's finish; everything not listed is the white-painted body, mast and arm. */
export const finishOf = (n: number): Finish => BY_PART.get(n) ?? 'paint'
export const partNumber = (name: string) => Number(name.replace(/\D+/g, ''))

/**
 * The finishes, weathered: lunar dust settles on upward faces and gathers low on the body, grime runs
 * down the sides, panel seams every ~25 cm on the painted parts (object space, so they ride with the
 * rover). One shader per finish (customProgramCacheKey).
 */
export function makeFinishes(paint = '#e9e6df'): Record<Finish, THREE.MeshStandardMaterial> {
  const make = (f: Finish, color: string, roughness: number, metalness: number, seams: number, dust: number) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNpcP;\nvarying vec3 vNpcN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNpcP = position;\nvNpcN = normal;')
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vNpcP; varying vec3 vNpcN;
float nHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float nNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(nHash(i), nHash(i + vec3(1,0,0)), f.x), mix(nHash(i + vec3(0,1,0)), nHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(nHash(i + vec3(0,0,1)), nHash(i + vec3(1,0,1)), f.x), mix(nHash(i + vec3(0,1,1)), nHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
{
  vec3 n = normalize(vNpcN);
  vec3 p = vNpcP * 3.0; // (metres on the rover)
  float blot = nNoise(p * 4.0) * 0.6 + nNoise(p * 13.0) * 0.4;
  // Seams: a grid every 25 cm on the face's own plane.
  vec3 sp = abs(fract(p * 4.0 + 0.5) - 0.5);
  vec3 an = abs(n);
  float su = an.x > 0.7 ? min(sp.y, sp.z) : an.z > 0.7 ? min(sp.x, sp.y) : an.y > 0.7 ? min(sp.x, sp.z) : 1.0;
  float seam = (1.0 - smoothstep(0.008, 0.02, su)) * ${seams.toFixed(2)};
  // Dust on top faces and low down; grime streaks on the sides.
  float dust = (smoothstep(0.55, 0.95, n.y) * (0.35 + 0.5 * blot) + (1.0 - smoothstep(0.0, 0.6, vNpcP.y * 3.0)) * 0.35 * blot) * ${dust.toFixed(2)};
  float streak = smoothstep(0.6, 0.9, nNoise(vec3(p.x * 9.0 + p.z * 9.0, p.y * 1.2, 0.0))) * (1.0 - an.y) * ${(dust * 0.6).toFixed(2)};
  diffuseColor.rgb *= (1.0 - 0.35 * seam) * (1.0 - 0.22 * streak) * (0.94 + 0.12 * blot);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.32, 0.3), clamp(dust, 0.0, 0.7));
  roughnessFactor = mix(roughnessFactor, 1.0, clamp(dust, 0.0, 1.0));
}`,
        )
    }
    m.customProgramCacheKey = () => `npc-${f}-v1`
    return m
  }
  return {
    paint: make('paint', paint, 0.62, 0.0, 1, 1),
    titanium: make('titanium', '#a9adb2', 0.38, 0.85, 0, 0.8),
    wheel: make('wheel', '#8c9096', 0.42, 0.9, 0, 1.4),
    charcoal: make('charcoal', '#26272a', 0.55, 0.45, 0, 0.6),
    dark: make('dark', '#1a1b1e', 0.5, 0.3, 0, 0.5),
    steel: make('steel', '#b9bcc0', 0.3, 0.9, 0, 0.6),
    lens: make('lens', '#07080a', 0.12, 0.6, 0, 0),
    bronze: make('bronze', '#a8743c', 0.35, 0.95, 0, 0.5),
  }
}
