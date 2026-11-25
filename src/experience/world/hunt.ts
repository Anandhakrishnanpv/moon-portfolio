import { create } from 'zustand'

/**
 * Being hunted (inner/MatronHunt.tsx), shared with what answers to it: the lights, the headlamp, the picture, the
 * scares (inner/Scares.tsx) and the overlay (components/HorrorOverlay.tsx).
 */
export const hunt = {
  mode: 'away' as 'away' | 'stalk' | 'alert' | 'chase' | 'search' | 'caught',
  /** how near she is (0 far … 1 on you) and how hard the chase is */
  near: 0,
  chase: 0,
  /** lights fail by this much now (0…1) */
  fail: 0,
  /** seconds in which nothing may happen (after a death, a scare) */
  grace: 45,
}
/** The overlay: black (0…1), the edges (0…1), words. */
export const useHunt = create<{ black: number; vein: number; text: string; small: string }>(() => ({ black: 0, vein: 0, text: '', small: '' }))
