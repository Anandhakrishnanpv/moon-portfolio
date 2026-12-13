import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { STATION_POS } from '../../experience/stations/stationPlace'
import { CENTRE, groundPoint } from '../../experience/world/planet'
import { KEEP, rng, YARDS } from './layout'
import { lanePoint, network, trip, tripLength, type Leg } from './network'

/**
 * The worker rovers: ten small one-wheeled inspection bots at every station (80 in all), going about a shift
 * whether anyone watches or not, like an open-world game's traffic.
 *
 * At its station a worker drives from one work spot in the yard to another (layout.ts), stops, turns to what
 * is there and inspects it — its head sweeping, a scan fanning out from its eyes — or surveys the ground
 * beyond; now and then it parks and charges a while. At random, about half of each crew (VISITORS) is away:
 * driving out along the lanes (network.ts) to another station, the shortest way over the network, working a
 * few spots in that station's yard, and driving home again.
 *
 * Driving: it steers for a point a few metres ahead (on a lane, keeping right), its turn rate limited, turns on
 * the spot for a sharp change of heading, and slows behind another going its way. It keeps out of every
 * keep-out circle (the stations' pads, sites, landmarks, the starship, the rocket), steers round the others,
 * the twins and the player; the player's rover coming at it, it gets out of the way (it steers from where
 * the rover will be in a second too), and it never lets it or another worker closer than a body's width.
 *
 * Cost: those within CLOSE m of the camera step every frame, those within NEAR every other frame, the rest a
 * few a frame, about three times a second; all are drawn moved on by their speed in between (`ext`).
 */
export const PER_STATION = 10
/** A station's crew away on visits at once. */
export const VISITORS = 5
const LANE_SPEED = 4.2 // m/s
const YARD_SPEED = 2.2
const ACCEL = 1.4
const BRAKE = 3
const SPIN = 1.5 // rad/s turning on the spot
const LOOK = 6 // m ahead on a lane
/** The wheel's radius (m) — the model's, at the size the fleet is drawn (experience/workers/Workers.tsx). */
export const WHEEL_R = 0.38
const NEAR = 100 // m from the camera: stepped every frame or every other
const CLOSE = 35 // m: every frame

export type Act = 'drive' | 'inspect' | 'charge' | 'wait'
export type Visit = 'none' | 'out' | 'there' | 'back'
type Seg = { kind: 'point'; p: THREE.Vector3; within: number } | { kind: 'lane'; lane: number; dir: 1 | -1 }

export interface Worker {
  id: number
  home: number
  /** the station it's working at now (home, or the one it's visiting) */
  at: number
  pos: THREE.Vector3
  fwd: THREE.Vector3
  up: THREE.Vector3
  speed: number
  yawRate: number
  accel: number
  act: Act
  actT: number
  actLen: number
  queue: Seg[]
  u: number // m along the lane it's on (travel direction)
  visit: Visit
  dest: number
  stops: number
  spot: number
  look: THREE.Vector3
  stuck: number
  /** Pose for the rig (Workers.tsx) */
  wheel: number // rad rolled
  lean: number // rad, forward +
  leanV: number
  roll: number // rad
  headYaw: number
  headPitch: number
  scan: number // 0…1: the scan fan
  sweep: number // rad: the fan's sweep across
  /** 0 working, 1 travelling, 2 scanning, 3 charging (its light's colour) */
  state: number
  rand: () => number
  acc: number
  /** s since its last step (drawn moved on by its speed meanwhile) */
  ext: number
  near: boolean
}

export const fleet: Worker[] = []
const nextDispatch: number[] = []
let clock = 0
let cursor = 0
let frame = 0
let warmed = false

const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const tmp3 = new THREE.Vector3()
const want = new THREE.Vector3()

function freeSpot(w: Worker, st: number) {
  const spots = YARDS[st]
  const free = spots.map((s, i) => (s.taken < 0 ? i : -1)).filter((i) => i >= 0 && i !== w.spot)
  if (!free.length) return -1
  // (one of the nearest few: a short drive to the next job, not across the yard)
  free.sort((a, b) => spots[a].p.distanceToSquared(w.pos) - spots[b].p.distanceToSquared(w.pos))
  return free[Math.floor(w.rand() * Math.min(free.length, 4))]
}
function release(w: Worker) {
  if (w.spot >= 0 && YARDS[w.at][w.spot]?.taken === w.id) YARDS[w.at][w.spot].taken = -1
  w.spot = -1
}
function setAct(w: Worker, a: Act, len = 0) {
  w.act = a
  w.actT = 0
  w.actLen = len
}

