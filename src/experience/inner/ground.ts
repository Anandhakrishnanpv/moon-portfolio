import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE } from '../world/planet'
import { chartToDir, R_IN, RHO_MAX, RINGS, ROADS } from './plan'

/**
 * The inner world's ground, and the Great Rift (docs/HOLLOW-MOON.md): the ground is a mesh laid on the
 * chart's grid (rings of rho, spokes of theta), open where the Rift cuts round the far side (rho 214–234)
 * and over the Heart's pit (within 20 m of the far pole). The Rift: two rock walls 14 m down to a floor of
 * rubble, a low rock lip on each rim (you can't drive in by accident) broken only at the bridges' heads.
 */
export const RIFT_FLOOR = R_IN - 14
export const UNDERCROFT = 215 // ° (the hidden crossing's bearing)
export const PIT_R = 20 // m round the far pole: the Heart's pit (chamber 20 builds in it)
export const BRIDGES = ROADS.filter((r) => r.kind === 'bridge').map((r) => ({ key: r.key, theta: r.path![0][1], w: r.w }))

const P = (rho: number, th: number, r: number) => {
  const d = chartToDir(rho, th)
  return new THREE.Vector3(d[0] * r + CENTRE.x, d[1] * r + CENTRE.y, d[2] * r + CENTRE.z)
}
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vn(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy)
  return hash(ix, iy) * (1 - u) * (1 - v) + hash(ix + 1, iy) * u * (1 - v) + hash(ix, iy + 1) * (1 - u) * v + hash(ix + 1, iy + 1) * u * v
}

/** A grid over (rho, theta) → geometry; `keep(rhoMid, thMid)` decides each cell; `at(rho, th)` places it. */
function chartGrid(rhos: number[], ths: number[], keep: (r: number, t: number) => boolean, at: (r: number, t: number) => THREE.Vector3) {
  const pos: number[] = [],
    idx: number[] = []
  const NT = ths.length
  for (const r of rhos)
    for (const t of ths) {
      const p = at(r, t)
      pos.push(p.x, p.y, p.z)
    }
  for (let i = 0; i < rhos.length - 1; i++)
    for (let j = 0; j < NT - 1; j++) {
      if (!keep((rhos[i] + rhos[i + 1]) / 2, (ths[j] + ths[j + 1]) / 2)) continue
      const a = i * NT + j,
        b = a + 1,
        c = a + NT,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // (normals out from the centre)
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3(),
    w = new THREE.Vector3()
  let flip = 0
  for (let i = 0; i < Math.min(50, n.count); i++) {
    v.fromBufferAttribute(n, i)
    w.fromBufferAttribute(p, i).sub(CENTRE)
    flip += v.dot(w) < 0 ? 1 : -1
  }
  if (flip > 0) {
    const ix = g.index!.array as Uint32Array | Uint16Array
    for (let k = 0; k < ix.length; k += 3) {
      const t = ix[k + 1]
      ix[k + 1] = ix[k + 2]
      ix[k + 2] = t
    }
    g.computeVertexNormals()
  }
  return g
}
const range = (a: number, b: number, step: number) => {
  const out: number[] = []
  const n = Math.max(1, Math.round((b - a) / step))
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n)
  return out
}

