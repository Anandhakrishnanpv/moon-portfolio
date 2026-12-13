import { create } from 'zustand'

/**
 * The Deep's puzzle (experience/cave/maze.ts): which of the three keystones are awake (the veils over the Heart's
 * ways in fall when all are), and the line the Heart's message is on (its captions: components/CaveCaption.tsx).
 * Kept for the visit to the site: come back up and down again and what you woke stays awake.
 */
export const useMaze = create<{
  awake: [boolean, boolean, boolean]
  /** A caption under the picture (a keystone waking, the message), or null. */
  caption: string | null
  /** At the hologram, the message not playing: E plays it (again). */
  holoHere: boolean
  /** At a Moon-myth set (cave/MythSets.tsx): which myth (content/moonMyths.ts), its plaque on screen; or null. */
  lore: number | null
  wake: (i: number) => void
}>((set, get) => ({
  awake: [false, false, false],
  caption: null,
  holoHere: false,
  lore: null,
  wake: (i) => {
    const a = [...get().awake] as [boolean, boolean, boolean]
    a[i] = true
    set({ awake: a })
  },
}))

export const allAwake = (a: readonly boolean[]) => a.every(Boolean)
