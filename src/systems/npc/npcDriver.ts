import * as THREE from 'three'
import { FINDS } from '../../content/finds'
import { STATIONS } from '../../content/stations'
import { CENTRE, chartPoint, groundPoint } from '../../experience/world/planet'
import { plan, type Route } from '../route/route'
import { stationLocal } from '../../experience/stations/stationPlace'
import { SHIP_KEEP_OUT } from '../../experience/world/shipPlace'

/**
 * The NPC rovers' driver: Perseverance-class science rovers going about their own survey, like an
 * open-world game's traffic — they have somewhere to be and go about it whether you watch or not. Each
 * rover is one `Npc` (createNpc); `stepNpc` advances one. systems/npc/twins.ts gives the two brothers their
 * story on top (meetings, reactions, lines) through `override`.
 *
 * The routine, round and round: plan a route to the next survey site (the route planner the player's
 * guide uses — round crater walls and anything too steep: systems/route/route.ts, sliced over frames),
 * drive it, park, and do science — the mast sweeps the site, the arm unstows and places its turret on a
 * rock, the SuperCam laser fires (pulses of a red spot), the arm stows — then on to the next.
 *
 * Driving as the real rover does: it steers its four corner wheels (Ackermann from its turn rate) toward
 * a point a few metres ahead on the route at a limited turn rate, cruises and slows for turns; for a sharp
 * change of heading it stops and turns on the spot, corner wheels angled in. It steers round stations,
 * their sites and the lander (the planner knows only the ground), and round its brother. It yields: the
 * player close ahead (or within 5 m) — it stops and waits; if they stay, it backs off and re-plans.
 *
 * Where it looks (the mast head, eased like a servo by NpcRover.tsx): ahead along the route with the odd
 * glance aside; across the site and at the rock during science; at the player when they come near.
 */

export type NpcMode = 'planning' | 'driving' | 'turning' | 'science' | 'yielding' | 'reversing' | 'override'

export interface NpcConfig {
  id: string
  /** Survey order: station indices. */
  order: number[]
  /** Where it starts: station index and offset there (east, south, m). */
  start: [number, number, number]
  cruise: number // m/s
  science: number // s at a site
}

/** A story beat for the twins (twins.ts): go somewhere, face something, spin on the spot, or hold still. */
export type Override = { kind: 'goto'; target: THREE.Vector3; within: number } | { kind: 'face'; target: THREE.Vector3 } | { kind: 'spin'; left: number } | { kind: 'hold' }

export interface Npc {
  cfg: NpcConfig
  pos: THREE.Vector3
  fwd: THREE.Vector3
  up: THREE.Vector3
  speed: number
  yawRate: number // rad/s
  mode: NpcMode
  modeT: number
  stop: number
  route: Route | null
  at: number
  job: Generator<void, Route> | null
  /** Pose for the rig (NpcRover.tsx). */
  wheel: number // rad rolled
  steer: number // the front corner wheels' Ackermann angle (the rear's follows: rearSteer)
  pivot: number // 0…1: corner wheels angled in for turning on the spot
  spinDir: number // which way it turns on the spot (left +1)
  look: THREE.Vector3 | null // where the mast looks (null: ahead)
  arm: number // 0 stowed … 1 placed: the target
  laser: number
  laserAt: THREE.Vector3
  override: Override | null
  glance: number // s until the next glance aside
  glanceAt: THREE.Vector3
  ready: boolean
  /** a point beside the player and past them, when they stand on its route: driven to, then back on the route */
  detour: THREE.Vector3 | null
  detourAt: number
}

const TURN = 0.55 // rad/s while driving
const SPIN = 0.5 // rad/s turning on the spot
const ACCEL = 0.9
const BRAKE = 2.2
const LOOK = 5 // m ahead on the route to steer at
const S = 3 // model → metres (the rig's wheel positions)
const Z_F = 0.194 * S,
  Z_R = -0.355 * S

