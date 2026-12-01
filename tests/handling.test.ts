import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import { simulate } from './sim/driveSim'
import { STABILITY } from '../src/experience/rover/vehicle'

// (SIM_NOSTAB=1: without stability control, for comparison)
if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SIM_NOSTAB) STABILITY.on = false
import { frameAt } from '../src/experience/world/planet'

/**
 * High-speed handling, as a player drives with a keyboard (steering is all or nothing): a turbo slalom
 * and a quick lane change on open ground. Measured each physics step: the sideslip (angle between where
 * the rover points and where it's going), spins (sideslip past 40°), rolls, and how long the yaw takes to
 * settle after the lane change.
 */
type Probe = { slip: number[]; yaw: number[]; up: number[]; speed: number[] }

function probeInto(p: Probe) {
  const f = new THREE.Vector3(),
    v = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    pos = new THREE.Vector3(),
    up = new THREE.Vector3()
  return (_t: number, vc: RAPIER.DynamicRayCastVehicleController) => {
    const b = vc.chassis()
    const r = b.rotation(),
      t = b.translation(),
      lv = b.linvel(),
      w = b.angvel()
    q.set(r.x, r.y, r.z, r.w)
    pos.set(t.x, t.y, t.z)
    const fr = frameAt(pos)
    f.set(1, 0, 0).applyQuaternion(q).addScaledVector(fr.up, -f.dot(fr.up))
    v.set(lv.x, lv.y, lv.z)
    v.addScaledVector(fr.up, -v.dot(fr.up))
    const sp = v.length()
    p.speed.push(sp)
    p.slip.push(sp > 2 ? (f.angleTo(v) * 180) / Math.PI : 0)
    p.yaw.push(w.x * fr.up.x + w.y * fr.up.y + w.z * fr.up.z)
    up.set(0, 1, 0).applyQuaternion(q)
    p.up.push(up.dot(fr.up))
  }
}

const SITE: [number, number] = [180, 20] // the flattest stretch (content/stunts.ts: Ridge Runner's run-up, facing away)
const HEADING = 5.498 + Math.PI

// (physics simulations: a few seconds each, longer on a busy machine)
describe('high-speed handling (keyboard steering)', { timeout: 30000 }, () => {
  it('slaloms at turbo without spinning out or rolling', async () => {
    const p: Probe = { slip: [], yaw: [], up: [], speed: [] }
    await simulate(
      (t) => ({ throttle: 1, turbo: true, brake: false, steer: t < 3 ? 0 : Math.floor((t - 3) / 0.9) % 2 ? -1 : 1 }),
      11,
      // (its own flat stretch since the moon's largest craters were made shallower, 2026-11-22: at SITE
      // the slalom now swings across a new crater lip; found by a scan of sites and headings)
      [160, 0],
      1,
      false,
      probeInto(p),
      HEADING + Math.PI,
    )
    const after = (a: number[]) => a.slice(3 * 60)
    const slip = after(p.slip)
    const maxSlip = Math.max(...slip)
    const spins = slip.filter((s) => s > 40).length
    const minUp = Math.min(...after(p.up))
    const minSpeed = Math.min(...after(p.speed))
    const meanSlip = slip.reduce((a, b) => a + b, 0) / slip.length
    console.log(
      `slalom: max slip ${maxSlip.toFixed(1)}°, mean ${meanSlip.toFixed(1)}°, spin steps ${spins}, min up ${minUp.toFixed(2)}, min speed ${minSpeed.toFixed(1)} m/s`,
    )
    expect(spins).toBe(0)
    expect(minUp).toBeGreaterThan(0.7)
    expect(maxSlip).toBeLessThan(20)
  })

  it('slaloms at turbo over rocky ground without spinning out or rolling', async () => {
    const p: Probe = { slip: [], yaw: [], up: [], speed: [] }
    await simulate(
      (t) => ({ throttle: 1, turbo: true, brake: false, steer: t < 3 ? 0 : Math.floor((t - 3) / 0.9) % 2 ? -1 : 1 }),
      11,
      [-30, 40],
      1,
      true,
      probeInto(p),
      0.6,
    )
    const slip = p.slip.slice(3 * 60)
    const spins = slip.filter((s) => s > 40).length
    const minUp = Math.min(...p.up.slice(3 * 60))
    console.log(`rocky slalom: max slip ${Math.max(...slip).toFixed(1)}°, spin steps ${spins}, min up ${minUp.toFixed(2)}`)
    expect(spins).toBe(0)
    expect(minUp).toBeGreaterThan(0.6)
  })

  it('settles quickly after a lane change at turbo', async () => {
    const p: Probe = { slip: [], yaw: [], up: [], speed: [] }
    await simulate(
      (t) => ({ throttle: 1, turbo: true, brake: false, steer: t > 4 && t < 4.5 ? 1 : t >= 4.5 && t < 5 ? -1 : 0 }),
      9,
      SITE,
      1,
      false,
      probeInto(p),
      HEADING,
    )
    // From when the wheel is straightened (t = 5): seconds until the yaw rate first stays under 0.1 rad/s
    // for 0.3 s; then how much bumps twitch the heading on the straight (RMS yaw rate).
    let settle = 4,
      calm = 0
    for (let k = 5 * 60; k < p.yaw.length; k++) {
      calm = Math.abs(p.yaw[k]) < 0.1 ? calm + 1 : 0
      if (calm >= 18) {
        settle = (k - 17 - 5 * 60) / 60
        break
      }
    }
    const tail = p.yaw.slice(6 * 60)
    const twitch = Math.sqrt(tail.reduce((a, b) => a + b * b, 0) / tail.length)
    const maxSlip = Math.max(...p.slip.slice(4 * 60))
    console.log(`lane change: settles in ${settle.toFixed(2)} s, twitch ${twitch.toFixed(3)} rad/s, max slip ${maxSlip.toFixed(1)}°`)
    expect(settle).toBeLessThan(0.8)
    expect(twitch).toBeLessThan(0.2) // (bumps: the same with stability control off)
    expect(maxSlip).toBeLessThan(15)
  })
})
