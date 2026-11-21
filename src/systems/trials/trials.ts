import { create } from 'zustand'
import { COURSES, medalFor, type Medal } from '../../content/trials'

/**
 * Time trials (content/trials.ts; run by experience/trials/Trials.tsx): which course is on and where in
 * it the player is, and each course's best — time, splits and the ghost of that run (positions and
 * headings every 0.1 s) — remembered on this device.
 */
const STORAGE_KEY = 'moon_poto.trials'

export interface Best {
  time: number
  splits: number[]
  /** x, y, z, fx, fy, fz every GHOST_DT s (world position and heading), rounded to cm. */
  ghost: number[]
}
export const GHOST_DT = 0.1

function load(): Record<string, Best> {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export type Phase = 'idle' | 'countdown' | 'running'

interface TrialState {
  course: number // −1: none
  phase: Phase
  /** Index of the next gate to pass (gates.length: the finish, back at the first). */
  gate: number
  /** When the countdown ended (s, the scene's clock), and the splits so far. */
  start: number
  countdownEnd: number
  splits: number[]
  /** The last gate's split against the best (s; + slower), shown a moment. */
  delta: { value: number; at: number } | null
  best: Record<string, Best>
  begin: (course: number, now: number) => void
  go: (now: number) => void
  pass: (now: number) => void
  stop: () => void
  record: (course: number, best: Best) => void
}

export const useTrials = create<TrialState>((set, get) => ({
  course: -1,
  phase: 'idle',
  gate: 1,
  start: 0,
  countdownEnd: 0,
  splits: [],
  delta: null,
  best: load(),
  begin: (course, now) => set({ course, phase: 'countdown', gate: 1, splits: [], delta: null, countdownEnd: now + 3 }),
  go: (now) => set({ phase: 'running', start: now }),
  pass: (now) => {
    const s = get()
    const c = COURSES[s.course]
    const t = now - s.start
    const prev = s.best[c.id]?.splits[s.splits.length]
    set({ splits: [...s.splits, t], gate: s.gate + 1, delta: prev !== undefined ? { value: t - prev, at: now } : null })
  },
  stop: () => set({ course: -1, phase: 'idle', gate: 1, splits: [], delta: null }),
  record: (course, best) => {
    const all = { ...get().best, [COURSES[course].id]: best }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
    } catch {
      // (storage full or unavailable: this visit only)
    }
    set({ best: all })
  },
}))

/** The best medal earned on each course (for the rewards). */
export function medals(): Medal[] {
  const b = useTrials.getState().best
  return COURSES.map((c) => (b[c.id] ? medalFor(c, b[c.id].time) : null))
}
