import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { PIT_R } from './ground'
import { CHAMBERS, chartToDir, dirToChart, R_CEIL, R_IN, RHO_MAX } from './plan'
import { metreUV, paletteAt } from './surface'
import { allPrims, glows, primsNear, rock, type Glow, type Prim } from './nest'

/**
 * The nest's rock, meshed from its distance field (surface nets) a block at a time, so building it never holds up
 * a frame. Each block: the mesh (drawn only near), and the same triangles for the colliders. What the lights in
 * the rock light is baked into it (aGlow), so a thousand lamps cost nothing.
 */
const CELL = 1.55
const N = 14 // cells a block
export const BLOCK = CELL * N
export type Block = { centre: [number, number, number]; pos: Float32Array; nrm: Int8Array; uv: Float32Array; glow: Uint8Array }
/** A block's geometry, for drawing. */
export function blockGeometry(b: Block) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(b.pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 4, true))
  geo.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2))
  geo.setAttribute('aGlow', new THREE.BufferAttribute(b.glow, 4, true))
  geo.setAttribute('aCh', new THREE.BufferAttribute(new Uint8Array(b.pos.length / 3), 1))
  geo.userData.metre = true
  geo.computeBoundingSphere()
  return geo
}

const V = THREE.Vector3
function lightsOf(): Glow[] {
  const out = [...glows()]
  // (the chambers' own lamps light their walls too)
  for (const c of CHAMBERS) {
    if (c.key === 'heart') continue
    const up = new V(...chartToDir(c.rho, c.theta))
    const z = new V(...chartToDir(c.rho - 1, c.theta)).sub(up)
    z.addScaledVector(up, -z.dot(up)).normalize()
    const f = { up, z, x: new V().crossVectors(up, z), origin: up.clone().multiplyScalar(R_IN + 0.35).add(CENTRE) }
    const col = paletteAt(c.rho, c.theta)[2]
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + 0.62 + (i * (Math.PI * 2 - 1.24)) / 5
      const p = f.origin
        .clone()
        .addScaledVector(f.x, Math.cos(a) * (c.r - 4.6))
        .addScaledVector(f.up, 5.4)
        .addScaledVector(f.z, Math.sin(a) * (c.r - 4.6))
      out.push({ p, c: [col[0] * 1.5, col[1] * 1.5, col[2] * 1.5], r: 17, wall: p, n: f.up })
    }
    const top = f.origin.clone().addScaledVector(f.up, c.h * 0.6)
    out.push({ p: top, c: [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8], r: c.r + 6, wall: top, n: f.up })
  }
  return out
}

