import { CAMP, CHAMBERS, GLOWS, LIFT_PAD, MYTH_R, MYTH_SITES, chamberAt, nearestTunnel, type Chamber, type GlowLight } from './layout'
import { BAKE_SCALE, CHUNK } from './consts'
import { field, hash3, PRIMS, vnoise3, type Prim } from './sdf'

/**
 * Builds the caves' meshes, one chunk (32 m a side) at a time, in workers (cave.worker.ts): samples the
 * field (sdf.ts) on a 1 m grid, draws its zero surface with naive surface nets (a vertex per cell the
 * surface passes through, at the mean of its edge crossings; a quad across every edge it crosses), and bakes
 * each vertex's light into its colour — the glow of crystals, moss, old marks and the Heart (layout GLOWS),
 * dimmed by how shut in it is (ambient occlusion from the field itself). Then the rock's own furniture is
 * grown on it: stalactites from the roofs, stalagmites and boulders by the walls, crystals, lamp moss,
 * the old marks' standing stones — merged into the chunk's meshes (no extra draw calls), the rock into its
 * rock, the glowing parts into a second, unlit mesh.
 *
 * Chunks own the grid edges in [0, 32) along the edge and [1, 32] across it, so neighbouring chunks meet
 * without a seam or an overlap (the same samples, the same vertices on both sides).
 */
export const VOXEL = 1
export { CHUNK }
const S = CHUNK + 2 // samples a side

export type ChunkKey = [number, number, number]
export interface ChunkMesh {
  key: ChunkKey
  rock: { pos: Float32Array; nrm: Float32Array; bake: Uint16Array; idx: Uint32Array; surf: number }
  glow: { pos: Float32Array; col: Uint16Array; idx: Uint32Array } | null
}

/** Every chunk the caves touch. */
export function chunkList(): ChunkKey[] {
  const set = new Set<string>()
  const out: ChunkKey[] = []
  for (const p of PRIMS) {
    for (let cx = Math.floor((p.min[0] - 1) / CHUNK); cx <= Math.floor((p.max[0] + 1) / CHUNK); cx++)
      for (let cy = Math.floor((p.min[1] - 1) / CHUNK); cy <= Math.floor((p.max[1] + 1) / CHUNK); cy++)
        for (let cz = Math.floor((p.min[2] - 1) / CHUNK); cz <= Math.floor((p.max[2] + 1) / CHUNK); cz++) {
          const k = cx + ',' + cy + ',' + cz
          if (!set.has(k)) {
            set.add(k)
            out.push([cx, cy, cz])
          }
        }
  }
  return out
}

function primsIn(x0: number, y0: number, z0: number, size: number, pad: number): Prim[] {
  return PRIMS.filter(
    (p) =>
      p.max[0] >= x0 - pad &&
      p.min[0] <= x0 + size + pad &&
      p.max[1] >= y0 - pad &&
      p.min[1] <= y0 + size + pad &&
      p.max[2] >= z0 - pad &&
      p.min[2] <= z0 + size + pad,
  )
}

// ── geometry accumulators ──
class Geo {
  pos: number[] = []
  nrm: number[] = []
  col: number[] = []
  idx: number[] = []
  get n() {
    return this.pos.length / 3
  }
}

/** The light baked at a point (linear RGB), facing n, shut in by `ao` (0…1). */
export function bakeAt(lights: readonly GlowLight[], x: number, y: number, z: number, nx: number, ny: number, nz: number, ao: number, out: number[]) {
  // (a faint grey-blue the rock gives back everywhere: never pitch black, the headlamps do the rest)
  let r = 0.034,
    g = 0.038,
    b = 0.048
  for (const L of lights) {
    const dx = L.p[0] - x,
      dy = L.p[1] - y,
      dz = L.p[2] - z
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 > L.range * L.range) continue
    const d = Math.sqrt(d2) + 1e-6
    const lam = Math.max(0, (dx * nx + dy * ny + dz * nz) / d) * 0.8 + 0.2
    const q = d / L.range
    const ref = L.range * 0.2
    const fall = (1 - q * q * q * q) ** 2 / (1 + d2 / (ref * ref))
    const k = lam * fall
    r += L.c[0] * k
    g += L.c[1] * k
    b += L.c[2] * k
  }
  out[0] = r * ao
  out[1] = g * ao
  out[2] = b * ao
}
const tmp3 = [0, 0, 0]

