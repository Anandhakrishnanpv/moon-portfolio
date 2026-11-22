import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, groundHeight, PLANET_R } from './planet'
import { SHIP_AT, SHIP_FWD, SHIP_QUAT, SHIP_RIGHT } from './shipPlace'

/**
 * KESTREL HEAVY — the one starship on the moon: a 64 m surface lander, set down beside the Skills station
 * (shipPlace.ts) on six legs. Built in code in the manner of hard science fiction, every part with a job:
 *
 *  - the hull: a long fuselage (side profile extruded, its edges bevelled) with a sloped command deck and a
 *    wrap-round band of bridge windows lit from within; side sponsons carrying the fuel; a dorsal spine with
 *    sensor domes, antenna masts and a comms dish; the underside in dark heat-shield tiles;
 *  - propulsion: three main engine bells in a thrust structure at the tail, four smaller verniers, RCS
 *    thruster quads at the corners; the bells' throats glowing faintly (cooling down);
 *  - two great radiator wings angled up from the spine, ribbed;
 *  - six landing legs: a strut, a knee, a shock absorber and a footpad, each reaching down to the ground
 *    under it (the hull level, the legs taking up the moon's curve and the ground's lie);
 *  - the cargo ramp lowered on its right side, edged with lights, a work light pooling on the ground;
 *  - navigation lights (red port, green starboard), white strobes, the registration on its flanks;
 *  - several hundred details (panels, vents, tanks, conduits, handrails) placed deterministically.
 * Materials: the hull's panels have seams on a 2 m grid, a tone per panel, grime streaks and dust from the
 * ground up (shader); parts merged per material (about a dozen draw calls). Solid (colliders over the hull
 * and the legs).
 */
const BELLY = 4.2 // m: the belly's height over the ground at the centre

type Mat = 'hull' | 'hullDark' | 'tiles' | 'metal' | 'gold' | 'red' | 'glass' | 'glow' | 'bell'

