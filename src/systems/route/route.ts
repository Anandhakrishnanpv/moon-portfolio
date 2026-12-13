import * as THREE from 'three'
import { heightAtDir, PLANET_R } from '../../experience/terrain/heightfield'

/**
 * The GPS route: a drivable way from one point on the little moon to another, the way a racing game's
 * navigation plans one — round the massifs, crater walls and anything too steep, not straight over them.
 *
 * Planned with A* on a grid of CELL-metre squares laid over a strip of ground from the start to the goal
 * (an azimuthal chart round their midpoint, so the strip lies flat with the goal straight ahead). Each
 * step costs its length, more where it climbs or drops steeply, and a great deal on slopes the rover
 * can't take. The grid path is then pulled straight wherever a straight line stays as easy (so it doesn't
 * zigzag), its corners rounded, and it's resampled every STEP metres.
 *
 * Planning is a generator (`plan`): it yields every so often so the caller can spread it over frames
 * (systems/route/useRoute.ts) — the ground heights it reads cost ~6 µs each.
 */
const CENTRE = new THREE.Vector3(0, -PLANET_R, 0)
export const CELL = 4 // m
export const STEP = 1.5 // m between the finished route's points

/** A circle on the ground a route keeps out of: its centre's unit direction from the moon's centre, radius (m). */
export interface KeepOut {
  dir: THREE.Vector3
  r: number
}

export interface Route {
  /** World points on the datum sphere's directions (unit vectors from the centre), every ~STEP m. */
  dirs: THREE.Vector3[]
  /** The ground points themselves (world), as the terrain shows them. */
  points: THREE.Vector3[]
  /** Distance along the route (m) to each point. */
  cum: number[]
  length: number
}

/** Unit direction (from the centre) of chart point (a, b) round the chart's centre m with axes e1, e2. */
function chartToDir(m: THREE.Vector3, e1: THREE.Vector3, e2: THREE.Vector3, a: number, b: number, out: THREE.Vector3) {
  const d = Math.hypot(a, b)
  if (d < 1e-9) return out.copy(m)
  const ang = d / PLANET_R,
    s = Math.sin(ang) / d
  return out
    .copy(m)
    .multiplyScalar(Math.cos(ang))
    .addScaledVector(e1, a * s)
    .addScaledVector(e2, b * s)
}

/** The cost per metre of ground rising or falling by `grade` (rise / run). */
function gradeCost(grade: number) {
  const g = Math.abs(grade)
  return 1 + 7 * Math.max(0, g - 0.12) + (g > 0.42 ? 40 : 0)
}

class Heap {
  private ids: number[] = []
  private keys: number[] = []
  get size() {
    return this.ids.length
  }
  push(id: number, key: number) {
    const ids = this.ids,
      keys = this.keys
    let i = ids.length
    ids.push(id)
    keys.push(key)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= key) break
      ids[i] = ids[p]
      keys[i] = keys[p]
      i = p
    }
    ids[i] = id
    keys[i] = key
  }
  pop(): number {
    const ids = this.ids,
      keys = this.keys
    const top = ids[0]
    const id = ids.pop()!,
      key = keys.pop()!
    const n = ids.length
    if (n > 0) {
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        if (l >= n) break
        const r = l + 1
        const c = r < n && keys[r] < keys[l] ? r : l
        if (keys[c] >= key) break
        ids[i] = ids[c]
        keys[i] = keys[c]
        i = c
      }
      ids[i] = id
      keys[i] = key
    }
    return top
  }
}

const NB = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

/**
 * Plans a route from direction `from` to direction `to` (unit vectors from the moon's centre). Yields
 * (undefined) every `chunk` grid expansions; returns the route. `keepOut`: circles on the ground (a unit
 * direction from the centre, a radius in metres) it never goes through: the ground alone can't tell it of a
 * station's pad or the starship (the worker rovers' lanes: systems/workers/network.ts).
 */
