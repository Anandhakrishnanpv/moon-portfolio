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

let volume = 1
try {
  const v = Number(localStorage.getItem('moon_poto.volume'))
  if (localStorage.getItem('moon_poto.volume') !== null && v >= 0 && v <= 1) volume = v
} catch {
  // (no storage: full volume)
}

/** `volume` (0…1) is the game menu's slider (components/GameMenu.tsx), under mute. */
export const useMusic = create<{ muted: boolean; volume: number }>(() => ({ muted, volume }))

/** What every sound's master gain is multiplied by: 0 when muted, else the volume. */
export const soundLevel = () => {
  const s = useMusic.getState()
  return s.muted ? 0 : s.volume
}

export function setVolume(v: number) {
  volume = Math.min(1, Math.max(0, v))
  try {
    localStorage.setItem('moon_poto.volume', String(volume))
  } catch {
    // (no storage)
  }
  useMusic.setState({ volume })
}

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