function makeMats() {
  const hullShader = (m: THREE.MeshStandardMaterial, key: string, seam: number) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position; vSN = normal;')
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vSP; varying vec3 vSN;
float kH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float kN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(kH(i), kH(i + vec3(1,0,0)), f.x), mix(kH(i + vec3(0,1,0)), kH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(kH(i + vec3(0,0,1)), kH(i + vec3(1,0,1)), f.x), mix(kH(i + vec3(0,1,1)), kH(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
{
  vec3 n = normalize(vSN); vec3 an = abs(n);
  // Panels on a 2 m grid (1 m on the small ones), a tone each; seams between them.
  vec3 g = vSP / ${seam.toFixed(1)};
  vec3 cell = floor(g);
  vec3 sp = abs(fract(g) - 0.5);
  // (sp is 0.5 at a panel's edge: a seam where either in-plane axis reaches it)
  float su = an.x > 0.6 ? max(sp.y, sp.z) : an.z > 0.6 ? max(sp.x, sp.y) : max(sp.x, sp.z);
  float seamL = smoothstep(0.486, 0.496, su);
  float tone = 0.93 + 0.12 * kH(cell);
  // Grime streaks down the sides; dust from the ground up.
  float streak = smoothstep(0.6, 0.92, kN(vec3(vSP.x * 1.3 + vSP.z * 1.3, vSP.y * 0.12, 0.0))) * (1.0 - an.y);
  float dust = (1.0 - smoothstep(0.0, 5.0, vSP.y)) * (0.5 + 0.5 * kN(vSP * 0.8));
  diffuseColor.rgb *= tone * (1.0 - 0.28 * seamL) * (1.0 - 0.22 * streak);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.34, 0.31), clamp(dust * 0.55, 0.0, 0.6));
  roughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * kH(cell + 3.0)) + dust * 0.3, 0.0, 1.0);
}`,
        )
    }
    m.customProgramCacheKey = () => key
    return m
  }
  const std = (color: string, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  return {
    hull: hullShader(std('#dcdad4', 0.55, 0.15), 'kh-hull', 2),
    hullDark: hullShader(std('#7d8088', 0.5, 0.45), 'kh-dark', 1),
    tiles: hullShader(std('#1c1d20', 0.8, 0.05), 'kh-tiles', 0.6),
    metal: std('#a4a8af', 0.35, 0.85),
    gold: std('#c99a45', 0.3, 1),
    red: hullShader(std('#b5302b', 0.5, 0.1), 'kh-red', 2),
    glass: new THREE.MeshStandardMaterial({ color: '#0a1018', roughness: 0.08, metalness: 0.4, emissive: new THREE.Color('#ffd9a3'), emissiveIntensity: 0.55 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.0, 2.6), toneMapped: false }),
    bell: std('#3a3530', 0.45, 0.9),
  } satisfies Record<Mat, THREE.Material>
}

/** Collects parts per material, then merges them. */
class Kit {
  parts = new Map<Mat, THREE.BufferGeometry[]>()
  add(m: Mat, g: THREE.BufferGeometry, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale?: [number, number, number]) {
    if (scale) g.scale(...scale)
    g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...pos)
    const ng = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k)
    const list = this.parts.get(m) ?? []
    list.push(ng)
    this.parts.set(m, list)
  }
  box(m: Mat, w: number, h: number, d: number, pos: [number, number, number], rot?: [number, number, number], r = 0.15) {
    this.add(m, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), pos, rot)
  }
  cyl(m: Mat, r1: number, r2: number, h: number, pos: [number, number, number], rot?: [number, number, number], seg = 20) {
    this.add(m, new THREE.CylinderGeometry(r1, r2, h, seg), pos, rot)
  }
  /** A tube from a to b. */
  rod(m: Mat, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const d = b.clone().sub(a)
    const g = new THREE.CylinderGeometry(r, r, d.length(), 12)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()))
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.add(m, g)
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

/** A side profile (z along, y up) extruded across x, centred, bevelled. */
function profile(points: [number, number][], width: number, bevel: number) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 })
  g.translate(0, 0, -(width - bevel * 2) / 2)
  // (shape x → ship z, shape y → y, extrusion → x)
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  return g
}

/** A bell nozzle (lathe), opening toward −z. */
function bell(r: number, len: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    pts.push(new THREE.Vector2(r * (0.32 + 0.68 * Math.pow(t, 0.62)), -len * t))
  }
  const g = new THREE.LatheGeometry(pts, 40)
  g.rotateX(Math.PI / 2) // (lathe's −y → −z)
  return g
}

let rng = 1
const rnd = () => ((rng = (rng * 16807) % 2147483647) - 1) / 2147483646

/** The ship (legs excluded) in its own frame: +z nose, +y up, +x right; y = 0 is the belly. */
function buildHull() {
  rng = 7
  const k = new Kit()
  // ── Fuselage ──
  const P: [number, number][] = [
    [-30, 0],
    [-31, 3],
    [-30, 9.5],
    [-25, 11.5],
    [12, 11.5],
    [20, 9.6],
    [27, 6.4],
    [31.5, 3.6],
    [32, 1.6],
    [29, 0],
  ]
  k.add('hull', profile(P, 12, 0.9))
  // The belly in heat-shield tiles, a skin over the underside.
  k.box('tiles', 11.4, 0.5, 58, [0, 0.05, 0.5], undefined, 0.2)
  // Command deck: a raised, sloped block over the forward fuselage, its windows in a wrap-round band.
  k.add('hull', profile([[10, 11.5], [12, 13.4], [19, 13.4], [24, 10.4], [20, 9.6], [12, 11.5]], 9.6, 0.5))
  for (let i = 0; i < 9; i++) {
    const x = -3.6 + i * 0.9
    k.box('glass', 0.72, 1.3, 0.25, [x, 12.0, 21.9], [-0.55, 0, 0], 0.08)
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box('glass', 0.25, 1.0, 1.4, [s * 4.75, 12.1, 13.2 + i * 1.75], undefined, 0.08)
  // A row of portholes down each flank (crew deck), lit.
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.cyl('glass', 0.42, 0.42, 0.3, [s * 6.02, 7.6, -14 + i * 2.4], [0, 0, Math.PI / 2], 16)
  // Livery: a red band along each flank, and the nose cap in red.
  for (const s of [-1, 1]) k.box('red', 0.2, 0.9, 40, [s * 6.02, 5.2, -6], undefined, 0.08)
  k.add('red', profile([[29.6, 0.6], [31.6, 3.4], [32.2, 1.6], [30.2, 0.2]], 8.5, 0.4))

  // ── Sponsons: the fuel tanks along each side, low ──
  for (const s of [-1, 1]) {
    k.box('hull', 4.2, 5.2, 40, [s * 8.0, 3.4, -5], undefined, 1.0)
    k.cyl('hullDark', 2.0, 2.0, 2.0, [s * 8.0, 3.4, 15.6], [Math.PI / 2, 0, 0], 28) // (the tank's end dome, capped)
    k.add('hullDark', new THREE.SphereGeometry(2.0, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), [s * 8.0, 3.4, 16.6], [Math.PI / 2, 0, 0])
    // Tank bands and conduits along them.
    for (let i = 0; i < 7; i++) k.box('metal', 4.35, 5.35, 0.3, [s * 8.0, 3.4, -22 + i * 5.6], undefined, 0.6)
    k.cyl('gold', 0.22, 0.22, 36, [s * 10.15, 5.1, -6], [Math.PI / 2, 0, 0], 10)
    k.cyl('metal', 0.14, 0.14, 36, [s * 10.15, 2.0, -6], [Math.PI / 2, 0, 0], 8)
    // Struts tying them to the hull.
    for (const z of [-20, -6, 8]) k.box('hullDark', 2.2, 1.0, 1.4, [s * 6.4, 4.6, z], undefined, 0.2)
  }

  // ── Dorsal spine: sensor domes, antenna masts, a comms dish ──
  k.box('hull', 4.6, 1.6, 34, [0, 12.2, -8], undefined, 0.5)
  k.box('hullDark', 3.0, 0.6, 30, [0, 13.2, -8], undefined, 0.2)
  for (const z of [-20, -4]) k.add('hull', new THREE.SphereGeometry(1.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [0, 13.5, z])
  k.cyl('metal', 0.1, 0.06, 6, [1.2, 16.2, 2], undefined, 8)
  k.cyl('metal', 0.08, 0.05, 4.5, [-1.4, 15.4, -12], undefined, 8)
  k.cyl('metal', 0.25, 0.25, 2.2, [0, 14.5, 6], undefined, 12)
  k.add('metal', new THREE.SphereGeometry(2.2, 28, 10, 0, Math.PI * 2, 0, Math.PI / 3.2), [0, 17.8, 6], [Math.PI, 0, 0.35])
  k.cyl('metal', 0.05, 0.05, 1.6, [0.4, 16.2, 6], [0, 0, 0.35], 6)

  // ── Radiator wings, angled up from the spine, ribbed ──
  for (const s of [-1, 1]) {
    const tilt = s * 0.38
    k.box('hullDark', 13, 0.25, 12, [s * 9.6, 14.4, -14], [0, 0, tilt], 0.08)
    for (let i = 0; i < 12; i++) k.box('metal', 13, 0.32, 0.12, [s * 9.6, 14.45, -19.5 + i * 1.0], [0, 0, tilt], 0.04)
    k.box('hull', 1.0, 0.8, 12.4, [s * 3.4, 13.2, -14], [0, 0, tilt], 0.2) // (the hinge)
  }

  // ── Thrust structure and engines at the tail ──
  k.box('hullDark', 11.5, 9.5, 2.4, [0, 5.2, -31.2], undefined, 0.6)
  k.box('metal', 12.2, 0.4, 0.6, [0, 10.1, -32.2], undefined, 0.1)
  const mains: [number, number, number][] = [
    [0, 6.0, 3.0],
    [-3.6, 3.4, 2.4],
    [3.6, 3.4, 2.4],
  ]
  for (const [x, y, r] of mains) {
    k.add('bell', bell(r, r * 2.2), [x, y, -32.4])
    k.cyl('hullDark', r * 0.5, r * 0.36, 1.6, [x, y, -31.8], [Math.PI / 2, 0, 0], 24)
    k.add('glow', new THREE.CircleGeometry(r * 0.3, 24), [x, y, -32.5], [0, Math.PI, 0])
  }
  for (const [x, y] of [
    [-5.2, 8.6],
    [5.2, 8.6],
    [-5.6, 1.4],
    [5.6, 1.4],
  ])
    k.add('bell', bell(0.9, 1.9), [x, y, -32.4])
  // RCS quads at the corners.
  for (const [x, y, z] of [
    [6.2, 10.6, 24],
    [-6.2, 10.6, 24],
    [6.2, 10.4, -28],
    [-6.2, 10.4, -28],
    [9.8, 6.4, 14],
    [-9.8, 6.4, 14],
  ]) {
    k.box('hullDark', 0.9, 0.9, 0.9, [x, y, z], undefined, 0.15)
    for (const [dx, dy, dz, rx, rz] of [
      [0.6, 0, 0, 0, -Math.PI / 2],
      [0, 0.6, 0, 0, 0],
      [0, 0, 0.6, Math.PI / 2, 0],
      [0, 0, -0.6, -Math.PI / 2, 0],
    ])
      k.cyl('bell', 0.08, 0.18, 0.4, [x + dx * Math.sign(x), y + dy, z + dz], [rx, 0, rz], 10)
  }

  // ── Details: panels, vents, tanks, handrails over the hull's top and flanks ──
  for (let i = 0; i < 160; i++) {
    const side = rnd() < 0.55
    const z = -26 + rnd() * 46
    if (side) {
      const s = rnd() < 0.5 ? -1 : 1
      const y = 1.5 + rnd() * 8.5
      const w = 0.6 + rnd() * 2.6,
        h = 0.3 + rnd() * 1.2
      k.box(rnd() < 0.7 ? 'hullDark' : 'hull', 0.18 + rnd() * 0.25, h, w, [s * (6.05 + 0.06), y, z], undefined, 0.05)
    } else {
      const x = (rnd() - 0.5) * 9
      const w = 0.5 + rnd() * 2,
        d = 0.5 + rnd() * 3
      const kind = rnd()
      if (z > 11 && z < 23) continue // (the command deck)
      if (kind < 0.6) k.box(rnd() < 0.5 ? 'hullDark' : 'hull', w, 0.15 + rnd() * 0.5, d, [x, 11.6, z], undefined, 0.05)
      else if (kind < 0.8) k.cyl('metal', 0.25 + rnd() * 0.35, 0.25 + rnd() * 0.35, 1 + rnd() * 2.5, [x, 11.9, z], [Math.PI / 2, 0, 0], 12)
      else k.cyl('gold', 0.06, 0.06, 2 + rnd() * 6, [x, 11.75, z], [Math.PI / 2, 0, 0], 6)
    }
  }
  // Handrails along the top edges.
  for (const s of [-1, 1]) {
    k.cyl('metal', 0.05, 0.05, 32, [s * 5.2, 12.3, -8], [Math.PI / 2, 0, 0], 6)
    for (let i = 0; i < 9; i++) k.cyl('metal', 0.04, 0.04, 0.6, [s * 5.2, 12.0, -24 + i * 4], undefined, 6)
  }

  // ── Cargo ramp, lowered on the right (starboard) side ──
  k.box('hullDark', 0.4, 6.0, 7.0, [6.15, 5.4, -9], undefined, 0.1) // (the opening's frame, between the legs)
  k.box('glow', 0.05, 5.0, 6.0, [6.36, 5.4, -9], undefined, 0.02) // (the lit hold, seen through it)
  return k
}

/** A leg: hip on the hull, knee out, shock absorber, footpad on the ground (leg frame: y up, x outward). */
function buildLeg(k: Kit, hip: THREE.Vector3, foot: THREE.Vector3, out: THREE.Vector3) {
  const knee = hip.clone().lerp(foot, 0.45).addScaledVector(out, 1.6)
  k.rod('metal', hip, knee, 0.32)
  k.rod('hullDark', knee, foot.clone().add(new THREE.Vector3(0, 0.5, 0)), 0.26)
  k.rod('gold', hip.clone().lerp(knee, 0.3), foot.clone().add(new THREE.Vector3(0, 0.9, 0)).lerp(knee, 0.4), 0.14) // (the absorber)
  k.cyl('hullDark', 0.6, 0.6, 0.6, [knee.x, knee.y, knee.z], [0, 0, Math.PI / 2], 16)
  k.cyl('metal', 1.25, 1.45, 0.35, [foot.x, foot.y + 0.18, foot.z], undefined, 24)
  k.cyl('hullDark', 0.4, 0.5, 0.6, [foot.x, foot.y + 0.6, foot.z], undefined, 14)
}

export function Starship() {
  const mats = useMemo(makeMats, [])
  const built = useMemo(() => {
    const k = buildHull()
    // Legs: each foot down to the ground under it (the hull level; the moon's curve and the ground's lie
    // taken up by the legs).
    const toShip = SHIP_QUAT.clone().invert()
    const legs: [number, number][] = [
      [-8.6, -22],
      [8.6, -22],
      [-9.8, 2],
      [9.8, 2],
      [-7.6, 21],
      [7.6, 21],
    ]
    const feet: THREE.Vector3[] = []
    for (const [x, z] of legs) {
      const w = SHIP_AT.clone().addScaledVector(SHIP_RIGHT, x * 1.35).addScaledVector(SHIP_FWD, z)
      // Ground height there, relative to the ship's ground plane (y = −BELLY in the hull's frame).
      const d = w.clone().sub(CENTRE).normalize()
      const gp = CENTRE.clone().addScaledVector(d, PLANET_R + groundHeight(w))
      const local = gp.sub(SHIP_AT).applyQuaternion(toShip)
      const foot = new THREE.Vector3(x * 1.35, local.y - BELLY, z)
      feet.push(foot)
      buildLeg(k, new THREE.Vector3(x * 0.72, 1.2, z), foot, new THREE.Vector3(Math.sign(x), 0, 0))
    }
    // The ramp, from the hold's floor down to the ground beside the ship.
    const rampFoot = (() => {
      const w = SHIP_AT.clone().addScaledVector(SHIP_RIGHT, 15).addScaledVector(SHIP_FWD, -9)
      const d = w.clone().sub(CENTRE).normalize()
      const gp = CENTRE.clone().addScaledVector(d, PLANET_R + groundHeight(w))
      return gp.sub(SHIP_AT).applyQuaternion(toShip).y - BELLY
    })()
    const top = new THREE.Vector3(6.3, 2.6, -9),
      bot = new THREE.Vector3(15, rampFoot + 0.1, -9)
    const len = top.distanceTo(bot)
    const ang = Math.atan2(top.y - bot.y, bot.x - top.x)
    const mid = top.clone().lerp(bot, 0.5)
    k.box('hullDark', len, 0.3, 5.6, [mid.x, mid.y, mid.z], [0, 0, -ang], 0.1)
    for (let i = 0; i < 9; i++) {
      const p = top.clone().lerp(bot, (i + 0.5) / 9)
      k.box('metal', 0.18, 0.1, 5.2, [p.x, p.y + 0.18, p.z], [0, 0, -ang], 0.03)
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const p = top.clone().lerp(bot, (i + 0.5) / 6)
      k.box('glow', 0.18, 0.12, 0.18, [p.x, p.y + 0.22, p.z + s * 2.75], [0, 0, -ang], 0.03)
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

  // Navigation lights and strobes; the engine throats cooling.
  const nav = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = nav.current
    if (!g) return
    const [red, green, s1, s2] = g.children as THREE.Mesh[]
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.4)
    red.scale.setScalar(pulse)
    green.scale.setScalar(pulse)
    const strobe = t % 1.6 < 0.07 || (t % 1.6 > 0.2 && t % 1.6 < 0.26) ? 1 : 1e-6 // (shrunk, not hidden: precompiled)
    s1.scale.setScalar(strobe)
    s2.scale.setScalar(t % 2.3 < 0.08 ? 1 : 1e-6)
  })

  const hullY = BELLY
  return (
    <group position={SHIP_AT} quaternion={SHIP_QUAT}>
      <group position={[0, hullY, 0]}>
        {built.parts.map(({ m, g }) => (
          <mesh key={m} geometry={g} material={mats[m]} castShadow={m !== 'glow' && m !== 'glass'} receiveShadow />
        ))}
        <group ref={nav}>
          <mesh position={[-10.3, 6.2, 16]}>
            <sphereGeometry args={[0.28, 10, 8]} />
            <meshBasicMaterial color={new THREE.Color(5, 0.4, 0.3)} toneMapped={false} />
          </mesh>
          <mesh position={[10.3, 6.2, 16]}>
            <sphereGeometry args={[0.28, 10, 8]} />
            <meshBasicMaterial color={new THREE.Color(0.4, 5, 1.2)} toneMapped={false} />
          </mesh>
          <mesh position={[0, 18.2, 6]}>
            <sphereGeometry args={[0.32, 10, 8]} />
            <meshBasicMaterial color={new THREE.Color(8, 8, 8)} toneMapped={false} />
          </mesh>
          <mesh position={[0, 10.3, -32.6]}>
            <sphereGeometry args={[0.28, 10, 8]} />
            <meshBasicMaterial color={new THREE.Color(8, 8, 8)} toneMapped={false} />
          </mesh>
        </group>
        {/* A work light by the ramp, pooling on the ground. */}
        <pointLight position={[11, 1.5, -9]} color="#ffd9a8" intensity={40} distance={18} decay={2} />
      </group>
      {/* Solid: the hull and sponsons, the engine block, and each leg's foot. */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[10.2, 6.2, 31]} position={[0, hullY + 5.8, -0.5]} />
        {built.feet.map((f, i) => (
          <CuboidCollider key={i} args={[1.5, 2, 1.5]} position={[f.x, hullY + f.y + 1.5, f.z]} />
        ))}
      </RigidBody>
    </group>
  )
}
