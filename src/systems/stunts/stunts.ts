import * as THREE from 'three'
import { create } from 'zustand'
import { STUNT_JUMPS } from '../../content/stunts'
import { arcDistance, chartPoint } from '../../experience/world/planet'
import { useCinematic } from '../../experience/camera/cinematic'
import { useMissions } from '../missions/missions'

/**
 * Stunt jumps, as in an open-world game: leave a ramp (content/stunts.ts) fast enough and the camera cuts
 * to the cinematic director for the flight; land clean (wheels down, upright) after at least MIN_AIR s
 * and it counts — "Stunt jump completed, n / 5", the distance and the time in the air, remembered on this
 * device. Fed every physics step from the rover (experience/rover/RoverVehicle.tsx): its position, how
 * upright it is, its speed and how many wheels touch the ground.
 */
const STORAGE_KEY = 'moon_poto.stunts'
const MIN_SPEED = 4 // m/s off the ramp
const MIN_AIR = 0.6 // s
const RAMP_REACH = 7 // m from a ramp's middle: the takeoff was off it

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const useStunts = create<{ done: string[]; complete: (id: string) => void }>((set, get) => ({
  done: load(),
  complete: (id) => {
    if (get().done.includes(id)) return
    const d = [...get().done, id]
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d))
    } catch {
      // (storage unavailable: this visit only)
    }
    set({ done: d })
  },
}))

/** The ramps' middles (world), for the takeoff test. */
export const RAMP_POS = STUNT_JUMPS.map((j) => chartPoint(j.x, j.z))

const st = {
  air: false,
  t: 0, // s in the air
  land: 0, // s with the wheels back down
  ramp: -1,
  near: -1, // the ramp the wheels were last on
  nearT: 99, // s since
  from: new THREE.Vector3(),
  cine: false, // the cinematic camera was switched on by the jump
  after: 0, // s to hold the cinematic camera after landing
}

/** The last jump, for the QA scripts. */
export const lastJump = { ramp: -1, air: 0, dist: 0, clean: false }

export function stuntStep(p: THREE.Vector3, upright: number, speed: number, contacts: number, dt: number) {
  if (st.after > 0) {
    st.after -= dt
    if (st.after <= 0 && st.cine) {
      st.cine = false
      if (useCinematic.getState().on) useCinematic.getState().toggle()
    }
  }
  // Which ramp the wheels were last on (and how long ago): the jump is off it if it began just after.
  if (contacts > 0) {
    const i = RAMP_POS.findIndex((r) => r.distanceTo(p) < RAMP_REACH)
    if (i >= 0) {
      st.near = i
      st.nearT = 0
    }
  }
  st.nearT += dt
  if (!st.air) {
    if (contacts === 0 && speed > MIN_SPEED) {
      st.air = true
      st.t = 0
      st.land = 0
      st.from.copy(p)
      st.ramp = st.nearT < 0.4 ? st.near : -1
    }
    return
  }
  st.t += dt
  // A ramp jump with real air: the cinematic director takes the camera for the flight.
  if (st.ramp >= 0 && st.t > 0.25 && !st.cine && !useCinematic.getState().on) {
    st.cine = true
    useCinematic.setState({ prefer: 'fly-by' })
    useCinematic.getState().toggle()
  }
  st.land = contacts >= 3 ? st.land + dt : 0
  if (st.land < 0.12) {
    if (st.t > 8) st.air = false // (stuck on something, not flying)
    return
  }
  // Down again.
  st.air = false
  const air = st.t - st.land
  const clean = upright > 0.6
  const dist = arcDistance(st.from, p)
  if (st.cine) st.after = 0.8
  Object.assign(lastJump, { ramp: st.ramp, air, dist, clean })
  if (st.ramp < 0 || air < MIN_AIR) return
  const j = STUNT_JUMPS[st.ramp]
  const m = useMissions.getState()
  if (!clean) {
    m.push({ kind: 'start', number: j.name, title: 'Stunt jump failed', sub: 'Land on all six wheels' })
    return
  }
  const s = useStunts.getState()
  const first = !s.done.includes(j.id)
  s.complete(j.id)
  const n = useStunts.getState().done.length
  m.push({
    kind: 'passed',
    number: `Stunt jump ${n} / ${STUNT_JUMPS.length}${first ? '' : ' · again'}`,
    title: 'Stunt jump completed',
    sub: `${j.name} — ${Math.round(dist)} m, ${air.toFixed(1)} s in the air`,
  })
}
