import { create } from 'zustand'
import { SHARD_LEVELS, type Pt, type ShardLevel } from '../../content/shards'

/**
 * Moon Shards (content/shards.ts, components/Shards.tsx): the geometry and the progress.
 *
 * The eye sits `VIEW_DIST` from the cloud's centre, looking at it, upright; where it sits is two angles, yaw and
 * pitch. A level is built from one secret direction: each fragment is put on the ray from that eye through a point
 * of the drawing, at a random distance along it. From there they all line up into the drawing; from anywhere else
 * their different depths scatter them. Turning the cloud until it reads is the puzzle.
 */
export const VIEW_DIST = 10
export const FOV = 40 // degrees, vertical
/** How much of the view's half-height the drawing fills. */
const FILL = 0.78
export const DRAW_SCALE = Math.tan(((FOV / 2) * Math.PI) / 180) * FILL
const D2R = Math.PI / 180

export type V3 = [number, number, number]
export interface Shard {
  p: V3
  size: number
  rot: V3
  real: boolean
}
export interface BuiltLevel {
  shards: Shard[]
  secret: { yaw: number; pitch: number }
  start: { yaw: number; pitch: number }
}

/** A small seeded random generator (mulberry32): a level is the same every time for the same seed. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The unit vector from the centre to the eye. */
export function dirOf(yaw: number, pitch: number): V3 {
  const y = yaw * D2R
  const p = pitch * D2R
  return [Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y)]
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
/** The eye's position and its forward, right and up axes. */
export function eye(yaw: number, pitch: number) {
  const d = dirOf(yaw, pitch)
  const pos: V3 = [d[0] * VIEW_DIST, d[1] * VIEW_DIST, d[2] * VIEW_DIST]
  const f: V3 = [-d[0], -d[1], -d[2]]
  const r = norm(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  return { pos, f, r, u }
}
/** Where a point lands on the eye's picture: (x, y) in the drawing's units (the drawing spans −1…1). */
export function project(p: V3, yaw: number, pitch: number): Pt {
  const { pos, f, r, u } = eye(yaw, pitch)
  const v = sub(p, pos)
  const z = dot(v, f)
  return [dot(v, r) / z / DRAW_SCALE, dot(v, u) / z / DRAW_SCALE]
}
/** The angle between two views (degrees). */
export function viewError(a: { yaw: number; pitch: number }, b: { yaw: number; pitch: number }) {
  const c = dot(dirOf(a.yaw, a.pitch), dirOf(b.yaw, b.pitch))
  return Math.acos(Math.min(1, Math.max(-1, c))) / D2R
}

/** `n` points spread evenly along the drawing's lines (by length), starting at a random offset. */
export function sampleLines(lines: Pt[][], n: number, rand: () => number): Pt[] {
  const segs: { a: Pt; b: Pt; l: number }[] = []
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]
      const b = line[i]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l > 1e-6) segs.push({ a, b, l })
    }
  const total = segs.reduce((s, g) => s + g.l, 0)
  const step = total / n
  const out: Pt[] = []
  let at = rand() * step
  let si = 0
  let done = 0
  while (out.length < n && si < segs.length) {
    const g = segs[si]
    if (at <= done + g.l) {
      const t = (at - done) / g.l
      out.push([g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t])
      at += step
    } else {
      done += g.l
      si++
    }
  }
  return out
}

/** Builds a level: the fragments, the secret view and a starting view far from it. */
export function buildLevel(level: ShardLevel, seed: number): BuiltLevel {
  const rand = rng(seed)
  const secret = { yaw: rand() * 360 - 180, pitch: (rand() * 2 - 1) * level.pitch }
  const { pos, f, r, u } = eye(secret.yaw, secret.pitch)
  const shards: Shard[] = []
  const rot = (): V3 => [rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2]
  for (const [x, y] of sampleLines(level.lines, level.shards, rand)) {
    const d = norm([f[0] + (r[0] * x + u[0] * y) * DRAW_SCALE, f[1] + (r[1] * x + u[1] * y) * DRAW_SCALE, f[2] + (r[2] * x + u[2] * y) * DRAW_SCALE])
    // (along the ray, at depth t; the fragment's size grows with t, so from the answer they all look alike)
    const t = VIEW_DIST * (1 + level.depth * (rand() * 2 - 1))
    shards.push({ p: [pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t], size: (0.075 + rand() * 0.035) * (t / VIEW_DIST), rot: rot(), real: true })
  }
  for (let i = 0; i < level.decoys; i++) {
    // (anywhere in the cloud's ball)
    const v = norm([rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1])
    const k = VIEW_DIST * 0.42 * Math.cbrt(rand())
    shards.push({ p: [v[0] * k, v[1] * k, v[2] * k], size: 0.07 + rand() * 0.05, rot: rot(), real: false })
  }
  // A start at least 70° from the answer, not too steep.
  let start = { yaw: 0, pitch: 0 }
  for (let i = 0; i < 40; i++) {
    start = { yaw: rand() * 360 - 180, pitch: (rand() * 2 - 1) * 30 }
    if (viewError(start, secret) >= 70) break
  }
  return { shards, secret, start }
}

/** How close a view is to the answer, 0 (far) to 1 (on it): what the ring and the hum show. */
export function closeness(errDeg: number) {
  const k = Math.max(0, 1 - errDeg / 40)
  return k * k
}

// ── Progress: which levels are aligned, and the best time for each, kept on this device ──
const KEY = 'moon_poto.shards'
function load(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (v && typeof v === 'object') return v
  } catch {
    // (no storage)
  }
  return {}
}
export const useShards = create<{
  open: boolean
  /** Best seconds per level id; a level is solved when it has one. */
  best: Record<string, number>
  setOpen: (o: boolean) => void
  solve: (id: string, seconds: number) => void
}>((set, get) => ({
  open: false,
  best: load(),
  setOpen: (open) => set({ open }),
  solve: (id, seconds) => {
    const prev = get().best[id]
    const best = { ...get().best, [id]: prev === undefined ? seconds : Math.min(prev, seconds) }
    set({ best })
    try {
      localStorage.setItem(KEY, JSON.stringify(best))
    } catch {
      // (no storage)
    }
  },
}))
/** How many levels are aligned. */
export const shardsSolved = (best = useShards.getState().best) => SHARD_LEVELS.filter((l) => best[l.id] !== undefined).length
/** A level opens once the one before it is aligned. */
export const shardOpen = (i: number, best = useShards.getState().best) => i === 0 || best[SHARD_LEVELS[i - 1].id] !== undefined
