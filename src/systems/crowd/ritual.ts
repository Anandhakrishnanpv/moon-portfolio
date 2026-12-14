import * as THREE from 'three'
import { CYCLE, DAY } from '../../experience/world/sunClock'
import { VILLAGES, CRACK } from '../../content/villages'
import { causewayY, crackToWorld, CRACK_H, onStair, RAMP_FOOT_Z, RAMP_TOP_Z, STAIR, stairY, worldToCrack } from '../../experience/temple/crackPlace'
import { chartPoint } from '../../experience/world/planet'
import { ground, minis, trailers, villagePoint, type CrowdWorld, type Mini } from './minis'

/**
 * The mini workers' night (docs/MINI-WORKERS.md section 5): the procession to the Crack and back.
 *
 *  - At dusk (HORN, 15 s before sunset) a horn; the villages set out in turn, the farthest first, so that they
 *    reach the Crack together: across the open ground to the causeway's foot, up it two abreast, round the bore
 *    (the lift's: the rover's way down) to their own stair-house on the dais's far side, in at its door and down its
 *    steps into the dark — out of sight there, gone below (`line` BELOW), counted in `ritualState.below`: they are in
 *    the Hall of the Maker (temple/MakerHall.tsx walks them in to their places).
 *  - Before sunrise (DAWN_OUT, 4 min before) they climb up out of the stair one by one, round the bore, down the
 *    causeway and home, and the day begins.
 *  - Nobody appears or vanishes in sight: they go below only down the stair, come up only out of it, and walk the
 *    whole way, however late. Only when the clock jumps (the time-lapse, L) is anyone put where they'd be by now.
 *
 * Their stages are kept in `m.line` (10…): no other routine uses it while they're on the ritual.
 */
export const HORN = DAY - 15
export const DAWN_OUT = CYCLE - 240 // (time to walk home before sunrise: nobody is put there)
const SPEED_K = 6 // m/s (minis.ts stepAct 'ritual')
const BELOW = -2
const EMERGE = 4 // a second, up the stair at dawn
const S = { wait: 10, muster: 11, foot: 12, up: 13, bore: 14, out: 15, down: 16, home: 17, round: 18, door: 19, rise: 20, roundOut: 21 } as const
/** The clock jumped this step (the time-lapse): the only time anyone is put somewhere without walking there. */
let jumped = false

export const ritualState = {
  phase: 'day' as 'day' | 'procession' | 'night' | 'dawn',
  /** how many are below (in the Hall) */
  below: 0,
  /** the horn just blew (the audio's cue: consumed by systems/audio/ritualSound.ts) */
  horn: 0,
  /** the last emerged index (dawn) */
  out: 0,
  /** when each village sets out (s of the clock) */
  leave: [] as number[],
}

const v = new THREE.Vector3(),
  l = new THREE.Vector3()
let ready = false
const muster = new THREE.Vector3()
function setup() {
  if (ready) return
  ready = true
  crackToWorld(0, 0, RAMP_FOOT_Z + 14, muster)
  // the farthest village leaves at the horn; the others so as to arrive with it
  const crack = chartPoint(CRACK.x, CRACK.z)
  const d = VILLAGES.map((x) => chartPoint(x.x, x.z).distanceTo(crack))
  const far = Math.max(...d)
  ritualState.leave = d.map((x) => HORN + (far - x) / SPEED_K)
  // on the causeway and the dais, they ride its surface, not the ground under it
  ground.fix = (p) => {
    const q = worldToCrack(p, l)
    const y = onStair(q.x, q.z) ? stairY(q.z) : causewayY(q.x, q.z)
    if (y === null) return false
    crackToWorld(q.x, y, q.z, p)
    return true
  }
}

