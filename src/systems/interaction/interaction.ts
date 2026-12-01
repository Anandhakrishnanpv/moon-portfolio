import * as THREE from 'three'
import { create } from 'zustand'
import { DISCOVER_RADIUS, INTERACT_RADIUS, STATIONS } from '../../content/stations'
import { STATION_POS } from '../../experience/stations/stationPlace'

/**
 * Interaction: what the rover is near, what has been discovered, and which panel is open.
 *
 * Anything interactable is an entry in a list (for now, the stations in content/stations.ts): a place,
 * a radius and a label. Add entries and they become interactable — no new code. The rover's position is
 * fed in every frame (InteractionSystem.tsx); E opens the nearest one in reach, Esc closes it.
 */
export interface Interactable {
  id: string
  label: string
  pos: THREE.Vector3 // world
  radius: number
}

export const INTERACTABLES: Interactable[] = STATIONS.map((s, i) => ({ id: s.id, label: s.title, pos: STATION_POS[i], radius: INTERACT_RADIUS }))

const STORAGE_KEY = 'moon_poto.discovered'
function loadDiscovered(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
function saveDiscovered(ids: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
  } catch {
    // (storage unavailable: discoveries last for this visit only)
  }
}

interface InteractionState {
  nearby: string | null // the interactable in reach, if any
  open: string | null // the one whose panel is open
  discovered: string[] // remembered on this device
  /** Feeds the rover's position (world): updates `nearby` and discoveries. */
  update: (p: THREE.Vector3) => void
  interact: () => void
  close: () => void
}

export const useInteraction = create<InteractionState>((set, get) => ({
  nearby: null,
  open: null,
  discovered: loadDiscovered(),
  update: (p) => {
    const s = get()
    let nearby: string | null = null,
      best = Infinity
    let discovered = s.discovered
    for (const it of INTERACTABLES) {
      const d = it.pos.distanceTo(p)
      if (d < it.radius && d < best) {
        best = d
        nearby = it.id
      }
      if (d < DISCOVER_RADIUS && !discovered.includes(it.id)) discovered = [...discovered, it.id]
    }
    if (discovered !== s.discovered) saveDiscovered(discovered)
    if (nearby !== s.nearby || discovered !== s.discovered) set({ nearby, discovered })
  },
  interact: () => {
    const s = get()
    if (s.nearby && !s.open) set({ open: s.nearby })
  },
  close: () => {
    if (get().open) set({ open: null })
  },
}))

// (for the QA scripts: open a station's panel directly)
if (import.meta.env.DEV) (globalThis as unknown as { __interaction: typeof useInteraction }).__interaction = useInteraction
