import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * The worker rovers' look (experience/workers/Workers.tsx): the model's parts split into the three that move
 * (body, head, wheel) and one shared finish of our own, made in the shader rather than painted on a texture,
 * so it costs no download and reads the same at any size:
 *
 *  - a worker's livery: warm off-white paint on the body and head, the legs and a stripe round the body in its
 *    crew's colour (one per station: TEAM), gunmetal hubs and spokes, a black rubber tyre, a dark glass
 *    screen for a face;
 *  - wear: chipped paint at random down to bare metal, grime in the paint;
 *  - dust: moon dust thick on the tyre and the lower body, thinning upward, settled on what faces up;
 *  - its face: two eyes on the screen in its light's colour (instanced: what it's doing — working, on the road,
 *    scanning, charging), blinking now and then, narrowed to a sweeping scan line while it scans.
 *
 * Per vertex: aPart (which finish), aH (height above the ground in the model, m), aFace (the screen's own
 * coordinates, −1…1). Per instance: aTeam (its crew's colour, its own random), aLight (its light, rgb × level).
 */
export const PART = { paint: 0, screen: 1, dark: 2, tyre: 3, metal: 4, crew: 5, cable: 6, head: 7 } as const

/** Each station's crew colour (the stations' order: content/stations.ts). */
export const TEAM = ['#e8a33d', '#4fb3d9', '#e5533d', '#7bc96f', '#9b7fe0', '#f0d24a', '#3dc9b0', '#e06fa8'].map((c) => new THREE.Color(c))

/** Its light, by what it's doing (fleet.ts `state`): working, on the road, scanning, charging. */
export const LIGHT = [new THREE.Color(0.75, 0.92, 1.0).multiplyScalar(1.6), new THREE.Color(1.0, 0.58, 0.16).multiplyScalar(2.2), new THREE.Color(0.25, 0.95, 1.0).multiplyScalar(3), new THREE.Color(0.35, 1.0, 0.5).multiplyScalar(1.6)]

type Group = 'body' | 'head' | 'wheel'
/** Which group and finish a part of the model is (its node's name, as three cleans it). */
function partOf(raw: string): [Group, number] | null {
  const n = raw.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (n.startsWith('roverheadforward')) return ['head', PART.screen]
  if (n.startsWith('roverheadback')) return ['head', PART.head]
  if (n.startsWith('roverbody')) return ['body', PART.paint]
  if (n.startsWith('cube005') || n.startsWith('plane003')) return ['body', PART.dark]
  if (n.startsWith('wheel001')) return ['wheel', PART.tyre]
  if (n.startsWith('wheel0') || n.startsWith('cylinder')) return ['wheel', PART.metal]
  if (n.startsWith('cube012')) return ['body', PART.metal]
  if (n.startsWith('botleg')) return ['body', PART.crew]
  if (n.startsWith('wire')) return ['body', PART.cable]
  return null
}

export interface WorkerGeometry {
  body: THREE.BufferGeometry
  head: THREE.BufferGeometry
  wheel: THREE.BufferGeometry
  /** in the model (m, ground at y 0, +z forward): the wheel's axle and the head's pivot */
  axle: THREE.Vector3
  neck: THREE.Vector3
  /** the model's height (m) */
  height: number
}

/** Splits the model into body, head (about its neck) and wheel (about its axle); ground at y = 0. */
export function buildWorker(scene: THREE.Object3D, opts: { far?: boolean } = {}): WorkerGeometry {
  scene.updateMatrixWorld(true)
  const parts: { g: THREE.BufferGeometry; group: Group; part: number; name: string }[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const p = partOf(m.name || m.parent?.name || '')
    if (!p) return
    const name = (m.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    // (far off, the spokes are lost in the wheel: left out)
    if (opts.far && p[1] === PART.metal && /^wheel0(0[2-9])/.test(name)) return
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry
    // (as floats: the web copy's are quantised, normalised 16-bit — its node's transform baked into them, they'd clamp)
    const g = new THREE.BufferGeometry()
    for (const k of ['position', 'normal']) {
      const a = src.getAttribute(k)
      const f = new Float32Array(a.count * 3)
      for (let i = 0; i < a.count; i++) {
        f[i * 3] = a.getX(i)
        f[i * 3 + 1] = a.getY(i)
        f[i * 3 + 2] = a.getZ(i)
      }
      g.setAttribute(k, new THREE.BufferAttribute(f, 3))
    }
    g.applyMatrix4(m.matrixWorld)
    g.normalizeNormals()
    parts.push({ g, group: p[0], part: p[1], name })
  })
  const box = new THREE.Box3()
  for (const p of parts) {
    p.g.computeBoundingBox()
    box.union(p.g.boundingBox!)
  }
  const ground = box.min.y
  const tyre = parts.find((p) => p.part === PART.tyre)!.g.boundingBox!
  const axle = new THREE.Vector3(0, (tyre.min.y + tyre.max.y) / 2 - ground, (tyre.min.z + tyre.max.z) / 2)
  const tyreR = (tyre.max.y - tyre.min.y) / 2
  const headBox = new THREE.Box3()
  for (const p of parts) if (p.group === 'head') headBox.union(p.g.boundingBox!)
  const neck = new THREE.Vector3(0, headBox.min.y - ground, (headBox.min.z + headBox.max.z) / 2)
  const screen = parts.find((p) => p.part === PART.screen)?.g.boundingBox
  const v = new THREE.Vector3()
  for (const p of parts) {
    const pos = p.g.attributes.position
    const n = pos.count
    const part = new Float32Array(n)
    const h = new Float32Array(n)
    const face = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i)
      h[i] = v.y - ground
      let k: number = p.part
      // (the wheel's one mesh is tyre and rim: the rim inside 80% of its radius)
      if (k === PART.tyre && Math.hypot(v.y - ground - axle.y, v.z - axle.z) < tyreR * 0.8) k = PART.metal
      part[i] = k
      if (screen && k === PART.screen) {
        face[i * 2] = ((v.x - (screen.min.x + screen.max.x) / 2) / (screen.max.x - screen.min.x)) * 2
        face[i * 2 + 1] = ((v.y - (screen.min.y + screen.max.y) / 2) / (screen.max.y - screen.min.y)) * 2
      }
    }
    p.g.setAttribute('aPart', new THREE.BufferAttribute(part, 1))
    p.g.setAttribute('aH', new THREE.BufferAttribute(h, 1))
    p.g.setAttribute('aFace', new THREE.BufferAttribute(face, 2))
    p.g.translate(0, -ground, 0)
  }
  const merge = (gs: THREE.BufferGeometry[], at: THREE.Vector3) => {
    const g = mergeGeometries(gs, false)!
    g.translate(-at.x, -at.y, -at.z)
    g.computeBoundingSphere()
    return g
  }
  const zero = new THREE.Vector3()
  const of = (k: Group) => parts.filter((p) => p.group === k).map((p) => p.g)
  if (opts.far) {
    const all = merge(
      parts.map((p) => p.g),
      zero,
    )
    return { body: all, head: all, wheel: all, axle, neck, height: box.max.y - ground }
  }
  return { body: merge(of('body'), zero), head: merge(of('head'), neck), wheel: merge(of('wheel'), axle), axle, neck, height: box.max.y - ground }
}

