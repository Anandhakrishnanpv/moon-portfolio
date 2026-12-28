import * as THREE from 'three'
import { NOISE_GLSL, PERTURB_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
import { trackUniforms } from '../vfx/tracks'
import { REVEAL_GLSL, revealUniforms } from '../reveal/reveal'
import { stationUniforms } from '../stations/stationGlow'
import { ANISO, GPU } from '../../app/gpu'
import { PLANET_R } from './heightfield'
import { sunUniforms } from '../world/sunClock'
import { asset } from '../../utils/asset'

/** Real regolith from orbit (public/textures/moon/regolith-detail.jpg: an LROC NAC close-up, NASA/GSFC/ASU,
 *  high-passed and seamless), mixed into the ground's tone at two scales; in its green and blue, the relief of a
 *  scanned lunar soil (Poly Haven moon_02, CC0; scripts/surfaces-bake.py): the clods under the wheels. Mid-grey until it loads. */
const regolithTex = (() => {
  const t = new THREE.TextureLoader().load(asset('textures/moon/regolith-scan.jpg'))
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = ANISO
  return t
})()
const regolithUniforms = { uRegolith: { value: regolithTex } }

/**
 * The open shaft in the ground at the cave's mouth (cave/LiftShaft.tsx sets it): the ground within `w` m of the
 * point's own upright axis is dropped out of sight (by the vertex: a discard in the pixel shader would cost the whole
 * ground its early depth test). The lift's collar covers the edge. w = 0: none.
 */
export const pitUniforms = { uPit: { value: new THREE.Vector4() }, uPitUp: { value: new THREE.Vector3(0, 1, 0) } }

/**
 * Lunar regolith. three's physically based material, with:
 *  - The Moon's own light scattering instead of Lambert: Lommel–Seeliger, I ∝ 2μ₀ / (μ₀ + μ), so the
 *    ground doesn't darken toward grazing views (the reason the full Moon looks like a flat disc), plus
 *    the opposition surge (it brightens sharply with the Sun right behind you).
 *  - Baked horizons per vertex toward the Sun at seven hours of the day (crater rims and the massifs casting
 *    shadows as the Sun moves: chunk.ts, world/sunClock.ts), blended to the hour now and tested against the Sun.
 *  - Albedo of real regolith: mature mare soil ~0.07–0.11, fresh ejecta up to ~0.2, faint warm grey.
 *  - Procedural detail at decimetre to centimetre scales — albedo mottling, grit, small craters at three
 *    scales (crisp young ones with bright ejecta, softened old ones), pebbles and bump relief — faded out
 *    by the pixel's footprint so nothing shimmers in the distance.
 */
export function createTerrainMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
  // Integrated graphics: skip the finest relief (pebbles, the last noise octave) — centimetre detail the
  // game camera hardly resolves, and a large share of the terrain's cost there.
  if (!GPU.dedicated) mat.defines = { LITE: '' }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunUniforms, trackUniforms, revealUniforms, stationUniforms, noiseUniforms, regolithUniforms, pitUniforms) // shared objects
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aHorA;
attribute vec4 aHorB;
uniform float uSunKey;
uniform vec4 uPit;
uniform vec3 uPitUp;
varying vec2 vShade;
varying float vSkirt;
varying vec3 vWorld;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
// (a chunk's skirt carries freshness + 2: terrain/chunk.ts)
// (packed in a byte each: the horizons as angles over a right angle, the freshness over 4: TerrainSystem.ts)
vec4 hA = aHorA * 1.5707963, hB = vec4(aHorB.xyz * 1.5707963, aHorB.w * 4.0);
vSkirt = step(1.5, hB.w);
// The horizon toward the Sun now: between the two key hours either side of it (world/sunClock.ts).
// (as weights, a tent round the Sun's place among the keys: no indexing, which some GPUs do slowly)
vec4 wA = max(vec4(0.0), 1.0 - abs(vec4(uSunKey) - vec4(0.0, 1.0, 2.0, 3.0)));
vec3 wB = max(vec3(0.0), 1.0 - abs(vec3(uSunKey) - vec3(4.0, 5.0, 6.0)));
vShade = vec2(dot(hA, wA) + dot(hB.xyz, wB), hB.w - 2.0 * vSkirt);
#ifdef USE_BATCHING
vWorld = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;
#else
vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
// (the lift's open shaft at the cave's mouth: pitUniforms)
if (uPit.w > 0.0) {
  vec3 pd = vWorld - uPit.xyz;
  float pu = dot(pd, uPitUp);
  if (abs(pu) < 8.0 && length(pd - uPitUp * pu) < uPit.w) transformed -= uPitUp * 60.0;
}`,
      )
    // The Moon's reflectance in place of Lambert (sun only: the one direct light), shadowed by the baked
    // horizon; specular (tiny on regolith) shadowed too.
    const lunar = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      `// The Sun only (the horizons are for it, not for the earthlight), shadowed by the ground's horizon toward
	// it: lit while it stands above it, with a soft edge for its disc (vShade.x: the horizon's tangent).
	float isSun = step( 0.995, dot( directLight.direction, normalize( ( viewMatrix * vec4( uSunWorld, 0.0 ) ).xyz ) ) );
	float sunVis = mix( 1.0, 1.0 - clamp( ( vShade.x - uSunAng + 0.012 ) / 0.024, 0.0, 1.0 ), isSun );
	float muV = saturate( dot( geometryNormal, geometryViewDir ) );
	float ls = 2.0 * dotNL / ( dotNL + muV + 1e-3 );
	float phase = acos( clamp( dot( directLight.direction, geometryViewDir ), -1.0, 1.0 ) );
	float surge = 1.0 + 0.55 * exp( -phase / 0.07 );
	reflectedLight.directDiffuse += directLight.color * sunVis * ls * surge * BRDF_Lambert( material.diffuseColor );
	// Ground in a baked shadow (a crater floor, under a rim) still sees sunlit regolith around it: one
	// bounce off ~0.1-albedo ground, ~10% of the direct light, so shadows are near-black but not holes.
	// (Lifted a little for the screen: 14%, faintly cool, so crater floors read as deep shadow, not holes.)
	// Only on the moon's day side: past the terminator there's no sunlit ground around to bounce from
	// (without this, the night side showed bright patches wherever its baked shadow said "shadowed").
	vec3 upV = normalize( ( viewMatrix * vec4( vWorld - vec3( 0.0, ${(-PLANET_R).toFixed(3)}, 0.0 ), 0.0 ) ).xyz );
	float daySide = smoothstep( -0.05, 0.12, dot( upV, directLight.direction ) );
	reflectedLight.indirectDiffuse += directLight.color * vec3( 0.9, 0.95, 1.05 ) * ( 1.0 - sunVis ) * isSun * 0.14 * daySide * material.diffuseColor;`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vSkirt;
varying vec2 vShade;
varying vec3 vWorld;
uniform float uSunAng;
uniform vec3 uSunWorld;
${NOISE_GLSL}
${TNOISE_GLSL}
${PERTURB_GLSL}
${REVEAL_GLSL}
uniform sampler2D uRegolith;
// The real regolith photo, projected from the three axes (blended by the ground's up: the moon is round) at a
// scale s (m per tile), turned per axis so the tiles' grain doesn't line up; −0.5…0.5.
float regolithPhoto(vec3 p, vec3 up, float s) {
  vec3 w = pow(abs(up), vec3(6.0));
  w /= (w.x + w.y + w.z);
  float x = texture2D(uRegolith, p.yz / s + vec2(0.31, 0.77)).r;
  float y = texture2D(uRegolith, mat2(0.8, -0.6, 0.6, 0.8) * p.xz / s).r;
  float z = texture2D(uRegolith, p.xy / s + vec2(0.53, 0.19)).r;
  return x * w.x + y * w.y + z * w.z - 0.5;
}
// The scanned soil's relief at s m a tile: the same three reads give the photo's tone (returned, −0.5…0.5) and the
// soil's slope (world space, into g).
float regolithScan(vec3 p, vec3 up, float s, out vec3 g) {
  vec3 w = pow(abs(up), vec3(6.0));
  w /= (w.x + w.y + w.z);
  vec3 x = texture2D(uRegolith, p.yz / s + vec2(0.31, 0.77)).rgb;
  vec3 y = texture2D(uRegolith, mat2(0.8, -0.6, 0.6, 0.8) * p.xz / s).rgb;
  vec3 z = texture2D(uRegolith, p.xy / s + vec2(0.53, 0.19)).rgb;
  vec2 a = 1.0 - x.gb * 2.0, b = 1.0 - y.gb * 2.0, c = 1.0 - z.gb * 2.0;
  g = vec3(0.0, a) * w.x + vec3(b.x * 0.8 - b.y * 0.6, 0.0, b.x * 0.6 + b.y * 0.8) * w.y + vec3(c, 0.0) * w.z;
  return x.r * w.x + y.r * w.y + z.r * w.z - 0.5;
}
uniform vec4 uStationPos[8]; // x, y, z (world), radius
uniform float uStationGlow[8];
// Detail height (m) of the regolith surface (3D noise on the world position: the ground is a sphere),
// octaves faded by the pixel footprint fw (m per pixel).
float regolithBump(vec3 p, float fw) {
  // Each octave only where it still shows: faded-out ones are skipped, not computed and multiplied by
  // zero (the fade depends on the distance, so neighbouring pixels branch alike: real savings far off).
  float h = 0.0, k;
  // (The two broad octaves in full-precision arithmetic, not the noise texture: the hardware blends
  // between texels in 1/256 steps, which terraced these long, tall undulations into contour rings.)
  k = 1.0 - smoothstep(0.6, 2.4, fw);
  if (k > 0.0) h += (vnoise3(p * 0.35) - 0.5) * 0.07 * k;
  k = 1.0 - smoothstep(0.12, 0.5, fw);
  if (k > 0.0) h += (vnoise3(p * 1.7) - 0.5) * 0.05 * k;
#ifndef LITE
  k = 1.0 - smoothstep(0.02, 0.06, fw);
  if (k > 0.0) h += (tnoise3(p * 7.0) - 0.5) * 0.014 * k;
  k = 1.0 - smoothstep(0.0015, 0.004, fw);
  if (k > 0.0) h += (tnoise3(p * 45.0) - 0.5) * 0.004 * k; // grit
  k = 1.0 - smoothstep(0.006, 0.018, fw);
  if (k > 0.0) h += (tnoise3(p * 19.0) - 0.5) * 0.008 * k;
  // "Elephant hide": the soft, wrinkled ridges the regolith creeps into on slopes (Apollo surface photos):
  // ridged noise, a few centimetres high, ~0.7–1.5 m apart.
  k = 1.0 - smoothstep(0.02, 0.08, fw);
  if (k > 0.0) h += (0.5 - abs(tnoise3(p * vec3(0.9, 0.9, 1.6)) - 0.5) * 2.0) * 0.018 * k;
  // Pebbles (gravel too small for the rock instances): sparse, fully jittered bumps in a 3D lattice
  // turned off the world axes, so no grid shows. Only near the camera, where they're more than a pixel.
  float pf = 1.0 - smoothstep(0.008, 0.025, fw);
  if (pf > 0.0) {
    vec3 q = mat3(0.891, -0.454, 0.0, 0.454, 0.891, 0.0, 0.0, 0.0, 1.0) * p * 2.8;
    vec3 c = floor(q);
    vec3 o = vec3(hash13(c + 1.7), hash13(c + 9.1), hash13(c + 4.4)) * 0.7 + 0.15;
    float rad = 0.1 + 0.16 * hash13(c + 5.3);
    float peb = step(0.35, hash13(c + 3.1)) * smoothstep(rad, 0.0, length(fract(q) - o));
    h += peb * rad * 0.18 * pf;
  }
#endif
  return h;
}
// Small craters, the ground's most common feature at every scale (as in the Apollo photographs): one per
// cell of a 3D lattice (turned off the axes, so no grid shows), in about a third of the cells, radius 12–30% of
// the cell, a parabolic bowl ~0.16 deep for its diameter with a raised rim. Younger ones are crisp and
// ringed with brighter ejecta; older ones are softened and shallow. Returns height (m) and freshness.
// The slope is worked out exactly too (added, times k, into grad: world space), so the craters' relief
// is lit per pixel. Taking it from the height's screen-space derivatives, as the finer bumps do, gave one
// slope per 2×2 pixels: on a steep bowl wall seen low that drew blocky black stair-steps round the rims.
const mat3 CRATER_ROT = mat3(0.857, -0.31, 0.41, 0.42, 0.88, -0.22, -0.29, 0.36, 0.887);
vec2 craterCell(vec3 p, float cell, float seed, float k, inout vec3 grad) {
  vec3 q = CRATER_ROT * p / cell;
  vec3 c = floor(q), f = fract(q);
  float h0 = hash13(c + seed);
  if (h0 > 0.5) return vec2(0.0); // (half the cells: the Moon is cratered at every scale)
  float r = 0.12 + 0.18 * hash13(c + seed + 7.1) * hash13(c + seed + 3.3);
  vec3 o = vec3(hash13(c + seed + 1.3), hash13(c + seed + 2.9), hash13(c + seed + 4.7)) * (1.0 - 3.4 * r) + 1.7 * r;
  vec3 fo = f - o;
  float len = length(fo);
  // (real craters aren't circles: the rim wanders a little with direction — slumps, overlaps, the target's grain)
  float wob = 1.0 + 0.16 * (tnoise3(fo / max(len, 1e-4) * 1.8 + c * 3.1 + seed) - 0.5) + 0.06 * (tnoise3(fo / max(len, 1e-4) * 5.0 + c) - 0.5);
  float x = len / (r * wob);
  if (x > 1.7) return vec2(0.0);
  float R = r * cell;
  float age = sqrt(h0 / 0.5); // 0 fresh … 1 old (most worn: few stay crisp for long)
  float depth = R * mix(0.32, 0.18, hash13(c + seed + 5.9));
  float w = mix(0.22, 0.45, age);
  float fade = 1.0 - smoothstep(1.4, 1.7, x);
  // (old ones worn to soft dishes: the bowl's sides eased in, its floor filled)
  float a8 = age * 0.8;
  float xx = mix(x * x, smoothstep(0.0, 1.0, x), a8);
  float bowl = x < 1.0 ? (xx - 1.0) * depth : 0.0;
  float e = exp(-pow((x - 1.0) / w, 2.0));
  float rim = R * 0.08 * e * fade;
  float worn = mix(1.0, 0.22, age);
  float fresh = smoothstep(0.22, 0.0, age) * (1.0 - smoothstep(0.7, 1.6, x));
  // dh/dx, then x's gradient in the world (the lattice is the world turned and scaled).
  float dbowl = x < 1.0 ? mix(2.0 * x, 6.0 * x * (1.0 - x), a8) * depth : 0.0;
  float drim = R * 0.08 * e * (-2.0 * (x - 1.0) / (w * w)) * fade;
  vec3 dxdp = transpose(CRATER_ROT) * (fo / max(len * r, 1e-5)) / cell;
  grad += (dbowl + drim) * worn * k * dxdp;
  return vec2((bowl + rim) * worn, fresh);
}
vec2 craterField(vec3 p, float fw, inout vec3 grad) {
  vec2 c = vec2(0.0);
  float k = 1.0 - smoothstep(0.25, 1.0, fw);
  if (k > 0.0) c += craterCell(p, 9.0, 11.0, k, grad) * k;
  k = 1.0 - smoothstep(0.08, 0.35, fw);
  if (k > 0.0) c += craterCell(p, 3.0, 37.0, k, grad) * k;
#ifndef LITE
  k = 1.0 - smoothstep(0.03, 0.12, fw);
  if (k > 0.0) c += craterCell(p, 1.0, 73.0, k, grad) * k;
  k = 1.0 - smoothstep(0.012, 0.05, fw);
  if (k > 0.0) c += craterCell(p, 0.45, 131.0, k, grad) * k;
#endif
  return c;
}
// Wheel tracks (vfx/tracks.ts): r = how deep the wheel pressed, g/b = rolling direction, a = how far in
// from the track's edge (1 in the middle, 0 at the edges and off the track). The map lies on the ground's
// tangent plane at uTrackO (axes uTrackE1, uTrackE2).
uniform sampler2D uTrack;
uniform vec3 uTrackO, uTrackE1, uTrackE2;
uniform float uTrackSize;
vec2 trackCoords(vec3 w) { vec3 d = w - uTrackO; return vec2(dot(d, uTrackE1), dot(d, uTrackE2)); }
vec4 trackAt(vec2 p) {
  vec2 uv = p / uTrackSize + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(uTrack, uv);
}
// The rut (the wheel sinks ~2 cm into loose regolith, with sloping sides) and the tyre's chevron tread
// plates pressed into its floor every ~9 cm.
float trackBump(vec4 tr, vec2 p, float fw) {
  // (faded as a pixel grows wider than the rut's sides: from the air, a groove narrower than a pixel
  // shades as broken bright and black dashes strung across the moon)
  float k = tr.r * smoothstep(0.0, 0.45, tr.a) * (1.0 - smoothstep(0.03, 0.09, fw));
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
float fw = length(fwidth(vWorld)) * 0.7;
vec2 tp = trackCoords(vWorld);
vec4 trk = trackAt(tp);
vec3 cratGrad = vec3(0.0);
vec2 crat = craterField(vWorld, fw, cratGrad);
// (the surface's fine detail height, for the bump below; the craters' relief goes in from cratGrad)
float hbTerrain = regolithBump(vWorld, fw) + trackBump(trk, tp, fw);
{
  vec3 p = vWorld;
  float m = tnoise3(p * 0.03) * 0.5 + tnoise3(p * 0.12) * 0.3 + tnoise3(p * 0.5) * 0.2;
  // Grit: the regolith's grains and clasts at centimetres, faded before they'd shimmer.
  float speck = 0.0, grit = 0.0, k = 1.0 - smoothstep(0.02, 0.1, fw);
  if (k > 0.0) speck = (tnoise3(p * 9.0) - 0.5) * k;
  k = 1.0 - smoothstep(0.005, 0.015, fw);
  if (k > 0.0) grit = (tnoise3(p * 31.0) - 0.5) * k;
  k = 1.0 - smoothstep(0.002, 0.006, fw);
  if (k > 0.0) grit += (tnoise3(p * 83.0) - 0.5) * 0.7 * k;
  // The regolith's tone, after the Apollo surface photographs: nearly uniform at the scale of metres (soft,
  // cloudy blotches there read as painted, not as soil); its variety comes from the craters — fresh rims
  // and ejecta brighter, floors darker — and, close up, from grain: a salt-and-pepper of tiny clods and
  // pebbles, dark and light, at 3–8 cm, and the grit below that.
  float clod = 0.0;
  k = 1.0 - smoothstep(0.008, 0.03, fw);
  if (k > 0.0) {
    vec3 cq = mat3(0.8, 0.0, -0.6, 0.0, 1.0, 0.0, 0.6, 0.0, 0.8) * p * 16.0;
    vec3 cc = floor(cq);
    float hsh = hash13(cc + 2.3);
    float r = 0.16 + 0.2 * hash13(cc + 7.7);
    float d = length(fract(cq) - (vec3(hash13(cc + 1.1), hash13(cc + 5.9), hash13(cc + 8.3)) * 0.6 + 0.2));
    clod = (hsh < 0.3 ? -1.0 : hsh > 0.86 ? 0.9 : 0.0) * smoothstep(r, r * 0.35, d) * k;
  }
  float a = 0.085 * (0.9 + 0.2 * m) * (1.0 + 0.34 * clod) + speck * 0.034 + grit * 0.042;
  a = mix(a, 0.2, vShade.y * 0.85); // immature, bright ejecta around young craters
  a = mix(a, 0.15, clamp(crat.y, 0.0, 1.0) * 0.6); // and round the fresh small ones
  a *= 1.0 - 0.1 * clamp(trk.r, 0.0, 1.0) * smoothstep(0.0, 0.3, trk.a) * (1.0 - 0.7 * smoothstep(0.03, 0.12, fw)); // compacted regolith: a little darker (faint from afar)
  a *= 1.0 + clamp(crat.x * 1.4, -0.18, 0.0); // crater floors a little darker
  // the real regolith (an LROC close-up): its small craters, boulders and texture at ~24 m and ~3 m a tile, each
  // scale faded before it would shimmer
  {
    vec3 upG = normalize(vWorld - vec3(0.0, ${(-PLANET_R).toFixed(3)}, 0.0));
    float big = regolithPhoto(vWorld, upG, 24.0) * (1.0 - smoothstep(0.08, 0.35, fw));
    vec3 soil = vec3(0.0);
    float nearK = 1.0 - smoothstep(0.006, 0.03, fw);
    float fine = nearK > 0.0 ? regolithScan(vWorld + 7.3, upG, 2.4, soil) * nearK : 0.0;
    cratGrad += soil * (0.9 * nearK * (1.0 - 0.6 * clamp(trk.r * trk.a * 3.0, 0.0, 1.0))); // (pressed flat in a wheel's rut)
    a *= 1.0 + 0.55 * big + 0.35 * fine;
  }
  // Colour: near-neutral grey with the faintest warmth; fresh material a touch cooler.
  vec3 tint = mix(vec3(1.0, 0.975, 0.945), vec3(0.975, 0.98, 1.0), clamp(vShade.y + crat.y * 0.5, 0.0, 1.0));
  diffuseColor.rgb = tint * a;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
// (not on a chunk's skirt: a strip hanging under the edge, seen nearly edge-on where a finer chunk meets a
// coarser one; bump-mapped, its few pixels shaded wild — a black or white dashed line round every ring of
// detail, seen from the air. It takes the ground's own normal and reads as the ground.)
if (vSkirt < 0.001) {
  normal = perturbNormalH(-vViewPosition, normal, vec2(dFdx(hbTerrain), dFdy(hbTerrain)), faceDirection);
  // The craters' exact slope (world), tilting the normal per pixel: n − (g − n (n·g)).
  // (slopes past ~50° eased: a thin wall seen edge-on would otherwise be a line of black pixels)
  float gl = length(cratGrad);
  vec3 g = (viewMatrix * vec4(cratGrad * (gl > 1.2 ? (1.2 + (gl - 1.2) * 0.25) / gl : 1.0), 0.0)).xyz;
  normal = normalize(normal - (g - normal * dot(normal, g)));
}`,
      )
      .replace('#include <lights_physical_pars_fragment>', lunar)
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
// Stations' interaction rings (stations/stationGlow.ts), drawn on the ground itself: they follow every bump.
for (int i = 0; i < 8; i++) {
  float glow = uStationGlow[i];
  if (glow < 0.002) continue;
  vec4 st = uStationPos[i];
  float d = distance(vWorld, st.xyz);
  float ring = 1.0 - smoothstep(0.0, max(fw * 1.5, 0.05), abs(d - st.w));
  float inside = (1.0 - smoothstep(st.w - 0.6, st.w, d)) * 0.05;
  gl_FragColor.rgb += vec3(0.32, 0.82, 1.0) * (ring * 0.85 + inside) * glow;
}
gl_FragColor = revealGround(gl_FragColor, vWorld, fw);`,
      )
  }
  mat.customProgramCacheKey = () => 'lunar-regolith-v29' + (GPU.dedicated ? '' : '-lite')
  return mat
}
