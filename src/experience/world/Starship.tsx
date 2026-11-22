import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, groundHeight, PLANET_R } from './planet'
import { SHIP_AT, SHIP_FWD, SHIP_QUAT, SHIP_RIGHT } from './shipPlace'
import { skyFrame } from './skyFrame'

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
uniform float uShipT;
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
// How lit a window is now: the bridge always; each cabin's porthole on or off as the crew move about (a few
// change every few seconds), the occasional one flickering.
float shipLit(vec3 p, vec3 n) {
  float bridge = step(17.6, p.z) * step(10.4, p.y);
  float id = floor((p.z + 14.0) / 2.4);
  float side = sign(p.x);
  float k = floor(uShipT / 9.0 + kH(vec3(id, side, 1.0)) * 4.0);
  float on = step(0.3, kH(vec3(id, side, k)));
  float flick = step(0.97, kH(vec3(id, side, 7.0))) * (0.6 + 0.4 * sin(uShipT * 31.0 + id));
  return shipWindow(p, n) * max(bridge, max(on * (0.85 + 0.15 * sin(uShipT * 0.7 + id)), flick) * 0.95 + 0.05);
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
/** The ship's clock (seconds), shared by its materials. */
const shipTime = { value: 0 }

function makeMats() {
  const shipShader = (m: THREE.MeshStandardMaterial, key: string, paint: boolean) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShipT = shipTime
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
  totalEmissiveRadiance += vec3(1.0, 0.82, 0.58) * shipLit(vSP, n) * 1.6 + vec3(1.0, 0.86, 0.66) * shipHold(vSP, n) * (2.2 + 0.2 * sin(uShipT * 1.3));
}`
            : '#include <emissivemap_fragment>',
        )
    }
    m.customProgramCacheKey = () => key
    return m
  }
  const std = (color: string, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  return {
    hull: shipShader(std('#dedcd6', 0.55, 0.12), 'kh3-hull', true),
    tank: shipShader(std('#d4d2cc', 0.5, 0.18), 'kh3-tank', false),
    dark: shipShader(std('#6e7179', 0.5, 0.45), 'kh3-dark', false),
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
  cyl(m: Mat, r1: number, r2: number, h: number, pos: [number, number, number], rot?: [number, number, number], seg = 40) {
    this.add(m, new THREE.CylinderGeometry(r1, r2, h, seg), pos, rot)
  }
  rod(m: Mat, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const d = b.clone().sub(a)
    const g = new THREE.CylinderGeometry(r, r, d.length(), 28)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()))
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.add(m, g)
  }
  ball(m: Mat, p: THREE.Vector3, r: number) {
    this.add(m, new THREE.SphereGeometry(r, 32, 20), [p.x, p.y, p.z])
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
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    pts.push(new THREE.Vector2(r * (0.32 + 0.68 * Math.pow(t, 0.6)), -len * t))
  }
  for (let i = 32; i >= 0; i--) {
    const t = i / 32
    pts.push(new THREE.Vector2(r * (0.32 + 0.68 * Math.pow(t, 0.6)) - 0.08, -len * t))
  }
  const g = new THREE.LatheGeometry(pts, 96)
  g.rotateX(Math.PI / 2)
  return g
}

let rng = 1
const rnd = () => ((rng = (rng * 16807) % 2147483647) - 1) / 2147483646

/**
 * The ship in its own frame: the static structure, and the assemblies that move (each built about its own
 * pivot): the comms dish (azimuth, then elevation), the two radiator wings (about their hinges), the three
 * main engine bells (gimballing about their throats), the radar on the aft dome (spinning).
 */
function buildShip() {
  rng = 11
  const k = new Kit()
  const S0 = -23,
    S1 = 6
  const spine = (z: number) => {
    const e = Math.max(0, Math.min(1, (z - S0) / 3, (S1 - z) / 3))
    const b = roofY(z, 0) - 0.4
    return { w: 2.1 * Math.sqrt(e) + 0.02, b, t: b + 0.45 + 1.25 * Math.sqrt(e), n: 2.8 }
  }
  const spineTop = (z: number) => spine(z).t

  // ── The fuselage and spine: closed lofts, densely sectioned ──
  k.add('hull', loft(TAIL, NOSE, 280, hullSection, 128))
  k.add('hull', loft(S0, S1, 120, spine, 72))

  // ── Fuel tanks, sunk into the flanks: bands, a conduit along the top, valves and boil-off vents ──
  for (const s of [-1, 1]) {
    k.add('tank', new THREE.CapsuleGeometry(2.1, 38, 24, 96), [s * 7.6, 3.4, -5], [Math.PI / 2, 0, 0])
    for (let i = 0; i < 7; i++) k.add('metal', new THREE.TorusGeometry(2.12, 0.09, 16, 96), [s * 7.6, 3.4, -21 + i * 5.4])
    k.cyl('gold', 0.2, 0.2, 34, [s * 7.6, 3.4 + 2.05, -5], [Math.PI / 2, 0, 0], 20)
    for (const z of [-19, -2, 11]) {
      // A valve on the conduit: a block, a wheel, a short riser into the tank.
      k.box('dark', 0.7, 0.5, 0.9, [s * 7.6, 5.75, z])
      k.add('metal', new THREE.TorusGeometry(0.28, 0.05, 10, 32), [s * 7.6, 6.1, z], [Math.PI / 2, 0, 0])
      k.cyl('metal', 0.1, 0.1, 0.5, [s * 7.6, 5.9, z], undefined, 16)
    }
    // Boil-off vents: short stacks on the tanks' tops, fore and aft (they puff: VENTS below).
    for (const z of [-22, 12]) {
      k.cyl('dark', 0.22, 0.26, 0.9, [s * 8.2, 5.6, z], undefined, 24)
      k.cyl('metal', 0.28, 0.28, 0.08, [s * 8.2, 6.05, z], undefined, 24)
    }
  }

  // ── On the spine: two sensor domes, two antenna masts, the dish's mast ──
  for (const z of [-18, -4]) k.add('hull', new THREE.SphereGeometry(1.0, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), [0, spineTop(z) - 0.12, z])
  k.cyl('metal', 0.1, 0.05, 6, [0.9, spineTop(0) + 2.6, 0], undefined, 16)
  k.cyl('metal', 0.08, 0.04, 4.4, [-0.9, spineTop(-11) + 2.0, -11], undefined, 16)
  for (let i = 0; i < 5; i++) k.cyl('metal', 0.03, 0.03, 0.7 - i * 0.1, [0.9, spineTop(0) + 0.8 + i * 1.0, 0], [0, 0, Math.PI / 2], 8) // (the mast's crossbars)
  k.cyl('metal', 0.26, 0.3, 2.6, [0, spineTop(3) + 1.1, 3], undefined, 24)
  k.cyl('dark', 0.45, 0.45, 0.5, [0, spineTop(3) + 2.45, 3], undefined, 32) // (the dish's azimuth bearing)

  // ── Radiator hinges (the wings themselves move: built below) ──
  for (const s of [-1, 1]) k.cyl('dark', 0.42, 0.42, 12.4, [s * 1.5, spineTop(-14) - 0.35, -14], [Math.PI / 2, 0, 0], 24)

  // ── The thrust plate's fittings: the engine mounts (the bells move) and verniers ──
  for (const [x, y, r] of MAINS) {
    k.cyl('dark', r * 0.5, r * 0.5, 0.5, [x, y, TAIL - 0.2], [Math.PI / 2, 0, 0], 48) // (the mount ring)
    for (let i = 0; i < 6; i++) {
      // Gimbal actuators: struts from the plate to the bell's throat, round it.
      const a = (i / 6) * Math.PI * 2
      k.rod(
        'gold',
        new THREE.Vector3(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, TAIL - 0.3),
        new THREE.Vector3(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, TAIL - 1.5),
        0.07,
      )
    }
  }
  for (const x of [-4.4, 4.4]) {
    k.cyl('dark', 0.36, 0.32, 1.6, [x, 8.8, TAIL], [Math.PI / 2, 0, 0], 24)
    k.add('bell', bell(0.85, 1.8), [x, 8.8, TAIL - 0.8])
  }
  // RCS quads, seated on the roof's corners near the tail and the nose.
  for (const [x, z] of RCS) {
    const y = roofY(z, x)
    k.box('dark', 0.9, 1.0, 0.9, [x, y + 0.2, z])
    k.cyl('bell', 0.08, 0.18, 0.4, [x + Math.sign(x) * 0.5, y + 0.3, z], [0, 0, -Math.sign(x) * (Math.PI / 2)], 16)
    k.cyl('bell', 0.08, 0.18, 0.4, [x, y + 0.3, z + 0.5], [Math.PI / 2, 0, 0], 16)
    k.cyl('bell', 0.08, 0.18, 0.4, [x, y + 0.3, z - 0.5], [-Math.PI / 2, 0, 0], 16)
  }

  // ── Conduits along both flanks, following the hull's curve (tubes on the surface) ──
  for (const s of [-1, 1])
    for (const [y, r, m] of [
      [9.2, 0.12, 'gold'],
      [9.6, 0.08, 'metal'],
      [6.6, 0.1, 'metal'],
    ] as [number, number, Mat][]) {
      const pts: THREE.Vector3[] = []
      for (let z = -27; z <= 12; z += 1) pts.push(new THREE.Vector3(s * (sideX(z, y) + r * 0.6), y, z))
      k.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 10))
      // Clamps holding them.
      for (let z = -25; z <= 11; z += 4) k.box('dark', 0.25, r * 3, 0.2, [s * (sideX(z, y) + 0.05), y, z])
    }

  // ── Hatches, panels, vents, tanks and boxes over the roof and the flanks, each seated in its surface ──
  for (let i = 0; i < 520; i++) {
    const z = -26 + rnd() * 40
    if (rnd() < 0.5) {
      const x = (rnd() < 0.5 ? -1 : 1) * (2.7 + rnd() * 2.2)
      if (z > 5 && z < 21) continue
      if (Math.abs(z + 14) < 6.8 && Math.abs(x) < 3.2) continue // (the radiators' hinges)
      const y = roofY(z, x)
      const h = 0.1 + rnd() * 0.4
      const kind = rnd()
      if (kind < 0.55) k.box(rnd() < 0.5 ? 'dark' : 'tank', 0.3 + rnd() * 1.2, h + 0.3, 0.4 + rnd() * 2, [x, y + h / 2 - 0.15, z])
      else if (kind < 0.75) k.cyl('metal', 0.18 + rnd() * 0.3, 0.18 + rnd() * 0.3, 0.8 + rnd() * 2, [x, y + 0.12, z], [Math.PI / 2, 0, 0], 24)
      else if (kind < 0.9)
        k.cyl('dark', 0.25 + rnd() * 0.35, 0.3 + rnd() * 0.35, 0.3 + rnd() * 0.3, [x, y + 0.05, z], undefined, 28) // (vents, hatches)
      else k.add('hull', new THREE.SphereGeometry(0.3 + rnd() * 0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [x, y - 0.05, z]) // (sensor blisters)
    } else {
      const s = rnd() < 0.5 ? -1 : 1
      const y = 6.0 + rnd() * 4.2
      if (Math.abs(y - 7.6) < 0.7 && z < 13) continue
      if (Math.abs(y - 9.4) < 0.4 || Math.abs(y - 6.6) < 0.3) continue // (the conduits)
      const x = sideX(z, y)
      if (x < 1 || z < -21 || z > 11) continue // (clear of the tapering ends, where a box would overhang)
      const d = 0.1 + rnd() * 0.18
      k.box(rnd() < 0.7 ? 'dark' : 'tank', d + 0.3, 0.25 + rnd() * 1.0, 0.5 + rnd() * 2.2, [s * (x + d / 2 - 0.15), y, z])
    }
  }

  // ── The moving assemblies (each in its pivot's frame) ──
  // The dish: a parabolic bowl opening +y on a short yoke, its feed on struts, at the bearing's top.
  const dish = new Kit()
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const r = (i / 24) * 2.2
    prof.push(new THREE.Vector2(r, (r * r) / (4 * 1.4)))
  }
  dish.add('metal', new THREE.LatheGeometry(prof, 96), [0, 0.5, 0])
  dish.add('metal', new THREE.TorusGeometry(2.2, 0.05, 10, 96), [0, 0.5 + (2.2 * 2.2) / 5.6, 0], [Math.PI / 2, 0, 0])
  dish.cyl('dark', 0.3, 0.3, 0.6, [0, 0.3, 0], undefined, 24)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    dish.rod('metal', new THREE.Vector3(Math.cos(a) * 1.9, 0.5 + (1.9 * 1.9) / 5.6, Math.sin(a) * 1.9), new THREE.Vector3(0, 1.9, 0), 0.035)
  }
  dish.ball('dark', new THREE.Vector3(0, 1.9, 0), 0.16)
  const dishYoke = new Kit() // (turns in azimuth only)
  dishYoke.box('dark', 1.2, 0.35, 0.6, [0, 0.15, 0])
  for (const x of [-0.5, 0.5]) dishYoke.box('dark', 0.15, 0.8, 0.5, [x, 0.55, 0])

  // The radiator wings: a panel 13 m out along +x (built for starboard, mirrored for port), ribbed.
  const wing = (s: number) => {
    const w = new Kit()
    const len = 13
    w.box('dark', len, 0.22, 12, [s * (len / 2 + 0.3), 0, 0])
    for (let i = 0; i < 24; i++) w.box('metal', len - 0.3, 0.28, 0.08, [s * (len / 2 + 0.3), 0, -5.75 + i * 0.5])
    w.box('metal', 0.3, 0.32, 12.1, [s * (len + 0.25), 0, 0]) // (the edge spar)
    return w
  }
  // A main engine's bell (its throat at the pivot), and the glow inside it.
  const bellKit = (r: number) => {
    const b = new Kit()
    b.cyl('dark', r * 0.4, r * 0.34, 1.4, [0, 0, 0.4], [Math.PI / 2, 0, 0], 48)
    b.add('bell', bell(r, r * 2.2), [0, 0, -0.3])
    b.add('glow', new THREE.CircleGeometry(r * 0.3, 48), [0, 0, -0.32], [0, Math.PI, 0])
    return b
  }
  // The radar: a slotted bar antenna on a short pedestal, spinning.
  const radar = new Kit()
  radar.cyl('dark', 0.12, 0.16, 0.5, [0, 0.25, 0], undefined, 16)
  radar.box('metal', 2.4, 0.3, 0.12, [0, 0.6, 0])
  for (let i = 0; i < 9; i++) radar.box('dark', 0.12, 0.18, 0.14, [-1 + i * 0.25, 0.6, 0.02])

  return {
    k,
    dish: { yoke: dishYoke, bowl: dish, at: new THREE.Vector3(0, spineTop(3) + 2.7, 3) },
    wings: [-1, 1].map((s) => ({ s, kit: wing(s), at: new THREE.Vector3(s * 1.5, spineTop(-14) - 0.35, -14) })),
    bells: MAINS.map(([x, y, r]) => ({ kit: bellKit(r), at: new THREE.Vector3(x, y, TAIL - 1.3) })),
    radar: { kit: radar, at: new THREE.Vector3(0, spineTop(-18) - 0.12 + 1.0, -18) },
  }
}
const MAINS: [number, number, number][] = [
  [0, 6.4, 3.0],
  [-3.5, 3.0, 2.3],
  [3.5, 3.0, 2.3],
]
const RCS: [number, number][] = [
  [4.2, -26],
  [-4.2, -26],
  [3.2, 22],
  [-3.2, 22],
]
/** Where gas vents from (ship frame) and which way it goes: the tanks' boil-off stacks (up), the RCS jets (out). */
const VENTS: { p: [number, number, number]; d: [number, number, number]; kind: 'boil' | 'rcs' }[] = [
  ...[-1, 1].flatMap((s) =>
    [-22, 12].map((z) => ({ p: [s * 8.2, 6.15, z] as [number, number, number], d: [0, 1, 0] as [number, number, number], kind: 'boil' as const })),
  ),
  ...RCS.map(([x, z]) => ({
    p: [x + Math.sign(x) * 0.75, roofY(z, x) + 0.3, z] as [number, number, number],
    d: [Math.sign(x), 0.15, 0] as [number, number, number],
    kind: 'rcs' as const,
  })),
]

/** A leg: hip buried in a tank or the hull, knee out, shock absorber, footpad on the ground. */
function buildLeg(k: Kit, hip: THREE.Vector3, foot: THREE.Vector3, out: THREE.Vector3) {
  const knee = hip.clone().lerp(foot, 0.42).addScaledVector(out, 1.4)
  const ankle = foot.clone().add(new THREE.Vector3(0, 0.75, 0))
  k.rod('metal', hip, knee, 0.34)
  k.rod('dark', knee, ankle, 0.28)
  k.rod('gold', hip.clone().lerp(knee, 0.35), ankle.clone().lerp(knee, 0.35), 0.15)
  k.rod('metal', hip.clone().lerp(knee, 0.2), knee.clone().lerp(ankle, 0.3), 0.06) // (a hydraulic line)
  k.ball('dark', knee, 0.55)
  k.ball('dark', ankle, 0.42)
  k.cyl('metal', 1.25, 1.45, 0.4, [foot.x, foot.y + 0.2, foot.z], undefined, 64)
  k.cyl('dark', 0.42, 0.55, 0.5, [foot.x, foot.y + 0.6, foot.z], undefined, 24)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.box('dark', 0.12, 0.25, 0.5, [foot.x + Math.cos(a) * 1.1, foot.y + 0.5, foot.z + Math.sin(a) * 1.1], [0, -a, 0]) // (the pad's ribs)
  }
}

/** Gas puffs: a small pool of soft points, each born at a vent and expanding out and fading (vacuum: fast and brief). */
const PUFFS = 600
function makePuffs() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3))
  g.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(PUFFS), 1))
  const m = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute float aLife; varying float vL; uniform float uPx;
void main() { vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = aLife <= 0.0 ? 0.0 : uPx * (0.4 + 2.6 * (1.0 - aLife)) * 720.0 / -mv.z; }`,
    fragmentShader: `varying float vL;
void main() { if (vL <= 0.0) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(vec3(0.92, 0.95, 1.0) * exp(-r * 2.5) * vL * vL * 0.2, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const p = new THREE.Points(g, m)
  p.frustumCulled = false
  return { points: p, vel: new Float32Array(PUFFS * 3), next: 0 }
}

export function Starship() {
  const mats = useMemo(makeMats, [])
  const built = useMemo(() => {
    const ship = buildShip()
    const k = ship.k
    const toShip = SHIP_QUAT.clone().invert()
    const groundAt = (x: number, z: number) => {
      const w = SHIP_AT.clone().addScaledVector(SHIP_RIGHT, x).addScaledVector(SHIP_FWD, z)
      const d = w.clone().sub(CENTRE).normalize()
      const gp = CENTRE.clone().addScaledVector(d, PLANET_R + groundHeight(w))
      return gp.sub(SHIP_AT).applyQuaternion(toShip).y - BELLY
    }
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
    // The ramp, from inside the hold down to the ground; its edge lights are separate (they chase).
    const rz = 19
    const top = new THREE.Vector3(sideX(rz, 1.0) - 0.4, 0.9, rz),
      bot = new THREE.Vector3(13, groundAt(13, rz) + 0.15, rz)
    const len = top.distanceTo(bot)
    const ang = Math.atan2(top.y - bot.y, bot.x - top.x)
    const mid = top.clone().lerp(bot, 0.5)
    k.box('dark', len, 0.3, 2.8, [mid.x, mid.y, mid.z], [0, 0, -ang])
    for (let i = 0; i < 12; i++) {
      const p = top.clone().lerp(bot, (i + 0.5) / 12)
      k.box('metal', 0.14, 0.08, 2.6, [p.x, p.y + 0.18, p.z], [0, 0, -ang])
    }
    for (const s of [-1, 1]) k.box('metal', len, 0.18, 0.12, [mid.x, mid.y + 0.25, mid.z + s * 1.38], [0, 0, -ang]) // (the rails)
    const rampLights: THREE.Vector3[] = []
    for (let i = 0; i < 8; i++)
      for (const s of [-1, 1]) {
        const p = top.clone().lerp(bot, (i + 0.5) / 8)
        rampLights.push(new THREE.Vector3(p.x, p.y + 0.38, p.z + s * 1.38))
      }
    return {
      parts: k.merged(),
      feet,
      rampLights,
      ramp: { mid, len, ang },
      dish: { yoke: ship.dish.yoke.merged(), bowl: ship.dish.bowl.merged(), at: ship.dish.at },
      wings: ship.wings.map((w) => ({ s: w.s, parts: w.kit.merged(), at: w.at })),
      bells: ship.bells.map((b) => ({ parts: b.kit.merged(), at: b.at })),
      radar: { parts: ship.radar.kit.merged(), at: ship.radar.at },
    }
  }, [])
  const puffs = useMemo(makePuffs, [])
  const rampMats = useMemo(() => built.rampLights.map(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 2), toneMapped: false })), [built])
  useEffect(
    () => () => {
      const all = [
        ...built.parts,
        ...built.dish.yoke,
        ...built.dish.bowl,
        ...built.radar.parts,
        ...built.wings.flatMap((w) => w.parts),
        ...built.bells.flatMap((b) => b.parts),
      ]
      for (const p of all) p.g.dispose()
      for (const m of Object.values(mats)) m.dispose()
      for (const m of rampMats) m.dispose()
      puffs.points.geometry.dispose()
      ;(puffs.points.material as THREE.Material).dispose()
    },
    [built, mats, rampMats, puffs],
  )

  const nav = useRef<THREE.Group>(null)
  const dishAz = useRef<THREE.Group>(null)
  const dishEl = useRef<THREE.Group>(null)
  const wings = useRef<(THREE.Group | null)[]>([])
  const bells = useRef<(THREE.Group | null)[]>([])
  const radar = useRef<THREE.Group>(null)
  const st = useRef({ az: 0, azV: 0, el: 1.2, elV: 0, scan: 0, wing: [0.36, 0.36], nextVent: 3, rcsBurst: 0 })
  const toShip = useMemo(() => SHIP_QUAT.clone().invert(), [])
  const v = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock, gl }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    shipTime.value = t
    const s = st.current

    // Lights: nav lights steady with a slow pulse; the strobes' double flash; the mast beacon's slow red blink.
    const g = nav.current
    if (g) {
      const [red, green, s1, s2, beacon] = g.children as THREE.Mesh[]
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.4)
      red.scale.setScalar(pulse)
      green.scale.setScalar(pulse)
      s1.scale.setScalar(t % 1.6 < 0.07 || (t % 1.6 > 0.2 && t % 1.6 < 0.26) ? 1 : 1e-6) // (shrunk, not hidden: precompiled)
      s2.scale.setScalar(t % 2.3 < 0.08 ? 1 : 1e-6)
      beacon.scale.setScalar(0.4 + 0.6 * Math.pow(Math.max(0, Math.sin(t * 1.4)), 4))
    }

    // The comms dish holds Earth: azimuth and elevation of Earth in the ship's frame, reached like a servo
    // (spring, damped, rate-limited), with a slow conical scan as it keeps the lock; every ~40 s it breaks
    // off to sweep the sky (a status check) and slews back.
    v.copy(skyFrame.earth).applyQuaternion(toShip)
    let azT = Math.atan2(v.x, v.z),
      elT = Math.asin(THREE.MathUtils.clamp(v.y, -1, 1))
    const sweep = t % 40 > 33 ? Math.sin((((t % 40) - 33) / 7) * Math.PI) : 0
    azT += sweep * 1.6 + 0.012 * Math.sin(t * 0.9)
    elT = THREE.MathUtils.clamp(elT + sweep * 0.3 + 0.012 * Math.cos(t * 0.9), 0.15, 1.5)
    const servo = (x: number, xv: number, target: number, max: number): [number, number] => {
      let d = target - x
      d = Math.atan2(Math.sin(d), Math.cos(d))
      const nv = THREE.MathUtils.clamp(xv + (4 * d - 3.2 * xv) * dt, -max, max)
      return [x + nv * dt, nv]
    }
    ;[s.az, s.azV] = servo(s.az, s.azV, azT, 0.5)
    ;[s.el, s.elV] = servo(s.el, s.elV, elT, 0.35)
    if (dishAz.current) dishAz.current.rotation.y = s.az
    if (dishEl.current) dishEl.current.rotation.x = Math.PI / 2 - s.el

    // Radiator wings trim to the Sun: a slow drift of a few degrees, each on its own beat.
    built.wings.forEach((w, i) => {
      const want = 0.36 + 0.07 * Math.sin(t * 0.05 + i * 2.1) + 0.03 * Math.sin(t * 0.13 + i)
      s.wing[i] += (want - s.wing[i]) * Math.min(1, dt * 0.5)
      const o = wings.current[i]
      if (o) o.rotation.z = w.s * s.wing[i]
    })

    // Main engines: every 30 s a gimbal check — each bell in turn sweeps a small circle (±3°), then settles.
    const gc = t % 30
    built.bells.forEach((_, i) => {
      const o = bells.current[i]
      if (!o) return
      const t0 = 2 + i * 3.2
      const u = gc > t0 && gc < t0 + 3 ? (gc - t0) / 3 : -1
      const k = u >= 0 ? Math.sin(u * Math.PI) : 0
      o.rotation.x = k * 0.05 * Math.sin(u * Math.PI * 4)
      o.rotation.y = k * 0.05 * Math.cos(u * Math.PI * 4)
    })
    // The engines' throats, still hot from the landing, cool and glow faintly in a slow breathing.
    ;(mats.glow as THREE.MeshBasicMaterial).color.setRGB(2.4 + 0.5 * Math.sin(t * 0.6), 1.5 + 0.3 * Math.sin(t * 0.6), 0.9)

    // The radar spins (6 rpm).
    if (radar.current) radar.current.rotation.y = t * 0.63

    // Ramp lights: a chase running down the ramp toward the ground, over a steady glow.
    const n = built.rampLights.length / 2
    rampMats.forEach((m, i) => {
      const k = Math.floor(i / 2)
      const ph = (t * 1.6 - k / n) % 1
      const b = 0.5 + 2.8 * Math.exp(-Math.pow(((ph + 1) % 1) * 6, 2))
      m.color.setRGB(b, b * 0.86, b * 0.62)
    })

    // Venting: every few seconds a tank's boil-off stack breathes out a plume; now and then an RCS jet fires
    // a short burst (a systems test). Gas in vacuum: out fast, spreading, gone within a second or two.
    s.nextVent -= dt
    const pos = puffs.points.geometry.attributes.position as THREE.BufferAttribute
    const life = puffs.points.geometry.attributes.aLife as THREE.BufferAttribute
    const emit = (vi: number, count: number, speed: number) => {
      const ve = VENTS[vi]
      for (let j = 0; j < count; j++) {
        const i = puffs.next
        puffs.next = (puffs.next + 1) % PUFFS
        pos.setXYZ(i, ve.p[0], ve.p[1] + BELLY, ve.p[2])
        const sp = speed * (0.6 + 0.8 * Math.random())
        puffs.vel[i * 3] = (ve.d[0] + (Math.random() - 0.5) * 0.7) * sp
        puffs.vel[i * 3 + 1] = (ve.d[1] + (Math.random() - 0.5) * 0.7) * sp
        puffs.vel[i * 3 + 2] = (ve.d[2] + (Math.random() - 0.5) * 0.7) * sp
        life.setX(i, 1)
      }
    }
    if (s.nextVent <= 0) {
      if (Math.random() < 0.75) {
        s.nextVent = 3 + Math.random() * 6
        const boil = VENTS.map((x, i) => (x.kind === 'boil' ? i : -1)).filter((i) => i >= 0)
        s.rcsBurst = -boil[Math.floor(Math.random() * boil.length)] - 1 // (negative: a boil-off plume, spread over frames)
        s.scan = 1.2
      } else {
        s.nextVent = 6 + Math.random() * 8
        const rcs = VENTS.map((x, i) => (x.kind === 'rcs' ? i : -1)).filter((i) => i >= 0)
        emit(rcs[Math.floor(Math.random() * rcs.length)], 70, 9)
      }
    }
    if (s.scan > 0 && s.rcsBurst < 0) {
      s.scan -= dt
      emit(-s.rcsBurst - 1, 4, 1.6)
    }
    for (let i = 0; i < PUFFS; i++) {
      const L = life.getX(i)
      if (L <= 0) continue
      pos.setXYZ(i, pos.getX(i) + puffs.vel[i * 3] * dt, pos.getY(i) + puffs.vel[i * 3 + 1] * dt, pos.getZ(i) + puffs.vel[i * 3 + 2] * dt)
      life.setX(i, Math.max(0, L - dt * 0.7))
    }
    pos.needsUpdate = true
    life.needsUpdate = true
    ;(puffs.points.material as THREE.ShaderMaterial).uniforms.uPx.value = gl.getPixelRatio()
  })

  const tankNose = -5 + 19 + 2.1 // (the tanks' forward tips)
  const meshes = (parts: { m: Mat; g: THREE.BufferGeometry }[]) =>
    parts.map(({ m, g }) => <mesh key={m} geometry={g} material={mats[m]} castShadow={m !== 'glow'} receiveShadow />)
  return (
    <>
      <group position={SHIP_AT} quaternion={SHIP_QUAT}>
        <primitive object={puffs.points} />
        <group position={[0, BELLY, 0]}>
          {meshes(built.parts)}
          {/* The comms dish: azimuth on its bearing, then elevation in the yoke. */}
          <group ref={dishAz} position={built.dish.at}>
            {meshes(built.dish.yoke)}
            <group ref={dishEl} position={[0, 0.7, 0]}>
              {meshes(built.dish.bowl)}
            </group>
          </group>
          {built.wings.map((w, i) => (
            <group key={i} ref={(o) => void (wings.current[i] = o)} position={w.at}>
              {meshes(w.parts)}
            </group>
          ))}
          {built.bells.map((b, i) => (
            <group key={i} ref={(o) => void (bells.current[i] = o)} position={b.at}>
              {meshes(b.parts)}
            </group>
          ))}
          <group ref={radar} position={built.radar.at}>
            {meshes(built.radar.parts)}
          </group>
          {built.rampLights.map((p, i) => (
            <mesh key={i} position={p} material={rampMats[i]}>
              <boxGeometry args={[0.16, 0.12, 0.16]} />
            </mesh>
          ))}
          <group ref={nav}>
            <mesh position={[-7.6, 3.4, tankNose + 0.05]}>
              <sphereGeometry args={[0.3, 16, 12]} />
              <meshBasicMaterial color={new THREE.Color(5, 0.4, 0.3)} toneMapped={false} />
            </mesh>
            <mesh position={[7.6, 3.4, tankNose + 0.05]}>
              <sphereGeometry args={[0.3, 16, 12]} />
              <meshBasicMaterial color={new THREE.Color(0.4, 5, 1.2)} toneMapped={false} />
            </mesh>
            <mesh position={[0, hullSection(TAIL).t - 0.2, TAIL - 0.1]}>
              <sphereGeometry args={[0.26, 12, 8]} />
              <meshBasicMaterial color={new THREE.Color(8, 8, 8)} toneMapped={false} />
            </mesh>
            <mesh position={[0, roofY(20, 0) + 0.3, 20]}>
              <sphereGeometry args={[0.2, 12, 8]} />
              <meshBasicMaterial color={new THREE.Color(8, 8, 8)} toneMapped={false} />
            </mesh>
            <mesh position={[0.9, roofY(0, 0) + 1.6 + 5.7, 0]}>
              <sphereGeometry args={[0.18, 12, 8]} />
              <meshBasicMaterial color={new THREE.Color(6, 0.3, 0.2)} toneMapped={false} />
            </mesh>
          </group>
          {/* A work light by the ramp, pooling on the ground. */}
          <pointLight position={[10, 1.8, 19]} color="#ffd9a8" intensity={40} distance={18} decay={2} />
        </group>
      </group>
      {/* Solid: the hull with its tanks, and each leg's foot. Given its world place itself. */}
      <RigidBody type="fixed" colliders={false} position={SHIP_AT.toArray()} quaternion={SHIP_QUAT.toArray() as [number, number, number, number]}>
        <CuboidCollider args={[9.8, 6.0, 31]} position={[0, BELLY + 5.6, 0.6]} />
        {built.feet.map((f, i) => (
          <CuboidCollider key={i} args={[1.5, 2, 1.5]} position={[f.x, BELLY + f.y + 1.5, f.z]} />
        ))}
        {/* The ramp: solid (it was driven and walked through), a slope up to the hold. */}
        <CuboidCollider
          args={[built.ramp.len / 2, 0.15, 1.4]}
          position={[built.ramp.mid.x, BELLY + built.ramp.mid.y, built.ramp.mid.z]}
          rotation={[0, 0, -built.ramp.ang]}
        />
      </RigidBody>
    </>
  )
}