const sites = new Map<number, [number, number]>()
/** Things it steers round (the route planner knows only the ground): stations, their mission sites, the lander. */
export const obstacles: { p: THREE.Vector3; r: number }[] = []
export function setSiteOffsets(offsets: (i: number) => [number, number] | undefined) {
  obstacles.length = 0
  for (let i = 0; i < STATIONS.length; i++) {
    const o = offsets(i) ?? [8, 0]
    const l = Math.hypot(o[0], o[1]) || 1
    sites.set(i, [(-o[0] / l) * 15, (-o[1] / l) * 15])
    obstacles.push({ p: stationLocal(i, 0, 0, 0), r: 4 })
    if (offsets(i)) obstacles.push({ p: stationLocal(i, o[0], 0, o[1]), r: 7.5 })
    const lm = STATIONS[i].landmark
    if (lm) obstacles.push({ p: stationLocal(i, lm.offset[0], 0, lm.offset[1]), r: 6.5 })
    for (const m of STATIONS[i].real ?? []) obstacles.push({ p: stationLocal(i, m.offset[0], 0, m.offset[1]), r: 6 })
  }
  for (const f of FINDS) obstacles.push({ p: chartPoint(f.x, f.z), r: 10 })
  for (const k of SHIP_KEEP_OUT) obstacles.push({ p: k.c, r: k.r }) // (the starship: world/shipPlace.ts)
}
function parking(i: number, out: THREE.Vector3) {
  const [x, z] = sites.get(i) ?? [-15, 0]
  return localPoint(i, x, z, out)
}
function localPoint(i: number, x: number, z: number, out: THREE.Vector3) {
  return groundPoint(stationLocal(i, x, 0, z, out), out)
}

const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const tmp3 = new THREE.Vector3()

export function createNpc(cfg: NpcConfig): Npc {
  const n: Npc = {
    cfg,
    pos: new THREE.Vector3(),
    fwd: new THREE.Vector3(0, 0, 1),
    up: new THREE.Vector3(0, 1, 0),
    speed: 0,
    yawRate: 0,
    mode: 'planning',
    modeT: 0,
    stop: 0,
    route: null,
    at: 0,
    job: null,
    wheel: 0,
    steer: 0,
    pivot: 0,
    spinDir: 1,
    look: null,
    arm: 0,
    laser: 0,
    laserAt: new THREE.Vector3(),
    override: null,
    glance: 6,
    glanceAt: new THREE.Vector3(),
    ready: false,
    detour: null,
    detourAt: 0,
  }
  resetNpc(n)
  return n
}

/** Place it at its start, facing its first survey site. */
export function resetNpc(n: Npc) {
  const [i, x, z] = n.cfg.start
  localPoint(i, x, z, n.pos)
  n.up.copy(n.pos).sub(CENTRE).normalize()
  parking(n.cfg.order[0], tmp)
  n.fwd.copy(tmp).sub(n.pos)
  n.fwd.addScaledVector(n.up, -n.fwd.dot(n.up)).normalize()
  n.speed = n.yawRate = 0
  n.stop = 0
  n.route = null
  n.job = null
  n.override = null
  n.arm = n.laser = 0
  setMode(n, 'planning')
  n.ready = true
}

function setMode(n: Npc, m: NpcMode) {
  n.mode = m
  n.modeT = 0
}

/** Start planning a route to its next survey site. */
export function replan(n: Npc) {
  parking(n.cfg.order[n.stop % n.cfg.order.length], tmp)
  const a = n.pos.clone().sub(CENTRE).normalize()
  const b = tmp.sub(CENTRE).normalize().clone()
  n.job = plan(a, b, 250)
  n.route = null
  n.at = 0
  setMode(n, 'planning')
}

/** The route point `s` metres along (clamped), into out. */
function along(r: Route, s: number, out: THREE.Vector3) {
  const c = r.cum
  if (s <= 0) return out.copy(r.points[0])
  if (s >= r.length) return out.copy(r.points[r.points.length - 1])
  let lo = 0,
    hi = c.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (c[m] <= s) lo = m
    else hi = m
  }
  const t = (s - c[lo]) / Math.max(1e-6, c[hi] - c[lo])
  return out.copy(r.points[lo]).lerp(r.points[hi], t)
}

