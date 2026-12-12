import { create } from 'zustand'

/**
 * Which rover the player drives: the crewed buggy (rover/Rover.tsx) or, on key 2, the Perseverance-class
 * science rover (rover/PercyRide.tsx). Only the look changes: both ride the same chassis and the same
 * six-wheel vehicle (rover/vehicle.ts), so the controls and the handling are the same.
 */
export type Ride = 'buggy' | 'percy'

export const useRide = create<{ ride: Ride; toggle: () => void }>((set, get) => ({
  ride: 'buggy',
  toggle: () => set({ ride: get().ride === 'buggy' ? 'percy' : 'buggy' }),
}))
