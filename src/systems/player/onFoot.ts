import { create } from 'zustand'

/**
 * Whether the player is out of the rover, walking as the astronaut (experience/astronaut/Astronaut.tsx).
 * F (gamepad D-pad up, or the touch button) gets out beside the rover, and back in within reach of it.
 * Everything that follows "the player" — the camera, interactions, the HUD, the shadows, the rocks round
 * about — reads the active pose (Experience.tsx), so stations and missions work the same on foot.
 */
export const ENTER_REACH = 3.5 // m from the rover's middle

export const useOnFoot = create<{ onFoot: boolean; set: (on: boolean) => void }>((set) => ({
  onFoot: false,
  set: (onFoot) => {
    set({ onFoot })
    if (typeof document !== 'undefined') document.body.classList.toggle('is-onfoot', onFoot)
  },
}))