/** Builds one chunk (null when the surface misses it). */
export function buildChunk(key: ChunkKey): ChunkMesh | null {
  const [cx, cy, cz] = key
  const x0 = cx * CHUNK * VOXEL,
    y0 = cy * CHUNK * VOXEL,
    z0 = cz * CHUNK * VOXEL
  const prims = primsIn(x0, y0, z0, CHUNK * VOXEL, 6)
  if (!prims.length) return null
  const F = (x: number, y: number, z: number) => field(prims, x, y, z)
  // ── 1. Sample, skipping blocks well clear of the surface ──
  const f = new Float32Array(S * S * S)
  const B = 8
  const L = 2 // (a bound on the field's slope: the noise and the ellipsoids' approximation steepen it)
  for (let bk = 0; bk < S; bk += B)
    for (let bj = 0; bj < S; bj += B)
      for (let bi = 0; bi < S; bi += B) {
        const ni = Math.min(B, S - bi),
          nj = Math.min(B, S - bj),
          nk = Math.min(B, S - bk)
        const c = F(x0 + (bi + (ni - 1) / 2) * VOXEL, y0 + (bj + (nj - 1) / 2) * VOXEL, z0 + (bk + (nk - 1) / 2) * VOXEL)
        const half = (Math.sqrt(3) * (B - 1) * VOXEL) / 2
        const fill = Math.abs(c) > (half + 3) * L ? (c > 0 ? 50 : -50) : null
        for (let k = bk; k < bk + nk; k++)
          for (let j = bj; j < bj + nj; j++)
            for (let i = bi; i < bi + ni; i++) f[i + S * (j + S * k)] = fill ?? F(x0 + i * VOXEL, y0 + j * VOXEL, z0 + k * VOXEL)
      }
  // ── 2. A vertex in every cell the surface crosses ──
  const C = S - 1 // cells a side
  const cell = new Int32Array(C * C * C).fill(-1)
  const rock = new Geo()
  const at = (i: number, j: number, k: number) => f[i + S * (j + S * k)]
  const EDGES = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ]
  const corner = new Float32Array(8)
  for (let k = 0; k < C; k++)
    for (let j = 0; j < C; j++)
      for (let i = 0; i < C; i++) {
        let neg = 0
        for (let c = 0; c < 8; c++) {
          const v = at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))
          corner[c] = v
          if (v < 0) neg++
        }
        if (neg === 0 || neg === 8) continue
        let sx = 0,
          sy = 0,
          sz = 0,
          n = 0
        for (const [a, b] of EDGES) {
          const fa = corner[a],
            fb = corner[b]
          if (fa < 0 === fb < 0) continue
          const t = fa / (fa - fb)
          sx += (a & 1) + ((b & 1) - (a & 1)) * t
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t
          n++
        }
        // the gradient over the cell (rock is +): the normal points the other way, into the air
        let gx = corner[1] - corner[0] + corner[3] - corner[2] + corner[5] - corner[4] + corner[7] - corner[6],
          gy = corner[2] - corner[0] + corner[3] - corner[1] + corner[6] - corner[4] + corner[7] - corner[5],
          gz = corner[4] - corner[0] + corner[5] - corner[1] + corner[6] - corner[2] + corner[7] - corner[3]
        const gl = Math.hypot(gx, gy, gz) || 1
        gx /= -gl
        gy /= -gl
        gz /= -gl
        cell[i + C * (j + C * k)] = rock.n
        rock.pos.push(x0 + (i + sx / n) * VOXEL, y0 + (j + sy / n) * VOXEL, z0 + (k + sz / n) * VOXEL)
        rock.nrm.push(gx, gy, gz)
      }
  if (rock.n === 0) return null
  // ── 3. Quads across the crossed edges this chunk owns ──
  const ci = (i: number, j: number, k: number) => cell[i + C * (j + C * k)]
  // (wound by the axis and which side the air is on — never by the quad's own shape: a folded quad's first
  // triangle can point the wrong way, and the wall then had holes where it went unseen from the air side)
  const quad = (a: number, b: number, c: number, d: number, keep: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (keep) rock.idx.push(a, b, c, a, c, d)
    else rock.idx.push(a, d, c, a, c, b)
  }
  for (let k = 0; k <= CHUNK; k++)
    for (let j = 0; j <= CHUNK; j++)
      for (let i = 0; i <= CHUNK; i++) {
        const v0 = at(i, j, k) < 0
        // along x
        if (i < CHUNK && j >= 1 && k >= 1 && v0 !== at(i + 1, j, k) < 0) {
          // (the cells in order round +x; the air on −x when v0)
          quad(ci(i, j - 1, k - 1), ci(i, j, k - 1), ci(i, j, k), ci(i, j - 1, k), !v0)
        }
        if (j < CHUNK && i >= 1 && k >= 1 && v0 !== at(i, j + 1, k) < 0) {
          // (round −y)
          quad(ci(i - 1, j, k - 1), ci(i, j, k - 1), ci(i, j, k), ci(i - 1, j, k), v0)
        }
        if (k < CHUNK && i >= 1 && j >= 1 && v0 !== at(i, j, k + 1) < 0) {
          // (round +z)
          quad(ci(i - 1, j - 1, k), ci(i, j - 1, k), ci(i, j, k), ci(i - 1, j, k), !v0)
        }
      }
  if (rock.idx.length === 0) return null
  // ── 4. Light: the glows near, dimmed where it's shut in ──
  const lights = GLOWS.filter((L) => {
    const r = L.range + CHUNK
    return Math.abs(L.p[0] - (x0 + CHUNK / 2)) < r && Math.abs(L.p[1] - (y0 + CHUNK / 2)) < r && Math.abs(L.p[2] - (z0 + CHUNK / 2)) < r
  })
  const nv = rock.n
  for (let v = 0; v < nv; v++) {
    const x = rock.pos[v * 3],
      y = rock.pos[v * 3 + 1],
      z = rock.pos[v * 3 + 2]
    const nx = rock.nrm[v * 3],
      ny = rock.nrm[v * 3 + 1],
      nz = rock.nrm[v * 3 + 2]
    const fa = F(x + nx * 1.5, y + ny * 1.5, z + nz * 1.5),
      fb = F(x + nx * 4, y + ny * 4, z + nz * 4)
    const open = Math.min(1, Math.max(0, -fa / 1.5)) * 0.5 + Math.min(1, Math.max(0, -fb / 4)) * 0.5
    const ao = 0.3 + 0.7 * open
    bakeAt(lights, x, y, z, nx, ny, nz, ao, tmp3)
    rock.col.push(tmp3[0], tmp3[1], tmp3[2])
  }
  // ── 5. The rock's furniture ──
  const glow = new Geo()
  const surf = rock.idx.length
  grow(rock, glow, nv, F, lights, x0, y0, z0)
  return pack(key, rock, glow, surf)
}

