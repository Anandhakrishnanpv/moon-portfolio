import { create } from 'zustand'

/** Where the opening is: assets loading, the holographic reveal running, or the world handed over. */
export type RevealStage = 'loading' | 'reveal' | 'done'
interface Reveal {
  stage: RevealStage
  setStage: (s: RevealStage) => void
}
export const useReveal = create<Reveal>((set) => ({
  stage: 'loading',
  setStage: (stage) => set({ stage }),
}))