/** Signed angle (rad, left positive) from its heading to direction `to` (world), in its ground plane. */
export function bearing(n: Npc, to: THREE.Vector3) {
  tmp3.copy(to).addScaledVector(n.up, -to.dot(n.up))
  if (tmp3.lengthSq() < 1e-8) return 0
  tmp3.normalize()
  const side = tmp2.crossVectors(n.up, n.fwd)
  return Math.atan2(tmp3.dot(side), tmp3.dot(n.fwd))
}

/** Push the wanted direction `dir` (in place) away from obstacles near its way. */
function avoid(n: Npc, dir: THREE.Vector3, others: Npc[], player: THREE.Vector3 | null = null) {
  const push = (p: THREE.Vector3, r: number) => {
    tmp2.copy(n.pos).sub(p)
    tmp2.addScaledVector(n.up, -tmp2.dot(n.up))
    const d = tmp2.length()
    // (it starts rounding an obstacle sooner than it's pushed off it: on the 4.2 km moon a route came at a
    // station's mission site across its edge, 2026-12-12)
    const reach = r + 13
    if (d > reach || d < 1e-3 || -tmp2.dot(n.fwd) / d < -0.3) return
    const k = (Math.max(0, r + 8 - d) / 8) * 1.6
    const kr = ((reach - d) / 13) * 1.6
    dir.addScaledVector(tmp2, k / d)
    // (and round it, on the side the way already leans: pushed only straight back, a route running through
    // an obstacle — the planner knows only the ground — held the rover creeping at its edge for good; seen
    // when the moon grew and a route came at a mission site head-on, 2026-12-10)
    tmp3.crossVectors(n.up, tmp2)
    if (tmp3.dot(dir) < 0) tmp3.negate()
    dir.addScaledVector(tmp3, kr / d)
  }
  for (const o of obstacles) push(o.p, o.r)
  for (const o of others) if (o !== n) push(o.pos, 2.5) // (the others: keep a rover's length)
  // the player: a berth (the detour past them is planned in stepNpc)
  if (player) push(player, 3)
  dir.addScaledVector(n.up, -dir.dot(n.up)).normalize()
}

export interface NpcWorld {
  player: THREE.Vector3 | null
  others: Npc[]
}