/** The fleet, each at a work spot in its yard, mid-inspection. */
export function createFleet() {
  fleet.length = 0
  for (let st = 0; st < STATIONS.length; st++) {
    nextDispatch[st] = 2 + st * 1.3
    for (let k = 0; k < PER_STATION; k++) {
      const id = fleet.length
      const r = rng(9001 + id * 31)
      const w: Worker = {
        id,
        home: st,
        at: st,
        pos: new THREE.Vector3(),
        fwd: new THREE.Vector3(1, 0, 0),
        up: new THREE.Vector3(0, 1, 0),
        speed: 0,
        yawRate: 0,
        accel: 0,
        act: 'inspect',
        actT: 0,
        actLen: 0,
        queue: [],
        u: 0,
        visit: 'none',
        dest: st,
        stops: 0,
        spot: -1,
        look: new THREE.Vector3(),
        stuck: 0,
        wheel: r() * 6,
        lean: 0,
        leanV: 0,
        roll: 0,
        headYaw: 0,
        headPitch: 0,
        scan: 0,
        sweep: 0,
        state: 0,
        rand: r,
        acc: r() * 0.3,
        ext: 0,
        near: false,
      }
      w.spot = freeSpot(w, st)
      const s = YARDS[st][w.spot]
      s.taken = id
      w.pos.copy(s.p)
      w.up.copy(w.pos).sub(CENTRE).normalize()
      faceFlat(w, tmp.copy(s.look).sub(w.pos))
      w.look.copy(s.look)
      setAct(w, 'inspect', 5 + r() * 6)
      w.actT = r() * w.actLen
      fleet.push(w)
    }
  }
  warmed = false
}

function faceFlat(w: Worker, dir: THREE.Vector3) {
  dir.addScaledVector(w.up, -dir.dot(w.up))
  if (dir.lengthSq() > 1e-8) w.fwd.copy(dir.normalize())
  else w.fwd.addScaledVector(w.up, -w.fwd.dot(w.up)).normalize()
}

/** How many of station st's crew are away. */
export const away = (st: number) => fleet.reduce((n, w) => n + (w.home === st && w.visit !== 'none' ? 1 : 0), 0)

/** Where to visit from `from`: any other station, nearer ones likelier. */
function pickDest(w: Worker, from: number) {
  const opts: [number, number][] = []
  for (let s = 0; s < STATIONS.length; s++) if (s !== from) opts.push([s, 1 / Math.pow(Math.max(60, tripLength(trip(from, s))), 0.7)])
  let x = w.rand() * opts.reduce((a, o) => a + o[1], 0)
  for (const [s, p] of opts) if ((x -= p) <= 0) return s
  return opts[opts.length - 1][0]
}

/** The segments of a trip: to each lane's start (in the lane kept to), then along it. */
function tripQueue(legs: Leg[]): Seg[] {
  const q: Seg[] = []
  for (const g of legs) {
    q.push({ kind: 'point', p: lanePoint(network.lanes[g.lane], g.dir, 0, new THREE.Vector3()), within: 3 })
    q.push({ kind: 'lane', lane: g.lane, dir: g.dir })
  }
  return q
}

function startTrip(w: Worker, to: number, phase: 'out' | 'back') {
  release(w)
  const legs = trip(w.at, to)
  if (!legs.length) return false
  w.queue = tripQueue(legs)
  w.visit = phase
  w.dest = phase === 'out' ? to : w.dest
  w.u = 0
  setAct(w, 'drive')
  return true
}

/** Drop a visitor part-way along its trip (`frac` of it), as if it had set off a while ago. */
function warpAlong(w: Worker, frac: number) {
  let left = frac * w.queue.reduce((s, g) => s + (g.kind === 'lane' ? network.lanes[g.lane].length : 0), 0)
  while (w.queue.length) {
    const g = w.queue[0]
    if (g.kind === 'point') {
      w.queue.shift()
      continue
    }
    const l = network.lanes[g.lane]
    if (left < l.length || w.queue.length === 1) {
      w.u = Math.min(left, l.length - 5)
      lanePoint(l, g.dir, w.u, w.pos)
      groundPoint(w.pos, w.pos)
      w.up.copy(w.pos).sub(CENTRE).normalize()
      faceFlat(w, lanePoint(l, g.dir, w.u + 3, tmp).sub(w.pos))
      w.speed = LANE_SPEED * 0.8
      return
    }
    left -= l.length
    w.queue.shift()
  }
}

