import * as THREE from 'three'
import { STATION_POS } from '../../experience/stations/stationPlace'
import { CENTRE, chartPoint, groundPoint } from '../../experience/world/planet'
import { planNow, type KeepOut } from '../route/route'
import { STUNT_JUMPS } from '../../content/stunts'
import { dirOf, gateToward, KEEP } from './layout'

/**
 * The worker rovers' road network (fleet.ts): lanes between the stations, the lunar equivalent of a haul-road
 * map. Each lane runs from a gate on one station's ring to a gate on the other's (layout.ts), planned once
 * by the route planner the player's guide uses (systems/route/route.ts: round massifs, crater walls and
 * anything too steep) and told to keep out of the stations' pads, sites and landmarks, the starship, the
 * rocket and the stunt ramps. Two-way: the rovers keep right, a lane each way (LANE_OFFSET from the middle).
 *
 * The links make two loops with the landing point as the hub: the west (About, Projects, Contact, Education)
 * and the east (Skills, Experience, Certifications). A trip between two stations takes the shortest way over
 * the links (`trip`). Planned off the main thread (network.worker.ts) a moment after the workers load.
 */
export const LINKS: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 5],
  [3, 5],
  [3, 7],
  [5, 7],
  [2, 4],
  [2, 6],
  [4, 6],
]
export const LANE_OFFSET = 2.4 // m right of the lane's middle

export interface Lane {
  a: number
  b: number
  points: THREE.Vector3[]
  cum: number[]
  length: number
  /** rovers on it now, each way (a→b, b→a): set by the fleet each step, for the maps */
  traffic: [number, number]
  /** its worn track's ground points (ribbonOf) */
  ribbon?: Float32Array
}

export const network = { lanes: [] as Lane[], ready: false, started: false }

/** The circles the planner keeps out of: the workers' (layout.ts) and the stunt ramps (padded). */
function keepOuts(): KeepOut[] {
  const k: KeepOut[] = KEEP.map((c) => ({ dir: dirOf(c.p), r: c.r + 2 }))
  for (const j of STUNT_JUMPS) k.push({ dir: dirOf(chartPoint(j.x, j.z)), r: 22 })
  return k
}
function gates() {
  return LINKS.map(([a, b]) => [gateToward(a, STATION_POS[b]), gateToward(b, STATION_POS[a])] as const)
}

/** The request the planning worker takes: per link the two gates' directions; the keep-out circles. */
export interface NetworkRequest {
  ends: number[] // 6 per link: a's gate direction, b's
  keep: number[] // 4 per circle: direction, radius
}
/** Its answer: per lane, its points (world, flat xyz) and distances along. */
export type NetworkReply = { points: Float32Array; cum: Float32Array; ribbon: Float32Array }[]

/** The worn ground along a lane (experience/workers/WorkerLanes.tsx): a row of points on the ground every
 * RIBBON_STEP m, across ±RIBBON_HALF m of its middle at RIBBON_ACROSS (its ruts in the rows at ±LANE_OFFSET). */
export const RIBBON_STEP = 2.5
export const RIBBON_HALF = 4.2
export const RIBBON_ACROSS = [-1, -LANE_OFFSET / RIBBON_HALF, 0, LANE_OFFSET / RIBBON_HALF, 1]

function request(): NetworkRequest {
  const ends: number[] = []
  for (const [ga, gb] of gates()) ends.push(...dirOf(ga).toArray(), ...dirOf(gb).toArray())
  const keep: number[] = []
  for (const k of keepOuts()) keep.push(k.dir.x, k.dir.y, k.dir.z, k.r)
  return { ends, keep }
}

/** Plans every lane at once (in the worker; tests). */
export function planLanes(req: NetworkRequest): NetworkReply {
  const keep: KeepOut[] = []
  for (let i = 0; i < req.keep.length; i += 4) keep.push({ dir: new THREE.Vector3(req.keep[i], req.keep[i + 1], req.keep[i + 2]), r: req.keep[i + 3] })
  const out: NetworkReply = []
  for (let l = 0; l * 6 < req.ends.length; l++) {
    const e = req.ends.slice(l * 6, l * 6 + 6)
    const route = planNow(new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[3], e[4], e[5]), keep)
    const points = new Float32Array(route.points.length * 3)
    route.points.forEach((p, i) => p.toArray(points, i * 3))
    out.push({ points, cum: Float32Array.from(route.cum), ribbon: ribbonOf(route.points, route.cum) })
  }
  return out
}
/** The ground along a lane, for its worn track. */
function ribbonOf(points: THREE.Vector3[], cum: number[]) {
  const l: Lane = { a: 0, b: 0, points, cum, length: cum[cum.length - 1], traffic: [0, 0] }
  const n = Math.max(2, Math.ceil(l.length / RIBBON_STEP) + 1)
  const out = new Float32Array(n * RIBBON_ACROSS.length * 3)
  const p = new THREE.Vector3(),
    t = new THREE.Vector3(),
    u = new THREE.Vector3(),
    q = new THREE.Vector3()
  let k = 0
  for (let i = 0; i < n; i++) {
    laneAt(l, Math.min(l.length, i * RIBBON_STEP), p, t)
    u.copy(p).sub(CENTRE).normalize()
    t.cross(u).normalize() // (right)
    for (const a of RIBBON_ACROSS) {
      groundPoint(q.copy(p).addScaledVector(t, a * RIBBON_HALF), q)
      q.toArray(out, k)
      k += 3
    }
  }
  return out
}

