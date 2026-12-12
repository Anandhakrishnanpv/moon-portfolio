import { CHAMBERS, type Chamber } from './layout'
import { field, PRIMS, type Prim } from './sdf'
import { FIGURE_AT } from './figurePlace'

/**
 * Where the Deep's void creatures live and walk (Creatures.tsx). Pure math, no three.js: the tests pin it.
 *
 * Ten of them, each with a home it never leaves: three in the Heart Hall, seven in the biggest open chambers
 * (not the old marks, whose ring of standing stones they would walk through, nor the Shaft Foot). Each walks
 * from one spot to another inside its home's open middle — the floor clear of stalagmites and boulders
 * (build.ts grows those only past 0.6 of the way to the wall) — and every spot, and the way to it, is checked
 * against the rock's signed distance field (sdf.ts) with the creature's own reach, so none walks into a wall.
 */
export interface Home {
  chamber: Chamber
  /** The creature's scale (the model is ~13 units tall) and its reach (m, round its body) for the wall check. */
  scale: number
  reach: number
  height: number
  /** Near primitives only (the field over these is the field there: the chamber's own and its tunnels'). */
  prims: Prim[]
}

/** The model's height (its own units, standing) and its body's half-length. */
export const MODEL_HEIGHT = 13
const BODY_REACH = 8 // (units: the legs' span round the body's centre)

const heartChamber = CHAMBERS.find((c) => c.kind === 'heart')!
const near = (c: Chamber, pad: number) =>
  PRIMS.filter((p) => p.max[0] > c.x - c.rx - pad && p.min[0] < c.x + c.rx + pad && p.max[2] > c.z - c.rz - pad && p.min[2] < c.z + c.rz + pad)

function home(chamber: Chamber, scale: number): Home {
  return { chamber, scale, reach: BODY_REACH * scale, height: MODEL_HEIGHT * scale, prims: near(chamber, 12) }
}

export const HOMES: Home[] = (() => {
  const others = CHAMBERS.filter((c) => c.kind !== 'heart' && c.kind !== 'ruin' && c.kind !== 'arrival' && c.h >= 13)
    .slice()
    .sort((a, b) => Math.min(b.rx, b.rz) - Math.min(a.rx, a.rz))
    .slice(0, 7)
  const heart = home(heartChamber, 0.95)
  return [heart, heart, heart, ...others.map((c) => home(c, 0.55))]
})()

/** Whether a creature of this home can stand at (x, z) (cave frame): air all round its reach, floor to head. */
export function clearAt(h: Home, x: number, z: number) {
  const y0 = h.chamber.floor
  // (the field counts the floor too: a sample y over it is never deeper in the air than y)
  if (field(h.prims, x, y0 + h.height * 0.55, z) > -1.5) return false
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    const px = x + Math.cos(a) * h.reach,
      pz = z + Math.sin(a) * h.reach
    for (const y of [1.6, h.height * 0.55, h.height]) if (field(h.prims, px, y0 + y, pz) > -0.6) return false
  }
  return true
}

/** Whether the straight walk from (x0, z0) to (x1, z1) stays clear (checked every few metres). */
export function clearWay(h: Home, x0: number, z0: number, x1: number, z1: number) {
  const d = Math.hypot(x1 - x0, z1 - z0)
  const n = Math.max(1, Math.ceil(d / 3))
  for (let i = 1; i <= n; i++) if (!clearAt(h, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)) return false
  return true
}

/** A spot to walk to: inside the home's open middle (in the Heart Hall: a ring round the Heart, out from under its turning rocks and clear of the figure). */
export function pickSpot(h: Home, rand: () => number): [number, number] {
  const c = h.chamber
  if (c.kind === 'heart') {
    for (;;) {
      const a = rand() * Math.PI * 2,
        r = 24 + rand() * 16
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r
      if (Math.hypot(x - FIGURE_AT[0], z - FIGURE_AT[2]) > 14 + h.reach) return [x, z]
    }
  }
  const a = rand() * Math.PI * 2,
    r = Math.sqrt(rand()) * 0.5
  const u = Math.cos(a) * r * c.rx,
    v = Math.sin(a) * r * c.rz
  const cs = Math.cos(c.rot),
    sn = Math.sin(c.rot)
  return [c.x + u * cs - v * sn, c.z + u * sn + v * cs]
}

/** Something to keep away from: (x, z) and how far (m). */
export type Keep = [number, number, number]

/** The next spot from (x, z): one that is clear and clearly reachable, away from everything in `keep` (the
 * rover; the other creatures of the same home and where they are going), or null. */
export function nextSpot(h: Home, x: number, z: number, rand: () => number, keep: readonly Keep[] = []): [number, number] | null {
  for (let i = 0; i < 14; i++) {
    const s = pickSpot(h, rand)
    if (Math.hypot(s[0] - x, s[1] - z) < 6) continue
    if (keep.some((k) => Math.hypot(s[0] - k[0], s[1] - k[1]) < k[2])) continue
    if (clearAt(h, s[0], s[1]) && clearWay(h, x, z, s[0], s[1])) return s
  }
  return null
}

/** Where each creature starts: the first clear spot in its home (spread round the Heart Hall for its three). */
export function startSpot(h: Home, rand: () => number, keep: readonly Keep[] = []): [number, number] {
  for (let i = 0; i < 60; i++) {
    const s = pickSpot(h, rand)
    if (!keep.some((k) => Math.hypot(s[0] - k[0], s[1] - k[1]) < k[2]) && clearAt(h, s[0], s[1])) return s
  }
  return [h.chamber.x, h.chamber.z]
}
