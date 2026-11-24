import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE } from '../../world/planet'
import { CHAMBERS, chartToDir, NORTH, R_IN, RINGS, ROADS, RHO_MAX } from '../plan'
import { createKitMats } from '../kit'
import { metreUV } from '../surface'

/**
 * The city's own small kit (inner/city/): materials (the chambers' kit materials plus window glass), chart
 * frames on the inner sphere, buckets of geometry merged per material, convex hulls for the colliders, and
 * the clearance rules that keep the city off the roads, the chambers, their ramps and the plaza.
 */
export function createCityMats() {
  const k = createKitMats()
  const lamp = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false })
  return {
    ...k,
    /** a window lit warm (a room still lit), a window lit cool (a working light), a faint one */
    winWarm: lamp(1.15, 0.78, 0.44),
    winCool: lamp(0.82, 0.9, 1.0),
    winFaint: lamp(0.32, 0.24, 0.15),
    /** dark glass: an unlit window */
    winDark: new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.18, metalness: 0.7 }),
  }
}
export type CityMats = ReturnType<typeof createCityMats>
export type MatKey = keyof CityMats

/** A seeded random 0…1. */
export function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
/** A cheap 3D value noise, 0…1. */
export function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz)
  let r = 0
  for (let c = 0; c < 8; c++) {
    const dx = c & 1,
      dy = (c >> 1) & 1,
      dz = (c >> 2) & 1
    r += hash(ix + dx, iy + dy, iz + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w)
  }
  return r
}

// ── Frames on the inner sphere ──
const V = (a: [number, number, number]) => new THREE.Vector3(...a)
/** The frame at chart point (rho, theta°), `lift` m up: y radial (up), +z toward the plaza (smaller rho),
 * x across; `yaw` (rad) turns it about y. */
export function chartFrame(rho: number, theta: number, lift = 0, yaw = 0) {
  const up = V(chartToDir(rho, theta))
  const z = V(chartToDir(Math.max(0, rho - 1), theta)).sub(up)
  if (rho < 1) z.copy(V(NORTH)).multiplyScalar(-1)
  z.addScaledVector(up, -z.dot(up)).normalize()
  const x = new THREE.Vector3().crossVectors(up, z).normalize()
  const m = new THREE.Matrix4().makeBasis(x, up, z)
  if (yaw) m.multiply(new THREE.Matrix4().makeRotationY(yaw))
  m.setPosition(up.clone().multiplyScalar(R_IN + lift).add(CENTRE))
  return m
}
/** World point `lift` m over the inner ground at chart point (rho, theta°). */
export const chartP = (rho: number, theta: number, lift = 0) => V(chartToDir(rho, theta)).multiplyScalar(R_IN + lift).add(CENTRE)
/** The ground's height (frame y) under frame (x, z), the frame standing on the ground. */
export const groundY = (x: number, z: number) => Math.sqrt(Math.max(0, R_IN * R_IN - x * x - z * z)) - R_IN

/** Great-circle distance (m over the inner ground) between two chart points. */
export function arc(r1: number, t1: number, r2: number, t2: number) {
  const a = chartToDir(r1, t1),
    b = chartToDir(r2, t2)
  return Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * R_IN
}
/** Distance from (rho, theta) to the radial segment at bearing `th` from rho a to b. */
function toSpoke(rho: number, theta: number, th: number, a: number, b: number) {
  if (rho < a) return arc(rho, theta, a, th)
  if (rho > b) return arc(rho, theta, b, th)
  let d = Math.abs(((theta - th + 540) % 360) - 180)
  if (d > 90) return arc(rho, theta, rho, th)
  d = (d * Math.PI) / 180
  return Math.asin(Math.min(1, Math.sin(rho / R_IN) * Math.sin(d))) * R_IN
}

/** Our own reservations (pillars, skyhooks, track, skywalks, hub): points with a radius. */
const reserved: { rho: number; theta: number; r: number }[] = []
export const reserve = (rho: number, theta: number, r: number) => void reserved.push({ rho, theta, r })
export const resetReservations = () => void (reserved.length = 0)

/** True if a disc of radius `rad` at (rho, theta) keeps clear of the drivable roads, the chambers and their
 * ramps, the plaza, the Rift, the far pole (and, unless `own` is false, our own reservations). */
export function clear(rho: number, theta: number, rad: number, own = true, plazaOk = false) {
  if (!plazaOk && rho - rad < RINGS.plaza) return false
  if (rho - rad < 26) return false // (the Throat's landing)
  if (rho + rad > RINGS.rift[0] && rho - rad < RINGS.rift[1]) return false
  if (rho + rad > RHO_MAX - 20) return false
  for (const r of ROADS) {
    if (!r.drivable) continue
    const keep = r.w / 2 + 2 + rad
    if (r.ring !== undefined) {
      if (Math.abs(rho - r.ring) < keep) return false
    } else if (r.path && r.path.length === 2 && r.path[0][1] === r.path[1][1]) {
      if (toSpoke(rho, theta, r.path[0][1], r.path[0][0], r.path[1][0]) < keep) return false
    }
  }
  for (const c of CHAMBERS) {
    if (arc(rho, theta, c.rho, c.theta) < c.r + 4 + rad) return false
    // its ramp: a 10 m strip from rho−r−2 down to rho−r−16 along its bearing
    if (toSpoke(rho, theta, c.theta, c.rho - c.r - 16, c.rho - c.r - 2) < 5 + rad) return false
  }
  if (own) for (const q of reserved) if (Math.abs(q.rho - rho) < q.r + rad + 1 && arc(rho, theta, q.rho, q.theta) < q.r + rad) return false
  return true
}

