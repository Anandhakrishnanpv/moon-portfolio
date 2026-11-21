import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { CENTRE, groundPoint } from '../../experience/world/planet'
import { plan, type Route } from '../route/route'
import { stationLocal } from '../../experience/stations/stationPlace'

/**
 * The NPC rover's driver — the moon's other inhabitant, a Perseverance-class science rover on its own
 * survey, like the traffic of an open-world game: it has somewhere to be and goes about it whether you
 * watch or not.
 *
 * Its routine, round and round: plan a route to the next survey site (the route planner the player's
 * guide uses — round crater walls and anything too steep: systems/route/route.ts, sliced over frames),
 * drive it, park, and do science there — the mast pans across the site, then the SuperCam laser fires at
 * a rock (pulses of a red spot), the arm "works" — then on to the next. The sites are the stations'
 * outskirts (each one's far side, away from its mission site), visited in its own order.
 *
 * Driving, as a vehicle and not a cursor on a line: it steers toward a point a few metres ahead on the
 * route at a limited turn rate, cruises at 2.2 m/s and slows for turns, and yields — when the player is
 * close ahead (or anywhere within 5 m) it stops and waits, and after a while backs away and re-plans.
 * The planner's route keeps it off steep ground; the NPC itself keeps to the ground (terrain heights).
 *
 * This module is the logic (no rendering): `npc` is its state, `stepNpc` advances it. experience/npc/
 * NpcRover.tsx draws it and moves its collider; the minimap shows it.
 */

export type NpcMode = 'planning' | 'driving' | 'arriving' | 'science' | 'yielding' | 'reversing'

export const npc = {
  pos: new THREE.Vector3(),
  fwd: new THREE.Vector3(0, 0, 1), // tangent to the ground, the way it faces
  up: new THREE.Vector3(0, 1, 0),
  speed: 0, // m/s (negative: reversing)
  mode: 'planning' as NpcMode,
  modeT: 0, // s in the current mode
  stop: 0, // index into ORDER of the site it's going to
  route: null as Route | null,
  at: 0, // m along the route
  job: null as Generator<void, Route> | null,
  wheel: 0, // rad: the wheels' roll
  mastYaw: 0, // rad: the mast head's pan
  laser: 0, // 0…1: the SuperCam laser's pulse now
  laserAt: new THREE.Vector3(), // where it hits
  ready: false,
}

/** The survey order: every station but the landing site, in a sequence of its own. */
const ORDER = [3, 5, 1, 6, 2, 7, 4]
const CRUISE = 2.2 // m/s
const ACCEL = 0.9 // m/s²
const BRAKE = 2.2 // m/s²
const TURN = 0.55 // rad/s at most
const LOOK = 5 // m ahead on the route to steer at
const SCIENCE = 14 // s at each site

/** Where it parks at station i: 15 m out, on the side away from the station's mission site. */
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
  }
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
const dirA = new THREE.Vector3()
const dirB = new THREE.Vector3()

/** Place it: near the landing site, facing its first survey site (seen from the very start). */
export function initNpc() {
  localPoint(0, -26, 18, npc.pos)
  npc.up.copy(npc.pos).sub(CENTRE).normalize()
  parking(ORDER[0], tmp)
  npc.fwd.copy(tmp).sub(npc.pos)
  npc.fwd.addScaledVector(npc.up, -npc.fwd.dot(npc.up)).normalize()
  npc.mode = 'planning'
  npc.modeT = 0
  npc.stop = 0
  npc.route = null
  npc.job = null
  npc.ready = true
}

function setMode(m: NpcMode) {
  npc.mode = m
  npc.modeT = 0
}

