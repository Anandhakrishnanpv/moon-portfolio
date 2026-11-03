import { create } from 'zustand'
import { ORBIT_RADIUS, ringAngle, ringPoint } from '../../content/orbit'
import type { DriveInput } from '../../experience/rover/vehicle'
import { scatter } from '../../experience/terrain/rockScatter'
import { heightAt } from '../../experience/terrain/heightfield'

/**
 * Autodrive (Q): the rover drives a long loop round the plain by itself (content/orbit.ts). Pure pursuit: it steers for a point on
 * the route a little ahead (further ahead the faster it goes), and from anywhere off the
 * route that same point leads it back on. A local planner steers it round boulder fields and steep crater walls (rejoining the loop after), it eases off for bends and, if it ever stalls (a
 * crater wall), backs out and tries again. Any driving key hands control back.
 */
export const useAutodrive = create<{ on: boolean; set: (on: boolean) => void }>((set) => ({ on: false, set: (on) => set({ on }) }))

const CRUISE = 5.5 // m/s
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Autopilot {
  private stalled = 0
  private reversing = 0
  private scan = 0
  private choice = 0 // rad: the planner's turn off the route's direction
  private rough = false // boulders close ahead: slow down to steer through
  private stalls = 0
  private skip = 0 // m: extra look-ahead along the route after repeated stalls

  /** `heading`: rad, 0 = facing +x, counter-clockwise from above (as the rover's pose). */
  drive(x: number, z: number, heading: number, speed: number, dt: number): DriveInput {
    // (after repeated stalls, aim further along the route: round the obstacle, not up it again)
    const ahead = 10 + 2.2 * Math.abs(speed) + this.skip
    this.skip = Math.max(0, this.skip - Math.max(0, speed) * dt * 0.5)
    const t = ringAngle(x, z) + ahead / ORBIT_RADIUS
    const p = ringPoint(t)
    // Local planner: four times a second, try nine headings within ±60° of the route's direction and take
    // the cheapest — turning away from the route costs a little, steep ground and boulders cost a lot.
    const routeDir = Math.atan2(-(p.z - z), p.x - x)
    this.scan -= dt
    if (this.scan <= 0) {
      this.scan = 0.25
      const pl = plan(x, z, routeDir)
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
    const target = Math.abs(err) > 1.2 ? 1.6 : (this.rough ? 3 : CRUISE) - 3 * Math.min(1, Math.abs(err)) * (this.rough ? 0.5 : 1)
    const steer = Math.max(-1, Math.min(1, err * 2.2))
    if (speed > target + 0.6) return { throttle: 0, steer, turbo: false, brake: true }
    return { throttle: speed < target ? 1 : 0, steer, turbo: target > 3.6, brake: false }
  }
}

const deg = Math.PI / 180
/** The cheapest heading offset (rad) from `dir` at (x, z) — ground slope and boulders along 20 m ahead —
 * and whether boulders are close in front. */
function plan(x: number, z: number, dir: number) {
  const rocks = scatter(Math.round(x / 8) * 8, Math.round(z / 8) * 8)
    .flat()
    .filter((r) => r.d >= 0.35 && Math.hypot(r.x - x, r.z - z) < 24)
  let best = 0,
    bestCost = Infinity
  let rough = false
  for (let k = -6; k <= 6; k++) {
    const off = k * 15 * deg
    const a = dir + off,
      fx = Math.cos(a),
      fz = -Math.sin(a)
    let cost = Math.abs(off) * 1.2
    let h0 = heightAt(x, z, 1)
    for (let d = 3; d <= 21; d += 3) {
      const px = x + fx * d,
        pz = z + fz * d
      const h = heightAt(px, pz, 1)
      const grade = Math.abs(h - h0) / 3
      cost += Math.max(0, grade - 0.2) * 25 // over ~11° up or down: increasingly avoided
      // Sideways tilt across the track (the rover's track is narrow: it rolls at ~20°): avoided hard.
      const tilt = Math.abs(heightAt(px - fz * 1.5, pz + fx * 1.5, 1) - heightAt(px + fz * 1.5, pz - fx * 1.5, 1)) / 3
      cost += Math.max(0, tilt - 0.25) * 60 * (d <= 9 ? 2 : 1)
      h0 = h
    }
    for (const r of rocks) {
      const rx = r.x - x,
        rz = r.z - z
      const along = rx * fx + rz * fz,
        across = Math.abs(rx * -fz + rz * fx)
      if (along > 0.5 && along < 20 && across < 1.4 + r.d / 2) {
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
