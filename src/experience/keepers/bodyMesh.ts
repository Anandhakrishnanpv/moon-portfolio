/**
 * Bodies of muscle and bone as a distance field over a skeleton (rounded cones, smoothly joined), meshed by surface
 * nets with each vertex's bone weights found from the same field: the Keepers (keeperBody.ts). From the Matron's
 * (archived with the underground: branch archive/hollow-moon).
 */
export type V = [number, number, number]
export type Bone = { name: string; parent: number; p: V }
export type Prim = { b: number; a: V; c: V; r0: number; r1: number; k: number; flat?: V; hard?: boolean }
function cone(px: number, py: number, pz: number, q: Prim) {
  const [ax, ay, az] = q.a
  let dx = px - ax, dy = py - ay, dz = pz - az
  let bx = q.c[0] - ax, by = q.c[1] - ay, bz = q.c[2] - az
  if (q.flat) {
    dx /= q.flat[0]
    dy /= q.flat[1]
    dz /= q.flat[2]
    bx /= q.flat[0]
    by /= q.flat[1]
    bz /= q.flat[2]
  }
  const l2 = bx * bx + by * by + bz * bz || 1e-9
  const t = Math.min(1, Math.max(0, (dx * bx + dy * by + dz * bz) / l2))
  dx -= bx * t
  dy -= by * t
  dz -= bz * t
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (q.r0 + (q.r1 - q.r0) * t)
}
const h3 = (x: number, y: number, z: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 873209471)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const fx = x - ix, fy = y - iy, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v), l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v), w)
}
/** The skin of a body of prims: smooth unions, pits pressed in, then fine folds (`fold` m) over it. */
export type BodySpec = { prims: Prim[]; bones: Bone[]; lo: V; hi: V; pits: V[]; pitR: number; fold: [number, number]; look: (bone: string, x: number, y: number, z: number, hard: number, occ: number) => [number, number, number, number] }
function field(x: number, y: number, z: number, list: Prim[], sp: BodySpec) {
  let d = 9
  for (const q of list) {
    const c = cone(x, y, z, q)
    const h = Math.max(0, q.k - Math.abs(d - c)) / q.k
    d = Math.min(d, c) - h * h * q.k * 0.25
  }
  if (d > 0.08) return d
  for (const p of sp.pits) {
    const r = Math.hypot(x - p[0], y - p[1], z - p[2]) - sp.pitR
    d = Math.max(d, -r)
  }
  // skin drawn over sinew: fine folds across the limbs, a coarser unevenness
  return d + (noise(x * 13, y * 13, z * 13) - 0.5) * sp.fold[0] + (noise(x * 34, y * 22, z * 34) - 0.5) * sp.fold[1]
}
export type BodyMesh = { pos: Float32Array; nrm: Int8Array; si: Uint8Array; sw: Uint8Array; look: Uint8Array; idx: Uint32Array }
/** Meshes any body (surface nets, `h` m cells), its weights found from the same prims. */
export function meshBody(sp: BodySpec, h: number): BodyMesh {
  const { lo, hi } = sp
  const N = 16
  const S = h * N
  const pos: number[] = [], nrm: number[] = [], si: number[] = [], sw: number[] = [], look: number[] = [], idx: number[] = []
  const vmap = new Map<string, number>()
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / S))
  const D = N + 2
  const f = new Float32Array(D * D * D)
  const vert = (gx: number, gy: number, gz: number, x: number, y: number, z: number, list: Prim[]) => {
    const key = `${gx},${gy},${gz}`
    const got = vmap.get(key)
    if (got !== undefined) return got
    const e = 0.004
    let nx = field(x + e, y, z, list, sp) - field(x - e, y, z, list, sp), ny = field(x, y + e, z, list, sp) - field(x, y - e, z, list, sp), nz = field(x, y, z + e, list, sp) - field(x, y, z - e, list, sp)
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    // whose flesh this is
    const by = new Map<number, number>()
    let dm = 9
    const ds = list.map((q) => cone(x, y, z, q))
    for (const d of ds) dm = Math.min(dm, d)
    let hard = 0, tot = 0
    list.forEach((q, i) => {
      const w = Math.exp(-(ds[i] - dm) / 0.028)
      if (w < 0.01) return
      by.set(q.b, (by.get(q.b) ?? 0) + w)
      tot += w
      if (q.hard) hard += w
    })
    const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const sum = top.reduce((a, b) => a + b[1], 0)
    let left = 255
    for (let i = 0; i < 4; i++) {
      const w = i < top.length ? (i === top.length - 1 ? left : Math.round((top[i][1] / sum) * 255)) : 0
      left -= w
      si.push(top[i]?.[0] ?? 0)
      sw.push(Math.max(0, w))
    }
    const id = pos.length / 3
    pos.push(x, y, z)
    nrm.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0)
    const name = sp.bones[top[0][0]].name
    // (how closed in it is: felt along the normal)
    const occ = Math.min(1, Math.max(0, field(x + nx * 0.07, y + ny * 0.07, z + nz * 0.07, list, sp) / 0.07))
    look.push(...sp.look(name, x, y, z, hard / tot, occ))
    vmap.set(key, id)
    return id
  }
  for (let bz = 0; bz < n[2]; bz++)
    for (let by = 0; by < n[1]; by++)
      for (let bx = 0; bx < n[0]; bx++) {
        const o: V = [lo[0] + bx * S, lo[1] + by * S, lo[2] + bz * S]
        const c: V = [o[0] + S / 2, o[1] + S / 2, o[2] + S / 2]
        const R = S * 0.87 + 0.13
        const list = sp.prims.filter((q) => cone(c[0], c[1], c[2], q) < R * (q.flat ? 1.4 : 1))
        if (!list.length) continue
        let neg = 0
        for (let k = 0; k < D; k++)
          for (let j = 0; j < D; j++)
            for (let i = 0; i < D; i++) {
              const v = field(o[0] + (i - 1) * h, o[1] + (j - 1) * h, o[2] + (k - 1) * h, list, sp)
              f[i + D * (j + D * k)] = v
              if (v < 0) neg++
            }
        if (!neg || neg === f.length) continue
        const C = D - 1
        const s = (i: number, j: number, k: number) => f[i + D * (j + D * k)]
        const cell = (i: number, j: number, k: number) => {
          let m = 0, x = 0, y = 0, z = 0
          const edge = (a0: number, b0: number, c0: number, a1: number, b1: number, c1: number) => {
            const u = s(i + a0, j + b0, k + c0), w = s(i + a1, j + b1, k + c1)
            if (u < 0 === w < 0) return
            const t = u / (u - w)
            x += a0 + (a1 - a0) * t
            y += b0 + (b1 - b0) * t
            z += c0 + (c1 - c0) * t
            m++
          }
          for (let a = 0; a < 2; a++)
            for (let b = 0; b < 2; b++) {
              edge(0, a, b, 1, a, b)
              edge(a, 0, b, a, 1, b)
              edge(a, b, 0, a, b, 1)
            }
          return vert(bx * N + i, by * N + j, bz * N + k, o[0] + (i - 1 + x / m) * h, o[1] + (j - 1 + y / m) * h, o[2] + (k - 1 + z / m) * h, list)
        }
        void C
        for (let k = 1; k <= N; k++)
          for (let j = 1; j <= N; j++)
            for (let i = 1; i <= N; i++) {
              const a = s(i, j, k) < 0
              const quad = (b: boolean, q: () => number[]) => {
                if (a === b) return
                const [p0, p1, p2, p3] = q()
                if (a) idx.push(p0, p1, p2, p0, p2, p3)
                else idx.push(p0, p2, p1, p0, p3, p2)
              }
              quad(s(i + 1, j, k) < 0, () => [cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k)])
              quad(s(i, j + 1, k) < 0, () => [cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1)])
              quad(s(i, j, k + 1) < 0, () => [cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k)])
            }
      }
  return { pos: new Float32Array(pos), nrm: new Int8Array(nrm), si: new Uint8Array(si), sw: new Uint8Array(sw), look: new Uint8Array(look), idx: new Uint32Array(idx) }
}
