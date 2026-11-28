import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { at, cast, nodeOf } from './nest'
import { fieldSpots, wallSpot } from './fieldSpots'
import { CHAMBERS } from './plan'
import { chamberFrame } from './kit'
import { buildNav, closest, spread, type NP } from './nestNav'
import { gateOpen } from './progress'
import type { Caste, Task } from './keeper'

/**
 * The colony: the Keepers and their days (Colony.tsx draws them). Every Keeper has a caste, a place of work and a
 * shift; the day runs five minutes, and through it each one works its shift, walks to the Larder to eat, to the Well
 * to gather with the others, to the dormitories to rest, and back to work, by the nest's own tunnels. Haulers carry
 * what the miners and harvesters bring in to the Larder, and food from it to the brood.
 */
export const DAY = 300 // s
const V3 = THREE.Vector3

export type Spot = { p: THREE.Vector3; up: THREE.Vector3; face: THREE.Vector3; task: Task; place: string }
type Phase = 'work' | 'meal' | 'gather' | 'rest'
export type Member = {
  id: number
  caste: Caste
  seed: number
  shift: number // 0…1 of the day its work starts at
  work: Spot[] // its places of work (haulers: from, to)
  own?: { meal?: Spot; gather?: Spot; rest?: Spot } // its own room's places, if it has a room
  /** now */
  phase: Phase | null
  spot: Spot | null
  path: THREE.Vector3[]
  at: number // how far along the path (index + fraction)
  p: THREE.Vector3
  up: THREE.Vector3
  f: THREE.Vector3
  dist: number
  speed: number
  carry: number
  busy: number // s left at this spot before moving on (haulers, sorting)
  leg: number // which of its places (haulers)
  wait: number // s to wait (yielding to the rover)
}

// ── Places ──
const floor = (p: THREE.Vector3, up: THREE.Vector3) => {
  const h = cast(p.clone().addScaledVector(up, 1.2), up.clone().negate(), 6)
  if (h) p.copy(h.p).addScaledVector(up, 0.02)
  return p
}
const radial = (p: THREE.Vector3) => p.clone().sub(CENTRE).normalize()
/** What already stands in the caverns (the builders' rings, wells and stones: fieldSpots.ts), kept clear. */
let taken: THREE.Vector3[] | null = null
const standing = () => {
  if (taken) return taken
  const f = fieldSpots()
  return (taken = [...f.rings, ...f.wells, ...f.stones].map((s) => at(s.rho, s.th, 0)))
}
const used = new Map<string, number[]>()
/** Against the cavern's wall, facing it: the `k`-th free place along it (clear of what stands there, and of each other). */
function wallWork(node: string, k: number, task: Task, gap = 1.1): Spot {
  const key = node + ':' + gap
  let list = used.get(key)
  if (!list) {
    list = []
    const got: THREE.Vector3[] = []
    for (let j = 0; j < 40 && list.length < 16; j++) {
      const s = wallSpot(node, gap, 1, j)
      const p = at(s.rho, s.th, 0)
      if (standing().some((q) => q.distanceTo(p) < 9) || got.some((q) => q.distanceTo(p) < 2.6)) continue
      got.push(p)
      list.push(j)
    }
    used.set(key, list)
  }
  const s = wallSpot(node, gap, 1, list.length ? list[k % list.length] : k)
  const p = at(s.rho, s.th, 0.5)
  const up = radial(p)
  floor(p, up)
  const n = nodeOf(node)
  const c = at(n.rho, n.th, 0)
  const face = p.clone().sub(c)
  face.addScaledVector(up, -face.dot(up)).normalize()
  return { p, up, face, task, place: n.name ?? node }
}
/** In a ring round a cavern's middle, facing in (or out). */
function ringSpots(node: string, n: number, r: number, task: Task | Task[], out = false): Spot[] {
  const nd = nodeOf(node)
  const c = at(nd.rho, nd.th, 0.5)
  const up = radial(c)
  const x = new V3().crossVectors(up, Math.abs(up.y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0)).normalize()
  const z = new V3().crossVectors(up, x)
  const list: Spot[] = []
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + 0.4
    let d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a))
    let p = c.clone().addScaledVector(d, r)
    // (round anything that stands there)
    for (let tries = 0; tries < 8 && standing().some((q) => q.distanceTo(p) < 4); tries++) {
      a += 0.35 / Math.max(1, r / 6)
      d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a))
      p = c.clone().addScaledVector(d, r)
    }
    const u = radial(p)
    floor(p, u)
    const face = d.clone().multiplyScalar(out ? 1 : -1)
    face.addScaledVector(u, -face.dot(u)).normalize()
    list.push({ p, up: u, face, task: Array.isArray(task) ? task[i % task.length] : task, place: nd.name ?? node })
  }
  return list
}
/** In a chamber, at its console or along its sides. */
function roomSpot(key: string, x: number, zk: number, task: Task): Spot | null {
  const c = CHAMBERS.find((q) => q.key === key)
  if (!c) return null
  const f = chamberFrame(c)
  const p = f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.z, c.r * zk)
  const up = radial(p)
  floor(p, up)
  const face = f.z.clone().multiplyScalar(-1).addScaledVector(f.x, -x * 0.04).normalize()
  return { p, up, face, task, place: c.name }
}
/** Round a chamber: `n` places at `rk` of its radius, clear of the way in; facing the wall (or in). */
function roomRing(key: string, n: number, rk: number, task: Task | Task[], inward = false, turn = 0): Spot[] {
  const c = CHAMBERS.find((q) => q.key === key)
  if (!c) return []
  const f = chamberFrame(c)
  const out: Spot[] = []
  for (let i = 0; i < n; i++) {
    // (the door is at +z: the ring leaves it a wide gap)
    const a = Math.PI * 0.22 + ((i + 0.5) / n) * Math.PI * 1.56 + turn
    const d = f.z.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.x, Math.sin(a))
    const p = f.origin.clone().addScaledVector(d, c.r * rk)
    const up = radial(p)
    floor(p, up)
    const face = d.clone().multiplyScalar(inward ? -1 : 1)
    face.addScaledVector(up, -face.dot(up)).normalize()
    out.push({ p, up, face, task: Array.isArray(task) ? task[i % task.length] : task, place: c.name })
  }
  return out
}
/** Two places facing each other a step apart (a conversation), by `s`. */
function pairWith(s: Spot): Spot {
  const p = s.p.clone().addScaledVector(s.face, 1.15)
  const up = radial(p)
  floor(p, up)
  return { p, up, face: s.face.clone().negate(), task: 'talk', place: s.place }
}

