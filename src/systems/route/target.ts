import * as THREE from 'three'
import { create } from 'zustand'
import { STATIONS } from '../../content/stations'
import { STATION_POS } from '../../experience/stations/stationPlace'
import { useWaypoint } from '../interaction/waypoint'
import { allRepaired, ship, useEnding } from '../story/ending'
import { caveApproach, useCaveRun } from '../autodrive/caveRun'

/**
 * Where the guide leads: a time trial's next gate while one is on; else a waypoint the player set on the pause map (components/PauseMap.tsx), or else
 * the next station to visit (systems/interaction/waypoint.ts), or nowhere once every station is visited
 * and no waypoint is set. The route guide, destination marker, minimap, objective and autodrive all
 * follow this one target.
 */
export interface Target {
  /** Changes whenever the target does: a station's index, or a negative number per map waypoint. */
  key: number
  pos: THREE.Vector3
  title: string
  /** A station to visit (not the player's own waypoint). */
  station: number
  /** What it is: the next station, the player's map waypoint, or a time trial's next gate. */
  kind: 'station' | 'waypoint' | 'gate'
}

/** A time trial in progress leads instead (systems/trials: set while a run is on). */
export const targetOverride = { get: null as null | (() => Target | null) }

let serial = -10
export const useCustomWaypoint = create<{ point: THREE.Vector3 | null; key: number; set: (p: THREE.Vector3 | null) => void }>((set) => ({
  point: null,
  key: -10,
  set: (p) => set({ point: p ? p.clone() : null, key: --serial }),
}))

const stationTargets = STATIONS.map((s, i): Target => ({ key: i, pos: STATION_POS[i], title: s.title, station: i, kind: 'station' }))
const shipTarget: Target = { key: -50, pos: ship.pos, title: 'Your ship', station: -1, kind: 'station' }
const caveTarget: Target = { key: -60, pos: new THREE.Vector3(), title: 'Cave mouth', station: -1, kind: 'station' }
const custom: Target = { key: -10, pos: new THREE.Vector3(), title: 'Waypoint', station: -1, kind: 'waypoint' }

export function currentTarget(): Target | null {
  // the cave run (Y: systems/autodrive/caveRun.ts) leads to the cave mouth while it's on
  if (useCaveRun.getState().on) {
    caveTarget.pos.copy(caveApproach())
    return caveTarget
  }
  const o = targetOverride.get?.()
  if (o) return o
  const c = useCustomWaypoint.getState()
  if (c.point) {
    custom.key = c.key
    custom.pos.copy(c.point)
    return custom
  }
  const next = useWaypoint.getState().next
  if (next >= 0) return stationTargets[next]
  // every station repaired, Earth answering: the guide leads to the ship (systems/story/ending.ts)
  return ship.ready && useEnding.getState().phase === 'idle' && allRepaired() ? shipTarget : null
}

/** Reaching the map waypoint clears it (the guide goes back to the stations). */
export const WAYPOINT_REACHED = 8 // m
