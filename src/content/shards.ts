/**
 * Moon Shards: ten alignment puzzles (systems/shards/shards.ts, components/Shards.tsx). A cloud of moon-rock
 * fragments hangs in space; from one direction only, they line up into a shape. Each level is a drawing (polylines
 * in a square from −1 to 1, y up) and how hard it is to find:
 *   shards     fragments laid along the drawing
 *   decoys     fragments that belong to nothing
 *   depth      how far the fragments spread towards and away from the eye (× the viewing distance)
 *   pitch      how far above or below the cloud the answer lies (degrees, at most)
 *   tolerance  how close to the answer counts as aligned (degrees)
 *   time       seconds
 * The drawings run from simple figures to the mission's own machines; the last is the Earth over the lunar horizon.
 */
export type Pt = [number, number]
export interface ShardLevel {
  id: string
  name: string
  hint: string
  lines: Pt[][]
  shards: number
  decoys: number
  depth: number
  pitch: number
  tolerance: number
  time: number
}

/** A regular polygon (closed), `n` corners, radius `r`, the first corner at `a0` radians. */
function polygon(n: number, r: number, a0 = Math.PI / 2, cx = 0, cy = 0): Pt[] {
  const p: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * Math.PI * 2
    p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return p
}
/** An arc from angle `a` to `b` (radians). */
function arc(cx: number, cy: number, r: number, a: number, b: number, steps = 28): Pt[] {
  const p: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const t = a + ((b - a) * i) / steps
    p.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r])
  }
  return p
}
const star = (r: number, inner: number): Pt[] => {
  const p: Pt[] = []
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2
    const k = i % 2 ? inner : r
    p.push([Math.cos(a) * k, Math.sin(a) * k])
  }
  return p
}
// A cube seen corner-on: the hexagon of its silhouette and the three edges meeting at the near corner.
const cube = (): Pt[][] => {
  const h = polygon(6, 0.82, Math.PI / 2)
  return [h, [[0, 0], h[0]], [[0, 0], h[2]], [[0, 0], h[4]]]
}

export const SHARD_LEVELS: ShardLevel[] = [
  {
    id: 'triangle',
    name: 'Triangle',
    hint: 'Three sides. Drag to turn the cloud.',
    lines: [polygon(3, 0.85)],
    shards: 42,
    decoys: 0,
    depth: 0.3,
    pitch: 8,
    tolerance: 4.5,
    time: 90,
  },
  { id: 'square', name: 'Square', hint: 'Four equal sides.', lines: [polygon(4, 0.85, Math.PI / 4)], shards: 52, decoys: 6, depth: 0.36, pitch: 14, tolerance: 4, time: 90 },
  { id: 'hexagon', name: 'Hexagon', hint: 'Six sides, like a crater’s rim.', lines: [polygon(6, 0.85, 0)], shards: 64, decoys: 10, depth: 0.42, pitch: 20, tolerance: 3.6, time: 80 },
  { id: 'star', name: 'Star', hint: 'Five points.', lines: [star(0.9, 0.38)], shards: 80, decoys: 14, depth: 0.46, pitch: 26, tolerance: 3.3, time: 80 },
  { id: 'cube', name: 'Cube', hint: 'A box, seen corner-on.', lines: cube(), shards: 92, decoys: 18, depth: 0.5, pitch: 32, tolerance: 3, time: 75 },
  {
    id: 'crescent',
    name: 'Crescent',
    hint: 'The moon, two days old.',
    lines: [[...arc(0, 0, 0.85, Math.PI * 0.62, Math.PI * 1.38), ...arc(-0.32, 0, 0.72, Math.PI * 1.3, Math.PI * 0.7)]],
    shards: 96,
    decoys: 24,
    depth: 0.54,
    pitch: 38,
    tolerance: 2.8,
    time: 75,
  },
  {
    id: 'lander',
    name: 'Lunar Module',
    hint: 'It brought two people down to the Sea of Tranquility.',
    lines: [
      // descent stage, ascent cabin, the legs and their pads
      [[-0.42, -0.2], [0.42, -0.2], [0.42, 0.18], [-0.42, 0.18], [-0.42, -0.2]],
      [[-0.3, 0.18], [-0.36, 0.56], [0.36, 0.56], [0.3, 0.18]],
      [[-0.42, -0.1], [-0.78, -0.72]],
      [[0.42, -0.1], [0.78, -0.72]],
      [[-0.92, -0.72], [-0.64, -0.72]],
      [[0.64, -0.72], [0.92, -0.72]],
      [[-0.1, 0.56], [-0.1, 0.74], [0.1, 0.74], [0.1, 0.56]],
    ],
    shards: 120,
    decoys: 30,
    depth: 0.58,
    pitch: 44,
    tolerance: 2.6,
    time: 75,
  },
  {
    id: 'rover',
    name: 'Rover',
    hint: 'Six wheels and a mast.',
    lines: [
      [[-0.78, -0.12], [0.78, -0.12], [0.78, 0.16], [-0.78, 0.16], [-0.78, -0.12]],
      polygon(14, 0.2, 0, -0.56, -0.42),
      polygon(14, 0.2, 0, 0, -0.42),
      polygon(14, 0.2, 0, 0.56, -0.42),
      [[0.5, 0.16], [0.5, 0.62]],
      [[0.3, 0.62], [0.7, 0.62], [0.7, 0.76], [0.3, 0.76], [0.3, 0.62]],
      // the dish, a bowl on its post
      [[-0.36, 0.16], [-0.36, 0.38]],
      arc(-0.36, 0.6, 0.22, Math.PI * 1.1, Math.PI * 1.9, 12),
    ],
    shards: 140,
    decoys: 36,
    depth: 0.62,
    pitch: 50,
    tolerance: 2.4,
    time: 70,
  },
  {
    id: 'rocket',
    name: 'Saturn V',
    hint: 'Three stages and an escape tower.',
    lines: [
      [[-0.18, -0.82], [-0.18, 0.42], [-0.1, 0.62], [0.1, 0.62], [0.18, 0.42], [0.18, -0.82]],
      [[-0.18, -0.36], [0.18, -0.36]],
      [[-0.18, 0.12], [0.18, 0.12]],
      [[0, 0.62], [0, 0.94]],
      [[-0.18, -0.6], [-0.36, -0.9], [-0.18, -0.82]],
      [[0.18, -0.6], [0.36, -0.9], [0.18, -0.82]],
    ],
    shards: 150,
    decoys: 44,
    depth: 0.66,
    pitch: 56,
    tolerance: 2.2,
    time: 70,
  },
  {
    id: 'earthrise',
    name: 'Earthrise',
    hint: 'Home, over the horizon of the moon.',
    lines: [
      // the Earth, half lit (its terminator a second arc), above the curve of the lunar horizon
      arc(0, 0.3, 0.44, 0, Math.PI * 2, 40),
      arc(0.3, 0.3, 0.33, Math.PI * 0.6, Math.PI * 1.4, 16),
      arc(0, -2.62, 2.4, Math.PI * 0.37, Math.PI * 0.63, 26),
    ],
    shards: 170,
    decoys: 54,
    depth: 0.7,
    pitch: 62,
    tolerance: 2,
    time: 70,
  },
]