function pack(key: ChunkKey, rock: Geo, glow: Geo, surf: number): ChunkMesh {
  const enc = (a: number[]) => {
    const o = new Uint16Array(a.length)
    for (let i = 0; i < a.length; i++) o[i] = Math.min(65535, Math.max(0, Math.round((a[i] / BAKE_SCALE) * 65535)))
    return o
  }
  return {
    key,
    rock: { pos: new Float32Array(rock.pos), nrm: new Float32Array(rock.nrm), bake: enc(rock.col), idx: new Uint32Array(rock.idx), surf },
    glow: glow.idx.length ? { pos: new Float32Array(glow.pos), col: enc(glow.col), idx: new Uint32Array(glow.idx) } : null,
  }
}

// ── props ──
type V3 = [number, number, number]
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
function basis(axis: V3): [V3, V3] {
  const t: V3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = norm(crossV(axis, t))
  return [u, crossV(axis, u)]
}

/**
 * A lathed shape along `axis` from `base`: rings at (height, radius) of `profile`, `sides` round, each
 * vertex's radius roughened by `rough`. Normals from its faces. Lit with the baked light (`lights`) when
 * `lit`, else coloured `col` (the glow mesh: HDR, unlit).
 */
function lathe(
  g: Geo,
  base: V3,
  axis: V3,
  profile: [number, number][],
  sides: number,
  seed: number,
  rough: number,
  lights: readonly GlowLight[] | null,
  col: V3,
  spin = 0,
) {
  const [u, w] = basis(axis)
  const first = g.n
  const i0 = g.idx.length
  for (let r = 0; r < profile.length; r++) {
    const [h, rad] = profile[r]
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + spin
      const k = rad * (1 + rough * (hash3(seed, r, s) - 0.5) * 2)
      const ca = Math.cos(a) * k,
        sa = Math.sin(a) * k
      g.pos.push(base[0] + axis[0] * h + u[0] * ca + w[0] * sa, base[1] + axis[1] * h + u[1] * ca + w[1] * sa, base[2] + axis[2] * h + u[2] * ca + w[2] * sa)
      g.nrm.push(0, 0, 0)
    }
  }
  for (let r = 0; r < profile.length - 1; r++)
    for (let s = 0; s < sides; s++) {
      const a = first + r * sides + s,
        b = first + r * sides + ((s + 1) % sides),
        c = a + sides,
        d = b + sides
      g.idx.push(a, b, d, a, d, c)
    }
  finish(g, first, lights, col, i0)
}
/** Normals from the faces added since `first`, then colour (baked light, or flat glow). */
function finish(g: Geo, first: number, lights: readonly GlowLight[] | null, col: V3, idxFrom: number) {
  const P = g.pos,
    N = g.nrm
  for (let t = idxFrom; t < g.idx.length; t += 3) {
    const a = g.idx[t],
      b = g.idx[t + 1],
      c = g.idx[t + 2]
    if (a < first) continue
    const ux = P[b * 3] - P[a * 3],
      uy = P[b * 3 + 1] - P[a * 3 + 1],
      uz = P[b * 3 + 2] - P[a * 3 + 2]
    const vx = P[c * 3] - P[a * 3],
      vy = P[c * 3 + 1] - P[a * 3 + 1],
      vz = P[c * 3 + 2] - P[a * 3 + 2]
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    for (const v of [a, b, c]) {
      N[v * 3] += nx
      N[v * 3 + 1] += ny
      N[v * 3 + 2] += nz
    }
  }
  for (let v = first; v < g.n; v++) {
    const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1
    N[v * 3] /= l
    N[v * 3 + 1] /= l
    N[v * 3 + 2] /= l
    if (lights) {
      bakeAt(lights, P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2], 0.75, tmp3)
      g.col.push(tmp3[0], tmp3[1], tmp3[2])
    } else {
      // (glow: a little darker toward the root, brighter to the tip)
      const k = 0.55 + 0.45 * ((v - first) / Math.max(1, g.n - first))
      g.col.push(col[0] * k, col[1] * k, col[2] * k)
    }
  }
}