// ── Buckets: geometry gathered per material, merged ──
export class Bucket {
  lists = new Map<MatKey, THREE.BufferGeometry[]>()
  tris = 0
  /** Adds g (transformed by m, if given) under material `k`. */
  add(g: THREE.BufferGeometry, k: MatKey, m?: THREE.Matrix4) {
    let n = g.index ? g.toNonIndexed() : g
    if (n !== g) g.dispose()
    if (n.getAttribute('position').count % 3 === 0) n = metreUV(n) // (in its own frame, before it is placed)
    if (m) n.applyMatrix4(m)
    for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') n.deleteAttribute(a)
    if (!n.getAttribute('normal')) n.computeVertexNormals()
    n = n as THREE.BufferGeometry
    this.tris += n.getAttribute('position').count / 3
    const l = this.lists.get(k) ?? []
    l.push(n)
    this.lists.set(k, l)
  }
  /** One mesh per material, into `into`. */
  build(mats: CityMats, into: THREE.Object3D, shadows = true) {
    const geos: THREE.BufferGeometry[] = []
    for (const [k, list] of this.lists) {
      const merged = mergeGeometries(list)
      for (const g of list) g.dispose()
      if (!merged) continue
      geos.push(merged)
      const mat = mats[k]
      const mesh = new THREE.Mesh(merged, mat)
      const basic = (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial
      mesh.castShadow = shadows && !basic && !mat.transparent
      mesh.receiveShadow = !basic
      mesh.matrixAutoUpdate = false
      mesh.updateMatrix()
      into.add(mesh)
    }
    this.lists.clear()
    return geos
  }
}

/** Convex hull points (world) of geometry g under matrix m. */
export function hullOf(g: THREE.BufferGeometry, m?: THREE.Matrix4) {
  const c = g.clone()
  if (m) c.applyMatrix4(m)
  const a = new Float32Array(c.getAttribute('position').array)
  c.dispose()
  g.dispose()
  return a
}

// ── Shapes ──
/** A box from a to b (its long axis), w wide, t thick, `up` its up. */
export function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, up: THREE.Vector3) {
  const len = a.distanceTo(b)
  const g = new THREE.BoxGeometry(w, t, len)
  const z = b.clone().sub(a).normalize()
  const x = new THREE.Vector3().crossVectors(up, z).normalize()
  const y = new THREE.Vector3().crossVectors(z, x)
  g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.clone().lerp(b, 0.5)))
  return g
}
/** A cylinder from a to b, radius r. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6) {
  const len = a.distanceTo(b)
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, 1, 1)))
  return g
}
/** Lunar rock: a cylinder (rb at the foot, rt at the top) roughened with noise. */
export function rockCyl(rb: number, rt: number, h: number, segR: number, segH: number, amp: number, seed: number) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segR, segH)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const n = vnoise(x * 0.35 + seed, y * 0.35, z * 0.35) * 0.7 + vnoise(x * 1.2, y * 1.2 + seed, z * 1.2) * 0.3
    const f = 1 + amp * (n - 0.5) * 2
    p.setXYZ(i, x * f, y + (Math.abs(y - h / 2) < 1e-3 ? (n - 0.5) * amp * 2 : 0), z * f)
  }
  g.translate(0, h / 2, 0)
  return g
}
/** A rough boulder of radius r. */
export function boulder(r: number, seed: number, squash = 0.7) {
  const g = new THREE.IcosahedronGeometry(r, 1)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const f = 0.75 + 0.5 * vnoise(x * 0.9 + seed, y * 0.9, z * 0.9 - seed)
    p.setXYZ(i, x * f, y * f * squash, z * f)
  }
  return g
}

/** Window quads, gathered per material into one geometry each. */
export class Quads {
  pos = new Map<MatKey, number[]>()
  /** A quad w × h centred at (cx, cy, cz), facing (nx, 0, nz) (unit, horizontal). */
  add(k: MatKey, cx: number, cy: number, cz: number, nx: number, nz: number, w: number, h: number) {
    const l = this.pos.get(k) ?? []
    const tx = nz,
      tz = -nx // (tangent: across the face)
    const ox = cx + nx * 0.06,
      oz = cz + nz * 0.06
    const a = [ox - (tx * w) / 2, cy - h / 2, oz - (tz * w) / 2],
      b = [ox + (tx * w) / 2, cy - h / 2, oz + (tz * w) / 2],
      c = [ox + (tx * w) / 2, cy + h / 2, oz + (tz * w) / 2],
      d = [ox - (tx * w) / 2, cy + h / 2, oz - (tz * w) / 2]
    // (wound to face the normal)
    l.push(...a, ...b, ...c, ...a, ...c, ...d)
    this.pos.set(k, l)
  }
  geometries() {
    const out: [THREE.BufferGeometry, MatKey][] = []
    for (const [k, l] of this.pos) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(l, 3))
      g.computeVertexNormals()
      out.push([g, k])
    }
    this.pos.clear()
    return out
  }
}

export type Part = [THREE.BufferGeometry, MatKey]
