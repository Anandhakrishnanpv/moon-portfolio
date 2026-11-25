import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE_GLSL } from '../../shaders/common'
import { CENTRE } from '../world/planet'
import { chartToDir, R_IN, type Chamber } from './plan'
import { dressGroup, markChamber, metreUV, surfaced } from './surface'
import { dressChamber } from './detail'
import { installMachine } from './machines'
import { mergeShadows } from './shadowProxy'
import { measure, pack, skipWhenHidden, type Reach } from './horizon'

/**
 * The Hollow Moon's building kit (docs/HOLLOW-MOON.md, .claude/agents/hollow-moon-chamber-builder.md).
 *
 * A chamber is built in its own LOCAL frame: origin on its plinth's top at the footprint's centre, y up (away
 * from the moon's centre), +z toward its door (which faces the Arrival Plaza), x across. The kit stands every
 * chamber on a level stone plinth (the inner world curves ~2 m over a 22 m footprint) with a ramp up to the
 * door from the road, so a chamber's floor is simply y = 0 out to its radius `k.r`.
 *
 *   k.add(geometry, k.mat.stone, { solid: true })   static, merged per material; solid → a convex hull
 *   k.add(geometry, k.mat.metal, { floor: true })   something to drive on (a trimesh collider)
 *   const g = k.moving(new THREE.Group())            an animated part (not merged), in local coordinates
 *   k.onUpdate((t, dt, near) => { ... })            per frame while drawn (`near` = player within 40 m)
 * No real lights: each one a chamber shows or hides makes every material in the game recompile (a 15 s freeze).
 *   k.solidGroup(g)                                  hull colliders for a moving group's meshes at build time
 *
 * Materials are shared by every chamber (k.mat.*): never create your own, except a ShaderMaterial for a
 * screen/hologram (register it with k.own(mat) so it's disposed; use k.uT for time).
 */
export type KitMats = ReturnType<typeof createKitMats>
export type Kit = {
  c: Chamber
  /** footprint radius (m) and height (m), from the plan */
  r: number
  h: number
  mat: KitMats
  uT: { value: number }
  add: (g: THREE.BufferGeometry, m: THREE.Material, o?: { solid?: boolean; floor?: boolean; shadow?: boolean }) => void
  moving: <T extends THREE.Object3D>(o: T) => T
  solidGroup: (o: THREE.Object3D) => void
  onUpdate: (fn: (t: number, dt: number, near: boolean, d: number) => void) => void
  own: <T extends THREE.Material>(m: T) => T
  /** a seeded random 0…1 (stable per chamber) */
  rnd: () => number
}
export type ChamberBuilder = (k: Kit) => void
/** Chambers built without the standard plinth and ramp (they make their own ground). */
export const NO_PLINTH = new Set(['heart'])

const NOISE_WORLD = /* glsl */ `
#include <common>
varying vec3 vKW;
${NOISE_GLSL}`

function withWorldNoise(m: THREE.MeshStandardMaterial, key: string, colorGLSL: string, emissiveGLSL = '') {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', NOISE_WORLD).replace('#include <color_fragment>', '#include <color_fragment>\n' + colorGLSL)
    if (emissiveGLSL) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emissiveGLSL)
  }
  m.customProgramCacheKey = () => key
  return m
}

