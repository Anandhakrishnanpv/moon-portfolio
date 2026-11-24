import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { EAST, NORTH, POLE, R_IN, RINGS } from './plan'

/**
 * The hollow's surfaces (docs/HOLLOW-MOON.md, "Colour, texture, light"):
 *  - five tileable texture sets baked once on the GPU (bakeSurfaces): hull plating, machinery, rock, worn
 *    metal, foil. Two maps each: `a` = normal xy, cavity, roughness; `b` = panel id, wear, grime, height;
 *  - uv in metres on every mesh (metreUV), so a panel is the same size everywhere;
 *  - each district's own scheme (PALETTE): 60 % hull, 30 % graphite, 10 % accent paint, its lamps the accent's
 *    complement — worked out from where the surface is, so every material is shared;
 *  - lamp pools: up to 6 lamps a chamber, read from a small texture and shaded per pixel (no real lights: adding
 *    one recompiles every material in the game).
 */
export type SurfaceKind = 'hull' | 'mach' | 'rock' | 'worn' | 'foil'
const KINDS: SurfaceKind[] = ['hull', 'mach', 'rock', 'worn', 'foil']
const SIZE = 1024
/** metres a tile covers */
const TILE: Record<SurfaceKind, number> = { hull: 8.5, mach: 4.2, rock: 9, worn: 4, foil: 2.6 }

const targets = new Map<SurfaceKind, [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]>()
function targetsOf(k: SurfaceKind) {
  let t = targets.get(k)
  if (!t) {
    const make = () => {
      const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
      rt.texture.anisotropy = 4
      return rt
    }
    t = [make(), make()]
    targets.set(k, t)
  }
  return t
}

