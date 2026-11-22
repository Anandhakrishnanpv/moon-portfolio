import * as THREE from 'three'
import { Servo, angleTo } from './servo'

/**
 * The rover's mechanisms as small behaviours: pure logic over angles in the rover's own frame (no scene
 * graph), so they can be tested headlessly. RigAnimator.ts applies them to the model's pivots.
 *
 * A direction in the rover frame (+x forward, +y up, +z right) is an Aim: azimuth counter-clockwise from
 * +x seen from above (toward −z, the rover's left), elevation above the rover's deck plane.
 */
export interface Aim {
  az: number
  el: number
}
export const toAim = (v: THREE.Vector3): Aim => ({ az: Math.atan2(-v.z, v.x), el: Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)) })
export const fromAim = (a: Aim, out = new THREE.Vector3()) => out.set(Math.cos(a.el) * Math.cos(a.az), Math.sin(a.el), -Math.cos(a.el) * Math.sin(a.az))

type Rng = () => number
const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng()
const deg = THREE.MathUtils.degToRad

// ── High-gain antenna ──────────────────────────────────────────────────────────────────────────────
export type DishMode = 'search' | 'acquire' | 'track'

/**
 * The high-gain dish. Its job, as on the Apollo rover, is to point at Earth for the TV and voice link,
 * and that only works when the rover has stopped. So while driving it sweeps the sky, searching; once
 * stopped it makes a few more search sweeps, then slews onto Earth and holds it, nudging to keep the
 * lock as the rover settles.
 */
export class DishBrain {
  mode: DishMode = 'search'
  readonly az: Servo
  readonly el: Servo
  private target: Aim
  private dwell = 0
  private stopped = 0
  private sweeps = 0
  private t = 0
  /**
   * The lowest elevation the bowl may have at an azimuth without striking the seated astronaut or the seat
   * (RigAnimator.ts works it out from the bowl's own geometry). The dish never aims lower there, and on the
   * way between two aims it first rises clear of everything it would pass over, then turns, then settles —
   * as a real antenna's controller keeps out of its keep-out zones.
   */
  minEl: (az: number) => number = () => deg(8)
  constructor(
    rest: Aim,
    private rng: Rng = Math.random,
  ) {
    this.az = new Servo(rest.az, 0.6, 0.9)
    this.el = new Servo(rest.el, 0.4, 0.7)
    this.target = { ...rest }
  }

  /** `earth`: unit vector to Earth in the rover frame. Returns the dish's boresight aim. */
  update(dt: number, earth: THREE.Vector3, speed: number): Aim {
    this.t += dt
    const moving = Math.abs(speed) > 0.3
    this.stopped = moving ? 0 : this.stopped + dt
    const e = toAim(earth)
    const earthUsable = e.el > Math.max(deg(8), this.minEl(e.az)) // (lower, the deck and the astronaut are in the way)

    if (moving && this.mode !== 'search') {
      this.mode = 'search'
      this.sweeps = 0
    }
    if (this.mode === 'search' && !moving && this.stopped > 1.5 && this.sweeps >= 3 && earthUsable) this.mode = 'acquire'

    if (this.mode === 'search') {
      const slow = moving ? 0.55 : 1 // smaller, slower sweeps while bouncing along
      this.az.maxSpeed = 0.6 * slow
      this.el.maxSpeed = 0.4 * slow
      if (this.az.settled(this.target.az, 0.02) && this.el.settled(this.target.el, 0.02)) {
        this.dwell -= dt
        if (this.dwell <= 0) {
          const step = between(this.rng, 0.5, 2.2) * (this.rng() < 0.5 ? -1 : 1) * slow
          this.target = { az: this.az.value + step, el: deg(between(this.rng, 15, 70)) }
          this.dwell = between(this.rng, 0.3, 1.2)
          this.sweeps++
        }
      }
    } else {
      // Acquire, then track: the target is Earth, with a faint dither as the servo loop holds the lock.
      this.az.maxSpeed = 0.6
      this.el.maxSpeed = 0.4
      const dither = this.mode === 'track' ? deg(0.12) : 0
      this.target = {
        az: this.az.value + angleTo(this.az.value, e.az) + dither * Math.sin(this.t * 0.7),
        el: e.el + dither * Math.sin(this.t * 0.53 + 1),
      }
      if (this.mode === 'acquire' && this.az.settled(this.target.az, deg(0.5)) && this.el.settled(this.target.el, deg(0.5))) this.mode = 'track'
    }
    this.target.el = THREE.MathUtils.clamp(Math.max(this.target.el, this.minEl(this.target.az)), deg(8), deg(85))
    // The way there: the clearance needed over every azimuth it will sweep through.
    const span = angleTo(this.az.value, this.target.az)
    let need = 0
    for (let i = 0; i <= 12; i++) need = Math.max(need, this.minEl(this.az.value + (span * i) / 12))
    if (this.el.value < need - deg(1)) {
      // Too low to pass: hold the azimuth and rise first.
      return { az: this.az.update(this.az.value, dt), el: this.el.update(Math.min(deg(85), Math.max(this.target.el, need)), dt) }
    }
    return { az: this.az.update(this.target.az, dt), el: this.el.update(Math.max(this.target.el, need * (Math.abs(span) > deg(2) ? 1 : 0)), dt) }
  }
}

