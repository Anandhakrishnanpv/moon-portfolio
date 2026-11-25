import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { CHAMBERS, chartToDir, dirToChart, LANDMARKS, POLE, R_CEIL, R_IN, RHO_MAX, type Chamber, type GateId } from './plan'
import { BAKED } from './nestBaked'
import { paletteAt } from './surface'

/**
 * THE NEST (docs/HOLLOW-MOON.md): the hollow is solid rock, and what is in it was dug: twenty chambers, some
 * bare caverns, and the tunnels between them, winding, rising and dipping, meeting where they cross, as ants dig.
 * This file is where everything is: nodes, the tunnels' routes (found round the chambers, the same every time),
 * and `rock(p)`, the distance field they are carved from (inside < 0, rock > 0; metres near the surface).
 */
export type Node = {
  id: string
  rho: number
  th: number
  r: number
  h: number
  name?: string
  kind: 'hub' | 'mouth' | 'cavern' | 'plaza' | 'heart'
  chamber?: Chamber
}
export type Pt = { p: THREE.Vector3; up: THREE.Vector3; rho: number; th: number; lift: number; w: number; h: number }
export type Edge = { id: string; a: string; b: string; gate?: GateId; pts: Pt[]; len: number; seal?: number }

const V = THREE.Vector3
const STEP = 2.4
const pole = new V(...POLE)
const dirAt = (rho: number, th: number) => new V(...chartToDir(rho, th))
export const at = (rho: number, th: number, lift = 0) =>
  dirAt(rho, th)
    .multiplyScalar(R_IN + lift)
    .add(CENTRE)
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}
function h3(x: number, y: number, z: number) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 873209471)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz)
  return lerp(
    lerp(lerp(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), lerp(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
    lerp(lerp(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), lerp(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  )
}

// ── Nodes ──
/** How far in front of a chamber's ramp its mouth is (the second tier stands close behind the first). */
const backOf = (c: Chamber) => (c.rho > 160 && c.rho < 230 ? 13 : 18)
const NODES: Node[] = [{ id: 'plaza', rho: 0, th: 0, r: 25.6, h: 60, kind: 'plaza', name: 'The Well' }]
;[18, 76, 140, 215, 303].forEach((th, i) => NODES.push({ id: 'hub' + i, rho: 54, th, r: 9.5 + (i % 2) * 2, h: 9 + (i % 3) * 2, kind: 'hub' }))
for (const c of CHAMBERS) {
  if (c.key === 'heart') continue
  const tight = backOf(c) < 15
  NODES.push({ id: c.key, rho: c.rho - c.r - backOf(c), th: c.theta, r: tight ? 6.6 : 8.5, h: tight ? 8 : 9.5, kind: 'mouth', chamber: c })
}
const lm = (k: string) => {
  const l = LANDMARKS.find((x) => x.key === k)!
  return { rho: l.rho, th: l.theta }
}
NODES.push(
  { id: 'forest', ...lm('forest'), r: 18, h: 20, kind: 'cavern', name: 'The Crystal Cave' },
  { id: 'fallen', ...lm('fallen'), r: 16, h: 13, kind: 'cavern', name: 'The Fallen Gallery' },
  { id: 'observatory', ...lm('observatory'), r: 14, h: 22, kind: 'cavern', name: 'The Listening Cave' },
  { id: 'lake', ...lm('lake'), r: 19, h: 15, kind: 'cavern', name: 'The Black Pool' },
  { id: 'brood', rho: 78, th: 182, r: 13, h: 9, kind: 'cavern', name: 'The Brood Gallery' },
  { id: 'larder', rho: 80, th: 348, r: 11, h: 8, kind: 'cavern', name: 'The Larder' },
  { id: 'testing', rho: 62, th: 259, r: 11, h: 9.5, kind: 'cavern', name: 'Human Testing Chamber' },
  { id: 'heart', rho: RHO_MAX - 0.01, th: 0, r: 33, h: 24, kind: 'heart', name: 'The Last Cavern' },
)
export const nodes = NODES
export const nodeOf = (id: string) => NODES.find((n) => n.id === id)!
const LINKS: [string, string, GateId?][] = [
  ['plaza', 'hub0'],
  ['plaza', 'hub1'],
  ['plaza', 'hub2'],
  ['plaza', 'hub3'],
  ['plaza', 'hub4'],
  ['hub0', 'hub1'],
  ['hub1', 'hub2'],
  ['hub2', 'brood'],
  ['brood', 'hub3'],
  ['hub3', 'testing'],
  ['testing', 'hub4'],
  ['hub4', 'larder'],
  ['larder', 'hub0'],
  ['larder', 'command'],
  ['hub0', 'command'],
  ['hub1', 'surveillance'],
  ['hub2', 'science'],
  ['hub2', 'bio'],
  ['hub3', 'lifesupport'],
  ['hub3', 'dormitories'],
  ['hub4', 'weapons'],
  ['hub4', 'hangar'],
  ['hub0', 'ai'],
  ['hub1', 'observatory'],
  ['bio', 'forest'],
  ['lifesupport', 'fallen'],
  ['hangar', 'shuttle'],
  ['navigation', 'ai'],
  ['ai', 'comms'],
  ['comms', 'intel'],
  ['intel', 'observatory'],
  ['observatory', 'medical'],
  ['medical', 'alientech'],
  ['alientech', 'forest'],
  ['forest', 'fallen'],
  ['fallen', 'shield'],
  ['shield', 'shuttle'],
  ['shuttle', 'navigation'],
  ['ai', 'engine', 'rift-bridges'],
  ['observatory', 'core', 'rift-bridges'],
  ['forest', 'cryo', 'rift-bridges'],
  ['shield', 'lake', 'rift-bridges'],
  ['fallen', 'lake', 'undercroft'],
  ['engine', 'core'],
  ['core', 'cryo'],
  ['cryo', 'lake'],
  ['lake', 'engine'],
  ['core', 'heart'],
  ['cryo', 'heart'],
]
/** Where the sealed ways cross into the deep. */
export const SEAL_RHO = 222

// ── Routes ──
const arcDist = (a: THREE.Vector3, b: THREE.Vector3) => Math.acos(Math.min(1, a.dot(b))) * R_IN
function route(): Edge[] {
  const N = 4600
  const dirs: THREE.Vector3[] = []
  const rhos: number[] = []
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N
    const a = i * 2.399963
    const r = Math.sqrt(1 - y * y)
    const d = new V(Math.cos(a) * r, y, Math.sin(a) * r)
    dirs.push(d)
    rhos.push(dirToChart([d.x, d.y, d.z])[0])
  }
  const COS = Math.cos(9.6 / R_IN)
  const nb: number[][] = dirs.map(() => [])
  for (let i = 0; i < N; i++)
    for (let j = i + 1; j < N; j++) {
      if (dirs[i].y - dirs[j].y > 0.09) break
      if (dirs[i].dot(dirs[j]) > COS) {
        nb[i].push(j)
        nb[j].push(i)
      }
    }
  const ch = CHAMBERS.filter((c) => c.key !== 'heart').map((c) => ({ c, d: dirAt(c.rho, c.theta) }))
  const nDir = new Map(NODES.map((n) => [n.id, dirAt(n.rho, n.th)]))
  // (what it costs to dig here: a fixed unevenness, so nothing runs straight)
  const uneven = dirs.map((d) => 1 + 4.4 * noise(d.x * 7 + 9, d.y * 7, d.z * 7) ** 2)
  const dug = new Float32Array(N).fill(1e3)
  const edges: Edge[] = []
  LINKS.forEach(([a, b, gate], k) => {
    const A = nodeOf(a),
      B = nodeOf(b)
    const dA = a === 'plaza' ? dirAt(20, B.th) : nDir.get(a)!
    const dB = nDir.get(b)!
    const deep = A.rho > SEAL_RHO
    let sA = 0,
      sB = 0
    for (let i = 0; i < N; i++) {
      if (dirs[i].dot(dA) > dirs[sA].dot(dA)) sA = i
      if (dirs[i].dot(dB) > dirs[sB].dot(dB)) sB = i
    }
    const cost = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      const own = Math.min(arcDist(dirs[i], dA), arcDist(dirs[i], dB))
      let c = uneven[i]
      for (const x of ch) {
        const e = arcDist(dirs[i], x.d) - x.c.r
        if (e < 12 && own > 9) c += e < 9 ? 400 : 12
      }
      for (const n of NODES) {
        if (n.id === a || n.id === b) continue
        const e = arcDist(dirs[i], nDir.get(n.id)!) - n.r
        if (e < 9) c += n.kind === 'plaza' || n.kind === 'heart' ? 200 : 5
      }
      if (dug[i] < 15 && own > 16) c += 3.2
      // (only the sealed ways cross into the deep)
      if (!gate && (Math.abs(rhos[i] - SEAL_RHO) < 8 || deep !== rhos[i] > SEAL_RHO) && own > 10) c += 500
      cost[i] = c
    }
    const g = new Float32Array(N).fill(1e9)
    const from = new Int32Array(N).fill(-1)
    const done = new Uint8Array(N)
    g[sA] = 0
    const open = new Set([sA])
    while (open.size) {
      let i = -1
      for (const o of open) if (i < 0 || g[o] < g[i]) i = o
      open.delete(i)
      done[i] = 1
      if (i === sB) break
      for (const j of nb[i]) {
        const c = g[i] + arcDist(dirs[i], dirs[j]) * (cost[i] + cost[j]) * 0.5
        if (!done[j] && c < g[j]) {
          g[j] = c
          from[j] = i
          open.add(j)
        }
      }
    }
    let path: THREE.Vector3[] = []
    for (let i = sB; i >= 0; i = from[i]) path.unshift(dirs[i].clone())
    path[0] = dA.clone()
    path[path.length - 1] = dB.clone()
    for (let i = 0; i < N; i++) for (const p of path) dug[i] = Math.min(dug[i], arcDist(dirs[i], p))
    for (let r = 0; r < 3; r++) {
      const n = [path[0]]
      for (let i = 0; i < path.length - 1; i++)
        n.push(
          path[i]
            .clone()
            .lerp(path[i + 1], 0.25)
            .normalize(),
          path[i]
            .clone()
            .lerp(path[i + 1], 0.75)
            .normalize(),
        )
      n.push(path[path.length - 1])
      path = n
    }
    const even = [path[0]]
    let left = STEP
    for (let i = 1; i < path.length; i++) {
      let p = path[i - 1]
      let d = arcDist(p, path[i])
      while (d > left) {
        p = p
          .clone()
          .lerp(path[i], left / d)
          .normalize()
        even.push(p)
        d = arcDist(p, path[i])
        left = STEP
      }
      left -= d
    }
    even.push(path[path.length - 1])
    const pts: Pt[] = even.map((d, i) => {
      const [rho, th] = dirToChart([d.x, d.y, d.z])
      const s = i * STEP
      return { p: new V(), up: d, rho, th, lift: 0, w: 5.1 + noise(s * 0.05 + k * 31, k * 7.7, 0.5) * 2.6, h: 6.6 + noise(s * 0.04, k * 5.1, 3.3) * 5.5 }
    })
    const e: Edge = { id: `${a}-${b}`, a, b, gate, pts, len: (pts.length - 1) * STEP }
    if (gate) {
      let best = 0
      pts.forEach((p, i) => {
        if (Math.abs(p.rho - SEAL_RHO) < Math.abs(pts[best].rho - SEAL_RHO)) best = i
      })
      e.seal = best
    }
    edges.push(e)
  })
  // ── Up and down: level at the nodes, at the seals and where tunnels meet ──
  edges.forEach((e, k) => {
    const n = e.pts.length
    const free = e.pts.map((p, i) => {
      let d = Math.min(i, n - 1 - i) * STEP - 9
      for (const nd of NODES) d = Math.min(d, arcDist(p.up, nDir.get(nd.id)!) - nd.r - 4)
      if (e.seal !== undefined) d = Math.min(d, Math.abs(i - e.seal) * STEP - 9)
      for (const x of ch) d = Math.min(d, arcDist(p.up, x.d) - x.c.r - 4)
      if (d > 0) for (const o of edges) if (o !== e) for (let j = 0; j < o.pts.length; j += 2) d = Math.min(d, arcDist(p.up, o.pts[j].up) - 9)
      return Math.max(0, d)
    })
    const sg = hash(k + 3) < 0.5 ? -1 : 1
    const lift = free.map((d, i) => sg * Math.min(8, d * 0.24) * (0.7 + 0.3 * Math.sin(i * 0.12 + k)))
    for (let it = 0; it < 12; it++) for (let i = 1; i < n - 1; i++) lift[i] = (lift[i - 1] + 2 * lift[i] + lift[i + 1]) / 4
    e.pts.forEach((p, i) => {
      p.lift = lift[i]
      if (e.seal !== undefined) {
        const t = Math.max(0, 1 - Math.abs(i - e.seal) * 0.28)
        p.w = lerp(p.w, 6.2, t)
        p.h = lerp(p.h, 8.6, t)
      }
      p.p
        .copy(p.up)
        .multiplyScalar(R_IN + p.lift)
        .add(CENTRE)
    })
  })
  return edges
}
let made: Edge[] | null = null
/** (worked out afresh only by scripts/nestbake.mjs: it takes most of a second, and never comes out differently) */
export const baked = () => ((globalThis as { __NEST_COMPUTE?: boolean }).__NEST_COMPUTE ? null : BAKED)
function unpack(): Edge[] | null {
  const b = baked()
  if (!b) return null
  return b.routes.map(([a, z, gate, seal, f]) => {
    const pts: Pt[] = []
    for (let i = 0; i < f.length; i += 5) {
      const up = dirAt(f[i], f[i + 1])
      pts.push({ p: up.clone().multiplyScalar(R_IN + f[i + 2]).add(CENTRE), up, rho: f[i], th: f[i + 1], lift: f[i + 2], w: f[i + 3], h: f[i + 4] })
    }
    return { id: `${a}-${z}`, a, b: z, gate: (gate ?? undefined) as GateId | undefined, pts, len: (pts.length - 1) * STEP, seal: seal ?? undefined }
  })
}
export const nestEdges = () => (made ??= unpack() ?? route())

// ── The field ──
type Sample = { arch: number; floor: number }
/** `x, r`: a ball it all lies in. */
export type Prim = { x: THREE.Vector3; r: number; eval: (p: THREE.Vector3, out: Sample) => void }
let prims: Prim[] | null = null
const q = new V(),
  e1 = new V(),
  n2 = new V()
function build(): Prim[] {
  const out: Prim[] = []
  for (const e of nestEdges())
    for (let i = 0; i < e.pts.length - 1; i++) {
      const A = e.pts[i],
        B = e.pts[i + 1]
      const ab = B.p.clone().sub(A.p)
      const L2 = ab.lengthSq() || 1
      out.push({
        x: A.p,
        r: 16,
        eval: (p, o) => {
          const t = Math.min(1, Math.max(0, e1.copy(p).sub(A.p).dot(ab) / L2))
          q.copy(A.p).addScaledVector(ab, t)
          n2.copy(q).sub(CENTRE).normalize()
          e1.copy(p).sub(q)
          const v = e1.dot(n2)
          const h = Math.sqrt(Math.max(0, e1.lengthSq() - v * v))
          const w = lerp(A.w, B.w, t)
          o.arch = Math.hypot(h, (Math.max(0, v) * w) / lerp(A.h, B.h, t)) - w
          o.floor = v
        },
      })
    }
  for (const nd of NODES) {
    const d = dirAt(nd.rho, nd.th)
    const c0 = d.clone().multiplyScalar(R_IN).add(CENTRE)
    const seed = hash(nd.rho + nd.th) * 9
    if (nd.kind === 'plaza') {
      out.push({
        x: c0.clone().addScaledVector(d, 24),
        r: 44,
        eval: (p, o) => {
          e1.copy(p).sub(CENTRE)
          const r = e1.length()
          const h = Math.acos(Math.min(1, e1.dot(pole) / r)) * r
          o.arch = h - nd.r - 0.2
          // (below the plaza's own paving)
          o.floor = r - R_IN + 0.45 * (1 - THREE.MathUtils.smoothstep(h, 24.5, 27))
        },
      })
      continue
    }
    const x = new V().crossVectors(d, Math.abs(d.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0)).normalize()
    const z = new V().crossVectors(d, x)
    const heart = nd.kind === 'heart'
    out.push({
      x: c0,
      r: Math.max(nd.r, nd.h) * 1.15 + 4,
      eval: (p, o) => {
        e1.copy(p).sub(c0)
        const X = e1.dot(x),
          Z = e1.dot(z)
        const v = n2.copy(p).sub(CENTRE).length() - R_IN
        const a = Math.atan2(Z, X)
        const W = nd.r * (1 + (heart ? 0.02 : 0.1) * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 - seed * 2))
        const hh = Math.hypot(X, Z) / W,
          vv = Math.max(0, v) / nd.h
        o.arch = (Math.pow(hh ** 2.6 + vv ** 2.6, 1 / 2.6) - 1) * Math.min(W, nd.h)
        o.floor = v + (heart ? 0.35 : 0)
      },
    })
  }
  for (const c of CHAMBERS) {
    if (c.key === 'heart') continue
    const up = dirAt(c.rho, c.theta)
    const z = dirAt(c.rho - 1, c.theta).sub(up)
    z.addScaledVector(up, -z.dot(up)).normalize()
    const x = new V().crossVectors(up, z)
    const c0 = up
      .clone()
      .multiplyScalar(R_IN + 0.35)
      .add(CENTRE)
    const s = hash(c.n * 3.7) * 6.28
    const lobes = 3 + (c.n % 4)
    const H = c.h + 1.5
    const pw = 2.4 + (c.n % 3) * 0.7
    const back = backOf(c)
    out.push({
      x: c0.clone().addScaledVector(up, H / 2),
      r: Math.hypot(c.r + 4, H / 2),
      eval: (p, o) => {
        e1.copy(p).sub(c0)
        const X = e1.dot(x),
          Y = e1.dot(up),
          Z = e1.dot(z)
        const a = Math.atan2(Z, X)
        // (rough where it isn't in the way: the wall never comes inside the room's own radius)
        const W = c.r - 0.1 + 0.75 * (0.5 + 0.5 * Math.sin(a * lobes + s)) + 0.75 * (0.5 + 0.5 * Math.sin(a * 7 - s))
        const hh = Math.hypot(X, Z) / W,
          vv = Math.max(0, Y - 1) / H
        o.arch = (Math.pow(hh ** pw + vv ** pw, 1 / pw) - 1) * Math.min(W, H)
        o.floor = n2.copy(p).sub(CENTRE).length() - R_IN
      },
    })
    // the way in: an arch of its own, from inside to past the ramp's foot
    out.push({
      x: c0.clone().addScaledVector(z, c.r + back / 2),
      r: back / 2 + 14,
      eval: (p, o) => {
        e1.copy(p).sub(c0)
        const Z = e1.dot(z)
        const v = n2.copy(p).sub(CENTRE).length() - R_IN
        const tall = 9.4
        o.arch = Math.max(Math.hypot(e1.dot(x), Math.max(0, v) * (6.7 / tall)) - 6.7, Math.max(Z - (c.r + back + 1), c.r - 5 - Z))
        o.floor = v
      },
    })
  }
  return out
}
export const allPrims = () => (prims ??= build())
/** Every piece that can matter within `r` of c. */
export function primsNear(c: THREE.Vector3, r: number) {
  return allPrims().filter((p) => p.x.distanceTo(c) < p.r + r + 3)
}
const smp: Sample = { arch: 0, floor: 0 }
const rp = new V()
/** The rock: < 0 air, > 0 stone. */
export function rock(p: THREE.Vector3, list: Prim[]) {
  let a = 30,
    fs = 0,
    ws = 0
  for (const pr of list) {
    pr.eval(p, smp)
    const A = smp.arch
    if (A > 12) continue
    // (joined softly where they meet)
    const h = Math.max(0, 1.8 - Math.abs(a - A)) / 1.8
    a = Math.min(a, A) - h * h * 0.45
    const w = 1 / (0.15 + Math.max(0, A + 5)) ** 3
    fs += smp.floor * w
    ws += w
  }
  if (!ws) return 12
  const floor = fs / ws
  // rough walls; the floor only a little uneven
  const up = THREE.MathUtils.smoothstep(floor, 0.4, 3.2)
  // (far from the surface the roughness changes nothing)
  if (up > 0 && a > -3.5 && a < 4) {
    const n = (noise(p.x * 0.16, p.y * 0.16, p.z * 0.16) - 0.42) * 2.6 + (noise(p.x * 0.5, p.y * 0.5, p.z * 0.5) - 0.5) * 1.1
    a += Math.max(-1.3, n * 0.75) * up
  }
  // (up in the crust it is the Throat's own rock)
  if (rp.copy(p).sub(CENTRE).length() > R_CEIL + 1.5) return Math.max(a, 1e-4)
  return Math.max(a, -floor)
}
/** From inside, along `dir`: where the rock begins (within `max` m), or null. */
export function cast(p: THREE.Vector3, dir: THREE.Vector3, max: number) {
  const list = primsNear(p, max)
  const x = p.clone()
  let d = 0
  for (let i = 0; i < 60 && d < max; i++) {
    const f = rock(x, list)
    if (f > -0.06) return { p: x, d }
    const st = Math.max(0.1, -f * 0.5)
    x.addScaledVector(dir, st)
    d += st
  }
  return null
}
/** Lights set in the rock: what they light is baked into it (NestView.tsx). `wall`, `n`: where it's fixed, facing. */
export type Glow = { p: THREE.Vector3; c: [number, number, number]; r: number; wall: THREE.Vector3; n: THREE.Vector3; node?: string }
let lights: Glow[] | null = null
export function glows(): Glow[] {
  if (lights) return lights
  const bk = baked()
  if (bk) return (lights = bk.glows.map(([f, node]) => ({ p: new V(f[0], f[1], f[2]), c: [f[3], f[4], f[5]], r: f[6], wall: new V(f[7], f[8], f[9]), n: new V(f[10], f[11], f[12]), node: node ?? undefined })))
  const out: Glow[] = (lights = [])
  nestEdges().forEach((e, k) => {
    for (let i = 3, j = k; i < e.pts.length - 2; i += 5, j++) {
      const P = e.pts[i],
        Q = e.pts[i + 1]
      const side = new V()
        .crossVectors(P.up, Q.p.clone().sub(P.p))
        .normalize()
        .multiplyScalar(j % 2 ? 1 : -1)
      const hit = cast(P.p.clone().addScaledVector(P.up, 1.6 + (j % 3) * 0.9), side, 14)
      if (!hit) continue
      const sc = paletteAt(P.rho, P.th)[2]
      const k1 = 0.72 + 0.28 * hash(k * 7 + i)
      out.push({ p: hit.p.clone().addScaledVector(side, -1), c: [sc[0] * k1, sc[1] * k1, sc[2] * k1], r: 13, wall: hit.p, n: side.clone().negate() })
    }
  })
  // either side of each chamber's way in
  for (const c of CHAMBERS) {
    if (c.key === 'heart') continue
    const p = dirAt(c.rho - c.r - 8, c.theta)
    const z = dirAt(c.rho - c.r - 9, c.theta).sub(p)
    const x = new V().crossVectors(p, z).normalize()
    for (const s of [-1, 1]) {
      const dir = x.clone().multiplyScalar(s)
      const hit = cast(at(c.rho - c.r - 8, c.theta, 2.6), dir, 12)
      if (hit) out.push({ p: hit.p.clone().addScaledVector(dir, -1.2), c: paletteAt(c.rho, c.theta)[2], r: 14, wall: hit.p, n: dir.clone().negate(), node: c.key })
    }
  }
  const TINT: Record<string, [number, number, number]> = { forest: [0.55, 0.85, 1.0], lake: [0.4, 0.7, 0.75], brood: [1.0, 0.72, 0.36], testing: [0.75, 0.95, 0.82] }
  for (const nd of NODES) {
    const wide = nd.kind === 'plaza' || nd.kind === 'heart'
    const N = nd.kind === 'mouth' ? 4 : nd.kind === 'plaza' ? 12 : Math.max(3, Math.round(nd.r / 3))
    const c0 = at(nd.rho, nd.th)
    const up = c0.clone().sub(CENTRE).normalize()
    const x = new V().crossVectors(up, Math.abs(up.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0)).normalize()
    const z = new V().crossVectors(up, x)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + nd.th + 0.6
      const dir = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a))
      const from = wide
        ? c0
            .clone()
            .addScaledVector(dir, nd.r - 5)
            .addScaledVector(up, 2.4 + (i % 4) * (nd.kind === 'plaza' ? 9 : 2))
        : c0.clone().addScaledVector(up, 1.8 + (i % 3) * 1.6)
      const hit = cast(from, dir, nd.r + 6)
      if (!hit || (nd.kind === 'mouth' && hit.d > nd.r + 2.5)) continue
      out.push({
        p: hit.p.clone().addScaledVector(dir, -1.2),
        c: TINT[nd.id] ?? paletteAt(nd.rho, nd.th)[2],
        r: nd.kind === 'plaza' ? 22 : 17,
        wall: hit.p,
        n: dir.clone().negate(),
        node: nd.id,
      })
    }
  }
  return out
}
