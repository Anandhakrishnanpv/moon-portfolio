import { create } from 'zustand'
import { sfx } from '../audio/sfx'

/**
 * Achievements: the moon's goals, earned by playing and remembered on this device. The game menu's Progress tab
 * lists them (components/GameMenu.tsx), with the completion and the rocket liveries they unlock; a comic toast
 * announces each (components/ProgressDirector.tsx), which also watches the game's own stores for most of them.
 * The rocket earns its own (experience/rocket/Rocket.tsx).
 */
export interface Achievement {
  id: string
  title: string
  how: string
}
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-signal', title: 'First Contact', how: 'Reach your first station signal' },
  { id: 'all-signals', title: 'Signal Hunter', how: 'Reach every station on the moon' },
  { id: 'first-patch', title: 'Finders Keepers', how: 'Find a hidden mission patch' },
  { id: 'half-patches', title: 'Patch Collector', how: 'Find 6 mission patches' },
  { id: 'all-patches', title: 'Every Last Patch', how: 'Find all 12 mission patches' },
  { id: 'first-stunt', title: 'Airtime', how: 'Land a stunt jump' },
  { id: 'all-stunts', title: 'Stunt Master', how: 'Land all 5 stunt jumps' },
  { id: 'liftoff', title: 'Lift-Off', how: 'Fly the rocket off its pad' },
  { id: 'high-flyer', title: 'High Flyer', how: 'Climb 1 km above the moon' },
  { id: 'soft-landing', title: 'Feather Touch', how: 'Land the rocket gently after a real flight' },
  { id: 'docked', title: 'Welcome Aboard', how: "Fly into the mothership's hangar" },
  { id: 'pinpoint', title: 'Pinpoint', how: 'Land the rocket on one of the three landing pads' },
  { id: 'orbit', title: 'The Long View', how: 'Scroll up from the rover all the way back to orbit' },
  { id: 'photo', title: 'Say Cheese', how: 'Save a photo in photo mode (P)' },
]

/** The rocket's liveries: the colours of its hull, bands and fins, each unlocked by an achievement. */
export interface Livery {
  id: string
  name: string
  need: string | null // an achievement's id
  cream: number
  ink: number
  yellow: number
  coral: number
}
export const LIVERIES: Livery[] = [
  { id: 'classic', name: 'Classic', need: null, cream: 0xf2ead6, ink: 0x1a1d2b, yellow: 0xffc93a, coral: 0xff5b4a },
  { id: 'midnight', name: 'Midnight', need: 'all-signals', cream: 0x1f2436, ink: 0x0d0f18, yellow: 0x2fd8c4, coral: 0x5b7cff },
  { id: 'pop', name: 'Pop Art', need: 'all-stunts', cream: 0xffd23f, ink: 0x10111b, yellow: 0xff4f9a, coral: 0x2fd8c4 },
  { id: 'gold', name: 'Gold Foil', need: 'docked', cream: 0xd8b25a, ink: 0x2a1c10, yellow: 0xf7f0dd, coral: 0xb8321f },
]

const KEY = 'moon_poto.achievements'
const load = (): { earned: string[]; livery: string } => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (v && Array.isArray(v.earned)) return { earned: v.earned.filter((x: unknown) => typeof x === 'string'), livery: typeof v.livery === 'string' ? v.livery : 'classic' }
  } catch {
    // (no storage)
  }
  return { earned: [], livery: 'classic' }
}

export const useAchievements = create<{
  earned: string[]
  livery: string
  /** the latest earned, for the toast */
  toast: { id: string; key: number } | null
  setLivery: (id: string) => void
}>((set) => ({
  ...load(),
  toast: null,
  setLivery: (livery) => {
    set({ livery })
    save()
  },
}))
function save() {
  const { earned, livery } = useAchievements.getState()
  try {
    localStorage.setItem(KEY, JSON.stringify({ earned, livery }))
  } catch {
    // (no storage)
  }
}

let toastKey = 0
/** Earns an achievement (once): saved, announced. */
export function earn(id: string) {
  const s = useAchievements.getState()
  if (s.earned.includes(id) || !ACHIEVEMENTS.some((a) => a.id === id)) return
  useAchievements.setState({ earned: [...s.earned, id], toast: { id, key: ++toastKey } })
  save()
  sfx('chime') // (the toast is the word for it: components/ProgressDirector.tsx)
}

export const completion = (earned: string[]) => Math.round((earned.length / ACHIEVEMENTS.length) * 100)
export const liveryUnlocked = (l: Livery, earned: string[]) => !l.need || earned.includes(l.need)
