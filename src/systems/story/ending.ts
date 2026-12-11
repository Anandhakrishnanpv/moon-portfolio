import * as THREE from 'three'
import { create } from 'zustand'
import { STATIONS } from '../../content/stations'
import { useRepairs } from './repairs'

/**
 * The story's ending (content/story.ts): with every station repaired, Earth answers and ECHO sends you to your ship —
 * the rocket by the Relay Tower (experience/rocket/Rocket.tsx). Press E beside it to board: the launch plays (the
 * rocket's engines lit, a camera on the ground watching it climb, ECHO counting down), then the closing card
 * (components/Ending.tsx). "Keep exploring" stands the rocket back on its legs and hands the rover back.
 *
 *  - phase 'launch': `t0` is when boarding began (performance.now()); the launch runs LAUNCH_S seconds;
 *  - phase 'end': the closing card is up.
 */
export const BOARD_DIST = 22 // m from the rocket's feet
export const LAUNCH_S = 16
export const IGNITION_S = 5.5 // s after boarding: the engines light (after the countdown)

export const useEnding = create<{ phase: 'idle' | 'launch' | 'end'; t0: number; resets: number }>(() => ({ phase: 'idle', t0: 0, resets: 0 }))
/** Where the ship stands (its feet; set by experience/rocket/Rocket.tsx), for the guide once Earth answers. */
export const ship = { pos: new THREE.Vector3(), ready: false }
export const allRepaired = () => useRepairs.getState().done.length >= STATIONS.length
export const launchTime = () => (performance.now() - useEnding.getState().t0) / 1000
export function board() {
  if (useEnding.getState().phase !== 'idle' || !allRepaired()) return
  useEnding.setState({ phase: 'launch', t0: performance.now() })
}
/** After the card: the rocket stands on its pad again (Rocket.tsx watches `resets`), the rover is yours. */
export function keepExploring() {
  useEnding.setState((s) => ({ phase: 'idle', resets: s.resets + 1 }))
}
if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __ending: useEnding, __board: () => useEnding.setState({ phase: 'launch', t0: performance.now() }) }) // (QA)
