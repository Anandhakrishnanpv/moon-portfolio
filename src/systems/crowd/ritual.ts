import * as THREE from 'three'
import { CYCLE, DAY } from '../../experience/world/sunClock'
import { VILLAGES, CRACK } from '../../content/villages'
import { causewayY, crackToWorld, CRACK_H, RAMP_FOOT_Z, RAMP_TOP_Z, worldToCrack } from '../../experience/temple/crackPlace'
import { chartPoint } from '../../experience/world/planet'
import { ground, minis, trailers, villagePoint, type CrowdWorld, type Mini } from './minis'

/**
 * The mini workers' night (docs/MINI-WORKERS.md section 5): the procession to the Crack and back.
 *
 *  - At dusk (HORN, 15 s before sunset) a horn; the villages set out in turn, the farthest first, so that they
 *    reach the Crack together: across the open ground to the causeway's foot, up it two abreast, across the dais
 *    and down into the bore — gone below (`line` BELOW), counted in `ritualState.below`: they are in the Hall of
 *    the Maker (temple/HallCrowd.tsx draws them there, at worship).
 *  - Before sunrise (DAWN_OUT, 40 s before) they come up out of the bore one by one, down the causeway and home,
 *    and the day begins.
 *  - The clock can jump (the time-lapse, L): anyone left behind by it is put where they'd be by now — below, or at
 *    home. Nobody walks through the night in the open after midnight; nobody is below by day.
 *
 * Their stages are kept in `m.line` (10…): no other routine uses it while they're on the ritual.
 */
export const HORN = DAY - 15
export const DAWN_OUT = CYCLE - 40
const SPEED_K = 6 // m/s (minis.ts stepAct 'ritual')
const BELOW = -2
const S = { wait: 10, muster: 11, foot: 12, up: 13, bore: 14, out: 15, down: 16, home: 17 } as const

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
    const y = causewayY(q.x, q.z)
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
      if (t > DAY + 290) return goBelow(m)
    }
    switch (m.line) {
      case S.muster: {
        // a spread of places round the muster point, by who they are
        const a = (m.id * 2.399) % (Math.PI * 2)
        m.target.copy(muster).add(v.set(Math.cos(a) * 6, 0, Math.sin(a) * 6))
        if (m.pos.distanceTo(muster) < 9) m.line = S.foot
        if (t > DAY + 290) return goBelow(m)
        return false
      }
      case S.foot:
        if (t > DAY + 290) return goBelow(m)
        crackToWorld(m.id % 2 ? 1.3 : -1.3, 0, RAMP_FOOT_Z - 1, m.target)
        if (m.pos.distanceTo(m.target) < 2.2) m.line = S.up
        return false
      case S.up:
        if (t > DAY + 290) return goBelow(m)
        crackToWorld(m.id % 2 ? 1.1 : -1.1, CRACK_H, RAMP_TOP_Z - 1, m.target)
        if (m.pos.distanceTo(m.target) < 2) m.line = S.bore
        return false
      case S.bore: {
        // (the crowd keeps them apart, so they're never all at its middle: in over its lip is in)
        crackToWorld(0, CRACK_H, 0, m.target)
        const q = worldToCrack(m.pos, l)
        if (Math.hypot(q.x, q.z) < 4.5 || t > DAY + 290) return goBelow(m)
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
      const late = t < DAWN_OUT && t > 40
      if (late) return comeHome(m, true)
      if (!emergeTurn(m, t)) return true
      crackToWorld(0, CRACK_H, 0, m.pos)
      m.fwd.copy(crackToWorld(0, CRACK_H, 5, v)).sub(m.pos).normalize()
      m.line = S.out
      m.act = 'ritual'
      ritualState.below = Math.max(0, ritualState.below - 1)
      return false
    }
    return true
  }
  if (!on) return false
  switch (m.line) {
    case S.out:
      crackToWorld(m.id % 2 ? 1.1 : -1.1, CRACK_H, RAMP_TOP_Z + 1, m.target)
      if (m.pos.distanceTo(m.target) < 2) m.line = S.down
      return false
    case S.down:
      crackToWorld(m.id % 2 ? 1.3 : -1.3, 0, RAMP_FOOT_Z + 3, m.target)
      if (m.pos.distanceTo(m.target) < 2.5) m.line = S.home
      return false
    case S.home: {
      villagePoint(m.home, ((m.id * 7) % 11) - 5, ((m.id * 5) % 9) - 4, m.target)
      if (m.pos.distanceTo(m.target) < 3 || (t > 90 && t < DAY - 60)) return comeHome(m, m.pos.distanceTo(m.target) > 3)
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
/** Whether it's this one's turn to come up (one every quarter second from DAWN_OUT, in order of who they are). */
function emergeTurn(m: Mini, t: number) {
  const since = t >= DAWN_OUT ? t - DAWN_OUT : t + (CYCLE - DAWN_OUT)
  const order = minis.indexOf(m)
  return since * 4 >= order
}

let lastT = -1
/** The crowd's hooks (minis.ts stepMinis). */
export const ritualHooks = {
  before(_dt: number, w: CrowdWorld) {
    setup()
    const t = w.clock
    if (lastT >= 0 && lastT < HORN && t >= HORN) ritualState.horn++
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
 * so the Hall doesn't ask it): none by day; filling from sunset over two minutes; all of them through the night;
 * leaving from DAWN_OUT, one every quarter second.
 */
export function hallCount(t: number, n = 200) {
  if (t >= DAWN_OUT) return Math.max(0, n - Math.floor((t - DAWN_OUT) * 4))
  if (t < DAY) return 0
  return Math.min(n, Math.floor(((t - DAY) / 120) * n))
}
