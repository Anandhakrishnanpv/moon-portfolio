import { create } from 'zustand'
import * as THREE from 'three'
import { flag } from '../../stores/profileFlags'
import { useReveal } from '../../stores/reveal'
import { CYCLE, DAY, placeSun, T_EPOCH } from './sunClock'

/**
 * Day and night on the little moon: a clock of 10 minutes' day and 10 minutes' night (world/sunClock.ts moves the
 * Sun). Night: the Sun gone below the horizon, the ground lit by the Earth (earthshine, cool and dim) and the
 * rover's headlights; the camera opened up for it. `dayNight.k` eases from day (0) to night (1) as the Sun sets;
 * `dayNight.sun` is how much of its light is left. Everything that changes reads them each frame.
 *
 * The clock starts at the morning the sky was designed for (T_EPOCH, the Sun 13° up) when the visit begins, and
 * runs only while the game does (the pause map stops the frame loop). Nothing else moves it.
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

export const clock = {
  /** Seconds since sunrise, 0…CYCLE. */
  t: fixed ?? T_EPOCH,
  /** Held (QA). */
  held: fixed !== null,
}

if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __clock: clock }) // (QA scripts)

export const useDayNight = create<{ night: boolean }>(() => ({ night: false }))
export const dayNight = { k: 0, sun: 1, elevation: 0 }

const DEG = Math.PI / 180
/** Steps the clock and places the Sun (call once a frame). */
export function stepDayNight(dt: number) {
  if (!clock.held && useReveal.getState().started) clock.t = (clock.t + dt) % CYCLE
  const el = placeSun(clock.t)
  dayNight.elevation = el
  // One long dusk (and dawn), the two lights crossing: as the Sun goes down its last 10° the eye adapts and the
  // earthshine and headlights come up, and its own light goes over its last 3°. (The Sun was out in 3 s and the
  // night's light came up over the 20 s after it: the ground went black, then bright again — owner, 2026-12-15.)
  dayNight.sun = THREE.MathUtils.smoothstep(el, -0.3 * DEG, 3 * DEG)
  dayNight.k = 1 - THREE.MathUtils.smoothstep(el, -2 * DEG, 10 * DEG)
  const night = dayNight.k > 0.5
  if (night !== useDayNight.getState().night) useDayNight.setState({ night })
}

/** What the Sun does next, and in how many seconds, for the map. */
export const nextTurn = () => (clock.t < DAY ? { what: 'Sunset', s: DAY - clock.t } : { what: 'Sunrise', s: CYCLE - clock.t })
