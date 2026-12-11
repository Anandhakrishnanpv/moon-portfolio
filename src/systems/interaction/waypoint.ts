import { create } from 'zustand'
import { STATIONS } from '../../content/stations'

/**
 * The waypoint: which station to go to next. The stations are visited in their order (content/stations.ts
 * — the lander's "Building our portfolio" first, then About, Skills, …); one counts as reached when the
 * rover drives into its ring. The next waypoint is the first one not yet reached (remembered on this
 * device), or none once all are. The HUD points to it, the ground shows the way, its beacon turns gold,
 * and autodrive (Q) drives there.
 */
const STORAGE_KEY = 'moon_poto.reached.v2' // (v2, 2026-12-11: the story's repairs — progress from the résumé tour starts over)

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

interface WaypointState {
  reached: string[]
  /** Index (in STATIONS) of the next station to visit, or −1 when every one has been reached. */
  next: number
  reach: (id: string) => void
  reset: () => void
}

const nextOf = (reached: string[]) => STATIONS.findIndex((s) => !reached.includes(s.id))

export const useWaypoint = create<WaypointState>((set, get) => {
  const reached = load()
  return {
    reached,
    next: nextOf(reached),
    reach: (id) => {
      const s = get()
      if (s.reached.includes(id)) return
      const r = [...s.reached, id]
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(r))
      } catch {
        // (storage unavailable: this visit only)
      }
      set({ reached: r, next: nextOf(r) })
    },
    reset: () => {
      try {
        localStorage.removeItem(STORAGE_KEY)
      } catch {
        // (storage unavailable)
      }
      set({ reached: [], next: 0 })
    },
  }
})
