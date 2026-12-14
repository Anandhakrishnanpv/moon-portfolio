import { ARRIVAL, CHAMBERS, HEART, isTemple, TUNNELS, type Chamber, type Tunnel } from './layout'

/**
 * The maze's puzzle (pure, no three.js; tests/maze.test.ts pins it). The Heart Hall's three ways in are sealed by
 * veils of light. Three keystones stand in three of the maze's dead ends, far from the lift and far apart; drive
 * up to one and it wakes, and a trail of lights runs from it along the floor, tunnel by tunnel, the shortest way
 * to the Heart. With all three awake the veils fall. Finding them is the maze; the trails are the proper path
 * home, and each one teaches a little more of the map.
 */

/** Chamber → chamber steps over the tunnels (breadth first), from `from`; each chamber's previous one and tunnel. */
function bfs(from: number) {
  const prev = new Map<number, { c: number; t: Tunnel } | null>([[from, null]])
  const dist = new Map<number, number>([[from, 0]])
  const q = [from]
  while (q.length) {
    const c = q.shift()!
    for (const ti of CHAMBERS[c].links) {
      const t = TUNNELS[ti]
      const o = t.a === c ? t.b : t.a
      if (prev.has(o)) continue
      prev.set(o, { c, t })
      dist.set(o, dist.get(c)! + 1)
      q.push(o)
    }
  }
  return { prev, dist }
}

const HEART_ID = CHAMBERS.find((c) => c.kind === 'heart')!.id

/** The three keystones' chambers: dead ends (one tunnel only), the farthest from the lift by the maze's steps,
 * each at least 100° round the core from the others. */
export const KEY_CHAMBERS: readonly Chamber[] = (() => {
  const { dist } = bfs(ARRIVAL.id)
  const leaves = CHAMBERS.filter((c) => c.links.length === 1 && c.kind !== 'arrival' && c.kind !== 'heart' && !isTemple(c)).sort(
    (a, b) => (dist.get(b.id) ?? 0) - (dist.get(a.id) ?? 0) || b.id - a.id,
  )
  const out: Chamber[] = []
  const ang = (c: Chamber) => Math.atan2(c.z, c.x)
  const gap = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
  for (const minGap of [(100 * Math.PI) / 180, (70 * Math.PI) / 180, 0]) {
    for (const c of leaves) {
      if (out.length === 3) break
      if (out.includes(c)) continue
      if (out.every((o) => gap(ang(o), ang(c)) >= minGap)) out.push(c)
    }
    if (out.length === 3) break
  }
  return out
})()

/** Where a keystone stands in its chamber: on its floor, a third of the way from its middle to the back wall
 * (away from the one tunnel in). */
export function keyStonePos(c: Chamber): [number, number, number] {
  const t = TUNNELS[c.links[0]]
  const end = t.a === c.id ? t.path[0] : t.path[t.path.length - 1]
  const dx = c.x - end[0],
    dz = c.z - end[2]
  const d = Math.hypot(dx, dz) || 1
  const r = Math.min(c.rx, c.rz) * 0.3
  return [c.x + (dx / d) * r, c.floor, c.z + (dz / d) * r]
}

/** A keystone's trail: points along the floor (cave frame) from the keystone to the Heart Hall's edge, `gap` m apart. */
export function trail(k: Chamber, gap = 5): [number, number, number][] {
  const { prev } = bfs(HEART_ID)
  // walk from the keystone toward the heart: each step's tunnel, oriented
  const pts: [number, number, number][] = [keyStonePos(k)]
  let c = k.id
  while (c !== HEART_ID) {
    const step = prev.get(c)
    if (!step) break
    const t = step.t
    const path = t.a === c ? t.path : [...t.path].reverse()
    // across this chamber, from where we are to the tunnel's mouth (at its floor), then along the tunnel
    pts.push(path[0], ...path.slice(1))
    c = step.c
  }
  // evenly spaced along the polyline
  const out: [number, number, number][] = []
  let carry = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    let s = carry
    while (s < len) {
      const f = s / len
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f])
      s += gap
    }
    carry = s - len
  }
  return out
}

const VEIL_R = HEART.r + 6

/** The veils: one across each way into the Heart Hall, at its hall end — centre (floor), facing (rad about y, the
 * tunnel's way in), half-width and height. */
export const VEILS: readonly { p: [number, number, number]; yaw: number; w: number; h: number }[] = TUNNELS.filter(
  (t) => t.a === HEART_ID || t.b === HEART_ID,
).map((t) => {
  const path = t.a === HEART_ID ? t.path : [...t.path].reverse()
  // (just inside the tunnel, past the hall's wall: where the path is VEIL_R out from the middle)
  let p: [number, number, number] = path[path.length - 1]
  let yaw = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    const ra = Math.hypot(a[0], a[2]),
      rb = Math.hypot(b[0], b[2])
    if (ra <= VEIL_R && rb >= VEIL_R) {
      const f = (VEIL_R - ra) / (rb - ra || 1)
      p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
      yaw = Math.atan2(b[0] - a[0], b[2] - a[2])
      break
    }
  }
  return { p, yaw, w: t.w * 1.7, h: t.h * 1.5 }
})
