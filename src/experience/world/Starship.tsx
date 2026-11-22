import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, groundHeight, PLANET_R } from './planet'
import { SHIP_AT, SHIP_FWD, SHIP_QUAT, SHIP_RIGHT } from './shipPlace'

/**
 * KESTREL HEAVY — the one starship on the moon: a 64 m surface lander set down beside the Skills station
 * (shipPlace.ts) on six legs.
 *
 * Built as a solid: the fuselage is one closed, smooth surface lofted from rounded cross-sections (a
 * superellipse per station along its length: width, floor and roof varying — the flat belly, the raised
 * command deck, the long sloped nose closing to a wedge, the tail closed by its thrust plate); the dorsal
 * spine is a second loft closing at both ends, sunk into the roof; the fuel tanks are capsules sunk into
 * the flanks. Everything else is seated in the surface it stands on (its inner part buried in it, its
 * position worked out from the same section functions), so nothing floats and no seam opens. Livery,
 * bridge windows, portholes, the lit hold, panel seams and the heat-shield tiles under the belly are
 * painted by the hull's shader in the ship's own coordinates — on the surface, not stuck onto it.
 *
 * Ship frame: +z nose, +y up, +x starboard (right); y = 0 is the belly; metres.
 */
const BELLY = 4.2 // m: the belly's height over the ground at the centre
const TAIL = -30,
  NOSE = 32.4

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Half-width, floor, roof and roundness (superellipse exponent) of the fuselage at z. */
function hullSection(z: number) {
  let w = 6 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, z - 16) / 16.5, 2)))
  const b = z > 24 ? 1.8 * Math.pow((z - 24) / 8.4, 2) : 0
  const hump = sstep(6, 10, z) * (1 - sstep(16, 21, z)) * 2.0 // (the command deck)
  let t = (z < 18 ? 11 : 11 - 8.6 * Math.pow(Math.min(1, (z - 18) / 14.4), 1.3)) + hump
  // A chamfer round the tail.
  const k = sstep(TAIL, TAIL + 3, z)
  w *= 0.9 + 0.1 * k
  t = b + (t - b) * (0.92 + 0.08 * k)
  const n = 3.4 - 1.0 * sstep(18, 32, z)
  return { w: Math.max(w, 0.02), b, t: Math.max(t, b + 0.05), n }
}
/** The fuselage's surface at z: its half-width at height y, and its roof's height at x. */
const sideX = (z: number, y: number) => {
  const s = hullSection(z)
  const c = (s.t + s.b) / 2,
    h = (s.t - s.b) / 2
  return s.w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs((y - c) / h), s.n)), 1 / s.n)
}
const roofY = (z: number, x: number) => {
  const s = hullSection(z)
  const c = (s.t + s.b) / 2,
    h = (s.t - s.b) / 2
  return c + h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / s.w), s.n)), 1 / s.n)
}

/** A closed loft: superellipse sections from z0 to z1; both ends closed (a fan to the centre). */
function loft(z0: number, z1: number, rings: number, section: (z: number) => { w: number; b: number; t: number; n: number }, seg = 56) {
  const pos: number[] = []
  const idx: number[] = []
  const cs: number[] = []
  for (let r = 0; r <= rings; r++) {
    // (rings closer together near the ends, where the shape changes fastest)
    const z = z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos((Math.PI * r) / rings))
    const s = section(z)
    const c = (s.t + s.b) / 2,
      h = (s.t - s.b) / 2
    cs.push(c)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const ca = Math.cos(a),
        sa = Math.sin(a)
      pos.push(s.w * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / s.n), c + h * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / s.n), z)
    }
  }
  for (let r = 0; r < rings; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i,
        b = r * seg + ((i + 1) % seg),
        c = (r + 1) * seg + i,
        d = (r + 1) * seg + ((i + 1) % seg)
      idx.push(a, b, c, b, d, c) // (outward: counter-clockwise seen from outside)
    }
  const tube = new THREE.BufferGeometry()
  tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  tube.setIndex(idx)
  tube.computeVertexNormals()
  // The ends: flat caps with their own vertices (a sharp edge, flat shading), facing out along ∓z.
  const cap = (r: number, z: number, out: number) => {
    const cp: number[] = [0, cs[r], z]
    const ci: number[] = []
    for (let i = 0; i < seg; i++) cp.push(pos[(r * seg + i) * 3], pos[(r * seg + i) * 3 + 1], z)
    for (let i = 0; i < seg; i++) {
      const a = 1 + i,
        b = 1 + ((i + 1) % seg)
      if (out > 0) ci.push(0, a, b)
      else ci.push(0, b, a)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: seg + 1 }, () => [0, 0, out]).flat(), 3))
    g.setIndex(ci)
    return g
  }
  const g = mergeGeometries([tube.toNonIndexed(), cap(0, z0, -1).toNonIndexed(), cap(rings, z1, 1).toNonIndexed()])!
  return g
}

