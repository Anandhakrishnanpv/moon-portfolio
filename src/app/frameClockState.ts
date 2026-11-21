/** The frame clock's timestamps (app/frameClock.tsx): this frame's, and the last one measured from. */
export const frameTimes = { frame: -1, last: -1 }

/** The next frame starts a fresh measure (after a pause: the pause isn't one long time step). */
export function resetFrameClock() {
  frameTimes.last = -1
}
