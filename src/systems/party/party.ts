import { create } from 'zustand'
import { PATCHES } from '../../content/patches'
import { usePatches } from '../collect/patches'
import { PARTY_SONG, playPartySong, stopPartySong } from '../audio/partySong'
import { radioDuck } from '../audio/radio'

/**
 * The alien party (experience/collect/AlienParty.tsx, components/PartyBanner.tsx): when the last of the twelve
 * mission patches is picked up, ten of the moon's locals pop up out of the ground in front of the rover and belly
 * dance to a festival song (systems/audio/partySong.ts), then bow and go. Once all twelve are found it can be seen
 * again from the pause menu. `run` counts parties (each a fresh one); `t0` is when this one began (performance.now).
 */
export const PARTY_LENGTH = PARTY_SONG + 1 // s

export const useParty = create<{ run: number; on: boolean; t0: number; start: () => void; stop: () => void }>((set, get) => ({
  run: 0,
  on: false,
  t0: 0,
  start: () => {
    playPartySong()
    radioDuck(true) // (the radio steps aside for the party's song)
    set({ run: get().run + 1, on: true, t0: performance.now() })
  },
  stop: () => {
    if (!get().on) return
    stopPartySong()
    radioDuck(false)
    set({ on: false })
  },
}))

/** Seconds into the party now. */
export const partyTime = () => (performance.now() - useParty.getState().t0) / 1000

export const allPatches = () => usePatches.getState().found.length >= PATCHES.length

// The twelfth patch starts it (after the "every patch found" card has had a moment).
let had = usePatches.getState().found.length
usePatches.subscribe((s) => {
  const n = s.found.length
  if (had < PATCHES.length && n >= PATCHES.length) setTimeout(() => useParty.getState().start(), 2200)
  had = n
})

if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __party: () => useParty.getState().start() }) // (QA)
