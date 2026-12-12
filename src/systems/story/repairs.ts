import { create } from 'zustand'
import { STATIONS } from '../../content/stations'
import { ECHO_LINES, REPAIRS } from '../../content/story'
import { useWaypoint } from '../interaction/waypoint'
import { useShards } from '../shards/shards'
import { useInteraction } from '../interaction/interaction'
import { SHARD_LEVELS } from '../../content/shards'

/**
 * The story's progress (content/story.ts): which stations are repaired (remembered on this device), and ECHO's
 * voice over the radio (components/EchoCaptions.tsx). A station's mission passes when it's repaired — its puzzle
 * solved — not on arriving or opening it.
 */
const KEY = 'moon_poto.repairs'
const load = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const useRepairs = create<{ done: string[]; repair: (id: string) => void; reset: () => void }>((set, get) => ({
  done: load(),
  repair: (id) => {
    if (get().done.includes(id)) return
    const done = [...get().done, id]
    try {
      localStorage.setItem(KEY, JSON.stringify(done))
    } catch {
      /* no storage */
    }
    set({ done })
    useWaypoint.getState().reach(id)
    echoSay([REPAIRS[id].done, ...(done.length === STATIONS.length ? [ECHO_LINES.ship] : [])])
  },
  reset: () => {
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* no storage */
    }
    set({ done: [] })
    useWaypoint.getState().reset()
  },
}))
export const repaired = (id: string) => useRepairs.getState().done.includes(id)

// ── ECHO on the radio: one line at a time, each held long enough to read
export const useEcho = create<{ text: string; key: number }>(() => ({ text: '', key: 0 }))
let queue: { text: string; until?: string }[] = [] // (until: a station's line, dropped once it's repaired)
let timer = 0
const hold = (t: string) => Math.min(9000, 2600 + t.length * 45)
function pump() {
  // (held while a station's panel or a puzzle has the screen: ECHO waits for you)
  if (queue.length && (document.body.classList.contains('is-holo') || useShards.getState().open)) {
    useEcho.setState({ text: '' })
    timer = window.setTimeout(pump, 600)
    return
  }
  let q = queue.shift()
  while (q?.until && repaired(q.until)) q = queue.shift()
  const t = q?.text
  if (t === undefined) {
    timer = 0
    useEcho.setState({ text: '' })
    return
  }
  useEcho.setState((s) => ({ text: t, key: s.key + 1 }))
  timer = window.setTimeout(pump, hold(t))
}
export function echoSay(lines: string[], until?: string) {
  queue.push(...lines.map((text) => ({ text, until })))
  if (!timer) pump()
}
export function echoQuiet() {
  queue = []
  clearTimeout(timer)
  timer = 0
  useEcho.setState({ text: '' })
}

// The landing site's repair is Moon Shards: aligning its first fields re-aligns the star tracker.
const need = REPAIRS.start.levels ?? 3
/** How many of the star tracker's fields are aligned (for the panel). */
export const trackerAligned = (best = useShards.getState().best) => Math.min(need, SHARD_LEVELS.filter((l) => best[l.id] !== undefined).length)
export const TRACKER_FIELDS = need
// (only while the game is being played: a field aligned with the panel shut, or from the pause menu, counts too)
useShards.subscribe((s) => {
  if (trackerAligned(s.best) >= need && !repaired('start')) repair('start')
})
// E at the Landing Site, still damaged: straight into Moon Shards (its opening shot first), not the panel
useInteraction.subscribe((s, prev) => {
  if (s.open === 'start' && prev.open !== 'start' && !repaired('start')) {
    useInteraction.setState({ open: null })
    useShards.getState().openStory()
  }
})
function repair(id: string) {
  useRepairs.getState().repair(id)
}
