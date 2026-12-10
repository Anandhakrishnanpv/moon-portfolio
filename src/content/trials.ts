import { L, LAYOUT } from './scale'
/**
 * The time-trial courses: laps through glowing gates, start and finish at the first. Each is a ring of gates
 * round a centre (chart metres from the landing point), found by a search of the terrain for loops whose
 * every leg the route planner can drive without a wall or a long detour (2026-11-22). The medal times are
 * set from each lap's planned length: gold needs ~7.8 m/s average (turbo is 10), bronze ~5.4.
 */
export interface Course {
  id: string
  name: string
  gates: [number, number][]
  /** Seconds for gold, silver, bronze. */
  medals: [number, number, number]
}

/** Medal times for the 1.2 km layout, stretched with the laps. */
const M = (g: number, s: number, b: number): [number, number, number] => [Math.round(g * LAYOUT), Math.round(s * LAYOUT), Math.round(b * LAYOUT)]

function ring(cx: number, cz: number, r: number, n: number, phase: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2
    // (spread out with the moon: content/scale.ts)
    return [L(cx + Math.cos(a) * r), L(cz + Math.sin(a) * r)]
  })
}

export const COURSES: Course[] = [
  { id: 'crater-sprint', name: 'Crater Sprint', gates: ring(100, 150, 55, 5, 0.5), medals: M(38, 45, 55) },
  { id: 'ridge-circuit', name: 'Ridge Circuit', gates: ring(100, -50, 80, 7, 0.5), medals: M(59, 70, 85) },
  { id: 'grand-loop', name: 'Grand Loop', gates: ring(150, 0, 130, 9, 0), medals: M(91, 108, 132) },
]

export type Medal = 'gold' | 'silver' | 'bronze' | null
export function medalFor(c: Course, time: number): Medal {
  return time <= c.medals[0] ? 'gold' : time <= c.medals[1] ? 'silver' : time <= c.medals[2] ? 'bronze' : null
}

/** "0:48.31" */
export function formatTime(s: number) {
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r.toFixed(2).padStart(5, '0')}`
}
