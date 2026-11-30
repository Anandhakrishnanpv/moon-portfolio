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
  /** back up to orbit from the game (scrolling out past the chase camera's farthest: camera/CameraRig.tsx) */
  unstart: () => void
  /** The 3D world mounts (and starts loading) once the start page's intro has played, so the intro stays smooth. */
  worldLoad: boolean
  loadWorld: () => void
  /** Every shader the scene uses has compiled (RevealDirector, in parallel): the loader waits for it. */
  compiled: boolean
  setCompiled: () => void
}

/**
 * Automated runs go straight past the start page: `?x=skipstart`, WebDriver, and headless Chrome (the QA
 * scripts drive it over the DevTools protocol, where `navigator.webdriver` is false) — unless `?x=withstart`
 * (loading measurements: scripts/qa/loading.js).
 */
const SKIP_START =
  flag('skipstart') || (!flag('withstart') && typeof navigator !== 'undefined' && (navigator.webdriver === true || /HeadlessChrome/.test(navigator.userAgent)))

export const useReveal = create<Reveal>((set) => ({
  stage: 'loading',
  setStage: (stage) => set({ stage }),
  started: SKIP_START,
  start: () => set({ started: true, worldLoad: true }),
  unstart: () => set({ started: false }),
  worldLoad: SKIP_START,
  loadWorld: () => set({ worldLoad: true }),
  compiled: false,
  setCompiled: () => set({ compiled: true }),
}))

// The opening's stage on the page (`<body data-stage>`): for styles and for automated checks, which
// can't reach the store in a production build.
if (typeof document !== 'undefined') {
  document.body.dataset.stage = useReveal.getState().stage
  useReveal.subscribe((s) => (document.body.dataset.stage = s.stage))
  // (and whether the visitor is in: the game's overlay steps aside while the launch page is up, styles/site.css)
  document.body.dataset.started = useReveal.getState().started ? '1' : '0'
  useReveal.subscribe((s) => (document.body.dataset.started = s.started ? '1' : '0'))
}