const BAKE_COMMON = /* glsl */ `
precision highp float;
varying vec2 vUv;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.31)); }
// value noise that repeats every n cells
float vn(vec2 x, float n){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(h1(mod(i, n)), h1(mod(i + vec2(1,0), n)), f.x), mix(h1(mod(i + vec2(0,1), n)), h1(mod(i + vec2(1,1), n)), f.x), f.y); }
float fbm(vec2 p, float n){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p * n, n); n *= 2.0; a *= 0.5; } return s; }
// cells: distance to the nearest edge, and the cell's id
vec2 cells(vec2 x, float n){ x *= n; vec2 i = floor(x), f = fract(x); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++){ vec2 g = vec2(a, b); vec2 c = mod(i + g, n); float d = length(g + h2(c) - f); if (d < d1){ d2 = d1; d1 = d; id = h1(c + 3.7); } else if (d < d2) d2 = d; }
  return vec2(d2 - d1, id); }
// a panel: the tile split again and again along its longer side → its box, id
void panel(vec2 p, float stop, float seed, out vec2 lo, out vec2 hi, out float id){
  lo = vec2(0.0); hi = vec2(1.0);
  for (int i = 0; i < 7; i++){ vec2 s = hi - lo; float h = h1(lo * 37.0 + hi * 91.0 + seed);
    if (i > 2 && h < stop) break;
    if (min(s.x, s.y) < 0.07) break;
    float t = 0.5 + (floor(h1(hi * 53.0 + lo * 19.0 + seed) * 3.0) - 1.0) * 0.17;
    if (s.x > s.y * 1.6 || (s.x >= s.y * 0.6 && h > 0.5)){ float c = mix(lo.x, hi.x, t); if (p.x < c) hi.x = c; else lo.x = c; }
    else { float c = mix(lo.y, hi.y, t); if (p.y < c) hi.y = c; else lo.y = c; } }
  id = h1(lo * 71.0 + hi * 13.0 + seed); }
float boxD(vec2 p, vec2 lo, vec2 hi){ vec2 d = min(p - lo, hi - p); return min(d.x, d.y); }
float bolt(vec2 p, vec2 c, float r){ float d = length(p - c); return smoothstep(r, r * 0.6, d) - 0.5 * smoothstep(r * 0.4, r * 0.25, d); }
`
// each kind: surf(p) → height; mask(p) → (id, wear, grime, rough)
const BAKE: Record<SurfaceKind, string> = {
  hull: /* glsl */ `
float surf(vec2 p){ vec2 lo, hi; float id; panel(p, 0.34, 1.0, lo, hi, id); float d = boxD(p, lo, hi); vec2 s = hi - lo;
  float h = smoothstep(0.0005, 0.0024, d) * (0.75 + 0.25 * id);
  // rivets round the panel, every 3 cm of tile
  if (min(s.x, s.y) > 0.1){ vec2 q = p - lo; vec2 m = min(q, s - q);
    if (m.y < m.x){ float n = floor(s.x / 0.032); float c = (floor(q.x / s.x * n) + 0.5) / n * s.x; h += 0.3 * smoothstep(0.0034, 0.0016, length(vec2(q.x - c, m.y - 0.0105))); }
    else { float n = floor(s.y / 0.032); float c = (floor(q.y / s.y * n) + 0.5) / n * s.y; h += 0.3 * smoothstep(0.0034, 0.0016, length(vec2(q.y - c, m.x - 0.0105))); } }
  float k = fract(id * 17.0);
  vec2 u = (p - lo) / s;
  float inr = boxD(u, vec2(0.16), vec2(0.84));
  if (min(s.x, s.y) > 0.09){
    if (k < 0.08 && inr > 0.0) h -= 0.55 * smoothstep(0.0, 0.04, inr) * (0.5 + 0.5 * sin(p.y * 620.0));                       // louvres
    else if (k < 0.2) { h -= 0.6 * smoothstep(0.014, 0.004, abs(inr)); vec2 cc = abs(u - 0.5); h += 0.35 * smoothstep(0.0055, 0.003, length((cc - 0.4) * s)); }   // a hatch and its bolts
    else if (k < 0.27 && inr > 0.0){ vec2 g = fract(u * vec2(5.0, 4.0)); float gi = h1(floor(u * vec2(5.0, 4.0)) + id * 40.0); h -= 0.6 * smoothstep(0.0, 0.03, inr); h += gi * 0.9 * smoothstep(0.02, 0.1, min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y))); } // a service recess
    else if (k < 0.4) h += 0.35 * smoothstep(0.0, 0.03, inr);                                                                  // a raised plate
  }
  // a dent or two, orange peel
  h += (vn(p * 256.0, 256.0) - 0.5) * 0.05 - 0.25 * smoothstep(0.74, 0.86, fbm(p + 0.31, 6.0));
  return h * 0.0034; }
vec4 mask(vec2 p){ vec2 lo, hi; float id; panel(p, 0.34, 1.0, lo, hi, id); float d = boxD(p, lo, hi);
  float n = fbm(p, 12.0);
  float wear = smoothstep(0.012, 0.0, d) * smoothstep(0.5, 0.68, n) + smoothstep(0.985, 1.0, vn(vec2(p.x * 24.0 + p.y * 6.0, p.y * 420.0), 1e4)) * 0.5 * smoothstep(0.5, 0.7, fbm(p + 0.5, 8.0));
  float drip = exp(-(hi.y - p.y) * 26.0) * smoothstep(0.35, 0.9, vn(vec2(p.x * 128.0, 2.0), 128.0)) ;
  float grime = clamp(drip * 0.8 + smoothstep(0.012, 0.0, d) * 0.5 + smoothstep(0.5, 0.75, fbm(p + 0.7, 5.0)) * 0.5, 0.0, 1.0);
  return vec4(id, clamp(wear, 0.0, 1.0), grime, 0.42 + 0.2 * n + 0.2 * grime - 0.15 * wear); }`,
  mach: /* glsl */ `
float surf(vec2 p){ vec2 lo, hi; float id; panel(p, 0.3, 5.0, lo, hi, id); float d = boxD(p, lo, hi); vec2 s = hi - lo; vec2 u = (p - lo) / s; float k = fract(id * 23.0);
  float h = smoothstep(0.0, 0.007, d) * (0.4 + 0.9 * id);
  float inr = boxD(u, vec2(0.12), vec2(0.88));
  if (k < 0.22) h += 0.35 * (0.5 + 0.5 * sin(p.x * 400.0)) * smoothstep(0.0, 0.03, inr);
  else if (k < 0.4) { vec2 c = vec2(0.5); float r = length((u - c) * s); float R = min(s.x, s.y) * 0.36; h += 0.5 * smoothstep(R, R - 0.006, r) - 0.5 * smoothstep(R * 0.7, R * 0.7 - 0.006, r); for (int i = 0; i < 6; i++){ float a = float(i) * 1.0472; h += bolt((u - c) * s, vec2(cos(a), sin(a)) * R * 0.85, 0.005) * 0.4; } }
  else if (k < 0.55) { vec2 g = fract(p * 64.0) - 0.5; h -= 0.5 * smoothstep(0.32, 0.22, length(g)) * smoothstep(0.0, 0.05, inr); }
  else if (k < 0.7) { float y = fract(u.y * 4.0); h += 0.6 * sqrt(max(0.0, 1.0 - pow(y * 2.0 - 1.0, 2.0))) * smoothstep(0.0, 0.05, inr); }
  else { vec2 cc = abs(u - 0.5); h += 0.35 * smoothstep(0.008, 0.004, length((cc - 0.42) * s)); }
  h += (vn(p * 256.0, 256.0) - 0.5) * 0.06;
  return h * 0.0046; }
vec4 mask(vec2 p){ vec2 lo, hi; float id; panel(p, 0.3, 5.0, lo, hi, id); float d = boxD(p, lo, hi); float n = fbm(p, 10.0);
  float wear = smoothstep(0.007, 0.002, d) * 0.45 * smoothstep(0.5, 0.66, n);
  float grime = clamp(smoothstep(0.02, 0.0, d) * 0.6 + smoothstep(0.48, 0.7, fbm(p + 0.4, 6.0)) * 0.6, 0.0, 1.0);
  return vec4(id, wear, grime, 0.36 + 0.28 * n + 0.2 * grime - 0.12 * wear); }`,
  rock: /* glsl */ `
float surf(vec2 p){ vec2 w = p + 0.03 * vec2(fbm(p, 4.0), fbm(p + 0.37, 4.0)); vec2 c = cells(w, 7.0), c2 = cells(w + 0.13, 24.0);
  float strata = 0.5 + 0.5 * sin((p.y + 0.06 * fbm(p, 3.0)) * 6.28318 * 9.0);
  float h = fbm(p, 6.0) * 1.2 + 0.3 * strata * fbm(p + 0.2, 5.0);
  float ck = smoothstep(0.45, 0.65, fbm(p + 0.44, 3.0)); h += 0.22 * ck * smoothstep(0.0, 0.05, c.x) + 0.05 * smoothstep(0.0, 0.2, c2.x) + 0.16 * vn(p * 90.0, 90.0) + 0.1 * vn(p * 220.0, 220.0);
  // pits
  vec2 g = p * 18.0; vec2 gi = floor(g); vec2 o = h2(mod(gi, 18.0)); float r = 0.1 + 0.28 * h1(mod(gi, 18.0) + 5.0); float dd = length(fract(g) - 0.5 - (o - 0.5) * 0.3); h -= step(0.72, o.x) * 0.22 * smoothstep(r, r * 0.4, dd);
  return h * 0.021; }
vec4 mask(vec2 p){ vec2 w = p + 0.03 * vec2(fbm(p, 4.0), fbm(p + 0.37, 4.0)); vec2 c = cells(w, 7.0); float n = fbm(p, 8.0);
  return vec4(c.y, 0.22 * smoothstep(0.4, 0.8, fbm(p + 0.6, 16.0)), smoothstep(0.05, 0.0, c.x) * 0.3 * smoothstep(0.45, 0.65, fbm(p + 0.44, 3.0)) + smoothstep(0.45, 0.75, fbm(p + 0.2, 4.0)) * 0.6, 0.82 + 0.16 * n); }`,
  worn: /* glsl */ `
float surf(vec2 p){ vec2 q = p * 4.0; vec2 f = fract(q); float d = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) / 4.0; vec2 ci = mod(floor(q), 4.0); float id = h1(ci + 9.0);
  float h = smoothstep(0.0, 0.004, d) * (0.6 + 0.4 * id);
  // tread: short bars, alternately turned
  vec2 t = p * 40.0; vec2 ti = floor(t); vec2 tf = fract(t) - 0.5; float alt = mod(ti.x + ti.y, 2.0); if (alt > 0.5) tf = tf.yx; float bar = smoothstep(0.14, 0.08, abs(tf.x * 0.7 + tf.y * 0.7)) * smoothstep(0.5, 0.36, abs(tf.x - tf.y));
  if (id > 0.35) h += 0.35 * bar * smoothstep(0.012, 0.02, d);
  vec2 cc = abs(f - 0.5); h += 0.4 * smoothstep(0.05, 0.03, length(cc - 0.44));
  float rust = smoothstep(0.52, 0.66, fbm(p + 0.11, 9.0)); h -= rust * 0.3 * (0.4 + vn(p * 128.0, 128.0));
  return h * 0.0045; }
vec4 mask(vec2 p){ vec2 q = p * 4.0; vec2 f = fract(q); float d = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) / 4.0; float n = fbm(p, 10.0); float rust = smoothstep(0.52, 0.66, fbm(p + 0.11, 9.0));
  return vec4(h1(mod(floor(q), 4.0) + 9.0), smoothstep(0.008, 0.0, d) * 0.4 * smoothstep(0.5, 0.66, n), rust * 0.7, 0.5 + 0.3 * n + 0.25 * rust); }`,
  foil: /* glsl */ `
float surf(vec2 p){ vec2 w = p + 0.02 * vec2(fbm(p, 6.0), fbm(p + 0.5, 6.0)); vec2 a = cells(w, 9.0), b = cells(w + 0.21, 22.0), c = cells(w + 0.43, 48.0);
  float quilt = smoothstep(0.0, 0.01, min(abs(fract(p.x * 4.0) - 0.5), abs(fract(p.y * 4.0) - 0.5)) / 4.0 );
  return (a.x * 0.8 + b.x * 0.35 + c.x * 0.16 + quilt * 0.25) * 0.016; }
vec4 mask(vec2 p){ vec2 a = cells(p, 9.0); float n = fbm(p, 8.0); return vec4(a.y, smoothstep(0.6, 0.8, fbm(p + 0.3, 14.0)), smoothstep(0.5, 0.8, n), 0.22 + 0.22 * n); }`,
}
let baked = 0
/** Bakes the next texture set not yet baked (one call, one set: a frame each). True when all are done. */
export function bakeSurfaces(gl: THREE.WebGLRenderer) {
  if (baked >= KINDS.length) return true
  const kind = KINDS[baked++]
  const [ta, tb] = targetsOf(kind)
  const scene = new THREE.Scene()
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const prev = gl.getRenderTarget()
  const auto = gl.shadowMap.autoUpdate
  const need = gl.shadowMap.needsUpdate
  gl.shadowMap.autoUpdate = false
  gl.shadowMap.needsUpdate = false
  for (const [rt, main] of [
    [
      ta,
      `void main(){ float e = 1.0 / ${SIZE}.0; float h = surf(vUv), hx = surf(fract(vUv + vec2(e, 0.0))), hy = surf(fract(vUv + vec2(0.0, e)));
float hb = 0.25 * (surf(fract(vUv + vec2(5.0, 5.0) * e)) + surf(fract(vUv + vec2(-5.0, 5.0) * e)) + surf(fract(vUv + vec2(5.0, -5.0) * e)) + surf(fract(vUv - vec2(5.0, 5.0) * e)));
vec3 n = normalize(vec3(h - hx, h - hy, e)); float cav = clamp(0.5 + (h - hb) * 190.0, 0.0, 1.0);
gl_FragColor = vec4(n.xy * 0.5 + 0.5, cav, clamp(mask(vUv).w, 0.04, 1.0)); }`,
    ],
    [tb, `void main(){ vec4 m = mask(vUv); gl_FragColor = vec4(m.xyz, 1.0); }`],
  ] as const) {
    const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE_COMMON + BAKE[kind] + main, depthTest: false, depthWrite: false, toneMapped: false })
    quad.material = m
    gl.setRenderTarget(rt)
    gl.render(scene, cam)
    m.dispose()
  }
  gl.setRenderTarget(prev)
  gl.shadowMap.autoUpdate = auto
  gl.shadowMap.needsUpdate = need
  quad.geometry.dispose()
  return baked >= KINDS.length
}

