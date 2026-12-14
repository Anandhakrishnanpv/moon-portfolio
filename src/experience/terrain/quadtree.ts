import { GPU } from '../../app/gpu'
import { dirFromFace, PLANET_R } from './heightfield'

/**
 * Level of detail on the little moon: a quadtree on each of the six cube faces (equal-angle face
 * coordinates, heightfield.ts). A node splits while the camera is closer than LOD_K × its size, down to
 * MIN_SIZE; the leaves are the chunks to draw. Every chunk has the same grid resolution, so the nearest
 * (≈23 m) have ~0.37 m spacing and a whole face (375 m) ~6 m. Ground beyond the horizon stays coarse.
 * (Finer near chunks, 12 m at 0.18 m spacing, made 1.7 M terrain triangles and halved the frame rate on
 * the reference GPU; the shader's relief carries the centimetre detail.)
 * Keys are stable ("face:level:ix:iz"), so a chunk built once is reused while it stays in the set.
 */

export const FACE_SIZE = (PLANET_R * Math.PI) / 2 // m: a face's side, in face coordinates (≈ 550 m)
// Integrated graphics: fewer cells per chunk (48: 0.49 m spacing; 36 on phones).
export const MIN_SIZE = FACE_SIZE / 64 // (≈16 m on the 4.2 km moon: a level more on 2026-12-10 and again on 2026-12-12, so the near ground stays as fine)
// Cells per chunk side.
export const RES = GPU.dedicated ? 64 : GPU.mobile ? 44 : 48
// How far each detail level reaches (× the chunk's size).
// (2026-12-14, owner: "a good draw distance": 1.5 → 2.0 on a dedicated card (+0.3–0.6 ms GPU with the rest of that pass on a
// GTX 1650); integrated graphics left at 1.0 — the Iris Xe has no room for it: docs/PERFORMANCE.md)
export const LOD_K = GPU.dedicated ? 2.0 : GPU.mobile ? 0.85 : 1.0

export interface Node {
  key: string
  face: number
  level: number
  ix: number
  iz: number
  /** Face coordinates (m) of the node's corner, and its side. */
  u0: number
  v0: number
  size: number
}

export function nodeAt(face: number, level: number, ix: number, iz: number): Node {
  const size = FACE_SIZE / 2 ** level
  return { key: `${face}:${level}:${ix}:${iz}`, face, level, ix, iz, u0: -FACE_SIZE / 2 + ix * size, v0: -FACE_SIZE / 2 + iz * size, size }
}

export function parseKey(key: string): Node {
  const [f, l, i, j] = key.split(':').map(Number)
  return nodeAt(f, l, i, j)
}

const d = [0, 0, 0]
/** The chunks to draw for a camera at world (cx, cy, cz). */
export function selectLeaves(cx: number, cy: number, cz: number): Node[] {
  const out: Node[] = []
  // The camera relative to the centre, its distance and the angle to its horizon.
  const px = cx,
    py = cy + PLANET_R,
    pz = cz
  const pr = Math.hypot(px, py, pz)
  const horizon = Math.acos(Math.min(1, PLANET_R / Math.max(pr, PLANET_R + 0.5))) + 0.12 // (+ ~60 m of relief)
  const visit = (n: Node) => {
    dirFromFace(n.face, n.u0 + n.size / 2, n.v0 + n.size / 2, d)
    const wx = d[0] * PLANET_R,
      wy = d[1] * PLANET_R,
      wz = d[2] * PLANET_R
    const half = n.size * 0.75 // (≈ the chunk's radius)
    const dist = Math.max(0, Math.hypot(px - wx, py - wy, pz - wz) - half)
    // Beyond the horizon (seen from the camera): never split, it can't be seen up close.
    const ang = Math.acos(Math.max(-1, Math.min(1, (px * d[0] + py * d[1] + pz * d[2]) / pr)))
    const hidden = ang - half / PLANET_R > horizon
    if (n.size > MIN_SIZE * 1.01 && !hidden && dist < n.size * LOD_K) {
      for (let k = 0; k < 4; k++) visit(nodeAt(n.face, n.level + 1, n.ix * 2 + (k & 1), n.iz * 2 + (k >> 1)))
    } else out.push(n)
  }
  for (let f = 0; f < 6; f++) visit(nodeAt(f, 0, 0, 0))
  return out
}

/** Is node a an ancestor of node b (or b itself)? */
export function contains(a: Node, b: Node): boolean {
  if (a.face !== b.face || b.level < a.level) return false
  const s = 2 ** (b.level - a.level)
  return Math.floor(b.ix / s) === a.ix && Math.floor(b.iz / s) === a.iz
}
