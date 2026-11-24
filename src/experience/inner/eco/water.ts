import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import { CENTRE } from '../../world/planet'
import { R_CEIL, R_IN } from '../plan'
import { ecoU } from './materials'

/**
 * Water in the hollow: black, still, reflective. A standard material (the hollow's sun glints on it) with
 * slow ripples, the ceiling's far lamps reflected in it (the same lamp field the ceiling draws), and — for
 * the Black Lake — a structure seen far down through the water, faintly lit (a parallax layer: no geometry
 * under the ground). Also the waterfall's falling sheet and the drifting points (spores, dust, mist).
 */
export type LakeU = { uLakeC: { value: THREE.Vector3 }; uLakeE: { value: THREE.Vector3 }; uLakeN: { value: THREE.Vector3 }; uRip: { value: THREE.Vector4 }; uWake: { value: number } }

export function waterMaterial(o: { key: string; ripple: number; scale: number; flow: number; lake?: LakeU }) {
  const m = new THREE.MeshStandardMaterial({ color: 0x020304, roughness: 0.06, metalness: 0.0, envMapIntensity: 0.4 })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ecoU, o.lake ?? {})
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vEW; uniform float uT; uniform vec3 uCentre;
${o.lake ? 'uniform vec3 uLakeC, uLakeE, uLakeN; uniform vec4 uRip; uniform float uWake;' : ''}
${NOISE_GLSL}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec3 wUp = normalize(vEW - uCentre);
vec3 rq = vEW * ${o.scale.toFixed(3)} + vec3(uT * ${o.flow.toFixed(3)}, uT * ${(o.flow * 0.7).toFixed(3)}, -uT * ${(o.flow * 0.4).toFixed(3)});
float re = 0.2;
float r0 = vnoise3(rq) + 0.5 * vnoise3(rq * 2.7);
vec3 rg = vec3(vnoise3(rq + vec3(re, 0.0, 0.0)) + 0.5 * vnoise3((rq + vec3(re, 0.0, 0.0)) * 2.7) - r0,
               vnoise3(rq + vec3(0.0, re, 0.0)) + 0.5 * vnoise3((rq + vec3(0.0, re, 0.0)) * 2.7) - r0,
               vnoise3(rq + vec3(0.0, 0.0, re)) + 0.5 * vnoise3((rq + vec3(0.0, 0.0, re)) * 2.7) - r0) / re;