function mesh(bx: number, by: number, bz: number, list: Prim[], lights: Glow[]): Block | null {
  const S = N + 2 // samples −1…N
  const f = new Float32Array(S * S * S)
  const p = new V()
  const ox = bx * BLOCK + CENTRE.x,
    oy = by * BLOCK + CENTRE.y,
    oz = bz * BLOCK + CENTRE.z
  let neg = 0
  for (let k = 0; k < S; k++)
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        p.set(ox + (i - 1) * CELL, oy + (j - 1) * CELL, oz + (k - 1) * CELL)
        const v = rock(p, list)
        f[i + S * (j + S * k)] = v
        if (v < 0) neg++
      }
  if (!neg || neg === f.length) return null
  // a vertex in each cell the surface passes through
  const C = S - 1
  const vid = new Int32Array(C * C * C).fill(-1)
  const verts: number[] = []
  for (let k = 0; k < C; k++)
    for (let j = 0; j < C; j++)
      for (let i = 0; i < C; i++) {
        const s = (a: number, b: number, c: number) => f[i + a + S * (j + b + S * (k + c))]
        let n = 0,
          x = 0,
          y = 0,
          z = 0
        const edge = (a0: number, b0: number, c0: number, a1: number, b1: number, c1: number) => {
          const u = s(a0, b0, c0),
            w = s(a1, b1, c1)
          if (u < 0 === w < 0) return
          const t = u / (u - w)
          x += a0 + (a1 - a0) * t
          y += b0 + (b1 - b0) * t
          z += c0 + (c1 - c0) * t
          n++
        }
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            edge(0, a, b, 1, a, b)
            edge(a, 0, b, a, 1, b)
            edge(a, b, 0, a, b, 1)
          }
        if (!n) continue
        vid[i + C * (j + C * k)] = verts.length / 3
        verts.push(ox + (i - 1 + x / n) * CELL, oy + (j - 1 + y / n) * CELL, oz + (k - 1 + z / n) * CELL)
      }
  const tris: number[] = []
  const id = (i: number, j: number, k: number) => vid[i + C * (j + C * k)]
  for (let k = 1; k < N + 1; k++)
    for (let j = 1; j < N + 1; j++)
      for (let i = 1; i < N + 1; i++) {
        const a = f[i + S * (j + S * k)] < 0
        const quad = (b: boolean, q: number[]) => {
          if (a === b) return
          // (facing the air)
          if (a) tris.push(q[0], q[2], q[1], q[0], q[3], q[2])
          else tris.push(q[0], q[1], q[2], q[0], q[2], q[3])
        }
        quad(f[i + 1 + S * (j + S * k)] < 0, [id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k)])
        quad(f[i + S * (j + 1 + S * k)] < 0, [id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1)])
        quad(f[i + S * (j + S * (k + 1))] < 0, [id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k)])
      }
  // (open where the Throat comes down, and over the Heart's pit)
  const keep: number[] = []
  const m = new V()
  for (let t = 0; t < tris.length; t += 3) {
    m.set(0, 0, 0)
    for (let e = 0; e < 3; e++) m.add(p.fromArray(verts, tris[t + e] * 3))
    m.divideScalar(3).sub(CENTRE)
    const r = m.length()
    if (r > R_CEIL + 0.9) continue
    m.divideScalar(r)
    if (r < R_IN + 3 && dirToChart([m.x, m.y, m.z])[0] > RHO_MAX - PIT_R - 1.5) continue
    keep.push(tris[t], tris[t + 1], tris[t + 2])
  }
  if (!keep.length) return null
  // normals from the field, glow from the lights near
  const nv = verts.length / 3
  const nrm = new Float32Array(nv * 3)
  const glow = new Uint8Array(nv * 3)
  const n = new V(),
    d = new V()
  const used = new Uint8Array(nv)
  for (const i of keep) used[i] = 1
  for (let i = 0; i < nv; i++) {
    if (!used[i]) continue
    p.fromArray(verts, i * 3)
    const h = 0.35
    const g = (x: number, y: number, z: number) => rock(d.set(p.x + x, p.y + y, p.z + z), list)
    n.set(g(h, 0, 0) - g(-h, 0, 0), g(0, h, 0) - g(0, -h, 0), g(0, 0, h) - g(0, 0, -h)).normalize().negate()
    n.toArray(nrm, i * 3)
    let cr = 0,
      cg = 0,
      cb = 0
    for (const l of lights) {
      d.copy(l.p).sub(p)
      const dd = d.length()
      if (dd > l.r) continue
      const w = 1 - dd / l.r
      const k = (w * w * Math.max(0, (d.dot(n) / (dd + 0.01)) * 0.75 + 0.25) * 2.1) / (1 + dd * dd * 0.016)
      cr += l.c[0] * k
      cg += l.c[1] * k
      cb += l.c[2] * k
    }
    // (kept under white: 0…1 is stored, 0…2 is meant)
    const c = (x: number) => Math.round(255 * Math.min(1, (x / (1 + x * 0.35)) / 2))
    glow[i * 3] = c(cr)
    glow[i * 3 + 1] = c(cg)
    glow[i * 3 + 2] = c(cb)
  }
  // non-indexed (uv seams)
  const T = keep.length
  const pos = new Float32Array(T * 3),
    nn = new Int8Array(T * 4),
    gl = new Uint8Array(T * 4)
  const nf = new Float32Array(T * 3)
  for (let i = 0; i < T; i++)
    for (let e = 0; e < 3; e++) {
      pos[i * 3 + e] = verts[keep[i] * 3 + e]
      nf[i * 3 + e] = nrm[keep[i] * 3 + e]
      nn[i * 4 + e] = Math.round(nrm[keep[i] * 3 + e] * 127)
      gl[i * 4 + e] = glow[keep[i] * 3 + e]
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nf, 3))
  metreUV(geo, true)
  return { centre: [ox + BLOCK / 2, oy + BLOCK / 2, oz + BLOCK / 2], pos, nrm: nn, uv: geo.getAttribute('uv').array as Float32Array, glow: gl }
}

/** Whether any of a block could be open (a coarse look first: most of what a bounding ball covers is rock). */
function touches(c: THREE.Vector3, list: Prim[]) {
  const p = new V()
  const st = BLOCK / 4
  for (let x = 0; x < 5; x++)
    for (let y = 0; y < 5; y++)
      for (let z = 0; z < 5; z++) if (rock(p.set(c.x + (x - 2) * st, c.y + (y - 2) * st, c.z + (z - 2) * st), list) < 5) return true
  return false
}

/** Every block, one per step (about a millisecond or two each). */
export function* buildNest(): Generator<Block | null> {
  const keys = new Set<string>()
  const add = (p: THREE.Vector3, r: number) => {
    const lo = [p.x - CENTRE.x - r, p.y - CENTRE.y - r, p.z - CENTRE.z - r].map((v) => Math.floor(v / BLOCK))
    const hi = [p.x - CENTRE.x + r, p.y - CENTRE.y + r, p.z - CENTRE.z + r].map((v) => Math.floor(v / BLOCK))
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) keys.add(`${x},${y},${z}`)
  }
  for (const p of allPrims()) add(p.x, p.r + 2)
  const lights = lightsOf()
  yield null
  const ctr = new V()
  const RB = BLOCK * 0.87 + 2
  for (const key of keys) {
    const [x, y, z] = key.split(',').map(Number)
    ctr.set(x + 0.5, y + 0.5, z + 0.5).multiplyScalar(BLOCK).add(CENTRE)
    const list = primsNear(ctr, RB)
    yield list.length && touches(ctr, list)
      ? mesh(
          x,
          y,
          z,
          list,
          lights.filter((l) => l.p.distanceTo(ctr) < l.r + RB),
        )
      : null
  }
}