// A low icosphere (42 vertices), for boulders.
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2
  let v: V3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].map((p) => norm(p as V3))
  let f = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ]
  const mid = new Map<string, number>()
  const m = (a: number, b: number) => {
    const k = a < b ? a + '_' + b : b + '_' + a
    if (!mid.has(k)) {
      mid.set(k, v.length)
      v = [...v, norm([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2])]
    }
    return mid.get(k)!
  }
  f = f.flatMap(([a, b, c]) => {
    const ab = m(a, b),
      bc = m(b, c),
      ca = m(c, a)
    return [
      [a, ab, ca],
      [b, bc, ab],
      [c, ca, bc],
      [ab, bc, ca],
    ]
  })
  return { v, f }
})()

function boulder(g: Geo, c: V3, size: number, seed: number, lights: readonly GlowLight[]) {
  const first = g.n
  const sq = 0.55 + 0.3 * hash3(seed, 1, 1) // (flattened: settled rock)
  const rot = hash3(seed, 2, 2) * Math.PI * 2
  const cs = Math.cos(rot),
    sn = Math.sin(rot)
  for (const p of ICO.v) {
    const k = size * (0.75 + 0.5 * vnoise3(p[0] * 1.7 + seed, p[1] * 1.7, p[2] * 1.7))
    const x = p[0] * k,
      y = p[1] * k * sq,
      z = p[2] * k
    g.pos.push(c[0] + x * cs - z * sn, c[1] + y, c[2] + x * sn + z * cs)
    g.nrm.push(0, 0, 0)
  }
  const i0 = g.idx.length
  for (const [a, b, d] of ICO.f) g.idx.push(first + a, first + d, first + b)
  finish(g, first, lights, [0, 0, 0], i0)
}