function startPlan() {
  parking(ORDER[npc.stop % ORDER.length], tmp)
  dirA.copy(npc.pos).sub(CENTRE).normalize()
  dirB.copy(tmp).sub(CENTRE).normalize()
  npc.job = plan(dirA.clone(), dirB.clone(), 250)
  npc.route = null
  npc.at = 0
  setMode('planning')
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

/**
 * Advance the NPC by dt seconds. `player`: where the player is (rover or astronaut), for yielding.
 */
export function stepNpc(dt: number, player: THREE.Vector3 | null) {
  if (!npc.ready) initNpc()
  npc.modeT += dt
  let want = 0

  // ── What to do ──
  if (npc.mode === 'planning') {
    if (!npc.job) startPlan()
    // A few hundred grid steps a frame (the planner yields every 250).
    for (let k = 0; k < 2 && npc.job; k++) {
      const r = npc.job.next()
      if (r.done) {
        npc.job = null
        npc.route = r.value
        npc.at = 0
        setMode('driving')
      }
    }
    npc.mastYaw = Math.sin(npc.modeT * 0.8) * 0.5
  } else if (npc.mode === 'driving' || npc.mode === 'arriving' || npc.mode === 'yielding') {
    const r = npc.route!
    // Progress along the route: the nearest point ahead of where it is (it doesn't drive the line exactly).
    for (let k = 0; k < 6 && npc.at < r.length; k++) {
      along(r, npc.at + 1, tmp)
      if (tmp.distanceToSquared(npc.pos) < along(r, npc.at, tmp2).distanceToSquared(npc.pos)) npc.at += 1
      else break
    }
    const left = r.length - npc.at
    // Yield: the player close ahead (or right beside it) — stop and wait; after a while, back off and re-plan.
    let blocked = false
    if (player) {
      tmp.copy(player).sub(npc.pos)
      const d = tmp.length()
      const ahead = tmp.dot(npc.fwd) / Math.max(d, 1e-3)
      blocked = d < 5 || (d < 11 && ahead > 0.35)
    }
    if (blocked) {
      if (npc.mode !== 'yielding') setMode('yielding')
      want = 0
      if (npc.modeT > 7) setMode('reversing')
    } else {
      if (npc.mode === 'yielding') setMode('driving')
      want = left < 12 ? Math.max(0.5, CRUISE * (left / 12)) : CRUISE
      if (left < 1.5) {
        want = 0
        if (Math.abs(npc.speed) < 0.05) setMode('science')
      }
    }
    // Steer toward a point ahead on the route.
    along(r, Math.min(r.length, npc.at + LOOK), tmp)
    tmp.sub(npc.pos).addScaledVector(npc.up, -tmp.clone().dot(npc.up))
    if (tmp.lengthSq() > 1e-4) {
      tmp.normalize()
      // Steer round obstacles near its way: a push away from each, stronger the closer (within 8 m of its
      // edge), only for those not behind it.
      for (const o of obstacles) {
        tmp2.copy(npc.pos).sub(o.p)
        tmp2.addScaledVector(npc.up, -tmp2.dot(npc.up))
        const d = tmp2.length()
        const reach = o.r + 8
        if (d > reach || d < 1e-3 || -tmp2.dot(npc.fwd) / d < -0.3) continue
        tmp.addScaledVector(tmp2, ((reach - d) / 8) * 1.6 / d)
      }
      tmp.addScaledVector(npc.up, -tmp.dot(npc.up)).normalize()
      const side = tmp2.crossVectors(npc.up, npc.fwd) // (left)
      const ang = Math.atan2(tmp.dot(side), tmp.dot(npc.fwd))
      const turn = THREE.MathUtils.clamp(ang, -TURN * dt, TURN * dt) * Math.min(1, Math.abs(npc.speed) / 0.6 + 0.25)
      npc.fwd.applyAxisAngle(npc.up, turn)
      // Slow for the turn ahead.
      want *= THREE.MathUtils.clamp(1 - Math.abs(ang) / 1.4, 0.25, 1)
    }
    npc.mastYaw += (Math.sin(npc.modeT * 0.35) * 0.25 - npc.mastYaw) * Math.min(1, dt * 1.5)
  } else if (npc.mode === 'reversing') {
    want = -0.8
    if (npc.modeT > 3) startPlan()
  } else if (npc.mode === 'science') {
    // Look across the site (the mast sweeps), then the laser at a rock ahead-right, then move on.
    const t = npc.modeT
    npc.mastYaw = t < 6 ? Math.sin(t * 0.9) * 0.9 : THREE.MathUtils.lerp(npc.mastYaw, 0.45, Math.min(1, dt * 2))
    if (t > 7 && t < 11) {
      const ph = (t - 7) * 6
      npc.laser = Math.max(0, Math.sin(ph * Math.PI)) * (Math.floor(ph) % 2 === 0 ? 1 : 0.4)
      tmp.crossVectors(npc.up, npc.fwd).multiplyScalar(-2.2) // (right of the nose)
      npc.laserAt.copy(npc.pos).addScaledVector(npc.fwd, 6).add(tmp)
      groundPoint(npc.laserAt, npc.laserAt)
    } else npc.laser = 0
    if (t > SCIENCE) {
      npc.laser = 0
      npc.stop++
      startPlan()
    }
  }

  // ── Move: accelerate toward the wanted speed, roll along the ground ──
  const a = Math.abs(want) > Math.abs(npc.speed) && Math.sign(want) === Math.sign(npc.speed || want) ? ACCEL : BRAKE
  npc.speed += THREE.MathUtils.clamp(want - npc.speed, -a * dt, a * dt)
  if (Math.abs(npc.speed) > 1e-4) {
    npc.pos.addScaledVector(npc.fwd, npc.speed * dt)
    groundPoint(npc.pos, npc.pos)
    // Carry the heading over the curve: re-tangent it to the new up.
    npc.up.copy(npc.pos).sub(CENTRE).normalize()
    npc.fwd.addScaledVector(npc.up, -npc.fwd.dot(npc.up)).normalize()
    npc.wheel += (npc.speed * dt) / 0.27
  }
  return npc
}

