import { create } from 'zustand'
import { SHARD_LEVELS, type Pt, type ShardLevel } from '../../content/shards'

/**
 * Moon Shards (content/shards.ts, components/Shards.tsx, experience/shards/ShardScene.tsx): the geometry and the
 * progress.
 *
 * The eye looks at the field's centre, upright, from a direction (yaw, pitch) and a distance: a `View`. A level is
 * built from one secret view per hidden shape: each of the shape's fragments sits on the ray from that eye through a
 * point of the drawing, at a random distance along it, sized with its distance so that from there they all look
 * alike. From that one point in space they draw the shape; from anywhere else (another angle, or the right angle
 * at the wrong distance) their different depths scatter them.
 *
 * A drifting field turns about its own axis: the secret views are fixed to the field, so the answer turns with it.
 * Views are compared in the field's own frame (`toLocal`).
 */
export const VIEW_DIST = 10
export const MIN_DIST = VIEW_DIST * 0.55
export const MAX_DIST = VIEW_DIST * 1.75
export const FOV = 40 // degrees, vertical
/** How much of the view's half-height a drawing fills. */
const FILL = 0.78
export const DRAW_SCALE = Math.tan(((FOV / 2) * Math.PI) / 180) * FILL
const D2R = Math.PI / 180

export type V3 = [number, number, number]
export interface View {
  yaw: number
  pitch: number
  dist: number
}
export interface Shard {
  p: V3
  size: number
  /** Which hidden shape it draws (an index into the level's shapes), or −1: a decoy. */
  target: number
  /** A boulder: a big decoy, always behind the shapes. */
  big: boolean
  /** Which of the rock shapes (ShardScene's variants) and its tumble. */
  variant: number
  axis: V3
  spin: number
  phase: number
}
export interface BuiltLevel {
  shards: Shard[]
  /** The secret view of each hidden shape, in the field's frame. */
  targets: View[]
  start: View
  /** The axis the field drifts about. */
  axis: V3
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

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => scale(a, 1 / (len(a) || 1))

/** The unit vector from the centre towards the eye. */
export function dirOf(yaw: number, pitch: number): V3 {
  const y = yaw * D2R
  const p = pitch * D2R
  return [Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y)]
}
/** A position as a view (direction and distance). */
export function viewOf(p: V3): View {
  const d = len(p) || 1
  return { yaw: Math.atan2(p[0], p[2]) / D2R, pitch: Math.asin(Math.max(-1, Math.min(1, p[1] / d))) / D2R, dist: d }
}
export const posOf = (v: View): V3 => scale(dirOf(v.yaw, v.pitch), v.dist)
/** The eye's position and its forward, right and up axes. */
export function eye(v: View) {
  const pos = posOf(v)
  const f = norm(scale(pos, -1))
  const r = norm(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  return { pos, f, r, u }
}
/** Where a point lands on the eye's picture: (x, y) in the drawing's units (a drawing spans −1…1). */
export function project(p: V3, v: View): Pt {
  const { pos, f, r, u } = eye(v)
  const d = sub(p, pos)
  const z = dot(d, f)
  return [dot(d, r) / z / DRAW_SCALE, dot(d, u) / z / DRAW_SCALE]
}
/** The angle between two views' directions (degrees). */
export function angleError(a: View, b: View) {
  const c = dot(dirOf(a.yaw, a.pitch), dirOf(b.yaw, b.pitch))
  return Math.acos(Math.min(1, Math.max(-1, c))) / D2R
}
/** How far off a view's distance is, as a fraction of the answer's. */
export const rangeError = (a: View, b: View) => Math.abs(a.dist - b.dist) / b.dist

/** Rotates `v` about the unit `axis` by `deg` degrees (Rodrigues). */
export function rotate(v: V3, axis: V3, deg: number): V3 {
  const t = deg * D2R
  const c = Math.cos(t)
  const s = Math.sin(t)
  const k = cross(axis, v)
  const d = dot(axis, v) * (1 - c)
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d]
}
/** A world view in the frame of a field turned `deg` about `axis`, and back. */
export const toLocal = (v: View, axis: V3, deg: number) => viewOf(rotate(posOf(v), axis, -deg))
export const toWorld = (v: View, axis: V3, deg: number) => viewOf(rotate(posOf(v), axis, deg))

/** `n` points spread evenly along a drawing's lines (by length), starting at a random offset. */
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

export const VARIANTS = 5

