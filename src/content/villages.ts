/**
 * The mini workers' villages (docs/MINI-WORKERS.md section 3) and the Crack, their temple's way down (section 6).
 * Chart metres (x east, z south from the landing point) on this moon, found by a search over the open ground
 * (2026-12-13): flat to within a metre or two across ~60 m, 45 m or more clear of every station, site, landmark,
 * the ship, the jumps and the cave mouth, 30 m or more off the worker rovers' lanes, 260 m or more apart.
 * Checked in tests/minis.test.ts.
 */
export interface Village {
  id: string
  name: string
  x: number
  z: number
  /** what they do there by day (systems/crowd/minis.ts) */
  kind: 'yard' | 'quarry' | 'lookout' | 'nursery' | 'market' | 'tinker'
  colour: string
}

export const VILLAGES: Village[] = [
  { id: 'yard', name: 'The Yard', x: 390, z: 570, kind: 'yard', colour: '#f2a541' },
  { id: 'quarry', name: 'The Quarry', x: 780, z: 30, kind: 'quarry', colour: '#e5533d' },
  { id: 'lookout', name: 'The Lookout', x: -720, z: 300, kind: 'lookout', colour: '#6fa8ff' },
  { id: 'nursery', name: 'The Nursery', x: -390, z: 30, kind: 'nursery', colour: '#7bd389' },
  { id: 'market', name: 'The Market', x: -630, z: -120, kind: 'market', colour: '#c78bff' },
  { id: 'tinker', name: "Tinker's Hollow", x: -210, z: -630, kind: 'tinker', colour: '#f0d24a' },
]

/** The Crack: the mini workers' way down to their maze and their hall (experience/temple). */
export const CRACK = { x: -90, z: 450 }

/** A village's ground radius (m): their homes, props and games within it. */
export const VILLAGE_R = 26
