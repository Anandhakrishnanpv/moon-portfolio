/**
 * Moon Shards: ten asteroid-field alignment puzzles (systems/shards/shards.ts, components/Shards.tsx).
 *
 * A field of asteroid fragments hangs off the moon. Hidden in it is a shape (two, in the last fields): each of its
 * fragments sits on a ray from one secret point in space. Only from exactly there, at the right angle and the right
 * distance, do they line up. Every level is a briefing (the shape to find), a field and how hard it is:
 *   shards     fragments per hidden shape
 *   decoys     fragments that belong to nothing (a few of them big boulders, behind the shapes)
 *   depth      how far the fragments spread along their rays (× the secret distance)
 *   pitch      how far above or below the field the answers lie (degrees, at most)
 *   tolerance  how close in angle counts as aligned (degrees)
 *   range      the secret distance (× the standard viewing distance): [1, 1] means it doesn't matter
 *   rangeTol   how close in distance counts (a fraction of it)
 *   drift      how fast the field turns on its own (degrees a second; 0: still)
 *   scans      scanner pings allowed (each points the way and lights the shape's fragments for a moment)
 *   time       seconds
 *   teach      the new idea this level brings, said in its briefing
 */
export type Pt = [number, number]
export interface ShardShape {
  id: string
  name: string
  lines: Pt[][]
}
export interface ShardLevel {
  id: string
  name: string
  hint: string
  shapes: ShardShape[]
  shards: number
  decoys: number
  depth: number
  pitch: number
  tolerance: number
  range: [number, number]
  rangeTol: number
  drift: number
  scans: number
  time: number
  teach?: string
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
/** An ellipse (closed). */
function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, steps = 30): Pt[] {
  const p: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const x = Math.cos(t) * rx
    const y = Math.sin(t) * ry
    p.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)])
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

// ── The drawings ──
const SHAPES = {
  triangle: { id: 'triangle', name: 'Triangle', lines: [polygon(3, 0.85)] },
  square: { id: 'square', name: 'Square', lines: [polygon(4, 0.85, Math.PI / 4)] },
  hexagon: { id: 'hexagon', name: 'Hexagon', lines: [polygon(6, 0.85, 0)] },
  star: { id: 'star', name: 'Star', lines: [star(0.9, 0.38)] },
  // a cube seen corner-on: its hexagonal outline and the three edges meeting at the near corner
  cube: (() => {
    const h = polygon(6, 0.82, Math.PI / 2)
    return { id: 'cube', name: 'Cube', lines: [h, [[0, 0], h[0]], [[0, 0], h[2]], [[0, 0], h[4]]] as Pt[][] }
  })(),
  crescent: {
    id: 'crescent',
    name: 'Crescent',
    lines: [[...arc(0, 0, 0.85, Math.PI * 0.62, Math.PI * 1.38), ...arc(-0.32, 0, 0.72, Math.PI * 1.3, Math.PI * 0.7)]],
  },
  lander: {
    id: 'lander',
    name: 'Lunar Module',
    lines: [
      // descent stage, ascent cabin, the legs and their pads, the hatch on top
      [[-0.42, -0.2], [0.42, -0.2], [0.42, 0.18], [-0.42, 0.18], [-0.42, -0.2]],
      [[-0.3, 0.18], [-0.36, 0.56], [0.36, 0.56], [0.3, 0.18]],
      [[-0.42, -0.1], [-0.78, -0.72]],
      [[0.42, -0.1], [0.78, -0.72]],
      [[-0.92, -0.72], [-0.64, -0.72]],
      [[0.64, -0.72], [0.92, -0.72]],
      [[-0.1, 0.56], [-0.1, 0.74], [0.1, 0.74], [0.1, 0.56]],
    ] as Pt[][],
  },
  rover: {
    id: 'rover',
    name: 'Rover',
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
    ] as Pt[][],
  },
  flag: {
    id: 'flag',
    name: 'Flag',
    lines: [
      // the pole, the crossbar that holds it out, the cloth's edge and two of its stripes
      [[-0.55, -0.9], [-0.55, 0.85]],
      [[-0.55, 0.78], [0.6, 0.78], [0.6, 0.05], [-0.55, 0.05]],
      [[-0.1, 0.55], [0.6, 0.55]],
      [[-0.1, 0.3], [0.6, 0.3]],
      [[-0.55, 0.42], [-0.1, 0.42], [-0.1, 0.78]],
    ] as Pt[][],
  },
  boot: {
    id: 'boot',
    name: 'Footprint',
    lines: [
      // a boot print: the sole and its treads
      ellipse(0, 0.05, 0.36, 0.86, 0.12),
      [[-0.26, 0.5], [0.3, 0.58]],
      [[-0.32, 0.25], [0.32, 0.32]],
      [[-0.34, 0], [0.33, 0.07]],
      [[-0.31, -0.25], [0.3, -0.18]],
      [[-0.24, -0.5], [0.24, -0.44]],
    ] as Pt[][],
  },
  rocket: {
    id: 'rocket',
    name: 'Saturn V',
    lines: [
      [[-0.18, -0.82], [-0.18, 0.42], [-0.1, 0.62], [0.1, 0.62], [0.18, 0.42], [0.18, -0.82]],
      [[-0.18, -0.36], [0.18, -0.36]],
      [[-0.18, 0.12], [0.18, 0.12]],
      [[0, 0.62], [0, 0.94]],
      [[-0.18, -0.6], [-0.36, -0.9], [-0.18, -0.82]],
      [[0.18, -0.6], [0.36, -0.9], [0.18, -0.82]],
    ] as Pt[][],
  },
  earthrise: {
    id: 'earthrise',
    name: 'Earthrise',
    lines: [
      // the Earth, half lit (its terminator a second arc), above the curve of the lunar horizon
      arc(0, 0.3, 0.44, 0, Math.PI * 2, 40),
      arc(0.3, 0.3, 0.33, Math.PI * 0.6, Math.PI * 1.4, 16),
      arc(0, -2.62, 2.4, Math.PI * 0.37, Math.PI * 0.63, 26),
    ] as Pt[][],
  },
} satisfies Record<string, ShardShape>