/** What next, once an inspection, a charge or a trip is over. */
function decide(w: Worker) {
  release(w)
  if (w.visit === 'out') {
    w.visit = 'there'
    w.at = w.dest
    w.stops = 2 + Math.floor(w.rand() * 2)
  }
  if (w.visit === 'back') {
    w.visit = 'none'
    w.at = w.home
  }
  if (w.visit === 'there') {
    if (w.stops-- <= 0) {
      if (startTrip(w, w.home, 'back')) return
      w.visit = 'none'
    }
  } else if (network.ready && w.at === w.home && away(w.home) < VISITORS && clock >= nextDispatch[w.home]) {
    nextDispatch[w.home] = clock + 4 + w.rand() * 9
    if (startTrip(w, pickDest(w, w.home), 'out')) return
  }
  if (w.rand() < 0.14) {
    setAct(w, 'charge', 8 + w.rand() * 8)
    return
  }
  const s = freeSpot(w, w.at)
  if (s < 0) {
    setAct(w, 'wait', 2 + w.rand() * 3)
    return
  }
  w.spot = s
  YARDS[w.at][s].taken = w.id
  w.queue = [{ kind: 'point', p: YARDS[w.at][s].p, within: 1.2 }]
  setAct(w, 'drive')
}

/** Signed angle (rad, left +) from its heading to direction `to`, in its ground plane. */
function bearing(w: Worker, to: THREE.Vector3) {
  tmp3.copy(to).addScaledVector(w.up, -to.dot(w.up))
  if (tmp3.lengthSq() < 1e-8) return 0
  tmp3.normalize()
  const left = tmp2.crossVectors(w.up, w.fwd)
  return Math.atan2(tmp3.dot(left), tmp3.dot(w.fwd))
}

export interface FleetWorld {
  /** the camera (who's stepped every frame) */
  cam: THREE.Vector3
  /** the player (the rover, or the astronaut) and where they'll be in a second */
  player: THREE.Vector3 | null
  ahead: THREE.Vector3 | null
  /** anything else moving to steer round (the twins), r m */
  movers: { p: THREE.Vector3; r: number }[]
}

/** Push the wanted direction `dir` (in place) away from what's near its way. */
function avoid(w: Worker, dir: THREE.Vector3, world: FleetWorld) {
  const push = (p: THREE.Vector3, r: number, reachExtra: number) => {
    tmp2.copy(w.pos).sub(p)
    tmp2.addScaledVector(w.up, -tmp2.dot(w.up))
    const d = tmp2.length()
    const reach = r + reachExtra
    if (d > reach || d < 1e-3 || -tmp2.dot(w.fwd) / d < -0.3) return
    const k = (Math.max(0, r + reachExtra * 0.6 - d) / (reachExtra * 0.6)) * 1.6
    const kr = ((reach - d) / reachExtra) * 1.4
    dir.addScaledVector(tmp2, k / d)
    // (and round it, on the side the way already leans)
    tmp3.crossVectors(w.up, tmp2)
    if (tmp3.dot(dir) < 0) tmp3.negate()
    dir.addScaledVector(tmp3, kr / d)
  }
  for (const k of KEEP) if (Math.abs(k.p.x - w.pos.x) < k.r + 12 && Math.abs(k.p.z - w.pos.z) < k.r + 12) push(k.p, k.r, 8)
  for (const o of fleet) if (o !== w && Math.abs(o.pos.x - w.pos.x) < 6 && Math.abs(o.pos.z - w.pos.z) < 6) push(o.pos, 1.4, 3.5)
  for (const m of world.movers) push(m.p, m.r, 6)
  if (world.player) push(world.player, 3.2, 6)
  if (world.ahead) push(world.ahead, 3.2, 5)
  dir.addScaledVector(w.up, -dir.dot(w.up)).normalize()
}

