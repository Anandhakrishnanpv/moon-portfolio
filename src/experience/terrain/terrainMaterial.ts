import * as THREE from 'three'
import { NOISE_GLSL, PERTURB_GLSL } from '../../shaders/common'
import { trackUniforms } from '../vfx/tracks'
import { REVEAL_GLSL, revealUniforms } from '../reveal/reveal'
import { LOD_K, ROOT_SIZE } from './quadtree'
import { stationUniforms } from '../stations/stationGlow'
import { GPU } from '../../app/gpu'

/** The camera the chunks were last picked for: x, height above the ground, z (TerrainSystem sets it). */
export const lodUniforms = { uLodCam: { value: new THREE.Vector3() } }

/**
 * Lunar regolith. three's physically based material, with:
 *  - The Moon's own light scattering instead of Lambert: Lommel–Seeliger, I ∝ 2μ₀ / (μ₀ + μ), so the
 *    ground doesn't darken toward grazing views (the reason the full Moon looks like a flat disc), plus
 *    the opposition surge (it brightens sharply with the Sun right behind you).
 *  - Baked sun visibility per vertex (crater rims and the massifs casting shadows; chunk.ts).
 *  - Albedo of real regolith: mature mare soil ~0.07–0.11, fresh ejecta up to ~0.2, faint warm grey.
 *  - Procedural detail at decimetre to centimetre scales — albedo mottling and bump relief — faded out by
 *    the pixel's footprint so nothing shimmers in the distance.
 */