export function createKitMats() {
  // Black stone, grown not cut: fluted grain, dust in the low places.
  const stone = surfaced(new THREE.MeshStandardMaterial({ color: 0x918d87, roughness: 0.95, metalness: 0.02 }), 'rock')
  // Precise dark metal, plates.
  const metal = surfaced(new THREE.MeshStandardMaterial({ color: 0x80858a, roughness: 0.75, metalness: 0.45 }), 'mach')
  // Worn metal: older, streaked, pitted.
  const worn = surfaced(new THREE.MeshStandardMaterial({ color: 0x5c5a58, roughness: 0.85, metalness: 0.45 }), 'worn')
  // Pale organic growth, wet, veins faintly lit.
  const organic = withWorldNoise(
    new THREE.MeshStandardMaterial({ color: 0x7f8676, roughness: 0.32, metalness: 0.02 }),
    'hm-organic',
    `diffuseColor.rgb *= 0.65 + 0.5 * vnoise3(vKW * 3.0);`,
    `float vv = vnoise3(vKW * 4.0);
totalEmissiveRadiance += vec3(0.25, 0.9, 0.35) * smoothstep(0.48, 0.5, vv) * smoothstep(0.52, 0.5, vv) * 0.6;`,
  )
  // Crystal: translucent-looking, lit veins inside.
  const crystal = withWorldNoise(
    new THREE.MeshStandardMaterial({ color: 0x2e5966, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.82 }),
    'hm-crystal',
    `diffuseColor.rgb *= 0.8 + 0.4 * vnoise3(vKW * 1.2);`,
    `totalEmissiveRadiance += vec3(0.2, 0.8, 1.0) * pow(vnoise3(vKW * 0.7), 3.0) * 1.4;`,
  )
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4bc, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false })
  // The surface's hardware: white hull panels (as the starship and the base), gold foil (as the lander),
  // dark machinery.
  const hull = surfaced(new THREE.MeshStandardMaterial({ color: 0xd3d7da, roughness: 0.75, metalness: 0.12 }), 'hull')
  const gold = surfaced(new THREE.MeshStandardMaterial({ color: 0xc09245, roughness: 0.8, metalness: 0.9 }), 'foil')
  const dark = surfaced(new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.75, metalness: 0.55 }), 'mach')
  const glow = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false })
  return {
    stone,
    metal,
    worn,
    organic,
    crystal,
    glass,
    hull,
    gold,
    dark,
    /** Lamps (light fixtures, windows, status lights — small; never neon strips): */
    /** a cool working lamp */ cyan: glow(1.25, 1.4, 1.55),
    /** life */ green: glow(0.55, 1.3, 0.6),
    /** warning */ amber: glow(1.9, 1.15, 0.45),
    /** the restricted Deep */ red: glow(1.9, 0.25, 0.22),
    /** the AI */ white: glow(1.8, 1.85, 1.95),
    /** dim: an unlit or faint fixture, a screen at rest */
    cyanDim: glow(0.16, 0.18, 0.2),
    greenDim: glow(0.1, 0.22, 0.12),
    amberDim: glow(0.3, 0.2, 0.1),
  }
}

/** Where a chamber stands: its frame on the inner world (world position of its local origin, and axes). */
export function chamberFrame(c: Chamber) {
  const up = new THREE.Vector3(...chartToDir(c.rho, c.theta))
  // +z toward the plaza (the door): along the ground toward smaller rho.
  const inward = new THREE.Vector3(...chartToDir(Math.max(0, c.rho - 1), c.theta)).sub(up)
  inward.addScaledVector(up, -inward.dot(up)).normalize()
  if (c.rho < 1) inward.set(1, 0, 0) // (the far pole: any)
  const z = inward
  const x = new THREE.Vector3().crossVectors(up, z).normalize()
  const plinthTop = 0.35 // above the ground at the centre
  const origin = up.clone().multiplyScalar(R_IN + plinthTop).add(CENTRE)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z))
  return { origin, q, up, x, z, plinthTop }
}
/** The ground's height (local y) under local (x, z): the sphere falling away from the plinth's top. */
export const groundY = (x: number, z: number, plinthTop = 0.35) => Math.sqrt(Math.max(0, R_IN * R_IN - x * x - z * z)) - R_IN - plinthTop

