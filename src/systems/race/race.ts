import { create } from 'zustand'

/**
 * The Moon Rally (experience/race/Race.tsx runs it; components/RaceHud.tsx shows it): five rovers, three laps
 * of the far-side circuit (track.ts) — the player and four rivals, each in its own colour.
 *
 * The store holds what the HUD shows and changes a few times a second at most; what changes every frame (the
 * clock, the progress) lives in `raceLive`, read by the HUD straight into the DOM.
 */
export const LAPS = 3

export type Item = 'boost' | 'pulse' | 'mine' | 'shield'
/** The power-ups: an original set, each with its own look in the HUD. */
export const ITEMS: Record<Item, { name: string; hint: string; color: string }> = {
  boost: { name: 'Ion Boost', hint: 'a burst of speed', color: '#4fe3ff' },
  pulse: { name: 'EMP Pulse', hint: 'stalls every rover near you', color: '#b98cff' },
  mine: { name: 'Dust Mine', hint: 'dropped behind you', color: '#ffb347' },
  shield: { name: 'Arc Shield', hint: 'shrugs off hits for 6 s', color: '#7dffb0' },
}

export interface RacerInfo {
  name: string
  color: string
  player: boolean
}
/** The field: the four rivals (each a skill and a lane they like), and the player. */
export const RIVALS = [
  { name: 'Vega', color: '#ff4d5e', skill: 1.0, lane: -3 },
  { name: 'Orion', color: '#ffb02e', skill: 0.985, lane: 3 },
  { name: 'Lyra', color: '#a66bff', skill: 0.97, lane: -1 },
  { name: 'Nova', color: '#35e08a', skill: 0.955, lane: 2 },
] as const
export const FIELD: RacerInfo[] = [...RIVALS.map((r) => ({ name: r.name, color: r.color, player: false })), { name: 'You', color: '#f2ead6', player: true }]
export const PLAYER = FIELD.length - 1

export type Phase = 'idle' | 'countdown' | 'racing' | 'finished'

export interface Standing {
  racer: number
  lap: number // laps done
  time: number | null // finish time (s), once finished
}

interface RaceState {
  /** The player asked to go to the rally (menu): the guide leads to the grid. */
  heading: boolean
  phase: Phase
  /** Places, first to last. */
  order: Standing[]
  playerPlace: number // 1-based
  playerLap: number // the lap the player is on (1-based; LAPS + 1 when finished)
  item: Item | null
  /** A word on screen for a moment ("Final lap", "Wrong way", "Hit by Vega's pulse"…). */
  banner: { text: string; tone: 'info' | 'good' | 'bad'; key: number } | null
  shieldUntil: number // performance.now() ms
  set: (p: Partial<RaceState>) => void
  say: (text: string, tone?: 'info' | 'good' | 'bad') => void
}
let bannerKey = 0
export const useRace = create<RaceState>((set) => ({
  heading: false,
  phase: 'idle',
  order: [],
  playerPlace: FIELD.length,
  playerLap: 1,
  item: null,
  banner: null,
  shieldUntil: 0,
  set: (p) => set(p),
  say: (text, tone = 'info') => set({ banner: { text, tone, key: ++bannerKey } }),
}))

/** Changing every frame (read by the HUD each animation frame). */
export const raceLive = {
  clock: 0, // s since GO (the countdown: negative)
  countdownEnd: 0, // raceLive.clock time the lights go out (0)
  /** each racer's total progress along the race (m) */
  progress: FIELD.map(() => 0),
  /** the player's distance to the grid (m), while heading there; −1 when unknown */
  toGrid: -1,
}

/** Commands from the HUD and menu (Race.tsx fills them in). */
export const raceCommands = {
  /** Put the player on the grid and start the countdown. */
  start: () => {},
  /** Call the race off. */
  quit: () => {},
  /** Fire the player's power-up. */
  useItem: () => {},
}

export function formatRaceTime(t: number) {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`
}