const STILL: [number, number] = [1, 1]
export const SHARD_LEVELS: ShardLevel[] = [
  {
    id: 'triangle',
    name: 'First light',
    hint: 'Drag to turn the field until the fragments line up.',
    shapes: [SHAPES.triangle],
    shards: 46,
    decoys: 24,
    depth: 0.3,
    pitch: 10,
    tolerance: 4.5,
    range: STILL,
    rangeTol: 1,
    drift: 0,
    scans: 3,
    time: 90,
    teach: 'Turn the field (drag, or the arrow keys) until the fragments draw the shape.',
  },
  {
    id: 'square',
    name: 'Square one',
    hint: 'The scanner points the way and lights the shape’s fragments.',
    shapes: [SHAPES.square],
    shards: 56,
    decoys: 40,
    depth: 0.38,
    pitch: 16,
    tolerance: 4,
    range: STILL,
    rangeTol: 1,
    drift: 0,
    scans: 3,
    time: 90,
    teach: 'Stuck? Scan (H): it points the way and lights the shape’s fragments. Fewer scans, more stars.',
  },
  {
    id: 'hexagon',
    name: 'Crater rim',
    hint: 'Six sides, like a crater’s rim. Mind the distance.',
    shapes: [SHAPES.hexagon],
    shards: 66,
    decoys: 56,
    depth: 0.44,
    pitch: 22,
    tolerance: 3.6,
    range: [0.7, 1.3],
    rangeTol: 0.1,
    drift: 0,
    scans: 3,
    time: 90,
    teach: 'Distance matters now: scroll, pinch or Q/E to move closer or back. The right angle at the wrong distance won’t line up.',
  },
  {
    id: 'star',
    name: 'Five points',
    hint: 'A star, hidden at a different range.',
    shapes: [SHAPES.star],
    shards: 80,
    decoys: 70,
    depth: 0.48,
    pitch: 28,
    tolerance: 3.3,
    range: [0.65, 1.4],
    rangeTol: 0.09,
    drift: 0,
    scans: 2,
    time: 85,
  },
  {
    id: 'cube',
    name: 'Corner on',
    hint: 'A box, seen from its corner.',
    shapes: [SHAPES.cube],
    shards: 92,
    decoys: 84,
    depth: 0.52,
    pitch: 34,
    tolerance: 3,
    range: [0.6, 1.45],
    rangeTol: 0.08,
    drift: 0,
    scans: 2,
    time: 85,
  },
  {
    id: 'crescent',
    name: 'Two days old',
    hint: 'The moon as a sliver. The field is turning.',
    shapes: [SHAPES.crescent],
    shards: 100,
    decoys: 96,
    depth: 0.56,
    pitch: 40,
    tolerance: 2.9,
    range: [0.6, 1.5],
    rangeTol: 0.075,
    drift: 1.2,
    scans: 2,
    time: 85,
    teach: 'The field drifts now: the answer turns with it. Keep up.',
  },
  {
    id: 'lander',
    name: 'Tranquility',
    hint: 'It brought two people down to the Sea of Tranquility.',
    shapes: [SHAPES.lander],
    shards: 124,
    decoys: 110,
    depth: 0.6,
    pitch: 46,
    tolerance: 2.7,
    range: [0.6, 1.5],
    rangeTol: 0.07,
    drift: 1.6,
    scans: 2,
    time: 80,
  },
  {
    id: 'rover',
    name: 'Six wheels',
    hint: 'Six wheels and a mast, in a faster field.',
    shapes: [SHAPES.rover],
    shards: 140,
    decoys: 124,
    depth: 0.64,
    pitch: 52,
    tolerance: 2.5,
    range: [0.6, 1.55],
    rangeTol: 0.065,
    drift: 2,
    scans: 2,
    time: 80,
  },
  {
    id: 'flag',
    name: 'Footprints and flags',
    hint: 'Two shapes in one field, from two directions.',
    shapes: [SHAPES.flag, SHAPES.boot],
    shards: 100,
    decoys: 120,
    depth: 0.62,
    pitch: 54,
    tolerance: 2.5,
    range: [0.6, 1.55],
    rangeTol: 0.065,
    drift: 2,
    scans: 2,
    time: 110,
    teach: 'Two shapes hide in this field, each from its own direction. Find both.',
  },
  {
    id: 'earthrise',
    name: 'Earthrise',
    hint: 'The rocket that left, and the home it saw. Both.',
    shapes: [SHAPES.rocket, SHAPES.earthrise],
    shards: 130,
    decoys: 150,
    depth: 0.7,
    pitch: 60,
    tolerance: 2.2,
    range: [0.6, 1.6],
    rangeTol: 0.055,
    drift: 2.4,
    scans: 2,
    time: 120,
  },
]