/** Advance one NPC by dt seconds. */
export function stepNpc(n: Npc, dt: number, world: NpcWorld) {
  if (!n.ready) resetNpc(n)
  n.modeT += dt
  let want = 0 // m/s
  let steerTo: THREE.Vector3 | null = null // direction to steer toward (world)
  let spin = 0 // rad/s turning on the spot (left positive)
  const player = world.player

  // Yield: the player close ahead (or right beside it).
  let blocked = false
  if (player && n.mode !== 'science' && n.mode !== 'planning') {
    tmp.copy(player).sub(n.pos)
    const d = tmp.length()
    // (only right in front or very close: further out it steers round — `avoid` takes the player too)
    blocked = d < 3.2 || (d < 5.5 && tmp.dot(n.fwd) / Math.max(d, 1e-3) > 0.6)
  }

  // ── What to do ──
  if (n.override) {
    if (n.mode !== 'override') setMode(n, 'override')
    const o = n.override
    if (o.kind === 'goto') {
      tmp.copy(o.target).sub(n.pos)
      const d = tmp.length()
      if (d > o.within && !blocked) {
        steerTo = tmp.normalize().clone()
        want = Math.min(n.cfg.cruise, Math.max(0.6, (d - o.within) * 0.5))
      }
    } else if (o.kind === 'face') {
      const a = bearing(n, tmp.copy(o.target).sub(n.pos))
      if (Math.abs(a) > 0.08) spin = Math.sign(a) * SPIN
    } else if (o.kind === 'spin') {
      spin = SPIN * 1.4
      o.left -= SPIN * 1.4 * dt
      if (o.left <= 0) n.override = { kind: 'hold' }
    }
    n.arm = 0
    n.laser = 0
  } else if (n.mode === 'override') {
    replan(n) // (the story let go: back to the survey)
  } else if (n.mode === 'planning') {
    if (!n.job) replan(n)
    for (let k = 0; k < 2 && n.job; k++) {
      const r = n.job.next()
      if (r.done) {
        n.job = null
        n.route = r.value
        n.at = 0
        setMode(n, 'driving')
      }
    }
    n.look = null
  } else if (n.mode === 'driving' || n.mode === 'yielding' || n.mode === 'turning') {
    const r = n.route!
    for (let k = 0; k < 6 && n.at < r.length; k++) {
      along(r, n.at + 1, tmp)
      if (tmp.distanceToSquared(n.pos) < along(r, n.at, tmp2).distanceToSquared(n.pos)) n.at += 1
      else break
    }
    const left = r.length - n.at
    // The player on the route ahead: a detour — a point beside them and past them, on the side the route bends
    // least — driven to, then back onto the route beyond (not stopping, not circling them).
    if (player && !n.detour) {
      for (let s2 = 2; s2 <= 16 && n.at + s2 < r.length; s2 += 1) {
        along(r, n.at + s2, tmp2)
        if (tmp2.distanceTo(player) < 3.6) {
          along(r, Math.min(r.length, n.at + s2 + 7), tmp3)
          const dirR = tmp3.clone().sub(tmp2).normalize()
          const side = new THREE.Vector3().crossVectors(n.up, dirR).normalize()
          const off = player.clone().sub(tmp2)
          const sgn = off.dot(side) > 0 ? -1 : 1
          n.detour = player.clone().addScaledVector(side, sgn * 6).addScaledVector(dirR, 3)
          n.detourAt = n.at + s2 + 7
          break
        }
      }
    }
    if (n.detour) {
      steerTo = tmp.copy(n.detour).sub(n.pos).clone()
      if (steerTo.length() < 2.5 || (player && player.distanceTo(n.detour) < 3)) {
        n.detour = null
        n.at = Math.max(n.at, n.detourAt)
      }
    }
    if (!n.detour) {
      along(r, Math.min(r.length, n.at + LOOK), tmp)
      steerTo = tmp.sub(n.pos).clone()
    }
    if (blocked) {
      if (n.mode !== 'yielding') setMode(n, 'yielding')
      steerTo = null
      // (still in the way: back off and plan a fresh route from where it is)
      if (n.modeT > 2.5) {
        n.detour = null
        setMode(n, 'reversing')
      }
    } else {
      if (n.mode === 'yielding') setMode(n, 'driving')
      want = left < 12 ? Math.max(0.5, n.cfg.cruise * (left / 12)) : n.cfg.cruise
      if (left < 1.5) {
        want = 0
        steerTo = null
        if (Math.abs(n.speed) < 0.05) setMode(n, 'science')
      }
    }
    // Where it looks: ahead along the route, with the odd glance aside.
    n.glance -= dt
    if (n.glance < -2.2) n.glance = 5 + Math.random() * 6
    if (n.glance < 0) {
      if (n.glance > -dt * 1.5)
        n.glanceAt
          .copy(n.pos)
          .addScaledVector(n.fwd, 6)
          .addScaledVector(tmp2.crossVectors(n.up, n.fwd), (Math.random() - 0.5) * 16)
      n.look = n.glanceAt
    } else n.look = along(r, Math.min(r.length, n.at + 14), new THREE.Vector3())
  } else if (n.mode === 'reversing') {
    want = -0.8
    if (n.modeT > 1.6) replan(n)
  } else if (n.mode === 'science') {
    // Look across the site, unstow the arm and place the turret on a rock ahead-right, fire the laser at
    // it, stow the arm, move on.
    const t = n.modeT
    const T = n.cfg.science
    tmp.crossVectors(n.up, n.fwd).multiplyScalar(-1.6)
    n.laserAt.copy(n.pos).addScaledVector(n.fwd, 4.2).add(tmp)
    groundPoint(n.laserAt, n.laserAt)
    if (t < T * 0.35) {
      // (the sweep: a slow pan across the site, as the cameras build a panorama)
      const a = Math.sin((t / (T * 0.35)) * Math.PI * 2) * 1.1
      n.look = new THREE.Vector3().copy(n.fwd).applyAxisAngle(n.up, a).multiplyScalar(10).add(n.pos)
    } else n.look = n.laserAt
    n.arm = t > T * 0.2 && t < T * 0.82 ? 1 : 0
    const l0 = T * 0.55,
      l1 = T * 0.75
    if (t > l0 && t < l1) {
      const ph = (t - l0) * 6
      n.laser = Math.max(0, Math.sin(ph * Math.PI)) * (Math.floor(ph) % 2 === 0 ? 1 : 0.4)
    } else n.laser = 0
    if (t > T) {
      n.laser = 0
      n.arm = 0
      n.stop++
      replan(n)
    }
  }

  // The player near: look at them (unless a story beat or the science is directing its eyes).
  if (player && !n.override && n.mode !== 'science' && player.distanceToSquared(n.pos) < 18 * 18) n.look = player

  // ── Steer: toward the wanted direction (round obstacles); a sharp change of heading — stop and turn on the spot ──
  let turn = 0
  if (steerTo && steerTo.lengthSq() > 1e-6) {
    steerTo.addScaledVector(n.up, -steerTo.dot(n.up)).normalize()
    avoid(n, steerTo, world.others, world.player)
    const ang = bearing(n, steerTo)
    if (n.mode === 'turning' || (Math.abs(ang) > 1.1 && Math.abs(n.speed) < 0.4)) {
      if (n.mode === 'driving') setMode(n, 'turning')
      want = 0
      if (Math.abs(n.speed) < 0.08) spin = Math.sign(ang) * SPIN
      if (Math.abs(ang) < 0.2 && n.mode === 'turning') setMode(n, 'driving')
    } else {
      turn = THREE.MathUtils.clamp(ang, -TURN * dt, TURN * dt) * Math.min(1, Math.abs(n.speed) / 0.6 + 0.25)
      want *= THREE.MathUtils.clamp(1 - Math.abs(ang) / 1.4, 0.25, 1)
    }
  }
  if (spin) {
    turn = spin * dt
    want = 0
    n.spinDir = Math.sign(spin)
  }
  n.fwd.applyAxisAngle(n.up, turn)
  n.yawRate = turn / Math.max(dt, 1e-4)
  // The corner wheels: angled in to turn on the spot, else Ackermann from the turn rate and speed.
  n.pivot += ((spin ? 1 : 0) - n.pivot) * Math.min(1, dt * 3)
  const v = Math.abs(n.speed)
  const ack = v > 0.15 ? Math.atan((n.yawRate * Z_F) / Math.max(v, 0.3)) : 0
  n.steer += (THREE.MathUtils.clamp(ack, -0.6, 0.6) - n.steer) * Math.min(1, dt * 4)

  // ── Move: accelerate toward the wanted speed, roll along the ground ──
  const a = Math.abs(want) > Math.abs(n.speed) && Math.sign(want) === Math.sign(n.speed || want) ? ACCEL : BRAKE
  n.speed += THREE.MathUtils.clamp(want - n.speed, -a * dt, a * dt)
  if (Math.abs(n.speed) > 1e-4) {
    n.pos.addScaledVector(n.fwd, n.speed * dt)
    groundPoint(n.pos, n.pos)
    n.up.copy(n.pos).sub(CENTRE).normalize()
    n.fwd.addScaledVector(n.up, -n.fwd.dot(n.up)).normalize()
  }
  // Wheels roll with the speed (turning on the spot, the rig rolls each wheel with the turn itself).
  n.wheel += (n.speed * dt) / (0.061 * S)
  return n
}

/** The rear corner wheels' Ackermann angle, from the front's (the turn centre on the middle axle). */
export const rearSteer = (front: number) => -Math.atan((Math.tan(front) * -Z_R) / Z_F)
