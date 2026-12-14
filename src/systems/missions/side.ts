import * as THREE from 'three'
import { create } from 'zustand'
import { SIDE_MISSIONS, type Pt, type SideMission, type Step } from '../../content/missions'
import { VILLAGES } from '../../content/villages'
import { chartPoint } from '../../experience/world/planet'
import { useMissions } from './missions'
import { recruit, release, type Mini } from '../crowd/minis'
import { route, routePoint } from '../crowd/racers'
import { PLANET_R } from '../../experience/terrain/heightfield'

/**
 * The side missions (content/missions.ts), run one at a time: the current step, its progress, what's done and the
 * lore pages found (kept in the browser). The route guide leads to the step's place (route/target.ts asks
 * sideTarget()); a card when one starts and when it's passed (MissionBanner); the pause map lists them all.
 */
const KEY = 'moon:side'
type Saved = { done: number[]; lore: string[] }
const load = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Saved
    return { done: s.done ?? [], lore: s.lore ?? [] }
  } catch {
    return { done: [], lore: [] }
  }
}
const save = (s: Saved) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* (private mode) */
  }
}

export interface SideState {
  active: number | null
  step: number
  /** collect / timed: how many places done; stay / still: seconds held */
  got: number
  held: number
  /** timed / route: seconds left */
  left: number
  done: number[]
  lore: string[]
  /** a giver near enough to offer theirs (E takes it) */
  offer: number | null
  start: (n: number) => void
  abandon: () => void
  learn: (id: string) => void
}

export const useSide = create<SideState>((set, get) => ({
  active: null,
  step: 0,
  got: 0,
  held: 0,
  left: 0,
  ...(typeof localStorage !== 'undefined' ? load() : { done: [], lore: [] }),
  offer: null,
  start: (n) => {
    const m = SIDE_MISSIONS.find((x) => x.n === n)
    if (!m) return
    endEscort()
    set({ active: n, step: 0, got: 0, held: 0, left: 0, offer: null })
    enterStep(m, 0)
    useMissions.getState().push({ kind: 'start', number: `Side mission ${String(n).padStart(2, '0')}`, title: m.title, sub: m.blurb, side: 'mission' })
  },
  abandon: () => {
    endEscort()
    set({ active: null, step: 0 })
  },
  learn: (id) => {
    const s = get()
    if (s.lore.includes(id)) return
    const lore = [...s.lore, id]
    set({ lore })
    save({ done: s.done, lore })
  },
}))

/** The world point of a place (surface), or null for a cave place (caveTarget resolves those). */
export function placeOf(p: Pt, out = new THREE.Vector3()): THREE.Vector3 | null {
  if ('cave' in p) return null
  const v = p.v ? VILLAGES.find((x) => x.id === p.v)! : null
  return chartPoint((v?.x ?? 0) + p.x, (v?.z ?? 0) + p.z, 0, out)
}

// ── the current step's state ──
let escortee: Mini | null = null
const checkpoints: THREE.Vector3[] = []
function endEscort() {
  if (escortee) release(escortee)
  escortee = null
}
function enterStep(m: SideMission, i: number) {
  const st = m.steps[i]
  useSide.setState({ step: i, got: 0, held: 0, left: st.k === 'timed' || st.k === 'route' ? st.s : 0 })
  if (st.k === 'escort') {
    endEscort()
    escortee = recruit(VILLAGES.findIndex((v) => v.id === st.v))
  }
  if (st.k === 'route') {
    checkpoints.length = 0
    const p = new THREE.Vector3()
    // starting from where the line passes nearest the player now (sideTarget fills `near`)
    for (let k = 1; k <= st.n; k++) checkpoints.push(routePoint(startS + (k * 2 * Math.PI * PLANET_R) / st.n / 2, 0, p).clone())
  }
}
let startS = 0

export interface SideWorld {
  pos: THREE.Vector3
  speed: number
  night: boolean
  /** below: the chamber the player is in (cave/layout chamberAt), by kind, and its name */
  chamber: string | null
}

function complete(m: SideMission) {
  endEscort()
  const s = useSide.getState()
  const done = s.done.includes(m.n) ? s.done : [...s.done, m.n]
  const lore = m.lore && !s.lore.includes(m.lore) ? [...s.lore, m.lore] : s.lore
  useSide.setState({ active: null, step: 0, done, lore })
  save({ done, lore })
  useMissions.getState().push({ kind: 'passed', number: `Side mission ${String(m.n).padStart(2, '0')} · complete`, title: m.title, sub: m.reward + (m.lore ? ' · a page for the journal' : ''), side: 'mission' })
}

const tmp = new THREE.Vector3()
const reach = (w: SideWorld, p: Pt, r = 9) => ('cave' in p ? caveHere(w, p.cave) : w.pos.distanceTo(placeOf(p, tmp)!) < r)
function caveHere(w: SideWorld, c: string) {
  if (!w.chamber) return false
  if (c === 'hall') return w.chamber === 'temple'
  if (c === 'cells') return w.chamber === 'cell'
  if (c === 'foot') return w.chamber === 'crackfoot' || w.chamber === 'cell' || w.chamber === 'temple'
  return w.chamber === 'door'
}

