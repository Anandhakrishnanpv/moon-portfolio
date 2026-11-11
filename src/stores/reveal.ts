import { create } from 'zustand'
import { flag } from './profileFlags'

/** Where the opening is: assets loading, the holographic reveal running, or the world handed over. */
export type RevealStage = 'loading' | 'reveal' | 'done'
interface Reveal {
  stage: RevealStage
  setStage: (s: RevealStage) => void
  /** The visitor pressed PLAY on the start page; the world is handed over only after this (and loading). */
  started: boolean
  start: () => void
  /** The 3D world mounts (and starts loading) once the start page's intro has played, so the intro stays smooth. */
  worldLoad: boolean
  loadWorld: () => void
}

/**
 * Automated runs go straight past the start page: `?x=skipstart`, WebDriver, and headless Chrome (the QA
 * scripts drive it over the DevTools protocol, where `navigator.webdriver` is false).
 */
const SKIP_START =
  flag('skipstart') ||
  (typeof navigator !== 'undefined' && (navigator.webdriver === true || /HeadlessChrome/.test(navigator.userAgent)))

export const useReveal = create<Reveal>((set) => ({
  stage: 'loading',
  setStage: (stage) => set({ stage }),
  started: SKIP_START,
  start: () => set({ started: true, worldLoad: true }),
  worldLoad: SKIP_START,
  loadWorld: () => set({ worldLoad: true }),
}))