/** Never inside a keep-out circle, nor closer than a body's width to the player, a twin or another worker. */
function keepOut(w: Worker, world: FleetWorld) {
  const out = (p: THREE.Vector3, r: number) => {
    tmp2.copy(w.pos).sub(p)
    tmp2.addScaledVector(w.up, -tmp2.dot(w.up))
    const d = tmp2.length()
    if (d >= r || d < 1e-4) return
    w.pos.addScaledVector(tmp2, (r - d) / d)
  }
  for (const k of KEEP) if (Math.abs(k.p.x - w.pos.x) < k.r && Math.abs(k.p.z - w.pos.z) < k.r && Math.abs(k.p.y - w.pos.y) < k.r) out(k.p, k.r)
  if (world.player) out(world.player, 2.6)
  for (const m of world.movers) out(m.p, m.r)
  for (const o of fleet) if (o !== w && Math.abs(o.pos.x - w.pos.x) < 2 && Math.abs(o.pos.z - w.pos.z) < 2) out(o.pos, 1.1)
}

/** Advance one worker dt seconds. */
function stepWorker(w: Worker, dt: number, world: FleetWorld) {
  w.actT += dt
  let spd = 0
  let steer: THREE.Vector3 | null = null
  let spin = 0
  let look: THREE.Vector3 | null = null
  let scanning = false
  let state = w.visit === 'none' || w.visit === 'there' ? 0 : 1

  if (w.act === 'inspect' || w.act === 'charge' || w.act === 'wait') {
    const spot = w.spot >= 0 ? YARDS[w.at][w.spot] : null
    if (spot && w.act === 'inspect') {
      // face what's there, then the sweep: the head pans across it, the scan fanning out
      const a = bearing(w, tmp.copy(spot.look).sub(w.pos))
      if (Math.abs(a) > 0.12 && w.actT < 2.5) spin = Math.sign(a) * SPIN
      else if (w.actT > 1) {
        scanning = w.actT > 1.6 && w.actT < w.actLen - 0.8
        state = scanning ? 2 : state
      }
      look = spot.look
    }
    if (w.act === 'charge') state = 3
    if (w.actT > w.actLen) decide(w)
  } else if (w.act === 'drive') {
    const g = w.queue[0]
    if (!g) decide(w)
    else if (g.kind === 'point') {
      steer = want.copy(g.p).sub(w.pos)
      const d = steer.length()
      spd = Math.min(w.visit === 'out' || w.visit === 'back' ? LANE_SPEED * 0.7 : YARD_SPEED, Math.max(0.4, (d - g.within) * 0.7))
      look = g.p
      if (d < g.within) {
        w.queue.shift()
        w.u = 0
        if (!w.queue.length) arrive(w)
      }
    } else {
      const l = network.lanes[g.lane]
      // (how far along: the nearest point ahead, within reach of this step)
      for (let k = 0; k < 14 && w.u < l.length; k++) {
        if (lanePoint(l, g.dir, w.u + 1, tmp).distanceToSquared(w.pos) < lanePoint(l, g.dir, w.u, tmp2).distanceToSquared(w.pos)) w.u += 1
        else break
      }
      steer = lanePoint(l, g.dir, Math.min(l.length, w.u + LOOK), want).sub(w.pos)
      spd = LANE_SPEED
      look = lanePoint(l, g.dir, Math.min(l.length, w.u + 14), new THREE.Vector3())
      if (w.u > l.length - 2.5) {
        w.queue.shift()
        w.u = 0
        if (!w.queue.length) arrive(w)
      }
    }
  }

  // Slow behind another going the same way; stop for the player right in front.
  if (spd > 0) {
    for (const o of fleet) {
      if (o === w || Math.abs(o.pos.x - w.pos.x) > 7 || Math.abs(o.pos.z - w.pos.z) > 7) continue
      tmp.copy(o.pos).sub(w.pos)
      const d = tmp.length()
      if (d < 7 && tmp.dot(w.fwd) > 0.8 * d && o.fwd.dot(w.fwd) > 0.3) spd = Math.min(spd, Math.max(0, (d - 2.6) * 0.9 + Math.max(0, o.speed)))
    }
    if (world.player) {
      tmp.copy(world.player).sub(w.pos)
      const d = tmp.length()
      if (d < 6 && tmp.dot(w.fwd) > 0.75 * d) spd = Math.min(spd, Math.max(0, d - 4.5))
    }
  }

  // Steer: toward the wanted direction, round what's near; a sharp change of heading, turn on the spot.
  let turn = 0
  if (steer && steer.lengthSq() > 1e-6) {
    steer.addScaledVector(w.up, -steer.dot(w.up)).normalize()
    avoid(w, steer, world)
    const ang = bearing(w, steer)
    if (Math.abs(ang) > 1.2 && Math.abs(w.speed) < 0.6) {
      spd = 0
      if (Math.abs(w.speed) < 0.15) spin = Math.sign(ang) * SPIN
    } else {
      const rate = Math.min(1.6, 2.6 / Math.max(0.6, Math.abs(w.speed)))
      turn = THREE.MathUtils.clamp(ang * 2.5 * dt, -rate * dt, rate * dt)
      spd *= THREE.MathUtils.clamp(1 - Math.abs(ang) / 1.3, 0.25, 1)
    }
  }
  if (spin) {
    turn = THREE.MathUtils.clamp(spin * dt, -Math.PI / 2, Math.PI / 2)
    spd = 0
  }
  w.fwd.applyAxisAngle(w.up, turn)
  w.yawRate = THREE.MathUtils.lerp(w.yawRate, turn / Math.max(dt, 1e-4), Math.min(1, dt * 6))

  // Stuck (pushing, not moving): give that spot up for another; on a lane, it gets round in the end (avoid).
  w.stuck = spd > 0.3 && Math.abs(w.speed) < 0.15 ? w.stuck + dt : 0
  if (w.stuck > 4 && w.act === 'drive' && w.queue.length === 1 && w.queue[0].kind === 'point' && w.visit !== 'out' && w.visit !== 'back') {
    w.stuck = 0
    decide(w)
  }

  // Move: toward the wanted speed, along the ground; kept out of everything.
  const v0 = w.speed
  const a = spd > w.speed ? ACCEL : BRAKE
  w.speed += THREE.MathUtils.clamp(spd - w.speed, -a * dt, a * dt)
  w.accel = THREE.MathUtils.lerp(w.accel, (w.speed - v0) / Math.max(dt, 1e-4), Math.min(1, dt * 8))
  if (Math.abs(w.speed) > 1e-3) w.pos.addScaledVector(w.fwd, w.speed * dt)
  keepOut(w, world)
  groundPoint(w.pos, w.pos)
  w.up.copy(w.pos).sub(CENTRE).normalize()
  w.fwd.addScaledVector(w.up, -w.fwd.dot(w.up)).normalize()

  // ── The pose: the wheel rolls; the body leans into speeding up and rocks back as it stops (it balances on
  // its one wheel), banks into turns; the head looks, sweeps when scanning, droops while charging. ──
  w.wheel += (w.speed * dt) / WHEEL_R + (spin ? spin * dt * 0.6 : 0)
  const leanTo = THREE.MathUtils.clamp(w.accel * 0.08 + w.speed * 0.025, -0.22, 0.28)
  w.leanV += ((leanTo - w.lean) * 60 - w.leanV * 9) * Math.min(dt, 0.05)
  w.lean = THREE.MathUtils.clamp(w.lean + w.leanV * Math.min(dt, 0.05), -0.3, 0.35)
  if (dt > 0.05) w.lean = leanTo
  w.roll = THREE.MathUtils.lerp(w.roll, THREE.MathUtils.clamp(-w.yawRate * w.speed * 0.07, -0.2, 0.2), Math.min(1, dt * 5))
  let yaw = 0,
    pitch = 0
  if (look) {
    tmp.copy(look).sub(w.pos)
    yaw = THREE.MathUtils.clamp(bearing(w, tmp), -1.3, 1.3)
    const flat = Math.hypot(tmp.dot(w.fwd), tmp.dot(tmp2.crossVectors(w.up, w.fwd)))
    pitch = THREE.MathUtils.clamp(Math.atan2(-(tmp.dot(w.up) - 1.2), Math.max(flat, 0.5)), -0.3, 0.5)
  }
  w.sweep = scanning ? Math.sin(w.actT * 1.3 + w.id) * 0.55 : w.sweep * Math.max(0, 1 - dt * 3)
  if (scanning) yaw += w.sweep
  if (w.act === 'charge') pitch = 0.42 + Math.sin(w.actT * 0.8) * 0.03
  else if (w.act === 'drive' && w.speed > 1) yaw += Math.sin(clock * 0.7 + w.id * 1.7) * 0.25 // (a look about as it goes)
  const k = Math.min(1, dt * 4)
  w.headYaw += (yaw - w.headYaw) * k
  w.headPitch += (pitch - w.headPitch) * k
  w.scan += ((scanning ? 1 : 0) - w.scan) * Math.min(1, dt * 5)
  w.state = state
}