const inNight = (t: number) => t >= HORN && t < DAWN_OUT
/** The ritual's step for one mini (minis.ts stepMinis' hook): true when it is below (not stepped, not drawn). */
function stepOne(m: Mini, w: CrowdWorld): boolean {
  const t = w.clock
  if (m.line === -3) return false // (a mission's escort keeps to the player)
  const on = m.act === 'ritual'
  m.file = on && (m.line === S.door || m.line === S.bore || m.line === S.rise || m.line === BELOW)
  if (inNight(t)) {
    if (m.line === BELOW) return true
    if (!on) {
      if (t < ritualState.leave[m.home] && t < DAY + 30) return false
      // set out
      if (m.game) m.game = null
      if (m.act === 'trail') trailers.splice(trailers.indexOf(m), 1)
      m.act = 'ritual'
      m.actT = 0
      m.actLen = 1e9
      m.carry = 0
      m.line = S.muster
      // (lagging far behind after a jump of the clock: below already)
      if (jumped && t > DAY + 290) return goBelow(m)
    }
    const late = jumped && t > DAY + 290
    const side = m.id % 2 ? 1 : -1
    switch (m.line) {
      case S.muster: {
        // a spread of places round the muster point, by who they are
        const a = (m.id * 2.399) % (Math.PI * 2)
        m.target.copy(muster).add(v.set(Math.cos(a) * 6, 0, Math.sin(a) * 6))
        if (m.pos.distanceTo(muster) < 9) m.line = S.foot
        if (late) return goBelow(m)
        return false
      }
      case S.foot:
        if (late) return goBelow(m)
        crackToWorld(side * 1.3, 0, RAMP_FOOT_Z - 1, m.target)
        if (m.pos.distanceTo(m.target) < 2.2) m.line = S.up
        return false
      case S.up:
        if (late) return goBelow(m)
        crackToWorld(side * 1.1, CRACK_H, RAMP_TOP_Z - 1, m.target)
        if (m.pos.distanceTo(m.target) < 2) m.line = S.round
        return false
      case S.round:
        // round the bore on their side, clear of the lift's platform
        if (late) return goBelow(m)
        crackToWorld(side * 6.6, CRACK_H, 0.5, m.target)
        if (m.pos.distanceTo(m.target) < 1.8) m.line = S.door
        return false
      case S.door:
        if (late) return goBelow(m)
        crackToWorld(side * 0.35, CRACK_H, STAIR.door + 0.9, m.target)
        if (m.pos.distanceTo(m.target) < 1.3) m.line = S.bore
        return false
      case S.bore: {
        // in at the door and down the steps; below once out of sight in the dark
        crackToWorld(0, stairY(STAIR.back - 0.3), STAIR.back - 0.3, m.target)
        const q = worldToCrack(m.pos, l)
        // (1.6 m in: a metre down the steps, under the dark — a mini stands 0.9 m)
        if (q.z < STAIR.door - 1.6 || late) return goBelow(m)
        return false
      }
      default:
        // (coming home when night fell again: back to the procession)
        m.line = S.muster
        return false
    }
  }
  // ── the day (and the way out before it) ──
  if (m.line === BELOW) {
    // out one by one through the bore, from DAWN_OUT; once day is well on, anyone still below is home already
    if (t >= DAWN_OUT || t < DAY - 60) {
      if (jumped && t < DAWN_OUT && t > 40) return comeHome(m, true)
      if (!emergeTurn(m, t)) return true
      // up out of the dark of the stair, facing its door
      crackToWorld(0, stairY(STAIR.back + 0.6), STAIR.back + 0.6, m.pos)
      m.fwd.copy(crackToWorld(0, CRACK_H, STAIR.door, v)).sub(m.pos).normalize()
      m.line = S.rise
      m.act = 'ritual'
      ritualState.below = Math.max(0, ritualState.below - 1)
      return false
    }
    return true
  }
  if (!on) return false
  const side = m.id % 2 ? 1 : -1
  switch (m.line) {
    case S.rise:
      crackToWorld(side * 0.35, CRACK_H, STAIR.door + 1.2, m.target)
      if (m.pos.distanceTo(m.target) < 1.3) m.line = S.roundOut
      return false
    case S.roundOut:
      crackToWorld(side * 6.6, CRACK_H, 0.5, m.target)
      if (m.pos.distanceTo(m.target) < 1.8) m.line = S.out
      return false
    case S.out:
      crackToWorld(side * 1.1, CRACK_H, RAMP_TOP_Z + 1, m.target)
      if (m.pos.distanceTo(m.target) < 2) m.line = S.down
      return false
    case S.down:
      crackToWorld(m.id % 2 ? 1.3 : -1.3, 0, RAMP_FOOT_Z + 3, m.target)
      if (m.pos.distanceTo(m.target) < 2.5) m.line = S.home
      return false
    case S.home: {
      villagePoint(m.home, ((m.id * 7) % 11) - 5, ((m.id * 5) % 9) - 4, m.target)
      if (m.pos.distanceTo(m.target) < 3 || (jumped && t > 90 && t < DAY - 60)) return comeHome(m, m.pos.distanceTo(m.target) > 3)
      return false
    }
    default:
      // (on the way when day came, after a jump of the clock: home)
      return comeHome(m, true)
  }
}

