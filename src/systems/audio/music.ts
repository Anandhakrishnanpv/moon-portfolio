/**
 * The game's sound switch. (There is no background music: the soundtrack was removed on 2026-11-03 at the
 * owner's request; the only sounds are the rover's, systems/audio/roverAudio.ts.) Browsers allow sound only
 * after the visitor has interacted with the page, so sound starts on the first key press or click. M or
 * the on-screen button mutes and unmutes (remembered on this device); `useMusic` gives the UI the state.
 */
import { create } from 'zustand'
const STORAGE_KEY = 'moon_poto.muted'

let muted = false
try {
  muted = localStorage.getItem(STORAGE_KEY) === '1'
} catch {
  // (no storage: unmuted)
}

export const useMusic = create<{ muted: boolean }>(() => ({ muted }))

/** Runs on the first gesture that allows sound (the rover's sounds start then). */
const onStart: (() => void)[] = []
export function whenSoundAllowed(fn: () => void) {
  onStart.push(fn)
}

function start() {
  while (onStart.length) onStart.shift()!()
}

export function toggleMute() {
  muted = !muted
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // (no storage)
  }
  useMusic.setState({ muted })
  return muted
}

if (typeof window !== 'undefined') {
  const kick = () => start()
  addEventListener('pointerdown', kick)
  addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.code === 'KeyM' && !e.repeat) {
      start()
      toggleMute()
    } else kick()
  })
}