function crystal(g: Geo, base: V3, axis: V3, len: number, rad: number, col: V3, seed: number) {
  lathe(
    g,
    base,
    axis,
    [
      [-0.3, rad],
      [len * 0.78, rad * 0.92],
      [len, 0],
    ],
    6,
    seed,
    0.05,
    null,
    col,
    hash3(seed, 9, 9) * 3,
  )
}

/** A standing stone of the old marks: a dark slab, its face cut with glowing lines (an original script). */
function markStone(rock: Geo, glow: Geo, c: V3, face: number, hgt: number, seed: number, lights: readonly GlowLight[]) {
  const W = 1.4,
    T = 0.5
  const fx = Math.cos(face),
    fz = Math.sin(face) // (its face's outward normal, along the ground)
  const sx = -fz,
    sz = fx // across it
  const corners = (dx: number, dy: number, dz: number): V3 => [c[0] + sx * dx + fx * dz, c[1] + dy, c[2] + sz * dx + fz * dz]
  // a box, faceted (4 vertices a face)
  const faces: [V3, V3, V3, V3][] = []
  const lo = -0.6
  const p = (a: number, b: number, d: number) => corners(a * W * 0.5 * (b > 0 ? 0.86 : 1), b > 0 ? hgt : lo, d * T * 0.5)
  faces.push([p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1)])
  faces.push([p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1)])
  faces.push([p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1)])
  faces.push([p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1)])
  faces.push([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)])
  for (const q of faces) {
    const first = rock.n
    for (const v of q) {
      rock.pos.push(...v)
      rock.nrm.push(0, 0, 0)
    }
    const i0 = rock.idx.length
    rock.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
    finish(rock, first, lights, [0, 0, 0], i0)
  }
  // the marks: short strokes on a grid, a few per row (glow, a hair in front of the face)
  const rows = Math.floor(hgt / 0.5) - 1
  const col: V3 = [0.9, 2.0, 0.3]
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < 3; k++) {
      if (hash3(seed, r, k) < 0.35) continue
      const vert = hash3(seed, r, k + 7) < 0.5
      const u0 = -0.42 + k * 0.32,
        y0 = 0.4 + r * 0.5
      const du = vert ? 0.04 : 0.22,
        dy = vert ? 0.34 : 0.04
      const first = glow.n
      const z = T * 0.5 + 0.015
      for (const [a, b] of [
        [u0, y0],
        [u0 + du, y0],
        [u0 + du, y0 + dy],
        [u0, y0 + dy],
      ]) {
        glow.pos.push(...corners(a * (1 - (0.14 * y0) / hgt), b, z))
        glow.nrm.push(0, 0, 0)
        glow.col.push(...col)
      }
      glow.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
}

const inEllipse = (c: Chamber, x: number, z: number) => {
  const dx = x - c.x,
    dz = z - c.z
  const cs = Math.cos(c.rot),
    sn = Math.sin(c.rot)
  const u = (dx * cs + dz * sn) / c.rx,
    v = (-dx * sn + dz * cs) / c.rz
  return Math.sqrt(u * u + v * v)
}

const CRYSTAL_COL: V3 = [0.12, 0.55, 1.5]
const MOSS_COL: V3 = [0.1, 1.0, 0.7]