/** Each frame: the active mission's step, and the giver's offer when one's near. */
export function stepSide(dt: number, w: SideWorld) {
  const s = useSide.getState()
  if (s.active == null) {
    // an offer: stopped in a village whose giver has a mission not done, at its time
    let offer: number | null = null
    if (w.speed < 1.2 && !w.chamber)
      for (const m of SIDE_MISSIONS) {
        if (s.done.includes(m.n) || m.giver === '—') continue
        if (m.when === 'day' && w.night) continue
        if (m.when === 'night' && !w.night) continue
        const v = VILLAGES.find((x) => x.id === m.v)!
        if (w.pos.distanceTo(chartPoint(v.x, v.z, 0, tmp)) < 22) {
          offer = m.n
          break
        }
      }
    if (offer !== s.offer) useSide.setState({ offer })
    return
  }
  const m = SIDE_MISSIONS.find((x) => x.n === s.active)!
  const st: Step = m.steps[s.step]
  let next = false
  switch (st.k) {
    case 'talk': {
      const v = VILLAGES.find((x) => x.id === st.v)!
      next = w.pos.distanceTo(chartPoint(v.x, v.z, 0, tmp)) < 16 && w.speed < 2
      break
    }
    case 'goto':
      next = reach(w, st.p, st.r ?? 9)
      break
    case 'escort':
      if (!escortee) escortee = recruit(VILLAGES.findIndex((v) => v.id === st.v))
      next = reach(w, st.to, 10) && (!escortee || escortee.pos.distanceTo(w.pos) < 14)
      break
    case 'collect':
    case 'timed': {
      if (st.k === 'timed') {
        const left = s.left - dt
        if (left <= 0) {
          enterStep(m, s.step) // (out of time: again from the start of the step)
          useMissions.getState().push({ kind: 'start', number: 'Out of time', title: m.title, sub: 'Try again: ' + st.say, side: 'mission' })
          return
        }
        useSide.setState({ left })
      }
      if (reach(w, st.ps[s.got], 8)) {
        if (s.got + 1 >= st.ps.length) next = true
        else useSide.setState({ got: s.got + 1 })
      }
      break
    }
    case 'stay':
    case 'still': {
      const ok = reach(w, st.p, st.k === 'stay' ? st.r : 9) && (st.k === 'stay' || w.speed < 0.3)
      const held = ok ? s.held + dt : st.k === 'still' ? 0 : Math.max(0, s.held - dt * 0.5)
      if (held >= st.s) next = true
      else useSide.setState({ held })
      break
    }
    case 'hour':
      next = st.when === 'night' ? w.night : !w.night
      break
    case 'route': {
      if (!checkpoints.length) {
        startS = nearestOnRoute(w.pos)
        enterStep(m, s.step)
      }
      const left = s.left - dt
      if (left <= 0) {
        startS = nearestOnRoute(w.pos)
        enterStep(m, s.step)
        useMissions.getState().push({ kind: 'start', number: 'Out of time', title: m.title, sub: 'Again, from here', side: 'mission' })
        return
      }
      useSide.setState({ left })
      if (w.pos.distanceTo(checkpoints[s.got]) < 10) {
        if (s.got + 1 >= checkpoints.length) next = true
        else useSide.setState({ got: s.got + 1 })
      }
      break
    }
  }
  if (!next) return
  if (s.step + 1 >= m.steps.length) complete(m)
  else {
    if (st.k === 'escort') endEscort()
    if (m.steps[s.step + 1].k === 'route') {
      checkpoints.length = 0
      startS = nearestOnRoute(w.pos)
    }
    enterStep(m, s.step + 1)
  }
}

function nearestOnRoute(p: THREE.Vector3) {
  if (!route.ready) return 0
  // the angle round the line's circle of the player's position projected on its plane
  const a = tmp.copy(p).setY(p.y + PLANET_R)
  return Math.atan2(a.dot(route.b), a.dot(route.a)) * PLANET_R
}

/** Where the guide should lead for the active step (null: nowhere on the surface, or none active), and its words. */
export function sideTarget(out: THREE.Vector3): string | null {
  const s = useSide.getState()
  if (s.active == null) return null
  const m = SIDE_MISSIONS.find((x) => x.n === s.active)!
  const st = m.steps[s.step]
  const words = m.title + ': ' + st.say
  switch (st.k) {
    case 'talk': {
      const v = VILLAGES.find((x) => x.id === st.v)!
      chartPoint(v.x, v.z, 0, out)
      return words
    }
    case 'goto':
      return placeOf(st.p, out) ? words : caveGuide(out, words)
    case 'escort':
      return placeOf(st.to, out) ? words : null
    case 'collect':
    case 'timed':
      return placeOf(st.ps[Math.min(s.got, st.ps.length - 1)], out) ? `${words} (${s.got}/${st.ps.length})` : null
    case 'stay':
    case 'still':
      return placeOf(st.p, out) ? words : null
    case 'route':
      if (!checkpoints.length) return null
      out.copy(checkpoints[Math.min(s.got, checkpoints.length - 1)])
      return `${words} (${s.got}/${checkpoints.length})`
    default:
      return null
  }
}
/** A cave place from the surface: the guide leads to the Crack. */
function caveGuide(out: THREE.Vector3, words: string) {
  chartPoint(-90, 450 + 50, 0, out) // (the causeway's foot: experience/temple/crackPlace.ts)
  return words
}