export function createTerrainMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
  // Integrated graphics: skip the finest relief (pebbles, the last noise octave) — centimetre detail the
  // game camera hardly resolves, and a large share of the terrain's cost there.
  if (!GPU.dedicated) mat.defines = { LITE: '' }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, trackUniforms, revealUniforms, lodUniforms, stationUniforms) // shared objects
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aShade;
attribute vec4 aMorph; // (dy, parent normal) to the parent chunk's surface
attribute float aChunkSize;
uniform vec3 uLodCam;
varying vec2 vShade;
varying vec3 vWorld;
float lodMorph;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
// CDLOD morph: blend toward the parent chunk's surface over the last quarter of this chunk's distance
// range (the parent takes over at 2·size·K), measured exactly as the quadtree picks chunks.
{
#ifdef USE_BATCHING
  vec3 wp0 = (modelMatrix * batchingMatrix * vec4(position, 1.0)).xyz;
#else
  vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
#endif
  float dist = length(vec3(wp0.x - uLodCam.x, uLodCam.y, wp0.z - uLodCam.z));
  float S = aChunkSize * ${LOD_K.toFixed(4)};
  lodMorph = aChunkSize >= ${ROOT_SIZE.toFixed(1)} ? 0.0 : clamp((dist - 1.5 * S) / (0.5 * S), 0.0, 1.0);
  objectNormal = normalize(mix(objectNormal, aMorph.yzw, lodMorph));
}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.y += aMorph.x * lodMorph;
vShade = aShade;
#ifdef USE_BATCHING
vWorld = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;
#else
vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`,
      )
    // The Moon's reflectance in place of Lambert (sun only: the one direct light), shadowed by the baked
    // horizon; specular (tiny on regolith) shadowed too.
    const lunar = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      `float muV = saturate( dot( geometryNormal, geometryViewDir ) );
	float ls = 2.0 * dotNL / ( dotNL + muV + 1e-3 );
	float phase = acos( clamp( dot( directLight.direction, geometryViewDir ), -1.0, 1.0 ) );
	float surge = 1.0 + 0.55 * exp( -phase / 0.07 );
	reflectedLight.directDiffuse += directLight.color * vShade.x * ls * surge * BRDF_Lambert( material.diffuseColor );
	// Ground in a baked shadow (a crater floor, under a rim) still sees sunlit regolith around it: one
	// bounce off ~0.1-albedo ground, ~10% of the direct light, so shadows are near-black but not holes.
	// (Lifted for the game's look: 22%, cool-tinted, so crater floors read instead of going black.)
	reflectedLight.indirectDiffuse += directLight.color * vec3( 0.8, 0.9, 1.15 ) * ( 1.0 - vShade.x ) * 0.22 * material.diffuseColor;`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vShade;
varying vec3 vWorld;
${NOISE_GLSL}
${PERTURB_GLSL}
${REVEAL_GLSL}
uniform vec4 uStations[8]; // x, z, radius, glow
// Detail height (m) of the regolith surface, octaves faded by the pixel footprint fw (m per pixel).
float regolithBump(vec2 p, float fw) {
  float h = 0.0;
  h += (vnoise2(p * 0.35) - 0.5) * 0.12 * (1.0 - smoothstep(0.6, 2.4, fw));
  h += (vnoise2(p * 1.7) - 0.5) * 0.05 * (1.0 - smoothstep(0.12, 0.5, fw));
#ifndef LITE
  h += (vnoise2(p * 7.0) - 0.5) * 0.014 * (1.0 - smoothstep(0.03, 0.12, fw));
  // Pebbles (gravel too small for the rock instances): sparse, fully jittered bumps on a grid turned
  // off the world axes, so no lattice shows. Only near the camera, where they're more than a pixel.
  float pf = 1.0 - smoothstep(0.02, 0.06, fw);
  if (pf > 0.0) {
    vec2 q = mat2(0.891, -0.454, 0.454, 0.891) * p * 2.8;
    vec2 c = floor(q);
    vec2 o = vec2(hash12(c + 1.7), hash12(c + 9.1)) * 0.7 + 0.15;
    float rad = 0.08 + 0.14 * hash12(c + 5.3);
    float peb = step(0.72, hash12(c + 3.1)) * smoothstep(rad, 0.0, length(fract(q) - o));
    h += peb * rad * 0.12 * pf;
  }
#endif
  return h;
}
// Wheel tracks (vfx/tracks.ts): r = how deep the wheel pressed, g/b = rolling direction, a = how far in
// from the track's edge (1 in the middle, 0 at the edges and off the track).
uniform sampler2D uTrack;
uniform vec2 uTrackOrigin;
uniform float uTrackSize;
vec4 trackAt(vec2 p) {
  vec2 uv = (p - uTrackOrigin) / uTrackSize;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(uTrack, uv);
}
// The rut (the wheel sinks ~2 cm into loose regolith, with sloping sides) and the tyre's chevron tread
// plates pressed into its floor every ~9 cm.
float trackBump(vec4 tr, vec2 p, float fw) {
  float k = tr.r * smoothstep(0.0, 0.45, tr.a);
  if (k < 0.01) return 0.0;
  float across = 1.0 - tr.a;
  vec2 dir = normalize(tr.gb * 2.0 - 1.0 + 1e-4);
  float h = -0.02 * k;
  float chev = fract((dot(p, dir) + across * 0.05) / 0.09);
  float plate = smoothstep(0.0, 0.12, chev) * (1.0 - smoothstep(0.42, 0.55, chev));
  h -= 0.006 * k * smoothstep(0.15, 0.4, tr.a) * plate * (1.0 - smoothstep(0.012, 0.035, fw));
  return h;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float fw = length(fwidth(vWorld.xz));
vec4 trk = trackAt(vWorld.xz);
{
  vec2 p = vWorld.xz;
  float m = vnoise2(p * 0.012) * 0.55 + vnoise2(p * 0.06) * 0.3 + vnoise2(p * 0.4) * 0.15;
  float speck = (vnoise2(p * 9.0) - 0.5) * (1.0 - smoothstep(0.02, 0.1, fw));
  float a = 0.085 * (0.78 + 0.45 * m) + speck * 0.012;
  a = mix(a, 0.2, vShade.y * 0.85); // immature, bright ejecta around young craters
  a *= 1.0 - 0.1 * clamp(trk.r, 0.0, 1.0) * smoothstep(0.0, 0.3, trk.a); // compacted regolith: a little darker
  diffuseColor.rgb = vec3(1.0, 0.985, 0.955) * a;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float hb = regolithBump(vWorld.xz, fw) + trackBump(trk, vWorld.xz, fw);
  normal = perturbNormalH(-vViewPosition, normal, vec2(dFdx(hb), dFdy(hb)), faceDirection);
}`,
      )
      .replace('#include <lights_physical_pars_fragment>', lunar)
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
// Stations' interaction rings (stations/stationGlow.ts), drawn on the ground itself: they follow every bump.
for (int i = 0; i < 8; i++) {
  vec4 st = uStations[i];
  if (st.w < 0.002) continue;
  float d = distance(vWorld.xz, st.xy);
  float ring = 1.0 - smoothstep(0.0, max(fw * 1.5, 0.05), abs(d - st.z));
  float inside = (1.0 - smoothstep(st.z - 0.6, st.z, d)) * 0.05;
  gl_FragColor.rgb += vec3(0.32, 0.82, 1.0) * (ring * 0.85 + inside) * st.w;
}
gl_FragColor = revealGround(gl_FragColor, vWorld, fw);`,
      )
  }
  mat.customProgramCacheKey = () => 'lunar-regolith-v13' + (GPU.dedicated ? '' : '-lite')
  return mat
}
