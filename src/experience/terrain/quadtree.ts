import { GPU } from '../../app/gpu'
/**
 * Level of detail: a fixed world-space quadtree over the map. A node splits while the camera is closer
 * than LOD_K × its size, down to MIN_SIZE; the leaves are the chunks to draw. Every chunk has the same
 * grid resolution, so near chunks (32 m) have ~0.5 m spacing and the farthest (4 km) ~64 m.
 * Keys are stable ("level:ix:iz"), so a chunk built once is reused while it stays in the set.
 */

export const ROOT_SIZE = 16384 // m: the map is ±8 km around the start
export const MIN_SIZE = 32
// Cells per chunk side. Integrated graphics: 48 (44% fewer terrain vertices; near cells 0.67 m, still
// finer than the craters it shows — the physics keeps its own 0.5 m grid).
export const RES = GPU.dedicated ? 64 : 48
// How far each detail level reaches (× the chunk's size). Integrated graphics get a shorter reach — about
// half the terrain triangles — the largest cost there (docs/PERFORMANCE.md); morphing hides the switch.
export const LOD_K = GPU.dedicated ? 1.4 : 1.0

export interface Node {
  key: string
  level: number
  ix: number
  iz: number
  x0: number
  z0: number
  size: number
}

export function nodeAt(level: number, ix: number, iz: number): Node {
  const size = ROOT_SIZE / 2 ** level
  return { key: `${level}:${ix}:${iz}`, level, ix, iz, x0: -ROOT_SIZE / 2 + ix * size, z0: -ROOT_SIZE / 2 + iz * size, size }
}

export function parseKey(key: string): Node {
  const [l, i, j] = key.split(':').map(Number)
  return nodeAt(l, i, j)
}

/** The chunks to draw for a camera at (cx, cy, cz) (y: height above the local ground). */
export function selectLeaves(cx: number, cy: number, cz: number): Node[] {
  const out: Node[] = []
  const visit = (n: Node) => {
    const mx = n.x0 + n.size / 2,
      mz = n.z0 + n.size / 2
    // Distance to the node's square (0 inside it), with the camera's height counted in.
    const ddx = Math.max(0, Math.abs(cx - mx) - n.size / 2),
      ddz = Math.max(0, Math.abs(cz - mz) - n.size / 2)
    const d = Math.hypot(ddx, ddz, Math.max(0, cy))
    if (n.size > MIN_SIZE && d < n.size * LOD_K) {
      for (let k = 0; k < 4; k++) visit(nodeAt(n.level + 1, n.ix * 2 + (k & 1), n.iz * 2 + (k >> 1)))
    } else out.push(n)
  }
  visit(nodeAt(0, 0, 0))
  return out
}

/** Is node a an ancestor of node b (or b itself)? */
export function contains(a: Node, b: Node): boolean {
  if (b.level < a.level) return false
  const s = 2 ** (b.level - a.level)
  return Math.floor(b.ix / s) === a.ix && Math.floor(b.iz / s) === a.iz
}
