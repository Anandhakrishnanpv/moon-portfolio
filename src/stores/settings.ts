import { create } from 'zustand'
import { GPU } from '../app/gpu'

/** App-wide settings (quality presets, debug overlay, cinematic sky) — one small store. */
export type Quality = 'low' | 'medium' | 'high'
interface Settings {
  quality: Quality
  debug: boolean
  setQuality: (q: Quality) => void
  toggleDebug: () => void
}
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const urlDebug = params.has('debug') || import.meta.env.DEV
const urlQuality = params.get('quality')

/**
 * What each preset changes (measured on the reference GPU in docs/PERFORMANCE.md). MSAA is fixed when the
 * WebGL context is created, so changing the preset remounts the canvas.
 */
export const PRESETS: Record<Quality, { msaa: boolean; shadowMap: number; dust: number }> = {
  low: { msaa: false, shadowMap: 1024, dust: 3000 },
  medium: { msaa: false, shadowMap: 2048, dust: 6000 },
  high: { msaa: true, shadowMap: 4096, dust: 9000 },
}

export const useSettings = create<Settings>((set) => ({
  // By default from the GPU (app/gpu.ts): high on a dedicated one, medium on integrated graphics.
  quality: urlQuality === 'low' || urlQuality === 'medium' || urlQuality === 'high' ? urlQuality : GPU.dedicated ? 'high' : 'medium' /* (phones: medium since 2026-12-02, for a sharper picture) */,
  debug: !!urlDebug,
  setQuality: (quality) => set({ quality }),
  toggleDebug: () => set((s) => ({ debug: !s.debug })),
}))
