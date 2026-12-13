import { create } from 'zustand'
import * as THREE from 'three'
import { flag } from '../../stores/profileFlags'
import { useReveal } from '../../stores/reveal'
import { CYCLE, DAY, placeSun, T_EPOCH } from './sunClock'

/**
 * Day and night on the little moon: a clock of 10 minutes' day and 10 minutes' night (world/sunClock.ts moves the
 * Sun). Night: the Sun gone below the horizon, the ground lit by the Earth (earthshine, cool and dim) and the
 * rover's headlights; the camera opened up for it. `dayNight.k` eases from day (0) to night (1) as the Sun sets;
 * `dayNight.sun` is how much of the Sun's disc is above the horizon. Everything that changes reads them each frame.
 *
 * The clock starts at the morning the sky was designed for (T_EPOCH, the Sun 13° up) when the visit begins, and
 * runs only while the game does (the pause map stops the frame loop). L (or the menu's tile) speeds time on to
 * the next dusk or dawn: a time-lapse of a few seconds, not a cut.
 *
 * For QA: `?x=day` holds the designed morning, `?x=night` holds midnight; `?clock=s` holds the clock at s
 * seconds after sunrise (0…1200).
 */
const fixed = (() => {
  if (typeof location === 'undefined') return null
  const c = new URLSearchParams(location.search).get('clock')
  if (c !== null && Number.isFinite(+c)) return ((+c % CYCLE) + CYCLE) % CYCLE
  if (flag('night')) return DAY + (CYCLE - DAY) / 2
  if (flag('day')) return T_EPOCH
  return null
})()

/** How fast the time-lapse runs (game seconds per real second). */
const LAPSE = 90

export const clock = {
  /** Seconds since sunrise, 0…CYCLE. */
  t: fixed ?? T_EPOCH,
  /** Where a time-lapse is going (seconds since sunrise), or −1. */
  to: -1,
  /** Held (QA). */
  held: fixed !== null,
}

if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __clock: clock }) // (QA scripts)

export const useDayNight = create<{ night: boolean; toggle: () => void }>((set) => ({
  night: false,
  // Time-lapse on to the next dusk (by day) or dawn (by night).
  toggle: () => {
    if (clock.held) return
    // (dusk already under way: on to the dawn)
    clock.to = useDayNight.getState().night || (clock.t > DAY - 20 && clock.t < CYCLE - 20) ? CYCLE - 8 : DAY - 12
    set((s) => s)
  },
}))
export const dayNight = { k: 0, sun: 1, elevation: 0 }

const DEG = Math.PI / 180
/** Steps the clock and places the Sun (call once a frame). */
export function stepDayNight(dt: number) {
  if (!clock.held && useReveal.getState().started) {
    if (clock.to >= 0) {
      const left = (clock.to - clock.t + CYCLE) % CYCLE
      const step = Math.min(left, dt * LAPSE)
      clock.t = (clock.t + step) % CYCLE
      if (left - step < 1e-3) clock.to = -1
    } else clock.t = (clock.t + dt) % CYCLE
  }
  const el = placeSun(clock.t)
  dayNight.elevation = el
  // The disc (0.54° across) sinking behind the horizon; then the eye (the camera) adapting to the earthlit dark
  // over the next few degrees (~20 s).
  dayNight.sun = THREE.MathUtils.smoothstep(el, -0.3 * DEG, 0.3 * DEG)
  dayNight.k = 1 - THREE.MathUtils.smoothstep(el, -4.5 * DEG, 0.6 * DEG)
  const night = dayNight.k > 0.5
  if (night !== useDayNight.getState().night) useDayNight.setState({ night })
}

/** Seconds until the next sunset (by day) or sunrise (by night), for the map. */
export function untilTurn() {
  const t = clock.t
  if (useDayNight.getState().night) return t > DAY ? CYCLE - t : 0
  return t < DAY ? DAY - t : 0
}