type Mat = 'hull' | 'tank' | 'dark' | 'metal' | 'gold' | 'bell' | 'glow'

// ── The hull's shader paints the livery, windows, hold, seams and tiles ──
const SHIP_GLSL = /* glsl */ `
varying vec3 vSP; varying vec3 vSN;
float kH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float kN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(kH(i), kH(i + vec3(1,0,0)), f.x), mix(kH(i + vec3(0,1,0)), kH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(kH(i + vec3(0,0,1)), kH(i + vec3(1,0,1)), f.x), mix(kH(i + vec3(0,1,1)), kH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// Bridge windows (the deck's sloped front), portholes (the crew deck, both flanks), the lit hold (starboard).
float shipWindow(vec3 p, vec3 n) {
  float bridge = step(17.6, p.z) * step(p.z, 21.4) * step(10.4, p.y) * step(p.y, 12.4) * step(0.25, n.z) * step(abs(p.x), 4.2)
    * step(fract(p.x / 0.95 + 0.5), 0.84);
  vec2 q = vec2((fract((p.z + 14.0) / 2.4) - 0.5) * 2.4, p.y - 7.6);
  float port = (1.0 - smoothstep(0.36, 0.4, length(q))) * step(0.8, abs(n.x)) * step(-26.0, p.z) * step(p.z, 13.0);
  return max(bridge, port);
}
float shipHold(vec3 p, vec3 n) {
  return step(0.6, n.x) * step(17.6, p.z) * step(p.z, 20.4) * step(0.5, p.y) * step(p.y, 4.4);
}
float shipRed(vec3 p, vec3 n) {
  float nose = smoothstep(27.0, 27.1, p.z);
  float stripe = (1.0 - step(0.32, abs(p.y - 5.4))) * step(0.6, abs(n.x)) * step(-27.5, p.z) * step(p.z, 15.0);
  return max(nose, stripe);
}
`
function makeMats() {
  const shipShader = (m: THREE.MeshStandardMaterial, key: string, paint: boolean) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position; vSN = normal;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + SHIP_GLSL)
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
{
  vec3 n = normalize(vSN); vec3 an = abs(n);
  vec3 g = vSP / 2.0;
  vec3 cell = floor(g);
  vec3 sp = abs(fract(g) - 0.5);
  float su = an.x > 0.6 ? max(sp.y, sp.z) : an.z > 0.6 ? max(sp.x, sp.y) : max(sp.x, sp.z);
  float seam = smoothstep(0.487, 0.496, su);
  float tone = 0.94 + 0.1 * kH(cell);
  ${
    paint
      ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.11, 0.1), shipRed(vSP, n));
  float tiles = smoothstep(-0.45, -0.7, n.y);
  vec3 tg = abs(fract(vSP / 0.6) - 0.5);
  float tileSeam = smoothstep(0.44, 0.48, max(tg.x, tg.z));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.07, 0.08) * (0.85 + 0.3 * kH(floor(vSP / 0.6))) * (1.0 - 0.5 * tileSeam), tiles);
  float win = shipWindow(vSP, n);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.03, 0.05), win);
  roughnessFactor = mix(roughnessFactor, 0.08, win);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04), shipHold(vSP, n));`
      : ''
  }
  float streak = smoothstep(0.6, 0.92, kN(vec3(vSP.x * 1.3 + vSP.z * 1.3, vSP.y * 0.12, 0.0))) * (1.0 - an.y);
  float dust = (1.0 - smoothstep(0.0, 4.0, vSP.y)) * (0.5 + 0.5 * kN(vSP * 0.8));
  diffuseColor.rgb *= tone * (1.0 - 0.24 * seam) * (1.0 - 0.2 * streak);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.34, 0.31), clamp(dust * 0.45, 0.0, 0.5));
  roughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * kH(cell + 3.0)) + dust * 0.25, 0.0, 1.0);
}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          paint
            ? `#include <emissivemap_fragment>
{
  vec3 n = normalize(vSN);
  totalEmissiveRadiance += vec3(1.0, 0.82, 0.58) * shipWindow(vSP, n) * 1.5 + vec3(1.0, 0.86, 0.66) * shipHold(vSP, n) * 2.4;
}`
            : '#include <emissivemap_fragment>',
        )
    }
    m.customProgramCacheKey = () => key
    return m
  }
  const std = (color: string, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  return {
    hull: shipShader(std('#dedcd6', 0.55, 0.12), 'kh2-hull', true),
    tank: shipShader(std('#d4d2cc', 0.5, 0.18), 'kh2-tank', false),
    dark: shipShader(std('#6e7179', 0.5, 0.45), 'kh2-dark', false),
    metal: Object.assign(std('#a4a8af', 0.35, 0.85), { side: THREE.DoubleSide }), // (the dish is a shell: both faces)
    gold: std('#c99a45', 0.3, 1),
    bell: std('#3a3530', 0.42, 0.9),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.8, 2.2), toneMapped: false }),
  } satisfies Record<Mat, THREE.Material>
}

/** Collects parts per material, then merges them. */
class Kit {
  parts = new Map<Mat, THREE.BufferGeometry[]>()
  add(m: Mat, g: THREE.BufferGeometry, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) {
    g.rotateX(rot[0])
      .rotateY(rot[1])
      .rotateZ(rot[2])
      .translate(...pos)
    const ng = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k)
    const list = this.parts.get(m) ?? []
    list.push(ng)
    this.parts.set(m, list)
  }
  box(m: Mat, w: number, h: number, d: number, pos: [number, number, number], rot?: [number, number, number]) {
    this.add(m, new THREE.BoxGeometry(w, h, d), pos, rot)
  }
  cyl(m: Mat, r1: number, r2: number, h: number, pos: [number, number, number], rot?: [number, number, number], seg = 24) {
    this.add(m, new THREE.CylinderGeometry(r1, r2, h, seg), pos, rot)
  }
  rod(m: Mat, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const d = b.clone().sub(a)
    const g = new THREE.CylinderGeometry(r, r, d.length(), 16)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()))
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.add(m, g)
  }
  ball(m: Mat, p: THREE.Vector3, r: number) {
    this.add(m, new THREE.SphereGeometry(r, 16, 12), [p.x, p.y, p.z])
  }
  merged() {
    return [...this.parts].map(([m, list]) => {
      const g = mergeGeometries(list)!
      list.forEach((x) => x.dispose())
      g.computeBoundingSphere()
      return { m, g }
    })
  }
}

/** A bell nozzle (lathe, with a wall), its throat at the origin, opening toward −z. */
function bell(r: number, len: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    pts.push(new THREE.Vector2(r * (0.32 + 0.68 * Math.pow(t, 0.6)), -len * t))
  }
  for (let i = 16; i >= 0; i--) {
    const t = i / 16
    pts.push(new THREE.Vector2(r * (0.32 + 0.68 * Math.pow(t, 0.6)) - 0.08, -len * t))
  }
  const g = new THREE.LatheGeometry(pts, 48)
  g.rotateX(Math.PI / 2)
  return g
}

let rng = 1
const rnd = () => ((rng = (rng * 16807) % 2147483647) - 1) / 2147483646

/** The ship (legs and ramp apart) in its own frame. */
function buildShip() {
  rng = 11
  const k = new Kit()
  // ── The fuselage: one closed loft, tail plate to nose ──
  k.add('hull', loft(TAIL, NOSE, 120, hullSection))

  // ── The dorsal spine: a second loft, closed at both ends, sunk 0.4 m into the roof ──
  const S0 = -23,
    S1 = 6
  const spine = (z: number) => {
    const e = Math.max(0, Math.min(1, (z - S0) / 3, (S1 - z) / 3))
    const b = roofY(z, 0) - 0.4
    return { w: 2.1 * Math.sqrt(e) + 0.02, b, t: b + 0.45 + 1.25 * Math.sqrt(e), n: 2.8 }
  }
  k.add('hull', loft(S0, S1, 50, spine, 40))
  const spineTop = (z: number) => spine(z).t

  // ── Fuel tanks: capsules sunk into each flank (their inner side 0.5 m inside the hull) ──
  for (const s of [-1, 1]) {
    k.add('tank', new THREE.CapsuleGeometry(2.1, 38, 12, 40), [s * 7.6, 3.4, -5], [Math.PI / 2, 0, 0])
    for (let i = 0; i < 7; i++) k.add('metal', new THREE.TorusGeometry(2.12, 0.09, 8, 48), [s * 7.6, 3.4, -21 + i * 5.4])
    k.cyl('gold', 0.2, 0.2, 34, [s * 7.6, 3.4 + 2.05, -5], [Math.PI / 2, 0, 0], 12)
  }

  // ── On the spine: two sensor domes, two antenna masts, the comms dish on its mast ──
  for (const z of [-18, -4]) k.add('hull', new THREE.SphereGeometry(1.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [0, spineTop(z) - 0.12, z])
  k.cyl('metal', 0.1, 0.05, 6, [0.9, spineTop(0) + 2.6, 0], undefined, 10)
  k.cyl('metal', 0.08, 0.04, 4.4, [-0.9, spineTop(-11) + 2.0, -11], undefined, 10)
  k.cyl('metal', 0.26, 0.3, 2.6, [0, spineTop(3) + 1.1, 3], undefined, 16)
  k.add('metal', new THREE.SphereGeometry(2.2, 32, 10, 0, Math.PI * 2, 0, Math.PI / 3.2), [0, spineTop(3) + 4.6, 3], [Math.PI, 0, 0.35])
  k.cyl('metal', 0.05, 0.05, 1.6, [0.35, spineTop(3) + 3.6, 3], [0, 0, 0.35], 8)

  // ── Radiator wings: hinged on the spine's shoulders, angled up and out ──
  for (const s of [-1, 1]) {
    const a = 0.36
    const hz = -14
    const hinge = new THREE.Vector3(s * 1.5, spineTop(hz) - 0.35, hz)
    k.cyl('dark', 0.42, 0.42, 12.4, [hinge.x, hinge.y, hinge.z], [Math.PI / 2, 0, 0], 16)
    const len = 13
    const cx = hinge.x + s * Math.cos(a) * (len / 2),
      cy = hinge.y + Math.sin(a) * (len / 2)
    k.box('dark', len, 0.22, 12, [cx, cy, hz], [0, 0, s * a])
    for (let i = 0; i < 12; i++) k.box('metal', len - 0.2, 0.3, 0.12, [cx, cy, hz - 5.5 + i * 1.0], [0, 0, s * a])
  }

  // ── Engines: throats out through the tail plate, then the bells ──
  for (const [x, y, r] of [
    [0, 6.4, 3.0],
    [-3.5, 3.0, 2.3],
    [3.5, 3.0, 2.3],
  ]) {
    k.cyl('dark', r * 0.4, r * 0.34, 2.6, [x, y, TAIL - 0.4], [Math.PI / 2, 0, 0], 32)
    k.add('bell', bell(r, r * 2.2), [x, y, TAIL - 1.6])
    k.add('glow', new THREE.CircleGeometry(r * 0.3, 32), [x, y, TAIL - 1.62], [0, Math.PI, 0])
  }
  for (const x of [-4.4, 4.4]) {
    k.cyl('dark', 0.36, 0.32, 1.6, [x, 8.8, TAIL], [Math.PI / 2, 0, 0], 16)
    k.add('bell', bell(0.85, 1.8), [x, 8.8, TAIL - 0.8])
  }
  // RCS quads, seated on the roof's corners near the tail and the nose.
  for (const [x, z] of [
    [4.2, -26],
    [-4.2, -26],
    [3.2, 22],
    [-3.2, 22],
  ]) {
    const y = roofY(z, x)
    k.box('dark', 0.9, 1.0, 0.9, [x, y + 0.2, z])
    k.cyl('bell', 0.08, 0.18, 0.4, [x + Math.sign(x) * 0.5, y + 0.3, z], [0, 0, -Math.sign(x) * (Math.PI / 2)], 10)
    k.cyl('bell', 0.08, 0.18, 0.4, [x, y + 0.3, z + 0.5], [Math.PI / 2, 0, 0], 10)
    k.cyl('bell', 0.08, 0.18, 0.4, [x, y + 0.3, z - 0.5], [-Math.PI / 2, 0, 0], 10)
  }

  // ── Details on the roof and the flanks, each seated in the surface ──
  for (let i = 0; i < 150; i++) {
    const z = -26 + rnd() * 40
    if (rnd() < 0.5) {
      // Roof: clear of the spine, the deck and the radiators' hinges.
      const x = (rnd() < 0.5 ? -1 : 1) * (2.7 + rnd() * 2.2)
      if (z > 5 && z < 21) continue
      const y = roofY(z, x)
      const h = 0.15 + rnd() * 0.45
      if (rnd() < 0.7) k.box(rnd() < 0.5 ? 'dark' : 'tank', 0.4 + rnd() * 1.4, h + 0.3, 0.5 + rnd() * 2.4, [x, y + h / 2 - 0.15, z])
      else k.cyl('metal', 0.22 + rnd() * 0.3, 0.22 + rnd() * 0.3, 1 + rnd() * 2, [x, y + 0.15, z], [Math.PI / 2, 0, 0], 14)
    } else {
      // Flanks, above the tanks (they cover y 1.3–5.5) and off the portholes' row.
      const s = rnd() < 0.5 ? -1 : 1
      const y = 6.4 + rnd() * 3.6
      if (Math.abs(y - 7.6) < 0.7 && z < 13) continue
      const x = sideX(z, y)
      if (x < 1) continue
      const d = 0.12 + rnd() * 0.2
      k.box(rnd() < 0.7 ? 'dark' : 'tank', d + 0.3, 0.3 + rnd() * 1.1, 0.6 + rnd() * 2.4, [s * (x + d / 2 - 0.15), y, z])
    }
  }
  return k
}

/** A leg: hip buried in a tank or the hull, knee out, shock absorber, footpad on the ground. */
function buildLeg(k: Kit, hip: THREE.Vector3, foot: THREE.Vector3, out: THREE.Vector3) {
  const knee = hip.clone().lerp(foot, 0.42).addScaledVector(out, 1.4)
  const ankle = foot.clone().add(new THREE.Vector3(0, 0.75, 0))
  k.rod('metal', hip, knee, 0.34)
  k.rod('dark', knee, ankle, 0.28)
  k.rod('gold', hip.clone().lerp(knee, 0.35), ankle.clone().lerp(knee, 0.35), 0.15)
  k.ball('dark', knee, 0.55)
  k.ball('dark', ankle, 0.42)
  k.cyl('metal', 1.25, 1.45, 0.4, [foot.x, foot.y + 0.2, foot.z], undefined, 32)
  k.cyl('dark', 0.42, 0.55, 0.5, [foot.x, foot.y + 0.6, foot.z], undefined, 16)
}

export function Starship() {
  const mats = useMemo(makeMats, [])
  const built = useMemo(() => {
    const k = buildShip()
    const toShip = SHIP_QUAT.clone().invert()
    // Ground height (ship frame, relative to the belly) at ship-frame (x, z).
    const groundAt = (x: number, z: number) => {
      const w = SHIP_AT.clone().addScaledVector(SHIP_RIGHT, x).addScaledVector(SHIP_FWD, z)
      const d = w.clone().sub(CENTRE).normalize()
      const gp = CENTRE.clone().addScaledVector(d, PLANET_R + groundHeight(w))
      return gp.sub(SHIP_AT).applyQuaternion(toShip).y - BELLY
    }
    // Legs: hips inside the tanks (aft, amidships) or the hull (forward), feet out on the ground.
    const feet: THREE.Vector3[] = []
    for (const { hip, foot } of [
      { hip: [6.8, 2.2, -19], foot: [11.6, -19] },
      { hip: [6.8, 2.2, 4], foot: [11.6, 4] },
      { hip: [3.4, 1.0, 24], foot: [8.4, 24] },
    ])
      for (const s of [-1, 1]) {
        const f = new THREE.Vector3(s * foot[0], groundAt(s * foot[0], foot[1]), foot[1])
        feet.push(f)
        buildLeg(k, new THREE.Vector3(s * hip[0], hip[1], hip[2]), f, new THREE.Vector3(s, 0, 0))
      }
    // The ramp: from the hold (starboard, forward of the tank; its top inside the hull) down to the ground.
    const rz = 19
    const top = new THREE.Vector3(sideX(rz, 1.0) - 0.4, 0.9, rz),
      bot = new THREE.Vector3(13, groundAt(13, rz) + 0.15, rz)
    const len = top.distanceTo(bot)
    const ang = Math.atan2(top.y - bot.y, bot.x - top.x)
    const mid = top.clone().lerp(bot, 0.5)
    k.box('dark', len, 0.3, 2.8, [mid.x, mid.y, mid.z], [0, 0, -ang])
    for (let i = 0; i < 9; i++) {
      const p = top.clone().lerp(bot, (i + 0.5) / 9)
      k.box('metal', 0.18, 0.08, 2.6, [p.x, p.y + 0.18, p.z], [0, 0, -ang])
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const p = top.clone().lerp(bot, (i + 0.5) / 6)
        k.box('glow', 0.16, 0.12, 0.16, [p.x, p.y + 0.22, p.z + s * 1.35], [0, 0, -ang])
      }
    return { parts: k.merged(), feet }
  }, [])
  useEffect(
    () => () => {
      for (const p of built.parts) p.g.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [built, mats],
  )

  // Navigation lights and strobes.
  const nav = useRef<THREE.Group>(null)
  const shipBody = useRef<RapierRigidBody>(null)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __shipBody: shipBody }) // (QA)
  }, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = nav.current
    if (!g) return
    const [red, green, s1, s2] = g.children as THREE.Mesh[]
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.4)
    red.scale.setScalar(pulse)
    green.scale.setScalar(pulse)
    s1.scale.setScalar(t % 1.6 < 0.07 || (t % 1.6 > 0.2 && t % 1.6 < 0.26) ? 1 : 1e-6) // (shrunk, not hidden: precompiled)
    s2.scale.setScalar(t % 2.3 < 0.08 ? 1 : 1e-6)
  })

  const tankNose = -5 + 19 + 2.1 // (the tanks' forward tips)
  return (
    <>
      <group position={SHIP_AT} quaternion={SHIP_QUAT}>
        <group position={[0, BELLY, 0]}>
          {built.parts.map(({ m, g }) => (
            <mesh key={m} geometry={g} material={mats[m]} castShadow={m !== 'glow'} receiveShadow />
          ))}
          <group ref={nav}>
            <mesh position={[-7.6, 3.4, tankNose + 0.05]}>
              <sphereGeometry args={[0.3, 12, 8]} />
              <meshBasicMaterial color={new THREE.Color(5, 0.4, 0.3)} toneMapped={false} />
            </mesh>
            <mesh position={[7.6, 3.4, tankNose + 0.05]}>
              <sphereGeometry args={[0.3, 12, 8]} />
              <meshBasicMaterial color={new THREE.Color(0.4, 5, 1.2)} toneMapped={false} />
            </mesh>
            <mesh position={[0.9, roofY(0, 0) + 1.6 + 5.6, 0]}>
              <sphereGeometry args={[0.24, 10, 8]} />
              <meshBasicMaterial color={new THREE.Color(8, 8, 8)} toneMapped={false} />
            </mesh>
            <mesh position={[0, hullSection(TAIL).t - 0.2, TAIL - 0.1]}>
              <sphereGeometry args={[0.26, 10, 8]} />
              <meshBasicMaterial color={new THREE.Color(8, 8, 8)} toneMapped={false} />
            </mesh>
          </group>
          {/* A work light by the ramp, pooling on the ground. */}
          <pointLight position={[10, 1.8, 19]} color="#ffd9a8" intensity={40} distance={18} decay={2} />
        </group>
      </group>
      {/* Solid: the hull with its tanks, and each leg's foot. The body is given its world place itself (not
          left to a parent group: created before the group's transform had been applied, the hull's collider
          landed at the world's origin — the landing site — and blocked the rover there). */}
      <RigidBody ref={shipBody} type="fixed" colliders={false} position={SHIP_AT.toArray()} quaternion={SHIP_QUAT.toArray() as [number, number, number, number]}>
        <CuboidCollider args={[9.8, 6.0, 31]} position={[0, BELLY + 5.6, 0.6]} />
        {built.feet.map((f, i) => (
          <CuboidCollider key={i} args={[1.5, 2, 1.5]} position={[f.x, BELLY + f.y + 1.5, f.z]} />
        ))}
      </RigidBody>
    </>
  )
}
