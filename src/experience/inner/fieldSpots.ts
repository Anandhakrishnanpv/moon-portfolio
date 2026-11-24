import { R_IN, RINGS } from './plan'
import { arc, clear } from './city/cityKit'
import { room } from './eco/util'

/**
 * Where the things that stand in the open go (inner/FieldTech.tsx, inner/Inscriptions.tsx): the nearest clear
 * ground to where each is wanted, worked out once, before the city is built, which keeps its towers off them.
 */
export type Spot = { rho: number; th: number; r: number }
const near = (rho: number, th: number, r: number, taken: Spot[]): Spot | null => {
  for (let k = 0; k < 900; k++) {
    const a = k * 2.4,
      d = 1.4 * Math.sqrt(k)
    const r2 = rho + Math.cos(a) * d,
      t2 = (th + (Math.sin(a) * d * 57.3) / (R_IN * Math.sin(rho / R_IN)) + 360) % 360
    if (Math.abs(r2 - RINGS.transit) < r + 5) continue // (not under the maglev)
    if (clear(r2, t2, r, false) && room(r2, t2) > r * 0.5 && !taken.some((s) => arc(r2, t2, s.rho, s.th) < s.r + r + 2)) return { rho: r2, th: t2, r }
  }
  return null
}
let made: { rings: (Spot & { name: string })[]; wells: Spot[]; pylons: Spot[]; stones: (Spot & { i: number })[]; all: Spot[] } | null = null
export function fieldSpots() {
  if (made) return made
  const all: Spot[] = []
  const take = (rho: number, th: number, r: number) => {
    const s = near(rho, th, r, all)
    if (s) all.push(s)
    return s
  }
  const rings = (
    [
      [38, 110, 'Arrival'],
      [110, 36, 'Command'],
      [108, 140, 'Science'],
      [112, 232, 'Residential'],
      [112, 303, 'Hangar'],
      [256, 130, 'The Deep'],
    ] as [number, number, string][]
  ).flatMap(([a, b, name]) => {
    const s = take(a, b, 6.5) ?? take(a, b, 5)
    return s ? [{ ...s, name }] : []
  })
  const list = (w: [number, number][], r: number) => w.flatMap(([a, b]) => take(a, b, r) ?? [])
  const wells = list([[70, 45], [72, 160], [72, 255], [142, 20], [142, 265], [252, 320]], 5)
  const pylons = list([[80, 25], [80, 100], [80, 190], [80, 290], [146, 70], [146, 140], [248, 80], [300, 300]], 3)
  const stones = (
    [[38, 20], [60, 75], [58, 150], [70, 230], [82, 310], [106, 35], [150, 95], [150, 20], [172, 150], [246, 250], [252, 40], [300, 150]] as [number, number][]
  ).flatMap(([a, b], i) => {
    const s = take(a, b, 3)
    return s ? [{ ...s, i }] : []
  })
  return (made = { rings, wells, pylons, stones, all })
}
