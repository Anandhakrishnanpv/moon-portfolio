import { create } from 'zustand'

/**
 * "View the work" on a desktop: the scrolling page with the NASA Moon directed through it (components/PortraitSite.tsx,
 * wide), over the start page or the game — instead of the tour flown over the 3D world. `want3d` asks the start page
 * to go on into the world when the page's "Explore the moon in 3D" is pressed.
 */
interface WorkSite {
  open: boolean
  want3d: boolean
  show: () => void
  close: () => void
  enter3d: () => void
  took3d: () => void
}
export const useWorkSite = create<WorkSite>((set) => ({
  open: false,
  want3d: false,
  show: () => set({ open: true, want3d: false }),
  close: () => set({ open: false }),
  enter3d: () => set({ open: false, want3d: true }),
  took3d: () => set({ want3d: false }),
}))