rg -= wUp * dot(rg, wUp);
vec3 nW = normalize(wUp - rg * ${o.ripple.toFixed(4)});
${
  o.lake
    ? `vec3 lq = vEW - uLakeC;
vec2 lp = vec2(dot(lq, uLakeE), dot(lq, uLakeN));
float ra = uT - uRip.z;
float rr = length(lp - uRip.xy);
float wave = (ra > 0.0 && ra < 16.0) ? sin((rr - ra * 2.2) * 3.0) * exp(-pow((rr - ra * 2.2) / 1.4, 2.0)) * exp(-ra * 0.22) * uRip.w : 0.0;
vec2 wd = rr > 0.01 ? (lp - uRip.xy) / rr : vec2(0.0);
nW = normalize(nW - (uLakeE * wd.x + uLakeN * wd.y) * wave * 0.08);`
    : ''
}
normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
vec3 vd = normalize(vEW - cameraPosition);
float cosv = max(dot(-vd, nW), 0.0);
float F = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
// the ceiling's lamps, reflected (the ray to the crust's underside)
vec3 rd = reflect(vd, nW);
vec3 oc = vEW - uCentre;
float bq = dot(oc, rd), cq = dot(oc, oc) - ${(R_CEIL * R_CEIL).toFixed(1)};
float sq = -bq + sqrt(max(bq * bq - cq, 0.0));
vec3 q2 = (vEW + rd * sq) * 0.12;
float pt = step(0.992, hash13(floor(q2))) * (1.0 - smoothstep(0.03, 0.2, length(fract(q2) - 0.5)));
totalEmissiveRadiance += (vec3(1.4, 1.35, 1.2) * pt + vec3(0.016, 0.018, 0.02)) * (0.12 + 0.88 * F);
${
  o.lake
    ? `// far below: refract the view down to a structure ~30 m under the surface, faintly lit
vec3 td = refract(vd, wUp, 0.75);
float dn = max(-dot(td, wUp), 0.08);
float tt = 30.0 / dn;
vec3 hb = vEW + td * tt - uLakeC;
vec2 q = vec2(dot(hb, uLakeE), dot(hb, uLakeN));
float r = length(q), a = atan(q.y, q.x);
float ring = smoothstep(0.7, 0.0, abs(r - 9.0)) + 0.6 * smoothstep(0.5, 0.0, abs(r - 15.5));
float spoke = smoothstep(0.1, 0.0, abs(sin(a * 4.0))) * step(4.0, r) * step(r, 15.5) * 0.6;
float cell = floor(a / 0.5236 + 0.5);
vec2 lpn = vec2(cos(cell * 0.5236), sin(cell * 0.5236)) * 12.2;
float lamps = smoothstep(0.9, 0.0, length(q - lpn)) * 1.6;
float core = smoothstep(4.0, 0.0, r) * 0.7;
float hex = 0.0;
{ vec2 h2 = q * 0.12; vec2 g2 = abs(fract(h2 + vec2(0.5 * floor(h2.y), 0.0)) - 0.5); hex = smoothstep(0.03, 0.0, abs(max(g2.x, g2.y) - 0.45)) * 0.25 * smoothstep(40.0, 18.0, r); }
float glowS = ring * 0.35 + spoke * 0.25 + lamps + core + hex;
float pulse = 0.75 + 0.25 * sin(uT * 0.37) + uWake;
float murk = exp(-tt * 0.04);
totalEmissiveRadiance += vec3(0.16, 0.36, 0.34) * glowS * pulse * murk * (1.0 - F) * 0.55;`
    : ''
}`,
      )
  }
  m.customProgramCacheKey = () => 'eco-water-' + o.key
  return m
}

/** A water surface on the sphere (it follows the curve, as still water does), as a disc of chart-local
 * polar rings: radius `rf(a)` round `centreM`'s origin, `lift` above the ground. */
export function capGeometry(centreM: THREE.Matrix4, rf: (a: number) => number, lift: number, rings = 10, segs = 64) {
  const centre = new THREE.Vector3().setFromMatrixPosition(centreM).sub(CENTRE).setLength(R_IN + lift).add(CENTRE)
  const pos: number[] = [],
    idx: number[] = []
  const inner = CENTRE
  const v = new THREE.Vector3()
  pos.push(...centre.toArray())
  for (let i = 1; i <= rings; i++)
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2
      const r = (rf(a) * i) / rings
      v.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyMatrix4(centreM)
      v.sub(inner).setLength(R_IN + lift).add(inner)
      pos.push(v.x, v.y, v.z)
    }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j)
  for (let i = 1; i < rings; i++)
    for (let j = 0; j < segs; j++) {
      const a = 1 + (i - 1) * segs + j,
        b = 1 + (i - 1) * segs + ((j + 1) % segs),
        c = a + segs,
        d = b + segs
      idx.push(a, b, c, b, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // (normals out from the centre, whichever way the triangles wound)
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < n.count; i++) {
    v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(inner).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  return g.toNonIndexed()
}

const POINT_VS = /* glsl */ `
attribute float aSeed;
uniform float uT, uSize, uScale, uFar, uDrift, uRise;
uniform vec3 uUp;
varying float vA;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  float s = aSeed * 6.2831;
  p += vec3(sin(uT * 0.11 + s), sin(uT * 0.07 + s * 1.7), cos(uT * 0.09 + s * 2.3)) * uDrift;
  float life = 1.0;
  if (uRise > 0.0) {
    float f = fract(aSeed * 7.31 + uT * uRise);
    p += uUp * f * 3.5;
    life = sin(f * 3.14159);
  }
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float d = -mvPosition.z;
  gl_PointSize = uSize * (0.6 + 0.8 * fract(aSeed * 13.7)) * uScale / max(d, 0.5);
  vA = smoothstep(uFar, uFar * 0.35, d) * life * (0.65 + 0.35 * sin(uT * 0.45 + s * 3.0));
  #include <fog_vertex>
}`
const POINT_FS = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vA;
#include <fog_pars_fragment>
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, r) * vA * uAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
  #include <fog_fragment>
}`
export type PointsMat = THREE.ShaderMaterial & { uniforms: { uScale: { value: number } } }
export function pointsMaterial(o: { color: THREE.ColorRepresentation; size: number; alpha: number; far: number; drift: number; rise?: number; up?: THREE.Vector3; additive?: boolean }) {
  const u = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uSize: { value: o.size },
      uScale: { value: 800 },
      uFar: { value: o.far },
      uDrift: { value: o.drift },
      uRise: { value: o.rise ?? 0 },
      uUp: { value: o.up ?? new THREE.Vector3(0, 1, 0) },
      uColor: { value: new THREE.Color(o.color) },
      uAlpha: { value: o.alpha },
    },
  ])
  u.uT = ecoU.uT
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: POINT_VS,
    fragmentShader: POINT_FS,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }) as PointsMat
}

/** The waterfall's falling sheet: streaks running down, thinning and breaking at its edges. */
export function fallsMaterial() {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}])
  u.uT = ecoU.uT
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform float uT;
varying vec2 vUv;
${NOISE_GLSL}
#include <fog_pars_fragment>
void main() {
  float s = vnoise2(vec2(vUv.x * 26.0, vUv.y * 3.0 + uT * 2.6)) * 0.6 + vnoise2(vec2(vUv.x * 61.0, vUv.y * 7.0 + uT * 4.1)) * 0.4;
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float top = smoothstep(1.0, 0.94, vUv.y);
  float bottom = smoothstep(0.0, 0.12, vUv.y);
  float a = (0.18 + 0.55 * smoothstep(0.35, 0.8, s)) * edge * top * bottom;
  a *= 0.55 + 0.45 * smoothstep(0.2, 0.6, vnoise2(vec2(vUv.x * 8.0, vUv.y * 1.5 + uT * 1.6)));
  gl_FragColor = vec4(vec3(0.42, 0.46, 0.48) * (0.7 + 0.5 * s), a);
  #include <fog_fragment>
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  })
}
