import * as THREE from 'three'
import { create } from 'zustand'
import { ORBIT_RADIUS, ringAngle, ringPoint } from '../../content/orbit'
import type { DriveInput } from '../../experience/rover/vehicle'
import { scatter } from '../../experience/terrain/rockScatter'
import { SHIP_KEEP_OUT } from '../../experience/world/shipPlace'
import { frameAt, groundPoint, headingAt, headingDir, newFrame, PLANET_R, type Frame } from '../../experience/world/planet'

/**
 * Autodrive (Q): the rover drives itself — to the next waypoint (systems/interaction/waypoint.ts) when
 * there is one, slowing as it arrives and stopping inside the station's ring; otherwise right round the
 * little moon (content/orbit.ts). Pure pursuit: it steers for a point on
 * the route a little ahead (further ahead the faster it goes), and from anywhere off the
 * route that same point leads it back on. A local planner steers it round boulder fields and steep crater walls (rejoining the loop after), it eases off for bends and, if it ever stalls (a
 * crater wall), backs out and tries again. Any driving key hands control back.
 */
export const useAutodrive = create<{ on: boolean; set: (on: boolean) => void }>((set) => ({ on: false, set: (on) => set({ on }) }))

export const CRUISE = 5.5 // m/s
const ARRIVE = 5 // m from a waypoint's centre: inside its ring (7 m)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Autopilot {
  private stalled = 0
  private reversing = 0
  private scan = 0
  private choice = 0 // rad: the planner's turn off the route's direction
  private rough = false // boulders close ahead: slow down to steer through
  private stalls = 0
  private skip = 0 // m: extra look-ahead along the route after repeated stalls

  private frame = newFrame()
  private v = new THREE.Vector3()
  /** Set once the rover has arrived at its target (within ARRIVE m, stopped). */
  arrived = false
  /** The speed it drives at (m/s): CRUISE, or the cave run's 60 km/h (caveRun.ts). */
  cruise = CRUISE
  /** Set: it drives through the goal at this speed instead of stopping there (the cave run, into the arch). */
  through: number | null = null
  /** Set: steer straight for the target, without the local planner (the cave run at the mouth: the planner
   * reads the ground with the old passage's slot cut in it and turns away from the arch). */
  direct = false

  /**
   * `p`: the rover (world); `heading`: rad in its local frame, as the rover's pose; `goal`: where to go
   * (a waypoint, world), or none to drive round the moon; `aim`: a point along the planned route to steer
   * for on the way (systems/route/guide.ts).
   */
  drive(p: THREE.Vector3, heading: number, speed: number, dt: number, goal?: THREE.Vector3, aim?: THREE.Vector3): DriveInput {
    let target: THREE.Vector3
    let dist = Infinity
    if (goal) {
      dist = p.distanceTo(goal)
      if (dist < ARRIVE && this.through === null) {
        // There: stop, and say so.
        if (Math.abs(speed) < 0.3) this.arrived = true
        return { throttle: 0, steer: 0, turbo: false, brake: true }
      }
      this.arrived = false
      // (steering for a point along the planned route when there is one; the goal itself in the end)
      target = aim && dist > 12 ? aim : goal
    } else {
      // (after repeated stalls, aim further along the route: round the obstacle, not up it again)
      const ahead = 10 + 2.2 * Math.abs(speed) + this.skip
      this.skip = Math.max(0, this.skip - Math.max(0, speed) * dt * 0.5)
      target = ringPoint(ringAngle(p) + ahead / ORBIT_RADIUS).p
    }
    // Local planner: four times a second, try thirteen headings within ±90° of the route's direction and
    // take the cheapest — turning away from the route costs a little, steep ground and boulders a lot.
    const f = frameAt(p, this.frame)
    const routeDir = headingAt(f, this.v.copy(target).sub(p))
    this.scan -= dt
    if (this.direct) {
      this.choice = 0
      this.rough = false
    } else if (this.scan <= 0) {
      this.scan = 0.25
      const pl = plan(p, f, routeDir)
      this.choice = pl.off
      this.rough = pl.rough
    }
    const want = routeDir + this.choice
    const err = wrap(want - heading) // + : target is to the left
    // Stalled: pushing but not moving for 2.5 s → back out for 2 s, steering the other way.
    if (this.reversing > 0) {
      this.reversing -= dt
      return { throttle: -1, steer: -Math.sign(err) || 1, turbo: false, brake: false }
    }
    this.stalled = Math.abs(speed) < 0.25 ? this.stalled + dt : 0
    if (this.stalled > 2.5) {
      this.stalled = 0
      this.reversing = 2
      this.stalls++
      if (this.stalls >= 2) {
        this.skip = Math.min(240, this.skip + 80)
        this.stalls = 0
      }
    }
    // Facing well away (just switched on, pointing the wrong way): turn on the spot-ish, slowly.
    const fast = this.cruise > CRUISE
    let want2 =
      Math.abs(err) > 1.2
        ? 1.6
        : fast
          ? // (fast: slow harder for bends and rough ground — the rover's grip limits the turn at speed)
            (this.rough ? 5 : this.cruise) * (1 - 0.75 * Math.min(1, Math.abs(err) / 0.9))
          : (this.rough ? 3 : CRUISE) - 3 * Math.min(1, Math.abs(err)) * (this.rough ? 0.5 : 1)
    if (fast) want2 = Math.max(want2, 2)
    // Arriving: slow down over the last 25 m (to ~1.5 m/s at the ring); fast, braking from further out
    // (~3 m/s², under the 4.4 the brakes give) to the speed it goes through at.
    if (fast) want2 = Math.min(want2, Math.sqrt((this.through ?? 1.2) ** 2 + 2 * 3 * Math.max(0, dist - ARRIVE)))
    else if (dist < 25) want2 = Math.min(want2, 1.2 + (dist - ARRIVE) * 0.2)
    const steer = Math.max(-1, Math.min(1, err * 2.2))
    const top = fast ? this.cruise + 0.5 : undefined
    if (speed > want2 + (fast ? 1 : 0.6)) return { throttle: 0, steer, turbo: fast, brake: true, top }
    return { throttle: speed < want2 ? 1 : 0, steer, turbo: fast, brake: false, top }
  }
}

