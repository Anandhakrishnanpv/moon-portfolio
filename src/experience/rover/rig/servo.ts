/**
 * A servo axis: moves toward its target with limited speed and limited acceleration (a trapezoidal
 * velocity profile, as an electric actuator does), so the rover's mechanisms start, cruise and settle
 * like machinery instead of snapping or easing like a UI animation.
 */
export class Servo {
  value: number
  velocity = 0
  constructor(
    value: number,
    public maxSpeed: number, // units/s
    public maxAccel: number, // units/s²
  ) {
    this.value = value
  }

  update(target: number, dt: number) {
    const err = target - this.value
    // The fastest speed from which it can still stop at the target: v = √(2·a·|err|).
    const want = Math.sign(err) * Math.min(this.maxSpeed, Math.sqrt(2 * this.maxAccel * Math.abs(err)))
    const dv = this.maxAccel * dt
    this.velocity += Math.max(-dv, Math.min(dv, want - this.velocity))
    this.value += this.velocity * dt
    // Settle exactly when there (no endless micro-hunting).
    if (Math.abs(target - this.value) < 1e-4 && Math.abs(this.velocity) < dv) {
      this.value = target
      this.velocity = 0
    }
    return this.value
  }

  /** Close enough to the target and nearly still. */
  settled(target: number, tol = 0.01) {
    return Math.abs(target - this.value) < tol && Math.abs(this.velocity) < tol * 4
  }
}

/** Shortest signed angle from a to b (rad). */
export const angleTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