/** Builds a level: the fragments, the secret view of each shape, a starting view far from all of them, the drift axis. */
export function buildLevel(level: ShardLevel, seed: number): BuiltLevel {
  const rand = rng(seed)
  const randomView = (pitch: number, range: [number, number]): View => ({
    yaw: rand() * 360 - 180,
    pitch: (rand() * 2 - 1) * pitch,
    dist: VIEW_DIST * (range[0] + rand() * (range[1] - range[0])),
  })
  // The answers: one per shape, at least 70° apart.
  const targets: View[] = []
  for (let k = 0; k < level.shapes.length; k++) {
    let v = randomView(level.pitch, level.range)
    for (let i = 0; i < 60 && targets.some((t) => angleError(t, v) < 70); i++) v = randomView(level.pitch, level.range)
    targets.push(v)
  }
  const tumble = () => {
    const axis = norm([rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1])
    return { axis, spin: (rand() * 2 - 1) * 0.5, phase: rand() * Math.PI * 2, variant: Math.floor(rand() * VARIANTS) }
  }
  const shards: Shard[] = []
  level.shapes.forEach((shape, k) => {
    const T = targets[k]
    const { pos, f, r, u } = eye(T)
    for (const [x, y] of sampleLines(shape.lines, level.shards, rand)) {
      const d = norm([f[0] + (r[0] * x + u[0] * y) * DRAW_SCALE, f[1] + (r[1] * x + u[1] * y) * DRAW_SCALE, f[2] + (r[2] * x + u[2] * y) * DRAW_SCALE])
      // (along the ray at depth t; sized with t, so from the answer they all look alike)
      const t = T.dist * (1 + level.depth * (rand() * 2 - 1))
      const size = (0.075 + rand() * 0.04) * (t / VIEW_DIST)
      shards.push({ p: [pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t], size, target: k, big: false, ...tumble() })
    }
  })
  // The decoys: loose rubble anywhere in the field; one in eight a boulder, kept behind every shape (seen from its
  // answer it sits beyond the drawing, never in front of it).
  const dirs = targets.map((t) => dirOf(t.yaw, t.pitch))
  for (let i = 0; i < level.decoys; i++) {
    let big = i % 8 === 0
    let p: V3 = [0, 0, 0]
    for (let tries = 0; ; tries++) {
      // (no room behind every shape: it stays loose rubble)
      if (tries === 120) big = false
      const v = norm([rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1])
      const k = VIEW_DIST * (big ? 0.26 + rand() * 0.18 : 0.5 * Math.cbrt(rand()))
      p = scale(v, k)
      if (!big || dirs.every((d) => dot(p, d) < -VIEW_DIST * 0.18)) break
    }
    shards.push({ p, size: big ? 0.3 + rand() * 0.3 : 0.06 + rand() * 0.07, target: -1, big, ...tumble() })
  }
  // A start at least 70° from every answer, at a distance other than theirs.
  let start: View = { yaw: 0, pitch: 0, dist: VIEW_DIST }
  for (let i = 0; i < 60; i++) {
    start = randomView(30, level.range[0] === level.range[1] ? level.range : [0.6, 1.6])
    if (targets.every((t) => angleError(start, t) >= 70)) break
  }
  if (level.range[0] === level.range[1]) start.dist = targets[0].dist
  const axis = norm([rand() * 0.6 - 0.3, 1, rand() * 0.6 - 0.3])
  return { shards, targets, start, axis }
}

/** How close a view is to an answer, 0 (far) to 1 (on it), angle and distance together: the ring and the hum. */
export function closeness(level: ShardLevel, angErr: number, rangeErr: number) {
  const a = Math.max(0, 1 - angErr / 40)
  const r = level.rangeTol >= 1 ? 1 : Math.max(0, 1 - rangeErr / 0.6)
  return a * a * (0.35 + 0.65 * r)
}
/** Inside the level's tolerances. */
export const isAligned = (level: ShardLevel, angErr: number, rangeErr: number) => angErr < level.tolerance && rangeErr < level.rangeTol

/** Stars for a solve: 3, less one for using the scanner, less one for taking more than half the time. */
export const starsFor = (level: ShardLevel, seconds: number, scans: number) => Math.max(1, 3 - (scans > 0 ? 1 : 0) - (seconds > level.time / 2 ? 1 : 0))

/**
 * The scanner's pointer: which way to drag (screen pixels' direction, y down) to bring the eye towards an answer,
 * and whether to move closer or back. Both views in the world's frame.
 */
export function pointTowards(from: View, to: View) {
  const { pos, r, u } = eye(from)
  const d = sub(posOf(to), pos)
  // (dragging turns the field the way the hand goes, which moves the eye the other way)
  const x = -dot(d, r)
  const y = dot(d, u)
  const l = Math.hypot(x, y) || 1
  const range = Math.abs(from.dist - to.dist) / to.dist < 0.04 ? 0 : to.dist < from.dist ? -1 : 1
  return { x: x / l, y: y / l, range: range as -1 | 0 | 1 }
}

// ── Progress: each level's best time and stars, kept on this device ──
export interface Best {
  t: number
  s: number
}
const KEY = 'moon_poto.shards'
function load(): Record<string, Best> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (v && typeof v === 'object') {
      const out: Record<string, Best> = {}
      // (the first version kept only seconds)
      for (const [k, b] of Object.entries(v)) out[k] = typeof b === 'number' ? { t: b, s: 1 } : (b as Best)
      return out
    }
  } catch {
    // (no storage)
  }
  return {}
}
export const useShards = create<{
  open: boolean
  /** Opened from the Landing Site (the story): the opening shot plays, then straight to the next field. */
  story: boolean
  best: Record<string, Best>
  setOpen: (o: boolean) => void
  openStory: () => void
  solve: (id: string, seconds: number, stars: number) => void
}>((set, get) => ({
  open: false,
  story: false,
  best: load(),
  setOpen: (open) => set(open ? { open } : { open, story: false }),
  openStory: () => set({ open: true, story: true }),
  solve: (id, seconds, stars) => {
    const prev = get().best[id]
    const best = { ...get().best, [id]: { t: prev ? Math.min(prev.t, seconds) : seconds, s: prev ? Math.max(prev.s, stars) : stars } }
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
/** All the stars earned. */
export const shardStars = (best = useShards.getState().best) => SHARD_LEVELS.reduce((s, l) => s + (best[l.id]?.s ?? 0), 0)
/** A level opens once the one before it is aligned. */
export const shardOpen = (i: number, best = useShards.getState().best) => i === 0 || best[SHARD_LEVELS[i - 1].id] !== undefined
