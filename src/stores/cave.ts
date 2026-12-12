import { create } from 'zustand'

/**
 * Where the player is with respect to the caves (experience/cave/): up on the surface, going down the lift,
 * below, or coming back up. The caves are loaded and drawn only from 'down' to 'up' (Experience.tsx).
 * `built` is how much of them is built (0…1) and `ready` once all of it is, with its rock solid.
 */
export type CavePhase = 'surface' | 'down' | 'below' | 'up'
export const useCave = create<{ phase: CavePhase; built: number; ready: boolean; black: boolean; onLift: number }>(() => ({
  phase: 'surface',
  built: 0,
  ready: false,
  black: false,
  onLift: 0,
}))