function goBelow(m: Mini) {
  m.line = BELOW
  m.act = 'ritual'
  m.speed = 0
  ritualState.below++
  return true
}
function comeHome(m: Mini, teleport: boolean) {
  if (m.line === BELOW) ritualState.below = Math.max(0, ritualState.below - 1)
  if (teleport) {
    const a = (m.id * 2.399) % (Math.PI * 2)
    villagePoint(m.home, Math.cos(a) * 10, Math.sin(a) * 10, m.pos)
  }
  m.line = -1
  m.act = 'idle'
  m.actT = 0
  m.actLen = 1 + (m.id % 5)
  m.speed = 0
  return false
}
/** Whether it's this one's turn to come up (one every quarter second from DAWN_OUT, in order of who they are: single file up the stair). */
function emergeTurn(m: Mini, t: number) {
  const since = t >= DAWN_OUT ? t - DAWN_OUT : t + (CYCLE - DAWN_OUT)
  const order = minis.indexOf(m)
  return since * EMERGE >= order
}

let lastT = -1
/** The crowd's hooks (minis.ts stepMinis). */
export const ritualHooks = {
  before(_dt: number, w: CrowdWorld) {
    setup()
    const t = w.clock
    if (lastT >= 0 && lastT < HORN && t >= HORN) ritualState.horn++
    // (a jump: more than a few seconds of clock in one step, the day's wrap aside)
    const d = lastT < 0 ? 0 : (t - lastT + CYCLE * 1.5) % CYCLE - CYCLE / 2
    jumped = lastT >= 0 && Math.abs(d) > 4
    lastT = t
    ritualState.phase = t >= HORN && t < DAY + 240 ? 'procession' : inNight(t) ? 'night' : t >= DAWN_OUT || t < 60 ? 'dawn' : 'day'
  },
  act(m: Mini, _dt: number, w: CrowdWorld): boolean {
    return stepOne(m, w)
  },
}

/** For tests and QA: everyone's place in the ritual. */
export function ritualSummary() {
  const out: Record<string, number> = {}
  for (const m of minis) {
    const k = m.line === BELOW ? 'below' : m.act === 'ritual' ? 'ritual:' + m.line : m.act
    out[k] = (out[k] ?? 0) + 1
  }
  return out
}

/**
 * How many are in the Hall at hour t, from the clock alone (the crowd above isn't stepped while the player is below,
 * so the Hall doesn't ask it): none by day; filling from a minute after sunset over 220 s (hallTimes); all of them
 * through the night; leaving from DAWN_OUT, four a second.
 */
export function hallCount(t: number, n = 200) {
  if (t >= DAWN_OUT) return Math.max(0, n - Math.floor((t - DAWN_OUT) * EMERGE))
  if (t < DAY) return 0
  return Math.min(n, Math.max(0, Math.floor(((t - DAY - 60) / 220) * n)))
}

/**
 * When the Hall's i-th of n worshippers comes in at its tunnel's mouth, and when it gets up to leave (s of the clock,
 * past CYCLE for the small hours after the wrap): the same clock as hallCount, one by one.
 */
export function hallTimes(i: number, n = 200) {
  return { arrive: DAY + 60 + (220 * i) / n, leave: DAWN_OUT + i / EMERGE }
}
