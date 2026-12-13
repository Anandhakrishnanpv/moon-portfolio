import { dirFromFace, heightAtDir, PLANET_R, surfaceAtDir } from './heightfield'

/**
 * One terrain chunk's geometry, built from the height function (runs in the terrain workers).
 *  - A (res+1)² grid over a square of one cube face (face coordinates u0…u0+size, v0…v0+size), projected
 *    onto the moon: each vertex along its direction from the centre at the datum radius plus the ground's
 *    height. Plus a skirt hanging toward the centre from its edges, so neighbouring chunks of different
 *    detail never show a crack.
 *  - Normals from the grid (with a one-cell apron, so they match across chunk borders).
 *  - Per vertex: the horizon (how high the ground around rises, as a tangent) toward the Sun at seven hours
 *    of the day (world/sunClock.ts KEY_HOURS), found by marching over the ground; the ground's shader
 *    compares the Sun's height now with the horizon toward it, so crater rims' shadows swing and stretch
 *    through the day. And freshness (bright young ejecta). The sky turns with the rover
 *    (world/skyFrame.ts): every point has the same hour, its keys measured in its own local frame.
 * Positions are relative to the chunk's origin (its centre on the datum sphere), for precision.
 */

export interface ChunkRequest {
  key: string
  face: number
  u0: number
  v0: number
  size: number
  res: number
  /** Toward the Sun at each key hour, in the local frame (x east, y up, z south): world/sunClock.ts KEY_DIRS. */
  keys: [number, number, number][]
}
export interface ChunkData {
  key: string
  size: number
  res: number
  origin: [number, number, number] // world position the vertices are relative to
  positions: Float32Array
  normals: Float32Array
  shade: Float32Array // per vertex: SHADE_STRIDE floats, the 7 key horizons (tan) then freshness
  min: [number, number, number] // bounds (relative to the origin)
  max: [number, number, number]
}

/** Floats per vertex in `shade`: horizons toward the 7 key hours, then freshness (+2 on the skirts). */
export const SHADE_STRIDE = 8
const R = PLANET_R
const CY = -R // the centre is (0, −R, 0)

