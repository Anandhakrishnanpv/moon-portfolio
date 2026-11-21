import { create } from 'zustand'

/**
 * The two ways through the portfolio:
 *  - 'explore': the game — drive the rover from station to station;
 *  - 'work': "View the Work" — the portfolio as a scrolling page over the live world, the camera flying
 *    from station to station as you scroll (components/Tour.tsx, experience/camera/tourCamera.ts).
 *
 * `progress` is where the camera is along the tour: 0 the opening (the landing site), i at section i's
 * station, fractions between. `jump` asks the page to scroll to a section (the header's index).
 */
export type Mode = 'explore' | 'work'

interface Tour {
  mode: Mode
  progress: number
  jump: number | null
  setMode: (m: Mode) => void
  setProgress: (p: number) => void
  goTo: (i: number) => void
}

export const useTour = create<Tour>((set) => ({
  mode: 'explore',
  progress: 0,
  jump: null,
  setMode: (mode) => set({ mode }),
  setProgress: (progress) => set({ progress }),
  goTo: (i) => set({ jump: i }),
}))

/** The tour's stops, in order: the opening, each section's station, and the closing (contact). */
export const TOUR_STOPS = ['intro', 'about', 'skills', 'projects', 'experience', 'education', 'certifications', 'contact'] as const