// ── The districts' schemes: [accent paint, hull tint, lamp light] (linear) ──
type RGB = [number, number, number]
export const PALETTE: Record<string, [RGB, RGB, RGB]> = {
  city: [[0.13, 0.21, 0.33], [0.93, 0.96, 1.0], [1.0, 0.82, 0.6]],
  command: [[0.05, 0.1, 0.22], [0.88, 0.93, 1.0], [1.0, 0.76, 0.48]],
  observe: [[0.04, 0.2, 0.22], [0.9, 0.98, 0.98], [1.0, 0.74, 0.55]],
  science: [[0.2, 0.36, 0.44], [0.95, 0.98, 1.0], [0.84, 0.94, 1.0]],
  bio: [[0.17, 0.28, 0.13], [0.94, 0.97, 0.9], [0.95, 1.0, 0.76]],
  home: [[0.46, 0.2, 0.08], [1.0, 0.95, 0.87], [1.0, 0.7, 0.4]],
  military: [[0.32, 0.05, 0.035], [0.82, 0.84, 0.88], [0.78, 0.88, 1.0]],
  hangar: [[0.58, 0.25, 0.035], [0.96, 0.96, 0.95], [0.82, 0.9, 1.0]],
  energy: [[0.07, 0.1, 0.27], [0.84, 0.88, 0.98], [1.0, 0.6, 0.3]],
  deep: [[0.2, 0.012, 0.018], [0.5, 0.48, 0.5], [1.0, 0.24, 0.18]],
}
const v3 = (c: RGB) => `vec3(${c.map((x) => x.toFixed(3)).join(',')})`
const SECTORS: [string, number, number][] = [
  ['command', -26, 32],
  ['observe', 32, 106],
  ['science', 106, 152],
  ['bio', 152, 196],
  ['home', 196, 264],
  ['military', 264, 298],
  ['hangar', 298, 334],
]
/** The scheme at (rho, theta°). */
export function paletteAt(rho: number, th: number) {
  if (rho > RINGS.forbidden) return PALETTE.deep
  if (rho > 224) return PALETTE.energy
  if (rho < 104) return PALETTE.city
  const t = th >= 334 ? th - 360 : th
  return PALETTE[SECTORS.find(([, a, b]) => t >= a && t < b)?.[0] ?? 'command']
}
const PALETTE_GLSL = /* glsl */ `
uniform vec3 uPole, uNorth, uEast, uCentre;
varying vec3 vAccent, vTint, vLamp;
void scheme(vec3 w){
  vec3 d = normalize(w - uCentre);
  float rho = acos(clamp(dot(d, uPole), -1.0, 1.0)) * ${R_IN.toFixed(1)};
  float th = degrees(atan(dot(d, uEast), dot(d, uNorth)));
  if (th < -26.0) th += 360.0;
  vAccent = ${v3(PALETTE.city[0])}; vTint = ${v3(PALETTE.city[1])}; vLamp = ${v3(PALETTE.city[2])};
  if (rho > ${RINGS.forbidden.toFixed(1)}) { vAccent = ${v3(PALETTE.deep[0])}; vTint = ${v3(PALETTE.deep[1])}; vLamp = ${v3(PALETTE.deep[2])}; }
  else if (rho > 224.0) { vAccent = ${v3(PALETTE.energy[0])}; vTint = ${v3(PALETTE.energy[1])}; vLamp = ${v3(PALETTE.energy[2])}; }
  else if (rho > 104.0) {
${SECTORS.map(([k, , b], i) => `    ${i ? 'else ' : ''}if (th < ${b.toFixed(1)}) { vAccent = ${v3(PALETTE[k][0])}; vTint = ${v3(PALETTE[k][1])}; vLamp = ${v3(PALETTE[k][2])}; }`).join('\n')}
  }
}`