/** The distinct points (to 2 cm): a hull needs each corner once. */
function uniquePoints(a: ArrayLike<number>) {
  const seen = new Set<string>()
  const out: number[] = []
  for (let i = 0; i < a.length; i += 3) {
    const k = `${Math.round(a[i] * 50)},${Math.round(a[i + 1] * 50)},${Math.round(a[i + 2] * 50)}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(a[i], a[i + 1], a[i + 2])
  }
  return new Float32Array(out)
}
function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The rooms are caves now (nest.ts): what a builder puts up as the room's own envelope (walls, piers, ribs, roof,
 * the portal) is left out, and the rock is there instead; what stands in the room stays.
 */
function isShell(g: THREE.BufferGeometry, c: Chamber) {
  const a = g.getAttribute('position').array
  let r0 = Infinity,
    r1 = 0,
    y0 = Infinity,
    y1 = -Infinity,
    z0 = Infinity
  for (let i = 0; i < a.length; i += 3) {
    const r = a[i] * a[i] + a[i + 2] * a[i + 2]
    if (r < r0) r0 = r
    if (r > r1) r1 = r
    if (a[i + 1] < y0) y0 = a[i + 1]
    if (a[i + 1] > y1) y1 = a[i + 1]
    if (a[i + 2] < z0) z0 = a[i + 2]
  }
  r0 = Math.sqrt(r0)
  r1 = Math.sqrt(r1)
  if (y1 < 0.35) return false // (floors)
  if (r0 > c.r - 2.75) return true // the wall and what is on it
  if (y0 > c.h * 0.7) return true // the roof
  if (y0 > 5 && r1 > c.r - 2.6) return true // ribs, beams to the wall
  if (y1 - y0 > 9 && r1 > c.r - 1.2 && r0 > c.r * 0.6) return true // piers, buttresses
  return z0 > c.r * 0.72 && y0 > 5 // the portal's head
}

export type BuiltChamber = {
  root: THREE.Group // in world space (its matrix = the chamber frame)
  hulls: Float32Array[] // world-space convex hull points
  floors: { pos: Float32Array; idx: Uint32Array }[] // world-space trimeshes
  updates: ((t: number, dt: number, near: boolean, d: number) => void)[]
  centre: THREE.Vector3
  reach: Reach | null
  /** the moving parts: how big each is and where, so a speck isn't drawn */
  parts: { hold: THREE.Group; r: number; at: THREE.Vector3 }[]
  dispose: () => void
}

/** Builds one chamber: its plinth and ramp, then the builder's architecture; merges and collects colliders. */
export function* buildChamber(c: Chamber, builder: ChamberBuilder, mats: KitMats, uT: { value: number }): Generator<void, BuiltChamber> {
  const f = chamberFrame(c)
  const root = new THREE.Group()
  root.position.copy(f.origin)
  root.quaternion.copy(f.q)
  root.updateMatrixWorld(true)
  const statics = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const hullsLocal: THREE.BufferGeometry[] = []
  const floorsLocal: THREE.BufferGeometry[] = []
  const owned: THREE.Material[] = []
  const updates: BuiltChamber['updates'] = []
  const geos: THREE.BufferGeometry[] = []
  const parts: BuiltChamber['parts'] = []
  let building = false
  const k: Kit = {
    c,
    r: c.r,
    h: c.h,
    mat: mats,
    uT,
    add(g, m, o = {}) {
      if (building && c.key !== 'heart' && isShell(g, c)) return void g.dispose()
      if (o.solid) hullsLocal.push(g.clone())
      if (o.floor) floorsLocal.push(g.clone())
      const list = statics.get(m) ?? []
      list.push(g)
      statics.set(m, list)
    },
    moving(o) {
      const hold = new THREE.Group()
      hold.add(o)
      root.add(hold)
      parts.push({ hold, r: 0, at: new THREE.Vector3() })
      return o
    },
    solidGroup(o) {
      o.updateMatrixWorld(true)
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
      o.traverse((m) => {
        const mesh = m as THREE.Mesh
        if (!mesh.isMesh) return
        hullsLocal.push(mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld)))
      })
    },
    onUpdate(fn) {
      updates.push(fn)
    },
    own(m) {
      owned.push(m)
      return m
    },
    rnd: mulberry(c.n * 7919 + 17),
  }
  // ── The plinth: a level disc of stone down to the curving ground, a lit edge, and a ramp to the door ──
  // (not under the Heart: it sinks into a pit at the far pole, where the inner ground is open)
  if (!NO_PLINTH.has(c.key)) {
    const R = c.r + 1.3 // (just past the cave's wall: no further, or it stands in a passing tunnel)
    const top = new THREE.CylinderGeometry(R, R, 0.3, 72)
    top.translate(0, -0.15, 0)
    k.add(top, mats.stone, { floor: true })
    const drop = -groundY(R, 0) + 0.6
    const skirt = new THREE.CylinderGeometry(R, R + 0.6, drop, 72, 1, true)
    skirt.translate(0, -0.3 - drop / 2, 0)
    k.add(skirt, mats.stone, { solid: true })
    const edge = new THREE.TorusGeometry(R - 0.25, 0.06, 6, 120)
    edge.rotateX(Math.PI / 2)
    edge.translate(0, 0.02, 0)
    k.add(edge, mats.dark)
    // The ramp from the road (at the door, +z) up onto the plinth: 12 m long, 10 m wide.
    const L = 12,
      W = 10
    const z0 = R - 0.5,
      z1 = R + L
    const y1 = groundY(0, z1) + 0.05
    const pos = [-W / 2, 0, z0, W / 2, 0, z0, -W / 2, y1, z1, W / 2, y1, z1]
    const ramp = new THREE.BufferGeometry()
    ramp.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    ramp.setIndex([0, 2, 1, 1, 2, 3])
    ramp.computeVertexNormals()
    k.add(ramp, mats.worn, { floor: true })
    // its shoulders and its foot: banked rock, so it can be met from any side
    {
      const p: number[] = []
      const quad = (a: number[], b: number[], c: number[], d: number[]) => p.push(...a, ...b, ...c, ...b, ...d, ...c)
      const rows = 8
      const yOf = (z: number) => (y1 * (z - z0)) / (z1 - z0)
      const g = (x: number, z: number) => [x, groundY(x, z) - 0.7, z]
      for (let i = 0; i < rows; i++) {
        const a = z0 + ((z1 - z0) * i) / rows,
          b = z0 + ((z1 - z0) * (i + 1)) / rows
        for (const s of [-1, 1]) {
          const A = [(s * W) / 2, yOf(a) - 0.02, a],
            B = [(s * W) / 2, yOf(b) - 0.02, b]
          if (s > 0) quad(A, B, g(W / 2 + 4.5, a), g(W / 2 + 4.5, b))
          else quad(B, A, g(-W / 2 - 4.5, b), g(-W / 2 - 4.5, a))
        }
      }
      const F = [-W / 2, 0, W / 2]
      for (let i = 0; i < 2; i++) quad([F[i], y1 - 0.02, z1], [F[i], groundY(F[i], z1 + 4) - 0.7, z1 + 4], [F[i + 1], y1 - 0.02, z1], [F[i + 1], groundY(F[i + 1], z1 + 4) - 0.7, z1 + 4])
      for (const s of [-1, 1]) {
        const A = [(s * W) / 2, y1 - 0.02, z1],
          B = g(s * (W / 2 + 4.5), z1),
          D = [(s * W) / 2, groundY(W / 2, z1 + 4) - 0.7, z1 + 4]
        if (s > 0) p.push(...A, ...D, ...B)
        else p.push(...A, ...B, ...D)
      }
      const bank = new THREE.BufferGeometry()
      bank.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      bank.computeVertexNormals()
      k.add(bank, mats.stone, { floor: true })
    }
    for (const s of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.15, 0.08, Math.hypot(L, y1))
      rail.rotateX(Math.atan2(-y1, L))
      rail.translate((s * W) / 2, y1 / 2 + 0.05, (z0 + z1) / 2)
      k.add(rail, mats.dark)
    }
  }
  building = true
  builder(k)
  building = false
  yield
  dressChamber(k, f)
  installMachine(k, f)
  dressGroup(root, c.n, false) // (the moving parts)
  yield
  // ── Merge the statics per material ──
  for (const [m, list] of statics) {
    yield
    const flat = list.map((g) => {
      const n = g.index ? g.toNonIndexed() : g
      for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') n.deleteAttribute(a)
      if (!n.getAttribute('normal')) n.computeVertexNormals()
      if (m.userData.surface) return metreUV(n, false)
      if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2))
      return n
    })
    const merged = mergeGeometries(flat)
    for (const g of list) g.dispose()
    if (!merged) continue
    markChamber(merged, c.n)
    merged.userData.metre = true
    geos.push(merged)
    const mesh = new THREE.Mesh(merged, m)
    mesh.receiveShadow = true
    mesh.castShadow = !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial && !m.transparent
    mesh.matrixAutoUpdate = false
    root.add(mesh)
  }
  // (what it reaches, for the horizon; then the static pieces let their arrays go)
  yield
  root.updateMatrixWorld(true)
  const reach = measure(root, 3)
  yield
  const bb = new THREE.Box3(),
    bs = new THREE.Sphere()
  for (const p of parts) {
    bb.setFromObject(p.hold).getBoundingSphere(bs)
    p.r = bb.isEmpty() ? 1e3 : bs.radius
    p.at.copy(bb.isEmpty() ? f.origin : bs.center)
    // (what it does may carry it about)
    if (p.r < 3) p.r += 0.4
    skipWhenHidden(p.hold)
  }
  yield
  const freeShadows = mergeShadows(root)
  yield
  for (const g of geos) pack(g)
  skipWhenHidden(root)
  // ── Colliders, in world space ──
  const toWorld = (g: THREE.BufferGeometry) => g.applyMatrix4(root.matrixWorld)
  yield
  const hulls = hullsLocal.map((g) => {
    toWorld(g)
    const a = uniquePoints(g.getAttribute('position').array as Float32Array)
    g.dispose()
    return a
  })
  const floors = floorsLocal.map((g) => {
    toWorld(g)
    const n = g.index ? g.toNonIndexed() : g
    const pos = new Float32Array(n.getAttribute('position').array)
    const idx = new Uint32Array(pos.length / 3)
    for (let i = 0; i < idx.length; i++) idx[i] = i
    g.dispose()
    if (n !== g) n.dispose()
    return { pos, idx }
  })
  return {
    root,
    hulls,
    floors,
    updates,
    centre: f.origin.clone(),
    reach,
    parts,
    dispose: () => {
      freeShadows()
      for (const g of geos) g.dispose()
      root.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh && !geos.includes(m.geometry)) m.geometry.dispose()
      })
      for (const m of owned) m.dispose()
    },
  }
}
