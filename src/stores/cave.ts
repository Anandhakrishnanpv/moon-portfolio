import { create } from 'zustand'

/**
 * Where the player is with respect to the caves (experience/cave/): up on the surface, going down the lift,
 * below, or coming back up. The caves are loaded and drawn only from 'down' to 'up' (Experience.tsx).
 * `built` is how much of them is built (0…1) and `ready` once all of it is, with its rock solid. The ride
 * between is the lift (cave/lift.ts): one shot, no black.
 */
export type CavePhase = 'surface' | 'down' | 'below' | 'up'
export const useCave = create<{
  phase: CavePhase
  built: number
  ready: boolean
  /** The caves' layout has loaded (the lift's cave side can be drawn). */
  layout: boolean
  /** The ride (cave/lift.ts): how far down it is (0…1 of the way), and whether the lift waits for E below. */
  depth: number
  liftHere: boolean
  /** Which way down the lift is on: the cave's mouth, or the Crack (the mini workers' temple: cave/lift.ts). */
  gate: 'mouth' | 'crack'
}>(() => ({
  phase: 'surface',
  built: 0,
  ready: false,
  layout: false,
  depth: 0,
  liftHere: false,
  gate: 'mouth',
}))
