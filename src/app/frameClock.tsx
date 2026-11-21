import { useEffect } from 'react'
import { addEffect, useThree } from '@react-three/fiber'
import { frameTimes as ft } from './frameClockState'

/**
 * Frame time from the display, not from when our code happens to run.
 *
 * React Three Fiber measures each frame's time step by reading the clock as its frame callback starts. The
 * HUD's own frame callbacks (minimap, marker, objective) run before it and take a varying few ms, so that
 * moment wanders while the frames themselves are shown at an even rate: the physics then advanced — and
 * drew its interpolated bodies — by uneven steps (at turbo the rover moved 7–13 cm on frames that should
 * all have been 8.6), and everything following the rover juddered with it: the "shaking" at speed.
 *
 * The browser hands every frame callback the frame's own timestamp. This takes the time step from the
 * difference between those timestamps instead, for the whole scene (the clock's getDelta, which R3F calls
 * once a frame), so motion advances exactly as much as the time between the frames shown.
 */

export function FrameClock() {
  const clock = useThree((s) => s.clock)
  useEffect(() => {
    const off = addEffect((t) => void (ft.frame = t))
    const original = clock.getDelta.bind(clock)
    clock.getDelta = () => {
      if (ft.frame < 0 || ft.last < 0 || ft.frame <= ft.last) {
        ft.last = ft.frame
        return original()
      }
      const d = Math.min(0.25, (ft.frame - ft.last) / 1000)
      ft.last = ft.frame
      clock.oldTime = performance.now()
      clock.elapsedTime += d
      return d
    }
    return () => {
      off()
      clock.getDelta = original
    }
  }, [clock])
  return null
}