export function buildChunk(q: ChunkRequest): ChunkData {
  const { face, u0, v0, size, res } = q
  const step = size / res
  const minFeature = Math.max(0.15, step * 0.9)
  const n = res + 1
  const a = res + 3 // apron grid: one extra row/column on every side
  // Directions and heights on the apron grid.
  const D = new Float32Array(a * a * 3)
  const H = new Float32Array(a * a)
  const d: number[] = [0, 0, 0]
  for (let j = 0; j < a; j++) {
    for (let i = 0; i < a; i++) {
      dirFromFace(face, u0 + (i - 1) * step, v0 + (j - 1) * step, d)
      const k = j * a + i
      D[k * 3] = d[0]
      D[k * 3 + 1] = d[1]
      D[k * 3 + 2] = d[2]
      // (as drawn: the hidden cave's slot cut only at its mouth — world/cavePlace.ts caveShape)
      H[k] = heightAtDir(d[0], d[1], d[2], minFeature, 'render')
    }
  }
  dirFromFace(face, u0 + size / 2, v0 + size / 2, d)
  const origin: [number, number, number] = [d[0] * R, d[1] * R + CY, d[2] * R]
  // World position of apron sample k.
  const P = (k: number, out: number[]) => {
    const r = R + H[k]
    out[0] = D[k * 3] * r
    out[1] = D[k * 3 + 1] * r + CY
    out[2] = D[k * 3 + 2] * r
    return out
  }
  const vCount = n * n + 4 * n // grid + skirt
  const positions = new Float32Array(vCount * 3)
  const normals = new Float32Array(vCount * 3)
  const shade = new Float32Array(vCount * SHADE_STRIDE)
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  const p0: number[] = [0, 0, 0],
    pa: number[] = [0, 0, 0],
    pb: number[] = [0, 0, 0],
    pc: number[] = [0, 0, 0],
    pd: number[] = [0, 0, 0]
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = j * n + i
      const k = (j + 1) * a + (i + 1)
      P(k, p0)
      for (let c = 0; c < 3; c++) {
        const x = p0[c] - origin[c]
        positions[v * 3 + c] = x
        if (x < min[c]) min[c] = x
        if (x > max[c]) max[c] = x
      }
      // Normal: the cross product of the central differences across the grid, pointing outward.
      P(k + 1, pa)
      P(k - 1, pb)
      P(k + a, pc)
      P(k - a, pd)
      const ux = pa[0] - pb[0],
        uy = pa[1] - pb[1],
        uz = pa[2] - pb[2]
      const wx = pc[0] - pd[0],
        wy = pc[1] - pd[1],
        wz = pc[2] - pd[2]
      let nx = uy * wz - uz * wy,
        ny = uz * wx - ux * wz,
        nz = ux * wy - uy * wx
      if (nx * D[k * 3] + ny * D[k * 3 + 1] + nz * D[k * 3 + 2] < 0) {
        nx = -nx
        ny = -ny
        nz = -nz
      }
      const l = Math.hypot(nx, ny, nz) || 1
      normals[v * 3] = nx / l
      normals[v * 3 + 1] = ny / l
      normals[v * 3 + 2] = nz / l
    }
  }
  // The horizons and freshness vary slowly: computed on a coarser lattice (every `st` vertices) and
  // interpolated. (The horizon interpolates smoothly and the shader thresholds it per pixel, so shadow edges
  // stay smooth even on a coarse lattice; near the rover the real-time shadow map adds the fine shadows.)
  const st = 4
  const m = res / st + 1
  const NK = q.keys.length
  const horC = new Float32Array(m * m * NK),
    freshC = new Float32Array(m * m)
  for (let J = 0; J < m; J++) {
    for (let I = 0; I < m; I++) {
      const k = (J * st + 1) * a + (I * st + 1)
      const dx = D[k * 3],
        dy = D[k * 3 + 1],
        dz = D[k * 3 + 2]
      const h = H[k]
      // Local frame here (east round the pole axis −z, as world/planet.ts).
      let ex = -dy,
        ey = dx
      const ez = 0 // (0,0,−1) × d
      const el = Math.hypot(ex, ey) || 1
      ex /= el
      ey /= el
      // south = east × up
      const tx = ey * dz - ez * dy,
        ty = ez * dx - ex * dz,
        tz = ex * dy - ey * dx
      for (let K = 0; K < NK; K++) {
        const [sx, , sz] = q.keys[K]
        const sh = Math.hypot(sx, sz) || 1
        const ax = (ex * sx + tx * sz) / sh,
          ay = (ey * sx + ty * sz) / sh,
          az = (ez * sx + tz * sz) / sh
        // March over the ground toward the Sun's side, finer near, coarser far, to 260 m (past that the
        // moon's curvature hides all but the highest ground), keeping the steepest rise seen.
        let hor = -1
        for (let t = Math.max(step * 0.8, 0.3); t < 260; t *= 1.3) {
          const ang = t / R,
            c = Math.cos(ang),
            s = Math.sin(ang)
          const qx = dx * c + ax * s,
            qy = dy * c + ay * s,
            qz = dz * c + az * s
          const hs = heightAtDir(qx, qy, qz, Math.max(minFeature, t * 0.08), 'render')
          const tan = ((R + hs) * c - (R + h) - 0.05) / ((R + hs) * s)
          if (tan > hor) hor = tan
        }
        horC[(J * m + I) * NK + K] = hor
      }
      freshC[J * m + I] = surfaceAtDir(dx, dy, dz, step).fresh
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const fi = i / st,
        fj = j / st
      const I = Math.min(m - 2, Math.floor(fi)),
        J = Math.min(m - 2, Math.floor(fj))
      const tx = fi - I,
        tz = fj - J
      const w00 = (1 - tx) * (1 - tz),
        w10 = tx * (1 - tz),
        w01 = (1 - tx) * tz,
        w11 = tx * tz
      const c00 = J * m + I,
        c10 = c00 + 1,
        c01 = c00 + m,
        c11 = c01 + 1
      const v = j * n + i
      for (let K = 0; K < NK; K++)
        shade[v * SHADE_STRIDE + K] = horC[c00 * NK + K] * w00 + horC[c10 * NK + K] * w10 + horC[c01 * NK + K] * w01 + horC[c11 * NK + K] * w11
      shade[v * SHADE_STRIDE + 7] = freshC[c00] * w00 + freshC[c10] * w10 + freshC[c01] * w01 + freshC[c11] * w11
    }
  }
  // Skirts: the four edges again, dropped toward the centre by a few cells' worth (hidden under the
  // neighbours).
  const drop = step * 3 + 1
  let k = n * n
  const edge = (i: number, j: number) => {
    const v = j * n + i
    const ka = (j + 1) * a + (i + 1)
    for (let c = 0; c < 3; c++) positions[k * 3 + c] = positions[v * 3 + c] - D[ka * 3 + c] * drop
    for (let c = 0; c < 3; c++) {
      const x = positions[k * 3 + c]
      if (x < min[c]) min[c] = x
      if (x > max[c]) max[c] = x
    }
    normals.set(normals.subarray(v * 3, v * 3 + 3), k * 3)
    shade.copyWithin(k * SHADE_STRIDE, v * SHADE_STRIDE, v * SHADE_STRIDE + SHADE_STRIDE)
    shade[k * SHADE_STRIDE + 7] += 2 // (marks the skirt for the material: terrainMaterial.ts)
    k++
  }
  for (let i = 0; i < n; i++) edge(i, 0)
  for (let i = 0; i < n; i++) edge(i, res)
  for (let j = 0; j < n; j++) edge(0, j)
  for (let j = 0; j < n; j++) edge(res, j)
  return { key: q.key, size, res, origin, positions, normals, shade, min, max }
}

/** Triangle indices for a chunk of `res` cells (grid + skirts), shared by every chunk of that size. */
export function chunkIndex(res: number): Uint32Array {
  const n = res + 1
  const tris: number[] = []
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const a = j * n + i,
        b = a + 1,
        c = a + n,
        d = c + 1
      tris.push(a, c, b, b, c, d)
    }
  }
  // Skirt strips: edge vertex v (top) and its dropped copy s (bottom), both windings (seen from either side).
  const base = n * n
  const strip = (row: (t: number) => number, off: number) => {
    for (let t = 0; t < res; t++) {
      const a = row(t),
        b = row(t + 1),
        sa = base + off + t,
        sb = base + off + t + 1
      tris.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa)
    }
  }
  strip((t) => t, 0)
  strip((t) => res * n + t, n)
  strip((t) => t * n, 2 * n)
  strip((t) => t * n + res, 3 * n)
  return new Uint32Array(tris)
}