/** Takes the planned lanes in. */
export function setLanes(reply: NetworkReply) {
  network.lanes = reply.map((r, i) => {
    const points: THREE.Vector3[] = []
    for (let k = 0; k < r.points.length; k += 3) points.push(new THREE.Vector3(r.points[k], r.points[k + 1], r.points[k + 2]))
    return { a: LINKS[i][0], b: LINKS[i][1], points, cum: Array.from(r.cum), length: r.cum[r.cum.length - 1], traffic: [0, 0] as [number, number], ribbon: r.ribbon }
  })
  network.ready = true
}

/** Plans the network off the main thread (once); `planNetworkNow` for tests and tools. */
export function startNetwork(done?: () => void) {
  if (network.started) return
  network.started = true
  const w = new Worker(new URL('./network.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e: MessageEvent<NetworkReply>) => {
    setLanes(e.data)
    w.terminate()
    done?.()
  }
  w.postMessage(request())
}
export function planNetworkNow() {
  network.started = true
  setLanes(planLanes(request()))
}

/** A leg of a trip: a lane, and which way along it (+1 a→b). */
export interface Leg {
  lane: number
  dir: 1 | -1
}
/** The shortest way over the lanes from station `from` to `to` (Dijkstra on their lengths). */
export function trip(from: number, to: number): Leg[] {
  const n = STATION_POS.length
  const dist = new Array(n).fill(Infinity)
  const prev: (Leg | null)[] = new Array(n).fill(null)
  const done = new Array(n).fill(false)
  dist[from] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i
    if (u < 0 || u === to) break
    done[u] = true
    network.lanes.forEach((l, li) => {
      const v = l.a === u ? l.b : l.b === u ? l.a : -1
      if (v < 0 || done[v]) return
      const d = dist[u] + l.length
      if (d < dist[v]) {
        dist[v] = d
        prev[v] = { lane: li, dir: l.a === u ? 1 : -1 }
      }
    })
  }
  const legs: Leg[] = []
  for (let v = to; v !== from; ) {
    const p = prev[v]
    if (!p) return []
    legs.unshift(p)
    const l = network.lanes[p.lane]
    v = p.dir === 1 ? l.a : l.b
  }
  return legs
}
/** A trip's length (m). */
export const tripLength = (legs: Leg[]) => legs.reduce((s, g) => s + network.lanes[g.lane].length, 0)

/** The point `s` m along a lane's middle (clamped), into out; `tan`: its direction there. */
export function laneAt(l: Lane, s: number, out: THREE.Vector3, tan?: THREE.Vector3) {
  const c = l.cum
  const n = c.length
  if (s <= 0) s = 0
  if (s >= l.length) s = l.length
  let lo = 0,
    hi = n - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (c[m] <= s) lo = m
    else hi = m
  }
  const t = (s - c[lo]) / Math.max(1e-6, c[hi] - c[lo])
  out.copy(l.points[lo]).lerp(l.points[hi], t)
  if (tan) tan.copy(l.points[hi]).sub(l.points[lo]).normalize()
  return out
}

const up = new THREE.Vector3()
const tn = new THREE.Vector3()
/** The point `u` m along a lane in travel direction `dir`, in the lane kept to (right of the middle). */
export function lanePoint(l: Lane, dir: 1 | -1, u: number, out: THREE.Vector3) {
  laneAt(l, dir === 1 ? u : l.length - u, out, tn)
  if (dir === -1) tn.negate()
  up.copy(out).sub(CENTRE).normalize()
  // (right = forward × up)
  return out.add(tn.cross(up).normalize().multiplyScalar(LANE_OFFSET))
}
