import { create } from 'zustand'

/**
 * Whether the player is out of the rover, walking as the astronaut (experience/astronaut/Astronaut.tsx), and whether
 * through the astronaut's own eyes (first person) or from behind.
 * F gets out and back in (taken away 2026-11-26, back 2026-12-14 at the owner's request, with a first-person view:
 * "I need a first person view: get off the vehicle and walk in FPV"). Getting out puts you in first person; C
 * switches between first and third person.
 * Everything that follows "the player" — the camera, interactions, the HUD, the shadows, the rocks round
 * about — reads the active pose (Experience.tsx), so stations and missions work the same on foot.
 */
export const ENTER_REACH = 3.5 // m from the rover's middle

export const useOnFoot = create<{ onFoot: boolean; fpv: boolean; set: (on: boolean) => void; setFpv: (on: boolean) => void }>((set) => ({
  onFoot: false,
  fpv: true,
  set: (onFoot) => {
    set({ onFoot })
    if (typeof document !== 'undefined') document.body.classList.toggle('is-onfoot', onFoot)
  },
  setFpv: (fpv) => set({ fpv }),
}))
