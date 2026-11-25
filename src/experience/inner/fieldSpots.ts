import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { at, baked, cast, nestEdges, nodes } from './nest'
import { dirToChart } from './plan'

/** Where the things that stand in the open go (FieldTech.tsx, Inscriptions.tsx): in the nest's junctions and caverns. */
export type Spot = { rho: number; th: number; r: number }
const V = THREE.Vector3
/** Against a cavern's wall, `gap` m in from it, away from the mouths of its tunnels; `k` picks which wall. */
export function wallSpot(id: string, gap: number, r: number, k = 0): Spot {
  const n = nodes.find((x) => x.id === id)!
  const c0 = at(n.rho, n.th)
  const up = c0.clone().sub(CENTRE).normalize()
  const x = new V().crossVectors(up, Math.abs(up.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0)).normalize()
  const z = new V().crossVectors(up, x)
  const ways: THREE.Vector3[] = []
  for (const e of nestEdges()) for (const p of e.pts) if (p.p.distanceTo(c0) < n.r + 9) ways.push(p.p)
  const all: { p: THREE.Vector3; s: number }[] = []
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    const o = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a))
    const h = cast(c0.clone().addScaledVector(up, 1.4), o, n.r + 8)
    if (!h || h.d > n.r * 1.15) continue
    const p = c0.clone().addScaledVector(o, Math.max(0, h.d - gap))
    all.push({ p, s: Math.min(...ways.map((w) => w.distanceTo(p))) })
  }
  all.sort((a, b) => b.s - a.s)
  // (the k-th best, each a good way from the ones before)
  const got: typeof all = []
  for (const q of all) if (got.every((g) => g.p.distanceTo(q.p) > 7)) got.push(q)
  const q = got[Math.min(k, got.length - 1)] ?? { p: c0 }
  const d = q.p.clone().sub(CENTRE).normalize()
  const [rho, th] = dirToChart([d.x, d.y, d.z])
  return { rho, th, r }
}
let made: { rings: (Spot & { name: string })[]; wells: Spot[]; stones: (Spot & { i: number })[] } | null = null
export function fieldSpots() {
  if (made) return made
  const b = baked()
  if (b?.spots) return (made = (b.spots as { field: NonNullable<typeof made> }).field)
  const ring = (id: string, name: string) => ({ ...wallSpot(id, 5.6, 5), name })
  const rings = [ring('hub0', 'Arrival'), ring('larder', 'Command'), ring('observatory', 'Science'), ring('fallen', 'Residential'), ring('brood', 'Brood'), ring('lake', 'The Deep')]
  const wells = [wallSpot('forest', 6, 4), wallSpot('observatory', 5.5, 4, 1), wallSpot('lake', 5, 4, 1)]
  const used: Record<string, number> = { larder: 1, observatory: 2, fallen: 1, brood: 1, lake: 2, forest: 1, hub0: 1 }
  const stones = ['hub1', 'hub2', 'hub3', 'hub4', 'larder', 'brood', 'forest', 'fallen', 'observatory', 'lake', 'forest', 'fallen'].map((id, i) => {
    const k = used[id] ?? 0
    used[id] = k + 1
    return { ...wallSpot(id, 2.3, 3, k), i }
  })
  return (made = { rings, wells, stones })
}

/** Where the table stands in the Human Testing Chamber. */
export const testingSpot = (): Spot => (baked()?.spots as { testing: Spot } | undefined)?.testing ?? wallSpot('testing', 4.6, 4)
