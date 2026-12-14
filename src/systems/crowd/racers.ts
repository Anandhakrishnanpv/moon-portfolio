import * as THREE from 'three'
import { CENTRE, groundPoint } from '../../experience/world/planet'
import { PLANET_R } from '../../experience/terrain/heightfield'
import { KEEP, rng } from '../workers/layout'
import { CRACK, VILLAGES } from '../../content/villages'
import { chartPoint } from '../../experience/world/planet'
import { MOOD, type Mini } from './minis'

/**
 * The five racers (docs/MINI-WORKERS.md section 2, routine 61): mini workers built for speed, always racing round
 * the moon on one great circle — no track, a line on the open ground picked to miss every station, site, village
 * and the Crack by 25 m or more. ~22–27 m/s: a lap (~4.2 km) in about three minutes. They swap places on the
 * way (each has its own pace and its good and bad stretches), swing wide of the player, and keep a tally of laps
 * and wins (the pause map shows the standings).
 */
export const RACER_NAMES = ['Zip', 'Comet', 'Pell', 'Rook', 'Vela']
export const RACER_COLOURS = ['#ff4f7b', '#35d0ff', '#ffd23f', '#9bff5c', '#ff8c2e']
export const racers: Mini[] = []
export const standings = RACER_NAMES.map((name, i) => ({ name, colour: RACER_COLOURS[i], laps: 0, wins: 0, s: 0 }))
export const route = { a: new THREE.Vector3(), b: new THREE.Vector3(), n: new THREE.Vector3(), ready: false, clear: 0 }
const LAP = 2 * Math.PI * PLANET_R
const state: { s: number; lane: number; laneTo: number; pace: number; swerve: number }[] = []

/** The line: the great circle whose ground clears everything the most (searched once, seeded). */
export function pickRoute() {
  const r = rng(777)
  const avoid: { p: THREE.Vector3; r: number }[] = KEEP.map((k) => ({ p: k.p, r: k.r }))
  for (const v of VILLAGES) avoid.push({ p: chartPoint(v.x, v.z), r: 30 })
  avoid.push({ p: chartPoint(CRACK.x, CRACK.z), r: 40 })
  const n = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    p = new THREE.Vector3()
  let best = -Infinity
  for (let k = 0; k < 400; k++) {
    n.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1)
    if (n.lengthSq() < 0.05) continue
    n.normalize()
    a.set(1, 0, 0).cross(n)
    if (a.lengthSq() < 0.1) a.set(0, 0, 1).cross(n)
    a.normalize()
    b.crossVectors(n, a)
    let clear = Infinity
    for (let i = 0; i < 360 && clear > best; i++) {
      const t = (i / 360) * Math.PI * 2
      p.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)).multiplyScalar(PLANET_R).add(CENTRE)
      for (const o of avoid) clear = Math.min(clear, p.distanceTo(o.p) - o.r)
    }
    if (clear > best) {
      best = clear
      route.n.copy(n)
      route.a.copy(a)
      route.b.copy(b)
    }
  }
  route.clear = best
  route.ready = true
}

/** The point on the line at s m along it, `lane` m to its left, on the ground; and the way ahead. */
export function routePoint(s: number, lane: number, out: THREE.Vector3, fwd?: THREE.Vector3) {
  const t = s / PLANET_R
  out.copy(route.a).multiplyScalar(Math.cos(t)).addScaledVector(route.b, Math.sin(t))
  if (fwd) fwd.copy(route.a).multiplyScalar(-Math.sin(t)).addScaledVector(route.b, Math.cos(t))
  // (left of the way: n × up... the circle's normal is "left" when going round counter-clockwise about n)
  out.multiplyScalar(PLANET_R).addScaledVector(route.n, lane).add(CENTRE)
  return groundPoint(out, out)
}

export function createRacers() {
  if (racers.length) return
  if (!route.ready) pickRoute()
  RACER_NAMES.forEach((name, i) => {
    const pos = new THREE.Vector3(),
      fwd = new THREE.Vector3()
    const s = -i * 9
    routePoint(s, (i - 2) * 1.6, pos, fwd)
    const rr = rng(5000 + i)
    racers.push({
      id: 1000 + i,
      home: -1,
      role: 'worker',
      size: 0.5,
      name,
      pos,
      fwd,
      up: pos.clone().sub(CENTRE).normalize(),
      speed: 0,
      wheel: 0,
      lean: 0,
      leanV: 0,
      roll: 0,
      yawRate: 0,
      headYaw: 0,
      headPitch: -0.15,
      hop: 0,
      hopV: 0,
      squash: 0,
      spinLeft: 0,
      mood: MOOD.happy,
      talk: 0,
      scanning: 0,
      act: 'game',
      actT: 0,
      actLen: 1e9,
      target: pos.clone(),
      look: null,
      lookPlayer: false,
      game: null,
      partner: null,
      carry: 0,
      dest: -1,
      stuck: 0,
      owed: 0,
      ext: 0,
      line: -1,
      need: { energy: 1, company: 0, fun: 0, work: 0 },
      trait: { social: 0.5, diligent: 1, curious: 0.3, bold: 1 },
      trust: 0,
      r: rr,
    })
    state.push({ s, lane: (i - 2) * 1.6, laneTo: (i - 2) * 1.6, pace: 23 + i * 0.6 + rr() * 1.5, swerve: 0 })
  })
}