export function buildGround() {
  const inRift = (r: number) => r > RINGS.rift[0] && r < RINGS.rift[1]
  const inPit = (r: number) => r > RHO_MAX - PIT_R
  const ths = range(0, 360, 1.5)
  // (the two halves: near side and the Deep, the Rift's band between them left open)
  const near = chartGrid(range(0, RINGS.rift[0], 1.6), ths, (r) => !inRift(r), (r, t) => P(r, t, R_IN))
  const deep = chartGrid(range(RINGS.rift[1], RHO_MAX - PIT_R, 1.6), ths, (r) => !inPit(r), (r, t) => P(r, t, R_IN))
  const ground = mergeGeometries([near.toNonIndexed(), deep.toNonIndexed()])!
  near.dispose()
  deep.dispose()
  const n = ground.getAttribute('position').count
  const shade = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    shade[i * 2] = 1
    shade[i * 2 + 1] = 0.12
  }
  ground.setAttribute('aShade', new THREE.BufferAttribute(shade, 2))

  // ── The Rift: walls, floor ──
  const rock: THREE.BufferGeometry[] = []
  const wallAt = (rho: number, inward: number) => (r: number, t: number) => {
    // r here runs from 0 (top) to 1 (bottom); the wall bulges with noise
    const rr = R_IN - (R_IN - RIFT_FLOOR) * r
    const n2 = (vn(t * 0.35, r * 4) - 0.5) * 2.4 + (vn(t * 1.7, r * 13) - 0.5) * 0.8
    return P(rho + inward * (n2 + 0.6 * Math.sin(r * Math.PI)), t, rr)
  }
  const ts = range(0, 360, 1)
  const ks = range(0, 1, 1 / 12)
  rock.push(chartGrid(ks, ts, () => true, wallAt(RINGS.rift[0], 1)))
  rock.push(chartGrid(ks, ts, () => true, wallAt(RINGS.rift[1], -1)))
  rock.push(
    chartGrid(range(RINGS.rift[0], RINGS.rift[1], 1), ts, () => true, (r, t) =>
      P(r, t, RIFT_FLOOR + (vn(r * 0.4, t * 0.5) - 0.5) * 1.6 + vn(r * 2.1, t * 2.3) * 0.6),
    ),
  )
  // ── The rims' lips: a low wall of rock on each edge, broken at the bridges' heads ──
  const lips: THREE.BufferGeometry[] = []
  const gapAt = (t: number, rho: number) =>
    // (at the bridges' heads, and the Undercroft's: a rock bars that one until it's found — inner/Gates.tsx)
    [...BRIDGES, { theta: UNDERCROFT, w: 9 }].some((b) => {
      const d = Math.abs(((t - b.theta + 540) % 360) - 180)
      const half = ((b.w / 2 + 1.5) / (2 * Math.PI * R_IN * Math.sin(rho / R_IN))) * 360
      return d < half
    })
  for (const [rho, side] of [
    [RINGS.rift[0] - 0.8, -1],
    [RINGS.rift[1] + 0.8, 1],
  ] as const) {
    let run: number[] = []
    const flush = () => {
      if (run.length > 1) {
        for (let k = 0; k < run.length - 1; k++) {
          const t0 = run[k],
            t1 = run[k + 1]
          const a = P(rho, t0, R_IN - 0.4),
            b = P(rho, t1, R_IN - 0.4)
          const up = a.clone().sub(CENTRE).normalize()
          const along = b.clone().sub(a)
          const len = along.length()
          const x = along.normalize()
          const z = new THREE.Vector3().crossVectors(x, up)
          const h = 1.0 + vn(t0 * 0.8, rho) * 0.5
          const box = new THREE.BoxGeometry(len + 0.15, h + 0.4, 1.3 + vn(t0, side) * 0.4)
          box.translate(0, (h + 0.4) / 2, 0)
          box.applyMatrix4(new THREE.Matrix4().makeBasis(x, up, z).setPosition(a.clone().lerp(b, 0.5)))
          lips.push(box)
        }
      }
      run = []
    }
    for (let t = 0; t <= 360; t += 2) {
      if (gapAt(t, rho)) flush()
      else run.push(t)
    }
    flush()
  }
  const lipHulls = lips.map((g) => new Float32Array((g.index ? g.toNonIndexed() : g).getAttribute('position').array))
  const flat = [...rock, ...lips].map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    if (n.getAttribute('uv')) n.deleteAttribute('uv')
    if (!n.getAttribute('normal')) n.computeVertexNormals()
    return n
  })
  const rift = mergeGeometries(flat)!
  for (const g of rock) g.dispose()
  for (const g of lips) g.dispose()
  const tri = (g: THREE.BufferGeometry) => {
    const ni = g.index ? g.toNonIndexed() : g
    const pos = new Float32Array(ni.getAttribute('position').array)
    const idx = new Uint32Array(pos.length / 3)
    for (let i = 0; i < idx.length; i++) idx[i] = i
    return { pos, idx }
  }
  return { ground, rift, groundCollider: tri(ground), riftCollider: tri(rift), lipHulls }
}
