import { create } from 'zustand'
import { STATIONS } from '../../content/stations'

/**
 * Missions: each station is one, in the waypoint order (systems/interaction/waypoint.ts) — mission n is
 * "reach station n". The waypoint store already remembers which have been reached; this adds the
 * presentation: a title card when a mission begins and a "mission passed" card when its station is
 * reached (components/MissionBanner.tsx), queued so they never overlap.
 */
export interface Banner {
  key: number
  kind: 'start' | 'passed' | 'complete'
  /** "Mission 03 / 08" */
  number: string
  /** The mission (station) it's about, for the progress marks. */
  i?: number
  title: string
  sub: string
  /** Not a station's mission: a mini workers' side mission, or a storyteller's tale (no count, no station marks). */
  side?: 'mission' | 'tale'
}

export const MISSION_COUNT = STATIONS.length
const pad = (n: number) => String(n).padStart(2, '0')
export const missionTitle = (i: number) => STATIONS[i].title

let key = 0
export const useMissions = create<{ queue: Banner[]; push: (b: Omit<Banner, 'key'>) => void; shift: () => void }>((set) => ({
  queue: [],
  push: (b) => set((s) => ({ queue: [...s.queue, { ...b, key: ++key }] })),
  shift: () => set((s) => ({ queue: s.queue.slice(1) })),
}))

/** The card for mission i beginning. */
export function startBanner(i: number): Omit<Banner, 'key'> {
  return {
    kind: 'start',
    i,
    number: `Mission ${pad(i + 1)}`,
    title: missionTitle(i),
    sub: i === 0 ? 'Open the station by the lander' : 'Drive to the station, open it and read it',
  }
}
/** The card for mission i passed. */
export function passedBanner(i: number): Omit<Banner, 'key'> {
  return {
    kind: 'passed',
    i,
    number: `Mission ${pad(i + 1)} · complete`,
    title: missionTitle(i),
    sub: `${missionTitle(i)}: read`,
  }
}
export function completeBanner(): Omit<Banner, 'key'> {
  return { kind: 'complete', number: `${MISSION_COUNT} / ${MISSION_COUNT}`, title: 'All missions passed', sub: 'The whole portfolio is yours to roam' }
}