function grow(
  rock: Geo,
  glow: Geo,
  nv: number,
  F: (x: number, y: number, z: number) => number,
  lights: readonly GlowLight[],
  x0: number,
  y0: number,
  z0: number,
) {
  for (let v = 0; v < nv; v++) {
    const x = rock.pos[v * 3],
      y = rock.pos[v * 3 + 1],
      z = rock.pos[v * 3 + 2]
    const nx = rock.nrm[v * 3],
      ny = rock.nrm[v * 3 + 1],
      nz = rock.nrm[v * 3 + 2]
    const gx = Math.floor(x),
      gy = Math.floor(y),
      gz = Math.floor(z)
    const roll = hash3(gx, gy, gz)
    if (roll > 0.06) continue // (most of the rock is bare)
    const ch = chamberAt(x, y, z)
    const kind = ch?.kind ?? 'tunnel'
    const r2 = hash3(gz, gx, gy)
    const seed = (gx * 73856093) ^ (gy * 19349663) ^ (gz * 83492791)
    if (ny < -0.75) {
      // ── the roof: stalactites ──
      const p = kind === 'tunnel' ? 0.008 : kind === 'heart' ? 0.004 : 0.02
      if (roll > p) continue
      const len = kind === 'tunnel' ? 0.8 + r2 * 1.4 : 1.4 + r2 * r2 * 5
      if (F(x, y - len - 4.4, z) > -0.3) continue // (never down into the driving room)
      const rad = 0.22 + len * 0.11
      lathe(
        rock,
        [x, y + 0.5, z],
        [0, -1, 0],
        [
          [0, rad * 1.6],
          [0.5, rad],
          [len * 0.55, rad * 0.55],
          [len * 0.9, rad * 0.16],
          [len + 0.5, 0.02],
        ],
        7,
        seed,
        0.2,
        lights,
        [0, 0, 0],
      )
    } else if (ny > 0.85) {
      // ── the floor, out of the way: stalagmites, boulders, moss, crystals ──
      if (!ch || kind === 'heart' || kind === 'arrival' || kind === 'temple' || kind === 'crackfoot' || kind === 'cell') {
        if (!(kind === 'heart' && roll < 0.004 && Math.hypot(x, z) > 42)) continue
      }
      if (ch && kind !== 'heart' && inEllipse(ch, x, z) < 0.6) continue
      const near = nearestTunnel(x, z)
      if (near.d < near.w + 2.5) continue
      if (Math.hypot(x - LIFT_PAD.x, z - LIFT_PAD.z) < 10) continue
      if (Math.hypot(x - CAMP.x, z - CAMP.z) < 5) continue // (the camp by the lift)
      if (ch && MYTH_SITES.some((m) => m.chamber === ch.id && Math.hypot(x - m.x, z - m.z) < MYTH_R + 1.5)) continue
      if (kind === 'fungal' && roll < 0.05) {
        // lamp moss: a cluster of glowing caps on short stems
        for (let i = 0; i < 4; i++) {
          const ax = x + (hash3(seed, i, 1) - 0.5) * 1.6,
            az = z + (hash3(seed, i, 2) - 0.5) * 1.6
          const hgt = 0.3 + hash3(seed, i, 3) * 0.9
          const cap = 0.25 + hash3(seed, i, 4) * 0.4
          lathe(
            glow,
            [ax, y - 0.1, az],
            [0, 1, 0],
            [
              [0, 0.06],
              [hgt, 0.05],
              [hgt, cap],
              [hgt + cap * 0.5, cap * 0.7],
              [hgt + cap * 0.75, 0],
            ],
            6,
            seed + i,
            0.1,
            null,
            [MOSS_COL[0] * 0.6, MOSS_COL[1] * 0.6, MOSS_COL[2] * 0.6],
          )
        }
        continue
      }
      if (kind === 'crystal' && roll < 0.04) {
        for (let i = 0; i < 5; i++) {
          const ax = norm([(hash3(seed, i, 5) - 0.5) * 0.9, 1, (hash3(seed, i, 6) - 0.5) * 0.9])
          crystal(
            glow,
            [x + (hash3(seed, i, 7) - 0.5) * 1.2, y, z + (hash3(seed, i, 8) - 0.5) * 1.2],
            ax,
            1 + hash3(seed, i, 9) * 3.2,
            0.18 + hash3(seed, i, 10) * 0.22,
            CRYSTAL_COL,
            seed + i,
          )
        }
        continue
      }
      const p = kind === 'choir' ? 0.035 : kind === 'heart' ? 0.004 : 0.018
      if (roll > p) continue
      if (kind === 'choir' || r2 < 0.55) {
        // a stalagmite (the choir's: tall, thin, organ pipes that ring when struck)
        const len = kind === 'choir' ? 4 + r2 * 9 : 0.8 + r2 * 3.2
        const rad = kind === 'choir' ? 0.35 + r2 * 0.3 : 0.35 + len * 0.16
        lathe(
          rock,
          [x, y - 0.4, z],
          [0, 1, 0],
          [
            [0, rad * 1.5],
            [0.5, rad],
            [len * 0.6, rad * 0.6],
            [len, rad * 0.2],
            [len + 0.3, 0.03],
          ],
          7,
          seed,
          0.18,
          lights,
          [0, 0, 0],
        )
      } else boulder(rock, [x, y + 0.1, z], 0.7 + r2 * 1.6, seed, lights)
    } else if (Math.abs(ny) < 0.55) {
      // ── the walls: crystals, moss, a lone crystal anywhere ──
      if (kind === 'crystal' ? roll < 0.03 : kind === 'fungal' ? false : roll < 0.0025 && kind !== 'tunnel') {
        for (let i = 0; i < 4; i++) {
          const ax = norm([nx + (hash3(seed, i, 5) - 0.5) * 0.8, ny + 0.4 + (hash3(seed, i, 6) - 0.5) * 0.8, nz + (hash3(seed, i, 11) - 0.5) * 0.8])
          crystal(glow, [x, y, z], ax, 0.8 + hash3(seed, i, 9) * (kind === 'crystal' ? 2.6 : 1.2), 0.15 + hash3(seed, i, 10) * 0.2, CRYSTAL_COL, seed + i)
        }
      } else if (kind === 'fungal' && roll < 0.04) {
        // shelf moss on the wall: flat glowing brackets
        for (let i = 0; i < 3; i++) {
          const c: V3 = [x + nx * 0.1, y + (i - 1) * 0.35, z + nz * 0.1]
          lathe(
            glow,
            c,
            norm([nx, 0.25, nz]),
            [
              [-0.05, 0.3 + i * 0.05],
              [0.12, 0.28],
              [0.18, 0],
            ],
            7,
            seed + i,
            0.15,
            null,
            MOSS_COL,
          )
        }
      }
    }
  }
  // The old marks: standing stones in a ring round each ruin chamber's centre (when it's in this chunk).
  // The Hall of the Maker: eight tall stones in a ring round its floor, facing in, each between two of its red
  // lights (layout.ts GLOWS: at the eighths), so the stones stand dark against them.
  for (const c of CHAMBERS) {
    if (c.kind !== 'temple') continue
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2
      const px = c.x + Math.cos(a) * c.rx * 0.74,
        pz = c.z + Math.sin(a) * c.rz * 0.74
      if (px < x0 || px >= x0 + CHUNK || pz < z0 || pz >= z0 + CHUNK || c.floor < y0 || c.floor >= y0 + CHUNK) continue
      markStone(rock, glow, [px, c.floor, pz], a + Math.PI, 8 + hash3(c.id, i, 5) * 3, c.id * 37 + i, lights)
    }
  }
  for (const c of CHAMBERS) {
    if (c.kind !== 'ruin') continue
    for (let i = 0; i < 5; i++) {
      const a = c.rot + (i / 5) * Math.PI * 2
      const px = c.x + Math.cos(a) * Math.min(c.rx, c.rz) * 0.5,
        pz = c.z + Math.sin(a) * Math.min(c.rx, c.rz) * 0.5
      if (px < x0 || px >= x0 + CHUNK || pz < z0 || pz >= z0 + CHUNK || c.floor < y0 || c.floor >= y0 + CHUNK) continue
      markStone(rock, glow, [px, c.floor, pz], a + Math.PI, 3 + hash3(c.id, i, 3) * 2.4, c.id * 31 + i, lights)
    }
  }
}
