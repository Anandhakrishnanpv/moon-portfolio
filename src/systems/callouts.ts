import { create } from 'zustand'
import { sfx, type Sfx } from './audio/sfx'

/**
 * Comic sound-effect words over the action (components/Callouts.tsx): THUD on a hard landing, WHOOSH on a boost,
 * POP on a patch found, LIFT-OFF, TOUCHDOWN, STUNT. Called from where the event happens; a word already on screen
 * isn't repeated within `gap` seconds, and no more than three are up at once.
 */
export type Tone = 'yellow' | 'coral' | 'teal' | 'pink'
export interface Callout {
  key: number
  text: string
  tone: Tone
  x: number // % of the width
  y: number // % of the height
  tilt: number // deg
  size: number // ×
}

let key = 0
const last = new Map<string, number>()

export const useCallouts = create<{ list: Callout[]; drop: (k: number) => void }>((set) => ({
  list: [],
  drop: (k) => set((s) => ({ list: s.list.filter((c) => c.key !== k) })),
}))

export function callout(text: string, tone: Tone = 'yellow', o: { gap?: number; size?: number; x?: number; y?: number } = {}) {
  const now = performance.now() / 1000
  if (now - (last.get(text) ?? -99) < (o.gap ?? 1.2)) return
  last.set(text, now)
  const r = (a: number, b: number) => a + Math.random() * (b - a)
  const c: Callout = {
    key: ++key,
    text,
    tone,
    x: o.x ?? r(34, 66),
    y: o.y ?? r(30, 44),
    tilt: r(-9, 9),
    size: o.size ?? 1,
  }
  useCallouts.setState((s) => ({ list: [...s.list.slice(-2), c] }))
  // its sound (the rover's own landing thump is its audio's: roverAudio.ts)
  const sound: Record<string, Sfx> = { 'POP!': 'pop', 'WHOOSH!': 'whoosh', 'LIFT-OFF!': 'whoosh', 'CRUNCH!': 'thud', 'TOUCHDOWN!': 'thud', 'SIGNAL!': 'chime', 'ACHIEVEMENT!': 'chime', 'DOCKED!': 'chime', 'STUNT!': 'pop', 'UNDOCKED!': 'whoosh', 'GLINT!': 'pop', 'BULLSEYE!': 'chime', 'ON THE PAD!': 'chime', 'MISSION COMPLETE!': 'chime' }
  if (sound[text]) sfx(sound[text])
}