// ── Lamp pools: row = chamber number, six lamps, two texels each (position, reach; colour) ──
export const LAMPS = 6
const lampData = new Float32Array(LAMPS * 2 * 21 * 4)
const lampTex = new THREE.DataTexture(lampData, LAMPS * 2, 21, THREE.RGBAFormat, THREE.FloatType)
lampTex.needsUpdate = true
export function setLamp(chamber: number, i: number, p: THREE.Vector3, reach: number, c: RGB) {
  const o = (chamber * LAMPS * 2 + i * 2) * 4
  lampData.set([p.x, p.y, p.z, reach, c[0], c[1], c[2], 0], o)
  lampTex.needsUpdate = true
}
/** How lit the hollow is (the director's flicker), and the time. */
export const surfaceUniforms = {
  uPole: { value: new THREE.Vector3(...POLE) },
  uNorth: { value: new THREE.Vector3(...NORTH) },
  uEast: { value: new THREE.Vector3(...EAST) },
  uCentre: { value: CENTRE.clone() },
  uLamps: { value: lampTex },
  uLit: { value: 1 },
  uTime: { value: 0 },
}

type Look = { accent: number; tint: number; bump: number; wear: RGB; grime: RGB; glow: number }
const LOOKS: Record<SurfaceKind, Look> = {
  hull: { accent: 1, tint: 1, bump: 1, wear: [0.5, 0.51, 0.53], grime: [0.2, 0.17, 0.14], glow: 1 },
  mach: { accent: 0.12, tint: 0.3, bump: 0.9, wear: [0.5, 0.5, 0.52], grime: [0.07, 0.06, 0.055], glow: 1 },
  rock: { accent: 0, tint: 0.3, bump: 1.15, wear: [0.6, 0.58, 0.55], grime: [0.12, 0.115, 0.11], glow: 1 },
  worn: { accent: 0.1, tint: 0.2, bump: 0.8, wear: [0.34, 0.33, 0.32], grime: [0.11, 0.065, 0.04], glow: 1 },
  foil: { accent: 0, tint: 0, bump: 0.9, wear: [0.8, 0.7, 0.5], grime: [0.2, 0.12, 0.05], glow: 0.6 },
}
/** Gives a standard material one of the baked surfaces (its meshes need metreUV). */
export function surfaced(m: THREE.MeshStandardMaterial, kind: SurfaceKind, over: Partial<Look> = {}) {
  const L = { ...LOOKS[kind], ...over }
  const [a, b] = targetsOf(kind)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, surfaceUniforms, { uA: { value: a.texture }, uB: { value: b.texture } })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aCh; varying vec2 vM; varying vec3 vSW, vSG; varying float vCh;\n${PALETTE_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 sw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
sw = instanceMatrix * sw;
#endif
vSW = (modelMatrix * sw).xyz; vM = uv; vCh = distance(vSW, cameraPosition) < 75.0 ? aCh : 0.0; scheme(vSW);
vec4 sg = vec4(normal, 0.0);
#ifdef USE_INSTANCING
sg = instanceMatrix * sg;
#endif
vSG = normalize((modelMatrix * sg).xyz);`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uA, uB; uniform highp sampler2D uLamps; uniform float uLit, uTime; uniform vec3 uCentre;
varying vec2 vM; varying vec3 vSW, vSG; varying float vCh; varying vec3 vAccent, vTint, vLamp;
vec4 sA, sB; vec3 sN;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 suv = vM / ${TILE[kind].toFixed(2)};
sA = texture2D(uA, suv); sB = texture2D(uB, suv);
float big = texture2D(uB, suv * 0.137 + 0.31).b; // (the same grime, far larger: no two walls alike)
float id = sB.r;
float up0 = length(vSW - uCentre) - ${R_IN.toFixed(1)};
float wall = smoothstep(0.75, 0.5, abs(dot(vSG, normalize(vSW - uCentre))));
float by = mod(up0 + 8.6, 11.0);                 // a livery band every storey-and-a-half, a pinstripe over it
float bw = fwidth(up0) + 0.004;
float band = wall * (smoothstep(0.0, bw, by) - smoothstep(0.85, 0.85 + bw, by));
float pin = wall * (smoothstep(1.02, 1.02 + bw, by) - smoothstep(1.1, 1.1 + bw, by));
float chip = 1.0 - smoothstep(0.35, 0.75, sB.g);
float acc = clamp(band + step(0.965, id) * 0.6, 0.0, 1.0) * ${L.accent.toFixed(2)} * chip;
float sec = clamp(smoothstep(0.84, 0.845, id) + pin, 0.0, 1.0) * (1.0 - acc) * ${L.accent.toFixed(2)};
diffuseColor.rgb *= mix(vec3(1.0), vTint, ${L.tint.toFixed(2)}) * (0.93 + 0.09 * fract(id * 7.3));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5 + vAccent * 0.2, sec * 0.7);
diffuseColor.rgb = mix(diffuseColor.rgb, vAccent, acc * 0.92);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${L.wear.map((x) => x.toFixed(3)).join(',')}), sB.g * 0.75);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.4 + vec3(${L.grime.map((x) => x.toFixed(3)).join(',')}) * 0.4, clamp(sB.b * 0.5 + big * 0.35, 0.0, 0.85));
diffuseColor.rgb *= mix(0.5, 1.06, smoothstep(0.1, 0.62, sA.b));
// (settled into shade where it meets the ground)
diffuseColor.rgb *= 1.0 - 0.3 * exp(-max(up0, 0.0) * 1.6);`,
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.45 + sA.a), 0.06, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = clamp(metalnessFactor + sB.g * 0.35 - sB.b * 0.15, 0.0, 1.0);`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec2 nxy = (sA.xy * 2.0 - 1.0) * ${L.bump.toFixed(2)};
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vM), s1 = dFdy(vM);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float dt = max(dot(T, T), dot(B, B));
  if (dt > 0.0) normal = normalize(normal + (T * nxy.x + B * nxy.y) / sqrt(dt));
}
sN = inverseTransformDirection(normal, viewMatrix);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 up = normalize(vSW - uCentre);
  vec3 pool = vec3(0.0);
  // the district's uplights: they wash the foot of what stands there
  float fl = max(0.0, 0.55 - dot(sN, up)) * exp(-max(up0, 0.0) / 5.5) * (0.6 + 0.4 * sin(dot(vSW, vec3(0.31, 0.17, 0.23))));
  pool += vLamp * fl * 0.16;
  int ch = int(vCh + 0.01);
  if (ch > 0) for (int i = 0; i < ${LAMPS}; i++) {
    vec4 lp = texelFetch(uLamps, ivec2(i * 2, ch), 0);
    vec3 d = lp.xyz - vSW; float r2 = dot(d, d);
    if (r2 < lp.w * lp.w) {
      float w = 1.0 - r2 / (lp.w * lp.w);
      pool += texelFetch(uLamps, ivec2(i * 2 + 1, ch), 0).rgb * (w * w / (1.0 + r2 * 0.22)) * max(0.0, dot(sN, d) / sqrt(r2 + 1e-3) * 0.85 + 0.15);
    }
  }
  totalEmissiveRadiance += (diffuseColor.rgb * (1.0 - 0.55 * metalnessFactor) + 0.02) * pool * uLit * ${L.glow.toFixed(2)};
}`,
      )
  }
  m.userData.surface = kind
  m.customProgramCacheKey = () => `hm-surface-2-${kind}-${JSON.stringify(over)}`
  return m
}

