import { create } from 'zustand'

/** Live world state other parts of the UI read (loading progress, chunk counts). */
interface World {
  terrainProgress: number
  chunks: number
  setTerrain: (p: number, n: number) => void
}
export const useWorld = create<World>((set, get) => ({
  terrainProgress: 0,
  chunks: 0,
  setTerrain: (p, n) => {
    const s = get()
    if (Math.abs(s.terrainProgress - p) > 0.01 || s.chunks !== n) set({ terrainProgress: p, chunks: n })
  },
}))