// ── Front camera mast ──────────────────────────────────────────────────────────────────────────────
export interface PointOfInterest {
  key: string
  at: THREE.Vector3 // in the rover frame, relative to the camera head (m)
}

/** How far the mast camera pans either side of straight ahead (rad, ≈80°). It was ±2.4 (137°): the head ended
 * up looking back over the astronaut, which read as broken. */
const PAN_LIMIT = 1.4

/**
 * The stereo camera on the front mast: a robotic eye. It pans and tilts to a new spot, holds still to
 * "observe" (as a survey camera must, for sharp frames), then moves on. Parked, it looks all around and
 * turns to study nearby boulders, each once; driving, it watches the way ahead and glances into turns.
 */
export class MastBrain {
  readonly pan = new Servo(0, 1.3, 3)
  readonly tilt = new Servo(0, 0.8, 2)
  private target = { pan: 0, tilt: 0 }
  private dwell = 1
  readonly studied = new Set<string>()
  studying: string | null = null
  constructor(private rng: Rng = Math.random) {}

  /** `steer`: −1…1 (left positive). `pois`: candidates near the rover (asked for only when choosing). */
  update(dt: number, speed: number, steer: number, pois: () => PointOfInterest[]) {
    const driving = Math.abs(speed) > 0.6
    if (this.pan.settled(this.target.pan, 0.02) && this.tilt.settled(this.target.tilt, 0.02)) this.dwell -= dt
    // Driving cuts a long look short.
    if (driving && this.studying) this.dwell = Math.min(this.dwell, 0.3)
    if (this.dwell <= 0) this.pick(driving, steer, speed, pois)
    return { pan: this.pan.update(this.target.pan, dt), tilt: this.tilt.update(this.target.tilt, dt) }
  }

  private pick(driving: boolean, steer: number, speed: number, pois: () => PointOfInterest[]) {
    const r = this.rng
    this.studying = null
    if (driving) {
      // The way ahead (behind when reversing), leaning into the turn.
      const ahead = speed < 0 ? Math.PI : 0
      this.target = { pan: THREE.MathUtils.clamp(ahead + steer * 0.55 + between(r, -0.25, 0.25), -PAN_LIMIT, PAN_LIMIT), tilt: between(r, -0.14, 0.02) }
      this.dwell = between(r, 0.4, 1.4)
      return
    }
    const fresh = pois().filter((p) => !this.studied.has(p.key))
    if (fresh.length && r() < 0.45) {
      const p = fresh[Math.floor(r() * fresh.length)]
      this.studied.add(p.key)
      this.studying = p.key
      this.target = {
        pan: THREE.MathUtils.clamp(Math.atan2(-p.at.z, p.at.x), -PAN_LIMIT, PAN_LIMIT),
        tilt: THREE.MathUtils.clamp(Math.atan2(p.at.y, Math.hypot(p.at.x, p.at.z)), -0.5, 0.3),
      }
      this.dwell = between(r, 2, 3.5)
      return
    }
    this.target = { pan: between(r, -PAN_LIMIT * 0.9, PAN_LIMIT * 0.9), tilt: between(r, -0.3, 0.12) }
    this.dwell = between(r, 0.6, 2.4)
  }
}

// ── Astronaut's hands ──────────────────────────────────────────────────────────────────────────────
/**
 * The astronaut's hands on the control console: the wrists turn and roll with the steering and press
 * forward or ease back with the throttle and brake, through a short lag (a gloved hand in a pressurised
 * suit moves deliberately), with a slow, slight drift at rest.
 */
export class HandsBrain {
  private steer = 0
  private throttle = 0
  private t = 0
  update(dt: number, steer: number, throttle: number) {
    this.t += dt
    const k = 1 - Math.exp(-dt / 0.18)
    this.steer += (steer - this.steer) * k
    this.throttle += (throttle - this.throttle) * k
    const idle = Math.sin(this.t * 0.9) * deg(0.6)
    return {
      yaw: this.steer * deg(11), // turn toward the steering
      roll: this.steer * deg(9),
      pitch: -this.throttle * deg(8) + idle, // fingers press forward to drive, ease back to brake
    }
  }
}
