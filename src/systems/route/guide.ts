import * as THREE from 'three'
import { CENTRE } from '../../experience/world/planet'
import { plan, type Route } from './route'
import type { Target } from './target'

/**
 * The live route to the current target (systems/route/target.ts: the next station, or the map waypoint), kept up to date for the player as they drive or walk: planned
 * (systems/route/route.ts) a slice per frame so it never costs a hitch, re-planned when the waypoint
 * changes or the player leaves the route (more than OFF_ROUTE m from it). The ground guide
 * (experience/vfx/WaypointGuide.tsx), the minimap and the objective's distance all read it.
 */
const BUDGET_MS = 2 // planning per frame
const OFF_ROUTE = 10 // m
const REPLAN_GAP = 1.2 // s between re-plans for leaving the route

export const guide = {
  /** The route being followed, or null (none yet, or no waypoint). */
  route: null as Route | null,
  /** The target the route leads to (its key: target.ts), or −1 for none. */
  goal: -1,
  /** Index of the route point nearest the player. */
  at: 0,
  /** The player's distance from the route (m). */
  off: 0,
}

/** The target's place on screen, for the destination marker (written by WaypointGuide each frame):
 * normalised device coordinates (−1…1), flipped when it's behind the camera. */
export const marker = {
  visible: false,
  x: 0,
  y: 0,
  behind: false,
  key: -1,
  title: '',
  kind: 'station' as 'station' | 'waypoint' | 'gate',
  pos: new THREE.Vector3(),
}

let job: { it: Generator<void, Route>; goal: number } | null = null
let sinceReplan = 99
const from = new THREE.Vector3(),
  to = new THREE.Vector3()

function start(p: THREE.Vector3, t: Target) {
  from.copy(p).sub(CENTRE).normalize()
  to.copy(t.pos).sub(CENTRE).normalize()
  job = { it: plan(from.clone(), to.clone()), goal: t.key }
  sinceReplan = 0
}

/** Call every frame with the player's position and the current target (null for none). */
export function updateGuide(p: THREE.Vector3, t: Target | null, dt: number) {
  sinceReplan += dt
  if (!t) {
    guide.route = null
    guide.goal = -1
    job = null
    return
  }
  if (t.key !== guide.goal && (!job || job.goal !== t.key)) {
    // A new target: the old route no longer applies.
    guide.route = null
    guide.goal = t.key
    start(p, t)
  }
  // Where the player is along the route: search a window round the last spot.
  const r = guide.route
  if (r) {
    let best = guide.at,
      bestD = Infinity
    const lo = Math.max(0, guide.at - 12),
      hi = Math.min(r.points.length - 1, guide.at + 40)
    for (let i = lo; i <= hi; i++) {
      const d = r.points[i].distanceToSquared(p)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    guide.at = best
    guide.off = Math.sqrt(bestD)
    if (guide.off > OFF_ROUTE && !job && sinceReplan > REPLAN_GAP) start(p, t)
  }
  if (job) {
    const t0 = performance.now()
    for (;;) {
      const s = job.it.next()
      if (s.done) {
        guide.route = s.value
        guide.goal = job.goal
        guide.at = 0
        guide.off = 0
        job = null
        break
      }
      if (performance.now() - t0 > BUDGET_MS) break
    }
  }
}

/** Metres left along the route from the player to the waypoint, or NaN without a route. */
export function routeRemaining() {
  const r = guide.route
  if (!r) return NaN
  return r.length - r.cum[guide.at] + guide.off
}

/** Plans the route to `t` at once (the pause map: the game is paused, so a few dozen ms don't show). */
export function planRouteNow(p: THREE.Vector3, t: Target) {
  start(p, t)
  for (;;) {
    const s = job!.it.next()
    if (s.done) {
      guide.route = s.value
      guide.goal = t.key
      guide.at = 0
      guide.off = 0
      job = null
      return
    }
  }
}
