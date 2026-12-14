import * as THREE from 'three'
import { DAY } from '../../experience/world/sunClock'
import { minis, trailers, villagePoint, type CrowdWorld, type Mini } from './minis'

/**
 * The mini workers' night (docs/MINI-WORKERS.md section 5). For now: at dusk they go home and settle in a ring
 * round their village's middle, screens dimmed; at dawn they wake. (The procession to the Crack and the worship
 * in the Hall replace this in Phase 5.)
 */
export const ritualState = { phase: 'day' as 'day' | 'home' | 'night' | 'dawn' }

const v = new THREE.Vector3()
function sleepSpot(m: Mini) {
  const mates = minis.filter((o) => o.home === m.home)
  const k = mates.indexOf(m)
  const ring = 4 + Math.floor(k / 12) * 2.2
  const a = ((k % 12) / 12) * Math.PI * 2 + Math.floor(k / 12) * 0.26
  return villagePoint(m.home, Math.cos(a) * ring, Math.sin(a) * ring, v)
}

/** The crowd's hooks (minis.ts stepMinis): each one's night, before its day's routine. */
export const ritualHooks = {
  act(m: Mini, dt: number, w: CrowdWorld): boolean {
    void dt
    nightRoutine(m, w.clock)
    return false
  },
}

/** Called by the crowd each frame with the hour: sends them home at dusk, wakes them at dawn. */
export function nightRoutine(m: Mini, t: number) {
  const night = t > DAY - 30 || t < 5
  if (night && m.act !== 'sleep') {
    if (m.game) m.game = null
    if (m.act === 'trail') trailers.splice(trailers.indexOf(m), 1)
    m.act = 'sleep'
    m.actT = 0
    m.actLen = 1e9
    m.carry = 0
    m.target.copy(sleepSpot(m))
  } else if (!night && m.act === 'sleep') {
    m.actT = m.actLen = 0
    m.act = 'idle'
  }
}
