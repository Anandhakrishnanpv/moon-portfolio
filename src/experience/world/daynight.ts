import { create } from 'zustand'

/**
 * Day or night on the little moon (a switch: L, the button by the sound, or the touch menu). Night: the Sun gone below
 * the horizon, the ground lit by the Earth (earthshine, cool and dim) and the rover's headlights; the camera opened
 * up for it. `nightK` eases between the two (0 day, 1 night); everything that changes reads it each frame.
 */
const KEY = 'moon:night'
const saved = (() => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
})()
export const useDayNight = create<{ night: boolean; toggle: () => void }>((set) => ({
  night: saved,
  toggle: () =>
    set((s) => {
      try {
        localStorage.setItem(KEY, s.night ? '0' : '1')
      } catch {
        // (not remembered: fine)
      }
      return { night: !s.night }
    }),
}))
export const dayNight = { k: saved ? 1 : 0 }
/** Eases `k` toward the switch (call once a frame). */
export function stepDayNight(dt: number) {
  const want = useDayNight.getState().night ? 1 : 0
  dayNight.k += (want - dayNight.k) * (1 - Math.exp(-dt * 1.6))
  if (Math.abs(want - dayNight.k) < 1e-3) dayNight.k = want
}
