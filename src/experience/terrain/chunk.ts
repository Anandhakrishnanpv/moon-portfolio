import { heightAt, surfaceAt } from './heightfield'

/**
 * One terrain chunk's geometry, built from the height function (runs in the terrain workers).
 *  - A (res+1)² grid over [x0, x0+size] × [z0, z0+size], plus a skirt hanging down from its edges so
 *    neighbouring chunks of different detail never show a crack.
 *  - Normals from the grid (with a one-cell apron, so they match across chunk borders).
 *  - Per vertex: sun visibility (shadows cast by crater rims and the massifs, baked by marching the
 *    height field toward the Sun) and freshness (bright young ejecta).
 */

export interface ChunkRequest {
  key: string
  x0: number
  z0: number
  size: number
  res: number
  sun: [number, number, number] // unit vector toward the Sun (y up)
}
export interface ChunkData {
  key: string
  x0: number
  z0: number
  size: number
  res: number
  positions: Float32Array // relative to (x0, 0, z0) for precision
  normals: Float32Array
  /** Per vertex: the height change to the parent's coarser surface (dy), then the parent's normal (3). */
  morph: Float32Array
  shade: Float32Array // (sunVisibility, freshness) per vertex
  minY: number
  maxY: number
}

export function buildChunk(q: ChunkRequest): ChunkData {
  const { x0, z0, size, res } = q
  const step = size / res
  const minFeature = Math.max(0.2, step * 0.9)
  const n = res + 1
  const a = res + 3 // apron grid: one extra row/column on every side
  const H = new Float32Array(a * a)
  for (let j = 0; j < a; j++) {
    for (let i = 0; i < a; i++) H[j * a + i] = heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step, minFeature)
  }
  const vCount = n * n + 4 * n // grid + skirt
  const positions = new Float32Array(vCount * 3)
  const normals = new Float32Array(vCount * 3)
  const shade = new Float32Array(vCount * 2)
  const morph = new Float32Array(vCount * 4)
  let minY = Infinity,
    maxY = -Infinity

  // Sun direction on the ground plane, and how steeply it climbs.
  const [sx, sy, sz] = q.sun
  const sh = Math.hypot(sx, sz) || 1
  const dx = sx / sh,
    dz = sz / sh,
    tanEl = sy / sh
  const disc = 0.0093 // the Sun's angular radius (rad): a soft edge to every shadow

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = j * n + i
      const h = H[(j + 1) * a + (i + 1)]
      positions[v * 3] = i * step
      positions[v * 3 + 1] = h
      positions[v * 3 + 2] = j * step
      if (h < minY) minY = h
      if (h > maxY) maxY = h
      // Normal: central differences over the apron grid.
      const hx = H[(j + 1) * a + (i + 2)] - H[(j + 1) * a + i]
      const hz = H[(j + 2) * a + (i + 1)] - H[j * a + (i + 1)]
      let nx = -hx,
        ny = 2 * step,
        nz = -hz
      const l = Math.hypot(nx, ny, nz)
      nx /= l
      ny /= l
      nz /= l
      normals[v * 3] = nx
      normals[v * 3 + 1] = ny
      normals[v * 3 + 2] = nz
    }
  }
  // Morph targets (CDLOD): what each vertex would be on the parent chunk — half the resolution and the
  // parent's coarser detail — so near the distance where the parent takes over, the vertex shader can
  // blend there and neighbouring chunks of different detail meet exactly, with no cracks, walls or pops.
  {
    const half = res / 2,
      ph = half + 1
    const pStep = step * 2
    const pMin = Math.max(0.2, pStep * 0.9)
    // Parent heights on its own grid, with a one-cell apron for its normals.
    const pa = ph + 2
    const P = new Float32Array(pa * pa)
    for (let J = 0; J < pa; J++) for (let I = 0; I < pa; I++) P[J * pa + I] = heightAt(x0 + (I - 1) * pStep, z0 + (J - 1) * pStep, pMin)
    const ph_ = (I: number, J: number) => P[(J + 1) * pa + (I + 1)]
    const pn = (I: number, J: number): [number, number, number] => {
      const hx = ph_(I + 1, J) - ph_(I - 1, J),
        hz = ph_(I, J + 1) - ph_(I, J - 1)
      const l = Math.hypot(hx, 2 * pStep, hz)
      return [-hx / l, (2 * pStep) / l, -hz / l]
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const v = j * n + i
        let y: number, nn: [number, number, number]
        const oi = i & 1,
          oj = j & 1
        if (!oi && !oj) {
          y = ph_(i / 2, j / 2)
          nn = pn(i / 2, j / 2)
        } else {
          // On the parent's triangles: the midpoint of an edge, or of the cell's diagonal (the triangles
          // split each cell from (i+1, j) to (i, j+1): see chunkIndex).
          const [ax, az, bx, bz] =
            oi && oj
              ? [(i + 1) / 2, (j - 1) / 2, (i - 1) / 2, (j + 1) / 2]
              : oi
                ? [(i - 1) / 2, j / 2, (i + 1) / 2, j / 2]
                : [i / 2, (j - 1) / 2, i / 2, (j + 1) / 2]
          y = (ph_(ax, az) + ph_(bx, bz)) / 2
          const na = pn(ax, az),
            nb = pn(bx, bz)
          nn = [(na[0] + nb[0]) / 2, (na[1] + nb[1]) / 2, (na[2] + nb[2]) / 2]
        }
        morph[v * 4] = y - positions[v * 3 + 1]
        morph[v * 4 + 1] = nn[0]
        morph[v * 4 + 2] = nn[1]
        morph[v * 4 + 3] = nn[2]
      }
    }
  }
  // Sun visibility and freshness vary slowly: compute them on a coarser lattice (every `st` vertices) and
  // interpolate. Near the rover the real-time shadow map adds the fine shadows anyway.
  const st = size <= 64 ? 4 : 2
  const m = res / st + 1
  const visC = new Float32Array(m * m),
    freshC = new Float32Array(m * m)
  for (let J = 0; J < m; J++) {
    for (let I = 0; I < m; I++) {
      const i = I * st,
        j = J * st
      const h = H[(j + 1) * a + (i + 1)]
      const wx = x0 + i * step,
        wz = z0 + j * step
      // March toward the Sun over the height field, finer near, coarser far, out to 3 km (beyond that, on
      // open plains, nothing stands high enough to shade a point 13° below the Sun).
      let vis = 1
      for (let d = Math.max(step * 0.8, 0.35); d < 3000; d *= 1.35) {
        const hs = heightAt(wx + dx * d, wz + dz * d, Math.max(minFeature, d * 0.08))
        const margin = (hs - (h + 0.05 + d * tanEl)) / d // how far the horizon rises over the Sun's centre (tan)
        const k = 1 - Math.min(1, Math.max(0, (margin + disc) / (2 * disc)))
        if (k < vis) vis = k
        if (vis <= 0) break
      }
      visC[J * m + I] = vis
      freshC[J * m + I] = surfaceAt(wx, wz, step).fresh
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
      const lerp = (A: Float32Array) =>
        (A[J * m + I] * (1 - tx) + A[J * m + I + 1] * tx) * (1 - tz) + (A[(J + 1) * m + I] * (1 - tx) + A[(J + 1) * m + I + 1] * tx) * tz
      const v = j * n + i
      shade[v * 2] = lerp(visC)
      shade[v * 2 + 1] = lerp(freshC)
    }
  }
  // Skirts: the four edges again, dropped by a few cells' worth (hidden under the neighbours).
  const drop = step * 3 + 2
  let k = n * n
  const edge = (i: number, j: number) => {
    const v = j * n + i
    positions[k * 3] = positions[v * 3]
    positions[k * 3 + 1] = positions[v * 3 + 1] - drop
    positions[k * 3 + 2] = positions[v * 3 + 2]
    normals.set(normals.subarray(v * 3, v * 3 + 3), k * 3)
    shade.set(shade.subarray(v * 2, v * 2 + 2), k * 2)
    morph.set(morph.subarray(v * 4, v * 4 + 4), k * 4)
    k++
  }
  for (let i = 0; i < n; i++) edge(i, 0)
  for (let i = 0; i < n; i++) edge(i, res)
  for (let j = 0; j < n; j++) edge(0, j)
  for (let j = 0; j < n; j++) edge(res, j)
  return { key: q.key, x0, z0, size, res, positions, normals, shade, morph, minY: minY - drop, maxY }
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
  strip((t) => t, 0) // north edge (j = 0)
  strip((t) => res * n + t, n) // south edge
  strip((t) => t * n, 2 * n) // west edge (i = 0)
  strip((t) => t * n + res, 3 * n) // east edge
  return new Uint32Array(tris)
}
