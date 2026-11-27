import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { at, cast, nodeOf } from './nest'
import { fieldSpots, wallSpot } from './fieldSpots'
import { CHAMBERS } from './plan'
import { chamberFrame } from './kit'
import { buildNav, closest, spread, type NP } from './nestNav'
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
function ringSpots(node: string, n: number, r: number, task: Task, out = false): Spot[] {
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
    list.push({ p, up: u, face, task, place: nd.name ?? node })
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

let N: NP[] | null = null
export const nav = () => (N ??= buildNav())
/** The way from a to b through open gates: points along it, or null. */
export function wayBetween(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] | null {
  const n = nav()
  const i = closest(n, a),
    j = closest(n, b)
  const { g, pre } = spread(n, i)
  if (g[j] > 1e8) return null
  const out: THREE.Vector3[] = []
  for (let k = j; k >= 0; k = pre[k]) out.push(n[k].p)
  out.reverse()
  out.push(b)
  return out
}

const rnd = (() => {
  let s = 1234567
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s + 0x6d2b79f5, 3266489909)), ((s >>> 0) % 100000) / 100000)
})()

/** The colony, made once: who works where. */
export function makeColony() {
  const members: Member[] = []
  const add = (caste: Caste, work: Spot[]) => {
    if (!work.length) return
    const id = members.length
    members.push({ id, caste, seed: rnd(), shift: (id % 3) / 3 + rnd() * 0.06, work, phase: null, spot: null, path: [], at: 0, p: work[0].p.clone(), up: work[0].up.clone(), f: work[0].face.clone(), dist: 0, speed: 0, carry: 0, busy: 0, leg: 0, wait: 0 })
  }
  for (let k = 0; k < 8; k++) add('miner', [wallWork('forest', k, 'strike', 1.0)])
  for (let k = 0; k < 6; k++) add('harvester', [wallWork('lake', k, 'scoop', 1.8)])
  const brood = [0, 1, 2, 3, 4, 5].map((k) => wallWork('brood', k, 'tend', 1.3))
  for (const s of brood) add('tender', [s])
  for (let k = 0; k < 4; k++) add('cook', [wallWork('larder', k, 'sort', 0.9)])
  for (let k = 0; k < 3; k++) add('watcher', [wallWork('observatory', k, 'console', 1.4)])
  add('watcher', ringSpots('observatory', 1, 3, 'pray')) // one looks up, all its shift
  for (let k = 0; k < 3; k++) add('miner', [wallWork('fallen', k, 'strike', 1.0)]) // the Fallen Gallery: mending
  const rooms: [string, number][] = [['science', 2.5], ['bio', -2.5], ['lifesupport', 2.5], ['surveillance', -2.5], ['ai', 2.5], ['comms', -2.5], ['medical', 2.5], ['hangar', -3], ['dormitories', 2.5], ['navigation', -2.5]]
  for (const [key, x] of rooms) {
    const s = roomSpot(key, x, 0.42, 'console')
    if (s) add('engineer', [s])
  }
  // haulers: in from the mines and the pool to the Larder; out from it to the brood
  const larderIn = ringSpots('larder', 3, 3.5, 'sort', true)
  const pairs: [Spot, Spot][] = [
    [wallWork('forest', 9, 'reach', 2.2), larderIn[0]],
    [wallWork('forest', 10, 'reach', 2.2), larderIn[1]],
    [wallWork('lake', 7, 'reach', 2.6), larderIn[2]],
    [larderIn[0], brood[2]],
    [larderIn[1], brood[4]],
    [wallWork('lake', 8, 'reach', 2.6), larderIn[1]],
  ]
  for (const [a, b] of pairs) add('hauler', [a, b])
  return members
}

// ── The day ──
let common: { meal: Spot[]; gather: Spot[]; rest: Spot[] } | null = null
function shared() {
  if (common) return common
  const meal = ringSpots('larder', 12, 6.5, 'eat')
  const well = ringSpots('plaza', 14, 13, 'pray')
  // at the Well they stand in twos and threes, some praying, some talking
  well.forEach((s, i) => {
    if (i % 3) s.task = 'talk'
  })
  const rest: Spot[] = []
  for (let i = 0; i < 12; i++) {
    const s = roomSpot('dormitories', ((i % 4) - 1.5) * 2.2, 0.15 + Math.floor(i / 4) * 0.18, 'rest')
    if (s) rest.push(s)
  }
  return (common = { meal, gather: well, rest: rest.length ? rest : ringSpots('hub3', 8, 4, 'rest') })
}
export function phaseAt(m: Member, t: number): Phase {
  const u = (((t / DAY - m.shift) % 1) + 1) % 1
  return u < 0.5 ? 'work' : u < 0.62 ? 'meal' : u < 0.8 ? 'gather' : 'rest'
}
/** Where it should be now: its work, or the day's common places (its own seat at each). */
export function spotFor(m: Member, phase: Phase): Spot {
  const c = shared()
  if (phase === 'work') return m.work[m.leg % m.work.length]
  const list = phase === 'meal' ? c.meal : phase === 'gather' ? c.gather : c.rest
  return list[m.id % list.length]
}
/** Starts it walking to `s` (or puts it there, if it's far from anyone's sight and `jump`). */
export function sendTo(m: Member, s: Spot, jump: boolean) {
  m.spot = s
  if (jump) {
    m.p.copy(s.p)
    m.up.copy(s.up)
    m.f.copy(s.face)
    m.path = []
    return
  }
  const way = wayBetween(m.p, s.p)
  m.path = way ?? [s.p.clone()]
  m.at = 0
}
export const floorAt = floor