function arrive(w: Worker) {
  w.u = 0
  if (w.spot >= 0) {
    const s = YARDS[w.at][w.spot]
    setAct(w, 'inspect', (s.survey ? 7 : 5) + w.rand() * 6)
    return
  }
  decide(w)
}

/** Lane traffic (for the maps), counted again each step of the fleet. */
function countTraffic() {
  for (const l of network.lanes) l.traffic[0] = l.traffic[1] = 0
  for (const w of fleet) {
    const g = w.queue[0]
    if (w.act === 'drive' && g?.kind === 'lane') network.lanes[g.lane].traffic[g.dir === 1 ? 0 : 1]++
  }
}

/** Advance the fleet: near the camera, every one each frame; the rest a few a frame. */
export function stepFleet(rawDt: number, world: FleetWorld) {
  const dt = Math.min(rawDt, 0.1)
  clock += dt
  if (!fleet.length) return
  // Once the lanes are in, send half of each crew out at once, part-way along (where nobody sees them appear).
  if (network.ready && !warmed) {
    warmed = true
    for (let st = 0; st < STATIONS.length; st++) {
      const crew = fleet.filter((w) => w.home === st)
      for (let k = 0; k < VISITORS - 1; k++) {
        const w = crew[k * 2 + 1]
        const dest = pickDest(w, st)
        if (!startTrip(w, dest, 'out')) continue
        const back = w.rand() < 0.4
        if (back) {
          w.at = dest
          w.visit = 'back'
          w.queue = tripQueue(trip(dest, st))
        }
        const keep = w.pos.clone()
        warpAlong(w, 0.1 + w.rand() * 0.8)
        // (in sight of the camera: it sets off from its yard instead)
        if (w.pos.distanceTo(world.cam) < NEAR) {
          w.pos.copy(keep)
          w.at = st
          w.visit = 'out'
          w.queue = tripQueue(trip(st, dest))
          w.u = 0
        }
      }
      nextDispatch[st] = clock + 3 + st
    }
  }
  const nearSq = NEAR * NEAR
  frame++
  for (const w of fleet) {
    const d2 = w.pos.distanceToSquared(world.cam)
    w.near = d2 < nearSq
    if (w.near) {
      w.acc += dt
      w.ext += dt
      // (close by, every frame; further, every other frame, half of them each time: drawn moved on between)
      if (d2 > CLOSE * CLOSE && (frame + w.id) % 2 && w.acc < 0.1) continue
      stepWorker(w, Math.min(w.acc, 0.5), world)
      w.acc = 0
      w.ext = 0
    } else {
      w.acc += dt
      w.ext += dt
    }
  }
  // the far ones: round-robin, about three times a second each
  const n = fleet.length
  let budget = Math.max(4, Math.ceil(n * dt * 3.2))
  for (let k = 0; k < n && budget > 0; k++) {
    const w = fleet[(cursor + k) % n]
    if (w.near || w.acc < 0.25) continue
    stepWorker(w, Math.min(w.acc, 0.6), world)
    w.acc = 0
    w.ext = 0
    budget--
    cursor = (cursor + k + 1) % n
  }
  countTraffic()
}

/** For QA and the maps: the fleet's spread. */
export function fleetSummary() {
  const per = STATIONS.map((_, st) => ({ home: fleet.filter((w) => w.home === st).length, away: away(st), here: fleet.filter((w) => w.at === st && w.visit !== 'out' && w.visit !== 'back').length }))
  const acts: Record<string, number> = {}
  for (const w of fleet) acts[w.act] = (acts[w.act] ?? 0) + 1
  const onLanes = fleet.filter((w) => w.visit === 'out' || w.visit === 'back').length
  let closestKeep = Infinity
  for (const w of fleet) for (const k of KEEP) closestKeep = Math.min(closestKeep, w.pos.distanceTo(k.p) - k.r)
  return { n: fleet.length, per, acts, onLanes, lanes: network.lanes.length, closestKeep: +closestKeep.toFixed(2), stations: STATION_POS.length }
}
