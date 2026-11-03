/**
 * Background music: the soundtrack (public/audio/d-minor-sonority.mp3, supplied by the project owner),
 * looping. Browsers only allow sound after the visitor has interacted with the page, so it starts on the
 * first key press or click, fading in. M or the on-screen button mutes and unmutes (remembered on this
 * device); `useMusic` gives the UI the current state.
 */
import { create } from 'zustand'
const SRC = '/audio/d-minor-sonority.mp3'
const VOLUME = 0.45
const STORAGE_KEY = 'moon_poto.muted'

let audio: HTMLAudioElement | null = null
let muted = false
try {
  muted = localStorage.getItem(STORAGE_KEY) === '1'
} catch {
  // (no storage: unmuted)
}

export const useMusic = create<{ muted: boolean }>(() => ({ muted }))

/** Runs on the first gesture that allows sound (the rover's sounds start then too). */
const onStart: (() => void)[] = []
export function whenSoundAllowed(fn: () => void) {
  onStart.push(fn)
}

function fadeTo(target: number, ms: number) {
  if (!audio) return
  const a = audio,
    from = a.volume,
    t0 = performance.now()
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms)
    a.volume = from + (target - from) * k
    if (k < 1) requestAnimationFrame(step)
  }
  step()
}

function start() {
  while (onStart.length) onStart.shift()!()
  if (audio) return
  audio = new Audio(SRC)
  audio.loop = true
  audio.volume = 0
  audio.preload = 'auto'
  audio.play().then(
    () => fadeTo(muted ? 0 : VOLUME, 2500),
    () => (audio = null),
  ) // (blocked: retry on the next gesture)
}

export function toggleMute() {
  muted = !muted
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // (no storage)
  }
  useMusic.setState({ muted })
  if (audio) fadeTo(muted ? 0 : VOLUME, 400)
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
