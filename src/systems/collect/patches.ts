import { create } from 'zustand'

/**
 * Which mission patches (content/patches.ts) have been found, remembered on this device, and the last find
 * for the toast (components/CollectToast.tsx).
 */
const STORAGE_KEY = 'moon_poto.patches'

function load(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'number') : []
  } catch {
    return []
  }
}

export const usePatches = create<{ found: number[]; last: number; find: (i: number) => void }>((set, get) => ({
  found: load(),
  last: 0, // (a counter: each find shows the toast again)
  find: (i) => {
    if (get().found.includes(i)) return
    const f = [...get().found, i]
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(f))
    } catch {
      // (storage unavailable: this visit only)
    }
    set({ found: f, last: get().last + 1 })
  },
}))