// ── uv in metres ──
const A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  N = new THREE.Vector3(),
  T = new THREE.Vector3(),
  BT = new THREE.Vector3(),
  UP = new THREE.Vector3(),
  M = new THREE.Vector3()
/**
 * uv in metres on a geometry (made non-indexed): flat faces project onto their own plane with up as v;
 * a round wall (smooth normals about a vertical axis) unrolls. `world`: up is away from the moon's centre.
 */
export function metreUV(g: THREE.BufferGeometry, asWorld?: boolean) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.getAttribute('position') as THREE.BufferAttribute
  if (!n.getAttribute('normal')) n.computeVertexNormals()
  const nn = n.getAttribute('normal') as THREE.BufferAttribute
  const uv = new Float32Array(p.count * 2)
  n.computeBoundingBox()
  const c = n.boundingBox!.getCenter(new THREE.Vector3())
  const world = asWorld ?? c.distanceTo(CENTRE) < 162 // (placed in the world already, or still about its own origin)
  const bs = n.boundingBox!.getSize(new THREE.Vector3())
  const big = Math.max(bs.x, bs.z) > 4.5
  const jit = Math.abs(Math.sin(c.x * 12.9 + c.y * 78.2 + c.z * 37.7) * 43.7) % 5 // (each part's own place on the sheet)
  for (let i = 0; i + 2 < p.count; i += 3) {
    A.fromBufferAttribute(p, i)
    B.fromBufferAttribute(p, i + 1)
    C.fromBufferAttribute(p, i + 2)
    M.copy(A).add(B).add(C).divideScalar(3)
    N.crossVectors(T.copy(B).sub(A), BT.copy(C).sub(A)).normalize()
    if (world) UP.copy(M).sub(CENTRE).normalize()
    else UP.set(0, 1, 0)
    let round = false
    let d = 1
    for (let j = 0; j < 3; j++) d = Math.min(d, nn.getX(i + j) * N.x + nn.getY(i + j) * N.y + nn.getZ(i + j) * N.z)
    const smooth = d < 0.99998 && d > 0.5
    if (!world && smooth && Math.abs(N.y) < 0.75) round = true
    const floor = Math.abs(N.dot(UP)) > 0.9
    if (!world && smooth && big && Math.hypot(M.x, M.z) > 3) {
      // (a dome or a great ring about the chamber's middle: unrolled round it, no seams)
      const a0 = Math.atan2(M.z, M.x)
      for (let j = 0; j < 3; j++) {
        const q = j === 0 ? A : j === 1 ? B : C
        let a = Math.atan2(q.z, q.x) - a0
        if (a > Math.PI) a -= Math.PI * 2
        if (a < -Math.PI) a += Math.PI * 2
        uv[(i + j) * 2] = (a0 + a) * 13.53 // (a whole number of tiles round)
        uv[(i + j) * 2 + 1] = q.y - Math.hypot(q.x, q.z) * 0.8
      }
      continue
    }
    if (world || (smooth && !round)) {
      // (curved, or the size of the world: projected along a fixed axis, so neighbours join up)
      let ax = Math.abs(N.x) > Math.abs(N.y) && Math.abs(N.x) > Math.abs(N.z) ? 0 : Math.abs(N.y) > Math.abs(N.z) ? 1 : 2
      const gnom = world && floor
      if (gnom) ax = Math.abs(UP.x) > Math.abs(UP.y) && Math.abs(UP.x) > Math.abs(UP.z) ? 0 : Math.abs(UP.y) > Math.abs(UP.z) ? 1 : 2
      for (let j = 0; j < 3; j++) {
        const q = j === 0 ? A : j === 1 ? B : C
        if (gnom) q.sub(CENTRE)
        const k = gnom ? R_IN / Math.max(1, Math.abs(q.getComponent(ax))) : 1
        uv[(i + j) * 2] = (ax === 0 ? q.z : q.x) * k + (world ? 0 : jit)
        uv[(i + j) * 2 + 1] = (ax === 1 ? q.z : q.y) * k
      }
      continue
    }
    if (round) {
      const R = Math.hypot(M.x - c.x, M.z - c.z)
      const a0 = Math.atan2(M.z - c.z, M.x - c.x)
      for (let j = 0; j < 3; j++) {
        const q = j === 0 ? A : j === 1 ? B : C
        let a = Math.atan2(q.z - c.z, q.x - c.x) - a0
        if (a > Math.PI) a -= Math.PI * 2
        if (a < -Math.PI) a += Math.PI * 2
        uv[(i + j) * 2] = (a0 + a) * R + jit
        uv[(i + j) * 2 + 1] = q.y
      }
      continue
    }
    if (floor) {
      // (a floor or a ceiling: across x)
      T.set(1, 0, 0)
      T.addScaledVector(N, -T.dot(N))
      if (T.lengthSq() < 0.05) T.set(0, 0, 1).addScaledVector(N, -N.z)
      T.normalize()
    } else T.crossVectors(UP, N).normalize()
    BT.crossVectors(N, T)
    for (let j = 0; j < 3; j++) {
      const q = j === 0 ? A : j === 1 ? B : C
      uv[(i + j) * 2] = q.dot(T) + jit
      uv[(i + j) * 2 + 1] = q.dot(BT)
    }
  }
  n.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return n
}
/** Every mesh under `o` that wears a kit surface: uv in metres, and whose lamps light it. */
export function dressGroup(o: THREE.Object3D, chamber = 0, asWorld?: boolean) {
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh || !(m.material as THREE.Material).userData?.surface) return
    if (m.geometry.userData.metre || m.geometry.morphAttributes.position) return
    let g = done.get(m.geometry)
    if (!g) {
      m.updateWorldMatrix(true, false)
      const e = m.matrixWorld.elements
      g = metreUV(m.geometry, asWorld ?? (!(m as THREE.InstancedMesh).isInstancedMesh && Math.abs(e[12]) + Math.abs(e[13]) + Math.abs(e[14]) < 1e-3))
      g.userData.metre = true
      markChamber(g, chamber)
      done.set(m.geometry, g)
    }
    m.geometry = g
  })
}
export function markChamber(g: THREE.BufferGeometry, n: number) {
  g.setAttribute('aCh', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(n), 1))
}