const p = new THREE.Vector3(),
  f = new THREE.Vector3(),
  toPlayer = new THREE.Vector3()
let lapLeader = -1
/** Steps the race dt s: always (they're out there whether seen or not). Returns who just won a lap, or -1. */
export function stepRacers(dt: number, player: THREE.Vector3 | null, time: number) {
  if (!racers.length) return -1
  dt = Math.min(dt, 0.1)
  let won = -1
  const leadS = Math.max(...state.map((q) => q.s))
  racers.forEach((m, i) => {
    const q = state[i]
    // pace: its own, with good and bad stretches; the back of the pack pushes harder (it stays a race)
    const stretch = Math.sin(q.s / 310 + i * 1.7) * 2.2 + Math.sin(q.s / 97 + i) * 0.8
    const behind = THREE.MathUtils.clamp((leadS - q.s) / 120, 0, 1)
    const want = q.pace + stretch + behind * 3.5
    const v0 = m.speed
    m.speed += THREE.MathUtils.clamp(want - m.speed, -6 * dt, 4 * dt)
    // lanes: pass on the outside of whoever's just ahead; swing wide of the player
    if (m.r() < dt * 0.15) q.laneTo = (m.r() - 0.5) * 6
    for (let j = 0; j < racers.length; j++) {
      if (j === i) continue
      const ds = state[j].s - q.s
      if (ds > 0 && ds < 6 && Math.abs(state[j].lane - q.lane) < 1.4) q.laneTo = state[j].lane + (q.lane >= state[j].lane ? 2 : -2)
    }
    q.swerve *= Math.max(0, 1 - dt * 0.8)
    if (player) {
      toPlayer.copy(player).sub(m.pos)
      const d = toPlayer.length()
      if (d < 40 && toPlayer.dot(m.fwd) > 0) {
        const side = toPlayer.dot(route.n) > 0 ? -1 : 1
        q.swerve = THREE.MathUtils.lerp(q.swerve, side * 12 * (1 - d / 40), Math.min(1, dt * 3))
      }
    }
    const laneNow = THREE.MathUtils.clamp(q.laneTo, -4, 4) + q.swerve
    const dLane = THREE.MathUtils.clamp(laneNow - q.lane, -3 * dt, 3 * dt)
    q.lane += dLane
    const before = q.s
    q.s += m.speed * dt
    routePoint(q.s, q.lane, p, f)
    // facing: along the way, turned by the lane change
    f.addScaledVector(route.n, dLane / Math.max(m.speed * dt, 1e-3))
    m.pos.copy(p)
    m.up.copy(p).sub(CENTRE).normalize()
    m.fwd.copy(f).addScaledVector(m.up, -f.dot(m.up)).normalize()
    // pose (as the villagers': minis.ts stepMini)
    const acc = (m.speed - v0) / Math.max(dt, 1e-4)
    m.wheel += (m.speed * dt) / (0.38 * m.size)
    const leanTo = THREE.MathUtils.clamp(acc * 0.05 + 0.28, -0.2, 0.42)
    m.leanV += ((leanTo - m.lean) * 70 - m.leanV * 9) * Math.min(dt, 0.05)
    m.lean = THREE.MathUtils.clamp(m.lean + m.leanV * Math.min(dt, 0.05), -0.3, 0.45)
    m.roll = THREE.MathUtils.lerp(m.roll, THREE.MathUtils.clamp(-(dLane / Math.max(dt, 1e-4)) * 0.06, -0.3, 0.3), Math.min(1, dt * 5))
    m.headYaw = Math.sin(time * 0.7 + i) * 0.15
    // laps
    if (Math.floor(q.s / LAP) > Math.floor(before / LAP)) {
      standings[i].laps++
      if (q.s >= leadS && lapLeader !== Math.floor(q.s / LAP)) {
        lapLeader = Math.floor(q.s / LAP)
        standings[i].wins++
        won = i
        m.spinLeft = Math.PI * 2
      }
    }
    standings[i].s = q.s
  })
  return won
}

/** The order now: indices into racers, the leader first. */
export function raceOrder() {
  return state.map((q, i) => [q.s, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1])
}
