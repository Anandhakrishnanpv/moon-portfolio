import { create } from 'zustand'

/** Live world state other parts of the UI read (loading progress, chunk counts). */
interface World {
  terrainProgress: number
  chunks: number
  setTerrain: (p: number, n: number) => void
  /** Models and textures: percent loaded, and whether any are still loading (set by Game.tsx). */
  assetProgress: number
  assetsActive: boolean
  setAssets: (progress: number, active: boolean) => void
}
export const useWorld = create<World>((set, get) => ({
  terrainProgress: 0,
  chunks: 0,
  assetProgress: 0,
  assetsActive: true,
  setAssets: (assetProgress, assetsActive) => set({ assetProgress, assetsActive }),
  setTerrain: (p, n) => {
    const s = get()
    if (Math.abs(s.terrainProgress - p) > 0.01 || s.chunks !== n) set({ terrainProgress: p, chunks: n })
  },
}))
