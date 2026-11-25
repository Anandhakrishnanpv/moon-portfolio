import { create } from 'zustand'

/**
 * Which input the player is using now — keyboard (and mouse), a gamepad, or touch — so every on-screen
 * prompt shows that device's buttons (components/Key.tsx): Xbox-style glyphs once a controller has been
 * used. It follows the last real input: a key or mouse press switches to the keyboard, a gamepad button
 * or a stick pushed past 0.4 to the gamepad (systems/input/controls.ts reports those), a touch to touch.
 * Synthetic events (the gamepad's D-pad driving the hologram's ↑/↓) don't count. Sets body.is-pad too.
 */
export type Device = 'keyboard' | 'gamepad' | 'touch'

export const useDevice = create<{ device: Device }>(() => ({ device: 'keyboard' }))

export function noteInput(device: Device) {
  if (useDevice.getState().device === device) return
  useDevice.setState({ device })
  if (typeof document !== 'undefined') document.body.classList.toggle('is-pad', device === 'gamepad')
}

if (typeof window !== 'undefined') {
  addEventListener('keydown', (e) => e.isTrusted && noteInput('keyboard'), true)
  // (a tap is followed by a made-up mouse press: that isn't a mouse)
  let tapped = -1e9
  addEventListener('mousedown', (e) => e.isTrusted && performance.now() - tapped > 1200 && noteInput('keyboard'), true)
  const tap = () => {
    tapped = performance.now()
    noteInput('touch')
  }
  addEventListener('touchstart', tap, { capture: true, passive: true })
  addEventListener('touchend', tap, { capture: true, passive: true })
  if (matchMedia('(pointer: coarse)').matches) noteInput('touch')
}
