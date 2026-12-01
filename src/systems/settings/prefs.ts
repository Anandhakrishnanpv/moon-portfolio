import { create } from 'zustand'
import { pipeline } from '../../app/pipelineState'

/**
 * The player's preferences, set from the game menu (components/GameMenu.tsx) and kept in this browser:
 *  - look sensitivity (mouse and touch) and an inverted vertical look (camera/CameraRig.tsx);
 *  - picture: Auto lets the resolution controller do as it does; Balanced and Performance cap how much of the
 *    full resolution is drawn (app/RenderPipeline.tsx), for laptops that run hot;
 *  - volume is in systems/audio/music.ts, beside mute.
 */
export type Picture = 'auto' | 'balanced' | 'performance'
export const PICTURE_CAP: Record<Picture, number> = { auto: 1, balanced: 0.8, performance: 0.62 }

interface Prefs {
  sensitivity: number // ×, 0.4…2
  invertY: boolean
  picture: Picture
  set: (p: Partial<Pick<Prefs, 'sensitivity' | 'invertY' | 'picture'>>) => void
}

const KEY = 'moon_poto.prefs'
const load = (): Partial<Prefs> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}
const saved = load()

export const usePrefs = create<Prefs>((set, get) => ({
  sensitivity: typeof saved.sensitivity === 'number' ? Math.min(2, Math.max(0.4, saved.sensitivity)) : 1,
  invertY: saved.invertY === true,
  picture: saved.picture === 'balanced' || saved.picture === 'performance' ? saved.picture : 'auto',
  set: (p) => {
    set(p)
    const { sensitivity, invertY, picture } = get()
    try {
      localStorage.setItem(KEY, JSON.stringify({ sensitivity, invertY, picture }))
    } catch {
      /* (no storage: kept for this visit) */
    }
  },
}))

// the picture setting caps the render resolution
const apply = () => void (pipeline.userMax = PICTURE_CAP[usePrefs.getState().picture])
apply()
usePrefs.subscribe(apply)