let N: NP[] | null = null
export const nav = () => (N ??= buildNav())
/** Every way to a place, worked out once from it (and again if a gate opens): many walk to the same places. */
const trees = new Map<number, { key: string; pre: Int32Array; g: Float64Array }>()
const gateKey = () =>
  nav()
    .map((q) => (q.gate ? (gateOpen(q.gate as never) ? '1' : '0') : ''))
    .join('')
let gk = ''
let gkAt = -1e9
/** The way from a to b through open gates: points along it, or null. */
export function wayBetween(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] | null {
  const n = nav()
  const i = closest(n, a),
    j = closest(n, b)
  const now = performance.now()
  if (now - gkAt > 2000) {
    gk = gateKey()
    gkAt = now
  }
  let t = trees.get(j)
  if (!t || t.key !== gk) {
    const { g, pre } = spread(n, j)
    t = { key: gk, g, pre }
    trees.set(j, t)
  }
  if (t.g[i] > 1e8) return null
  // (the tree runs from the place: followed from here, it leads there)
  const out: THREE.Vector3[] = []
  for (let k = i; k >= 0; k = t.pre[k]) out.push(n[k].p)
  out.push(b)
  return out
}

const rnd = (() => {
  let s = 1234567
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s + 0x6d2b79f5, 3266489909)), ((s >>> 0) % 100000) / 100000)
})()

/** What each chamber's crew does there (the rest of the time they eat, talk and rest in it). */
const CREW: Record<string, [Caste, Task[]]> = {
  command: ['engineer', ['console', 'console', 'talk', 'reach']],
  navigation: ['engineer', ['console', 'reach', 'console']],
  core: ['engineer', ['strike', 'console', 'reach']],
  engine: ['miner', ['strike', 'strike', 'reach', 'console']],
  lifesupport: ['engineer', ['console', 'reach', 'strike']],
  comms: ['watcher', ['console', 'console', 'talk']],
  ai: ['engineer', ['console', 'pray', 'console']],
  science: ['engineer', ['console', 'reach', 'sort']],
  bio: ['tender', ['tend', 'reach', 'console']],
  medical: ['tender', ['tend', 'console', 'reach']],
  cryo: ['tender', ['reach', 'console', 'tend']],
  surveillance: ['watcher', ['console', 'console', 'reach']],
  intel: ['watcher', ['console', 'sort', 'talk']],
  weapons: ['engineer', ['console', 'strike', 'reach']],
  shield: ['engineer', ['console', 'strike', 'console']],
  hangar: ['hauler', ['strike', 'reach', 'sort', 'console']],
  shuttle: ['hauler', ['reach', 'strike', 'console']],
  dormitories: ['cook', ['sort', 'reach', 'tend']],
  alientech: ['engineer', ['console', 'reach', 'strike']],
}