const deg = Math.PI / 180
const q = new THREE.Vector3(),
  g = new THREE.Vector3(),
  dirV = new THREE.Vector3(),
  side = new THREE.Vector3()
/** Height of the ground at world point `at` over the tangent plane at p (curvature taken out, so level
 * ground on the sphere reads as level). */
function rise(p: THREE.Vector3, f: Frame, at: THREE.Vector3) {
  groundPoint(at, g)
  const d2 = at.clone().sub(p).addScaledVector(f.up, -at.clone().sub(p).dot(f.up)).lengthSq()
  return g.sub(p).dot(f.up) + d2 / (2 * PLANET_R)
}
/** The cheapest heading offset (rad) from `dir` at world point p — ground slope and boulders along 20 m
 * ahead — and whether boulders are close in front. */
function plan(p: THREE.Vector3, f: Frame, dir: number) {
  const rocks = scatter(p, [], 0.35)
    .flat()
    .filter((r) => r.d >= 0.35 && Math.hypot(r.x - p.x, r.y - p.y, r.z - p.z) < 24)
  const ships = SHIP_KEEP_OUT.filter((k) => k.c.distanceTo(p) < k.r + 30)
  let best = 0,
    bestCost = Infinity
  let rough = false
  for (let k = -6; k <= 6; k++) {
    const off = k * 15 * deg
    headingDir(f, dir + off, dirV)
    side.crossVectors(dirV, f.up) // (the rover's right)
    let cost = Math.abs(off) * 1.2
    const k0 = k === 0
    let h0 = rise(p, f, p)
    for (let d = 3; d <= 21; d += 3) {
      q.copy(p).addScaledVector(dirV, d)
      const h = rise(p, f, q)
      const grade = Math.abs(h - h0) / 3
      cost += Math.max(0, grade - 0.2) * 25 // over ~11° up or down: increasingly avoided
      // Sideways tilt across the track: avoided hard.
      const hl = rise(p, f, q.clone().addScaledVector(side, -1.5)),
        hr = rise(p, f, q.clone().addScaledVector(side, 1.5))
      const tilt = Math.abs(hl - hr) / 3
      cost += Math.max(0, tilt - 0.25) * 60 * (d <= 9 ? 2 : 1)
      h0 = h
    }
    // The starship and its legs: never through them (world/shipPlace.ts).
    for (const k of ships) {
      for (let d = 2; d <= 22; d += 2) {
        q.copy(p).addScaledVector(dirV, d)
        if (q.distanceTo(k.c) < k.r + 1.8) {
          cost += 60 * (1.5 - d / 40)
          if (k0 && d < 12) rough = true
          break
        }
      }
    }
    for (const r of rocks) {
      q.set(r.x - p.x, r.y - p.y, r.z - p.z)
      const along = q.dot(dirV),
        across = Math.abs(q.dot(side))
      if (along > 0.5 && along < 20 && across < 1.8 + r.d / 2) {
        cost += (4 + r.d * 4) * (1.5 - along / 40) // nearer boulders weigh more
        if (k === 0 && along < 10) rough = true
      }
    }
    if (cost < bestCost) {
      bestCost = cost
      best = off
    }
  }
  return { off: best, rough }
}
