import { create } from 'zustand'
import { FINDS } from '../../content/finds'

/** The places found (content/finds.ts), remembered on this device, and the one whose card is showing (its index). */
const KEY = 'moon_poto.finds'
const load = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((id) => FINDS.some((f) => f.id === id)) : []
  } catch {
    return []
  }
}
export const useFinds = create<{ found: string[]; here: number | null; arrive: (i: number | null) => void }>((set, get) => ({
  found: load(),
  here: null,
  arrive: (i) => {
    if (get().here !== i) set({ here: i })
    if (i === null || get().found.includes(FINDS[i].id)) return
    const found = [...get().found, FINDS[i].id]
    set({ found })
    try {
      localStorage.setItem(KEY, JSON.stringify(found))
    } catch {
      // (no storage: kept for this visit)
    }
  },
}))