/** The colony, made once: who works where. */
export function makeColony() {
  const members: Member[] = []
  const add = (caste: Caste, work: Spot[], own?: Member['own']) => {
    if (!work.length) return
    const id = members.length
    members.push({ id, caste, seed: rnd(), shift: (id % 3) / 3 + rnd() * 0.08, work, own, phase: null, spot: null, path: [], at: 0, p: work[0].p.clone(), up: work[0].up.clone(), f: work[0].face.clone(), dist: 0, speed: 0, carry: 0, busy: 0, leg: 0, wait: 0 })
  }
  // the caverns
  for (let k = 0; k < 14; k++) add('miner', [wallWork('forest', k, k % 4 === 3 ? 'reach' : 'strike', 1.0)])
  for (let k = 0; k < 10; k++) add('harvester', [wallWork('lake', k, 'scoop', 1.8)])
  const brood = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => wallWork('brood', k, 'tend', 1.3))
  for (const s of brood) add('tender', [s])
  for (let k = 0; k < 8; k++) add('cook', [wallWork('larder', k, k % 2 ? 'reach' : 'sort', 0.9)])
  for (let k = 0; k < 5; k++) add('watcher', [wallWork('observatory', k, 'console', 1.4)])
  for (const s of ringSpots('observatory', 2, 3, 'pray')) add('watcher', [s]) // they look up, all their shift
  for (let k = 0; k < 8; k++) add('miner', [wallWork('fallen', k, k % 3 ? 'strike' : 'reach', 1.0)]) // the Fallen Gallery: mending
  for (const s of ringSpots('plaza', 6, 7, 'pray')) add('watcher', [s]) // the Well's keepers
  // in the junctions: two at a time, talking, facing each other; a third at the wall
  for (const h of ['hub0', 'hub1', 'hub2', 'hub3', 'hub4']) {
    const [a, b] = ringSpots(h, 2, 3.4, ['talk', 'console'], true)
    add('engineer', [a])
    add('cook', [pairWith(a)])
    add('engineer', [b])
  }
  // every chamber has its crew: eight to a room, working along its walls, and eating, talking and sleeping there
  for (const c of CHAMBERS) {
    const job = CREW[c.key]
    if (!job) continue
    const work = roomRing(c.key, 8, 0.72, job[1])
    const meal = roomRing(c.key, 8, 0.32, 'eat', true, 0.2)
    const talk = roomRing(c.key, 8, 0.45, 'talk', true, 0.35)
    const rest = roomRing(c.key, 8, 0.82, 'rest', true, 0.15)
    // (one in four goes out to the Well to gather with the others)
    work.forEach((s, i) => add(job[0], [s], { meal: meal[i], gather: i % 4 ? talk[i] : undefined, rest: rest[i] }))
  }
  // haulers: in from the mines and the pool to the Larder; out from it to the brood, and to the halls
  const larderIn = ringSpots('larder', 4, 3.5, 'sort', true)
  const pairs: [Spot, Spot][] = []
  for (let k = 0; k < 4; k++) pairs.push([wallWork('forest', 14 + k, 'reach', 2.2), larderIn[k % 4]])
  for (let k = 0; k < 4; k++) pairs.push([wallWork('lake', 10 + k, 'reach', 2.6), larderIn[(k + 1) % 4]])
  for (let k = 0; k < 4; k++) pairs.push([larderIn[k], brood[(k * 3) % brood.length]])
  for (const [k, key] of ['science', 'lifesupport', 'hangar', 'bio', 'engine', 'medical'].entries()) {
    const r = roomRing(key, 1, 0.55, 'sort', true, 0.7)[0]
    if (r) pairs.push([larderIn[k % 4], r])
  }
  for (const [a, b] of pairs) add('hauler', [a, b])
  return members
}

// ── The day ──
let common: { meal: Spot[]; gather: Spot[]; rest: Spot[] } | null = null
function shared() {
  if (common) return common
  const meal = [...ringSpots('larder', 14, 6.8, 'eat'), ...ringSpots('larder', 9, 4.6, 'eat')]
  const well = [...ringSpots('plaza', 16, 13, 'pray'), ...ringSpots('plaza', 20, 17.5, 'pray')]
  // at the Well they stand in twos and threes, some praying, some talking
  well.forEach((s, i) => {
    if (i % 3) s.task = 'talk'
  })
  const rest: Spot[] = []
  for (let i = 0; i < 12; i++) {
    const s = roomSpot('dormitories', ((i % 4) - 1.5) * 2.2, 0.15 + Math.floor(i / 4) * 0.18, 'rest')
    if (s) rest.push(s)
  }
  for (const h of ['hub2', 'hub3', 'hub4']) rest.push(...ringSpots(h, 5, 5.5, 'rest', true))
  return (common = { meal, gather: well, rest })
}
export function phaseAt(m: Member, t: number): Phase {
  const u = (((t / DAY - m.shift) % 1) + 1) % 1
  return u < 0.5 ? 'work' : u < 0.62 ? 'meal' : u < 0.8 ? 'gather' : 'rest'
}
/** Where it should be now: its work, its own room's places, or the day's common places (its own seat at each). */
export function spotFor(m: Member, phase: Phase): Spot {
  if (phase === 'work') return m.work[m.leg % m.work.length]
  const own = m.own?.[phase]
  if (own) return own
  const c = shared()
  const list = phase === 'meal' ? c.meal : phase === 'gather' ? c.gather : c.rest
  return list[m.id % list.length]
}
/** Starts it walking to `s` (or puts it there, if `jump`). Where no open way leads, it stays where it is. */
export function sendTo(m: Member, s: Spot, jump: boolean) {
  if (jump) {
    m.spot = s
    m.p.copy(s.p)
    m.up.copy(s.up)
    m.f.copy(s.face)
    m.path = []
    return
  }
  const way = wayBetween(m.p, s.p)
  if (!way) return
  m.spot = s
  m.path = way
  m.at = 0
}
export const floorAt = floor
