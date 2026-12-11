import { create } from 'zustand'
import { PATCHES } from '../../content/patches'
import { STUNT_JUMPS } from '../../content/stunts'
import { COURSES } from '../../content/trials'
import { usePatches } from '../collect/patches'
import { useStunts } from '../stunts/stunts'
import { medals } from '../trials/trials'
import { shardsSolved, useShards } from '../shards/shards'

/**
 * Rewards: paint jobs for the rover, unlocked by playing — trial medals, stunt jumps, mission patches —
 * chosen in the garage (components/Garage.tsx). Which one is on, and which unlocks have been announced,
 * are remembered on this device.
 */
export interface Progress {
  medals: (string | null)[]
  stunts: number
  patches: number
  /** Moon Shards levels aligned (components/Shards.tsx). */
  shards: number
}
export interface Paint {
  id: string
  name: string
  color: string
  metal: number
  rough: number
  how: string
  unlocked: (p: Progress) => boolean
}

const rank = (m: string | null) => (m === 'gold' ? 3 : m === 'silver' ? 2 : m === 'bronze' ? 1 : 0)
export const PAINTS: Paint[] = [
  { id: 'white', name: 'Moon White', color: '#dcd8ce', metal: 0, rough: 0.46, how: 'Standard issue', unlocked: () => true },
  {
    id: 'orange',
    name: 'Apollo Orange',
    color: '#d8742a',
    metal: 0,
    rough: 0.42,
    how: 'Land 6 stunt jumps',
    unlocked: (p) => p.medals.some(Boolean) || p.stunts >= 6,
  },
  { id: 'red', name: 'Stunt Red', color: '#b5302a', metal: 0.1, rough: 0.38, how: 'Land 3 stunt jumps', unlocked: (p) => p.stunts >= 3 },
  { id: 'blue', name: 'Midnight Blue', color: '#1f3460', metal: 0.2, rough: 0.36, how: 'Find 6 mission patches', unlocked: (p) => p.patches >= 6 },
  {
    id: 'silver',
    name: 'Ghost Silver',
    color: '#a7afb9',
    metal: 0.85,
    rough: 0.3,
    how: 'Silver or better on every course',
    unlocked: (p) => p.medals.every((m) => rank(m) >= 2),
  },
  {
    id: 'gold',
    name: 'Gold Rush',
    color: '#caa04a',
    metal: 0.9,
    rough: 0.28,
    how: 'Gold on every course',
    unlocked: (p) => p.medals.every((m) => rank(m) >= 3),
  },
  {
    id: 'black',
    name: 'Eclipse Black',
    color: '#1b1c20',
    metal: 0.3,
    rough: 0.34,
    how: `Find all ${PATCHES.length} mission patches`,
    unlocked: (p) => p.patches >= PATCHES.length,
  },
  { id: 'teal', name: 'Shard Teal', color: '#2f6f73', metal: 0.25, rough: 0.34, how: 'Align 5 Moon Shards', unlocked: (p) => p.shards >= 5 },
  {
    id: 'starlight',
    name: 'Starlight',
    color: '#c9d4e8',
    metal: 0.95,
    rough: 0.18,
    how: 'Align all 10 Moon Shards',
    unlocked: (p) => p.shards >= 10,
  },
]

export function progress(): Progress {
  return { medals: medals(), stunts: useStunts.getState().done.length, patches: usePatches.getState().found.length, shards: shardsSolved(useShards.getState().best) }
}
export const TOTALS = { courses: COURSES.length, stunts: STUNT_JUMPS.length, patches: PATCHES.length }

const KEY = 'moon_poto.rewards'
function load(): { paint: string; seen: string[] } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (v && typeof v.paint === 'string' && Array.isArray(v.seen)) return v
  } catch {
    // (no storage)
  }
  return { paint: 'white', seen: [] }
}

export const useRewards = create<{
  paint: string
  seen: string[]
  open: boolean
  choose: (id: string) => void
  see: (ids: string[]) => void
  setOpen: (o: boolean) => void
}>((set, get) => ({
  ...load(),
  open: false,
  choose: (id) => {
    set({ paint: id })
    save(get())
  },
  see: (ids) => {
    set({ seen: [...new Set([...get().seen, ...ids])] })
    save(get())
  },
  setOpen: (open) => set({ open }),
}))
function save(s: { paint: string; seen: string[] }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ paint: s.paint, seen: s.seen }))
  } catch {
    // (no storage)
  }
}