/**
 * The shared finish (one program for every worker, near and far). With `moods` (the mini workers:
 * experience/minis/Minis.tsx), a per-instance aMood (mood, talking 0…1) picks the eyes' shape: calm, happy (^ ^),
 * surprised (wide and round), sleepy (half shut), cross (slanted), rapt (half shut, glowing), talking (a mouth
 * moving under the eyes), red (the hall at night: wide and red).
 */
export function workerMaterial(opts: { moods?: boolean } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 })
  if (opts.moods) m.defines = { MOODS: '' }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aPart;
attribute float aH;
attribute vec2 aFace;
attribute vec4 aTeam;
attribute vec4 aLight;
#ifdef MOODS
attribute vec2 aMood;
varying vec2 vMood;
#endif
varying float vPart;
varying float vH;
varying vec2 vFace;
varying vec3 vObj;
varying vec3 vObjN;
varying vec4 vTeam;
varying vec4 vLight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vPart = aPart; vH = aH; vFace = aFace; vObj = position; vObjN = normal; vTeam = aTeam; vLight = aLight;
#ifdef MOODS
vMood = aMood;
#endif`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
varying float vPart;
varying float vH;
varying vec2 vFace;
varying vec3 vObj;
varying vec3 vObjN;
varying vec4 vTeam;
varying vec4 vLight;
#ifdef MOODS
varying vec2 vMood;
#endif
float wHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float wFbm(vec3 x) { return 0.5 * wNoise(x) + 0.3 * wNoise(x * 2.03) + 0.2 * wNoise(x * 4.1); }
float wRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float wRough;
float wMetal;
vec3 wGlow;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  int part = int(vPart + 0.5);
  float seed = vTeam.w * 37.0;
  vec3 p = vObj + seed;
  float n1 = wFbm(p * 9.0), n3 = wFbm(p * 3.0 + 5.0);
  vec3 paint = vec3(0.80, 0.79, 0.75);
  vec3 base = paint;
  wRough = 0.42; wMetal = 0.0; wGlow = vec3(0.0);
  bool painted = false;
  if (part == 0 || part == 7) {
    painted = true;
    // the crew's stripe round the head
    if (part == 7 && abs(vH - 1.16) < 0.022 && abs(vObjN.y) < 0.5) base = vTeam.rgb * 0.85;
  } else if (part == 1) {
    // the face: a bezel painted as the head, the screen dark glass with two eyes in its light
    vec2 f = vFace;
    float inScreen = step(wRound(f, vec2(0.84, 0.78), 0.18), 0.0) * step(0.6, vObjN.z);
    if (inScreen > 0.5) {
      base = vec3(0.02, 0.025, 0.03); wRough = 0.12; wMetal = 0.3;
      float scanMode = step(2.5, vLight.a);
      float blink = step(0.985, fract(uTime * 0.23 + vTeam.w * 7.0));
      float eh = mix(0.30, 0.07, max(blink, scanMode * 0.8));
      float eyes = min(wRound(f - vec2(-0.38, 0.08), vec2(0.17, eh), 0.07), wRound(f - vec2(0.38, 0.08), vec2(0.17, eh), 0.07));
#ifdef MOODS
      int md = int(vMood.x + 0.5);
      vec2 l = f - vec2(-0.38, 0.08), r = f - vec2(0.38, 0.08);
      if (md == 1) {
        // happy: two arcs, ^ ^
        float al = abs(length(l - vec2(0.0, -0.12)) - 0.2) - 0.05, ar = abs(length(r - vec2(0.0, -0.12)) - 0.2) - 0.05;
        eyes = max(min(al, ar), -(f.y - 0.0));
      } else if (md == 2) {
        // surprised: wide and round
        eyes = min(length(l) - 0.24, length(r) - 0.24);
      } else if (md == 3 || md == 5) {
        // sleepy, rapt: half shut
        eyes = min(wRound(l + vec2(0.0, 0.1), vec2(0.17, 0.05), 0.05), wRound(r + vec2(0.0, 0.1), vec2(0.17, 0.05), 0.05));
      } else if (md == 4) {
        // cross: the brows slanted in
        eyes = max(eyes, max(l.y - 0.1 + l.x * 0.7, r.y - 0.1 - r.x * 0.7));
      } else if (md == 7) {
        eyes = min(length(l) - 0.2, length(r) - 0.2);
      }
      // talking: a mouth that opens and closes
      float mouthOpen = vMood.y * (0.5 + 0.5 * sin(uTime * 17.0 + vTeam.w * 40.0));
      eyes = min(eyes, wRound(f - vec2(0.0, -0.48), vec2(0.2, 0.02 + 0.09 * mouthOpen), 0.04) + (vMood.y > 0.05 ? 0.0 : 9.0));
#endif
      float lit = 1.0 - smoothstep(-0.01, 0.03, eyes);
      // scanning: a line sweeping down the screen as well
      float line = scanMode * (1.0 - smoothstep(0.0, 0.06, abs(f.y - (fract(uTime * 0.9 + vTeam.w) * 1.6 - 0.8)))) * 0.5;
      float level = vLight.a - scanMode * 3.0;
      wGlow = vLight.rgb * (lit + line) * level + vLight.rgb * 0.012 * level;
    } else painted = true;
  } else if (part == 2) { base = vec3(0.07, 0.075, 0.08); wRough = 0.55; }
  else if (part == 3) { base = vec3(0.045, 0.045, 0.05); wRough = 0.88; }
  else if (part == 4) { base = vec3(0.42, 0.43, 0.45); wRough = 0.34; wMetal = 0.85; }
  else if (part == 5) { base = vTeam.rgb * 0.8; wRough = 0.45; painted = true; }
  else if (part == 6) { base = vec3(0.05); wRough = 0.6; }
  if (painted) {
    // grime in the paint, and chips down to the bare metal
    base *= 0.86 + 0.16 * n3;
    float chip = smoothstep(0.80, 0.84, wNoise(p * 75.0) * 0.55 + wFbm(p * 6.0) * 0.55);
    base = mix(base, vec3(0.36, 0.37, 0.39), chip);
    wMetal = mix(wMetal, 0.8, chip);
    wRough = mix(wRough, 0.38, chip);
  }
  // moon dust: thick low down and on the tyre, thinning upward; settled on what faces up
  float dust = pow(clamp((0.62 - vH) / 0.62, 0.0, 1.0), 1.4) * 0.8 + pow(max(vObjN.y, 0.0), 3.0) * 0.35;
  dust *= (0.55 + 0.9 * n1) * (0.6 + 0.5 * fract(seed * 3.1));
  dust = clamp(dust, 0.0, 0.9) * (part == 1 ? 0.15 : 1.0);
  base = mix(base, vec3(0.43, 0.41, 0.385), dust);
  wRough = mix(wRough, 0.95, dust);
  wMetal = mix(wMetal, 0.0, dust);
  diffuseColor.rgb = base;
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = wRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = wMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += wGlow;')
  }
  m.customProgramCacheKey = () => 'worker-rover-1' + (opts.moods ? '-moods' : '')
  return m
}

/** The shader's clock (s). */
export const time = { value: 0 }
