import { create } from 'zustand'

/** The rover's driving state the HUD shows (updated only when it visibly changes). */
interface Drive {
  speed: number // m/s, signed (negative in reverse)
  turbo: boolean
  driven: boolean // the rover has been driven at least once
  setSpeed: (v: number, turbo: boolean) => void
}
export const useDrive = create<Drive>((set, get) => ({
  speed: 0,
  turbo: false,
  driven: false,
  setSpeed: (speed, turbo) => {
    const s = get()
    const driven = s.driven || Math.abs(speed) > 0.5
    if (Math.abs(s.speed - speed) > 0.05 || s.turbo !== turbo || s.driven !== driven) set({ speed, turbo, driven })
  },
}))
