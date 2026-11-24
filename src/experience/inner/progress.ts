import { create } from 'zustand'
import type { GateId } from './plan'

/**
 * The Hollow Moon's progress (inner/plan.ts GATES, PROGRESSION): which gates are open and which chambers
 * have been seen, kept in localStorage. `note` is the last message for the HUD (components/HollowToast.tsx).
 */
type Progress = {
  open: GateId[]
  seen: string[]
  note: { id: number; title: string; text: string } | null
  openGate: (g: GateId, title: string, text: string) => void
  see: (key: string) => void
  say: (title: string, text: string) => void
}
const KEY = 'moon_poto.hollow.v1'
function load(): { open: GateId[]; seen: string[] } {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const v = JSON.parse(raw)
      return { open: Array.isArray(v.open) ? v.open : [], seen: Array.isArray(v.seen) ? v.seen : [] }
    }
  } catch {
    /* (private mode, blocked storage: start fresh) */
  }
  return { open: [], seen: [] }
}
function save(s: { open: GateId[]; seen: string[] }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ open: s.open, seen: s.seen }))
  } catch {
    /* (not saved: fine) */
  }
}
let noteId = 0
export const useHollow = create<Progress>((set, get) => ({
  ...load(),
  note: null,
  openGate(g, title, text) {
    if (get().open.includes(g)) return
    const open = [...get().open, g]
    set({ open, note: { id: ++noteId, title, text } })
    save({ open, seen: get().seen })
  },
  see(key) {
    if (get().seen.includes(key)) return
    const seen = [...get().seen, key]
    set({ seen })
    save({ open: get().open, seen })
  },
  say(title, text) {
    set({ note: { id: ++noteId, title, text } })
  },
}))
export const gateOpen = (g: GateId) => useHollow.getState().open.includes(g)