export function* plan(from: THREE.Vector3, to: THREE.Vector3, chunk = 400, keepOut: readonly KeepOut[] = []): Generator<void, Route> {
  const L = PLANET_R * Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1))
  // The chart: centred on the midpoint, e1 toward the goal.
  const m = from.clone().add(to)
  if (m.lengthSq() < 1e-6) m.set(from.y, -from.x, 0).cross(from) // (antipodes: any midpoint)
  m.normalize()
  const e1 = to.clone().addScaledVector(m, -to.dot(m))
  if (e1.lengthSq() < 1e-10) e1.set(1, 0, 0).addScaledVector(m, -m.x)
  e1.normalize()
  const e2 = new THREE.Vector3().crossVectors(m, e1)

  const half = L / 2
  const margin = 40
  // m either side of the straight line (wider on a bigger moon: its craters and massifs are bigger too)
  const W = THREE.MathUtils.clamp(0.4 * L + 30, 50, (140 * PLANET_R) / 350)
  const nx = Math.ceil((L + 2 * margin) / CELL) + 1,
    ny = Math.ceil((2 * W) / CELL) + 1
  const x0 = -half - margin,
    y0 = -W
  const N = nx * ny
  const h = new Float32Array(N).fill(NaN)
  const g = new Float32Array(N).fill(Infinity)
  const came = new Int32Array(N).fill(-1)
  const closed = new Uint8Array(N)
  const d = new THREE.Vector3()
  // (only the circles that reach the strip)
  const near = keepOut.filter((k) => Math.acos(THREE.MathUtils.clamp(k.dir.dot(m), -1, 1)) * PLANET_R < half + margin + W + k.r)
  const inside = (u: THREE.Vector3) => {
    for (const k of near) if (Math.acos(THREE.MathUtils.clamp(k.dir.dot(u), -1, 1)) * PLANET_R < k.r) return true
    return false
  }
  const blk = new Uint8Array(N) // 0 not yet known, 1 open, 2 inside a keep-out circle
  const blocked = (i: number) => {
    if (!near.length) return false
    if (!blk[i]) {
      chartToDir(m, e1, e2, x0 + (i % nx) * CELL, y0 + Math.floor(i / nx) * CELL, d)
      blk[i] = inside(d) ? 2 : 1
    }
    return blk[i] === 2
  }
  const height = (i: number) => {
    let v = h[i]
    if (v !== v) {
      chartToDir(m, e1, e2, x0 + (i % nx) * CELL, y0 + Math.floor(i / nx) * CELL, d)
      v = h[i] = heightAtDir(d.x, d.y, d.z, 1.5)
    }
    return v
  }
  const cellOf = (a: number, b: number) => Math.round((b - y0) / CELL) * nx + Math.round((a - x0) / CELL)
  const start = cellOf(-half, 0),
    goal = cellOf(half, 0)
  const gx = goal % nx,
    gy = Math.floor(goal / nx)
  const heur = (i: number) => Math.hypot((i % nx) - gx, Math.floor(i / nx) - gy) * CELL

  const open = new Heap()
  g[start] = 0
  open.push(start, heur(start))
  let n = 0
  while (open.size) {
    const i = open.pop()
    if (closed[i]) continue
    if (i === goal) break
    closed[i] = 1
    const ix = i % nx,
      iy = (i - ix) / nx
    const hi = height(i)
    for (const [ox, oy] of NB) {
      const jx = ix + ox,
        jy = iy + oy
      if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue
      const j = jy * nx + jx
      if (closed[j]) continue
      if (j !== goal && blocked(j)) continue
      const len = ox && oy ? CELL * Math.SQRT2 : CELL
      const c = g[i] + len * gradeCost((height(j) - hi) / len)
      if (c < g[j]) {
        g[j] = c
        came[j] = i
        open.push(j, c + heur(j))
      }
    }
    if (++n % chunk === 0) yield
  }

  // The grid path, goal back to start, as chart points.
  const pts: [number, number][] = []
  for (let i = goal; i >= 0; i = came[i]) {
    pts.push([x0 + (i % nx) * CELL, y0 + Math.floor(i / nx) * CELL])
    if (i === start) break
  }
  pts.reverse()
  pts[0] = [-half, 0]
  pts[pts.length - 1] = [half, 0]
  if (pts.length < 2) pts.splice(0, pts.length, [-half, 0], [half, 0])

  // Pull it straight: from each kept point, jump to the furthest later point the straight line to which
  // costs no more than 6% over the grid path between them (and never crosses ground too steep to drive).
  const hAt = (a: number, b: number) => {
    chartToDir(m, e1, e2, a, b, d)
    return heightAtDir(d.x, d.y, d.z, 1.5)
  }
  const lineCost = (p: [number, number], q: [number, number]) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    const k = Math.max(1, Math.ceil(len / 2))
    let c = 0,
      prev = hAt(p[0], p[1])
    for (let s = 1; s <= k; s++) {
      const t = s / k
      const hh = hAt(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
      if (near.length && s < k && inside(d)) return Infinity // (d: the point hAt has just read)
      const grade = (hh - prev) / (len / k)
      if (Math.abs(grade) > 0.42) return Infinity
      c += (len / k) * gradeCost(grade)
      prev = hh
    }
    return c
  }
  const pathCost = new Float32Array(pts.length) // grid cost from the start to each point
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    pathCost[i] = pathCost[i - 1] + len * gradeCost((hAt(pts[i][0], pts[i][1]) - hAt(pts[i - 1][0], pts[i - 1][1])) / Math.max(len, 1e-6))
  }
  yield
  const kept: [number, number][] = [pts[0]]
  let at = 0
  while (at < pts.length - 1) {
    let best = at + 1
    // (look ahead in steps, then settle: the cost along a straight line grows smoothly)
    for (let j = pts.length - 1; j > at + 1; j -= Math.max(1, Math.floor((j - at) / 6))) {
      if (lineCost(pts[at], pts[j]) <= (pathCost[j] - pathCost[at]) * 1.06 + 1) {
        best = j
        break
      }
    }
    kept.push(pts[best])
    at = best
    yield
  }

  // Round the corners (Chaikin, three passes; the ends stay put).
  let poly = kept
  for (let pass = 0; pass < 3 && poly.length > 2; pass++) {
    const out: [number, number][] = [poly[0]]
    for (let i = 0; i < poly.length - 1; i++) {
      const [ax, ay] = poly[i],
        [bx, by] = poly[i + 1]
      if (i > 0) out.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by])
      if (i < poly.length - 2) out.push([0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by])
    }
    out.push(poly[poly.length - 1])
    poly = out
  }

  // Resample every STEP m (chart distance ≈ ground distance near the strip).
  const dirs: THREE.Vector3[] = []
  const cum: number[] = []
  let carry = 0,
    total = 0
  dirs.push(chartToDir(m, e1, e2, poly[0][0], poly[0][1], new THREE.Vector3()))
  cum.push(0)
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, ay] = poly[i],
      [bx, by] = poly[i + 1]
    const len = Math.hypot(bx - ax, by - ay)
    let s = STEP - carry
    while (s <= len) {
      const t = s / len
      const p = chartToDir(m, e1, e2, ax + (bx - ax) * t, ay + (by - ay) * t, new THREE.Vector3())
      total += dirs[dirs.length - 1].distanceTo(p) * PLANET_R
      dirs.push(p)
      cum.push(total)
      s += STEP
    }
    carry = len - (s - STEP)
  }
  const end = chartToDir(m, e1, e2, half, 0, new THREE.Vector3())
  if (dirs[dirs.length - 1].distanceTo(end) * PLANET_R > 0.3) {
    total += dirs[dirs.length - 1].distanceTo(end) * PLANET_R
    dirs.push(end)
    cum.push(total)
  }
  yield
  const points = dirs.map((u) =>
    u
      .clone()
      .multiplyScalar(PLANET_R + heightAtDir(u.x, u.y, u.z, 0.45))
      .add(CENTRE),
  )
  return { dirs, points, cum, length: total }
}

/** Runs a plan to the end at once (tests, tools). */
export function planNow(from: THREE.Vector3, to: THREE.Vector3, keepOut: readonly KeepOut[] = []): Route {
  const it = plan(from, to, 1e9, keepOut)
  for (;;) {
    const r = it.next()
    if (r.done) return r.value
  }
}
