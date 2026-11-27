import * as THREE from 'three'
import { nestEdges } from './nest'
import { CHAMBERS } from './plan'
import { gateOpen } from './progress'
import { chamberFrame, groundY } from './kit'

/** The ways through the nest, as points along every tunnel and into every room (the Matron's, the Keepers'). */
export type NP = { p: THREE.Vector3; to: { i: number; d: number }[]; gate: string | null; room: boolean }
export function buildNav() {
  const N: NP[] = []
  const link = (a: number, b: number) => {
    const d = N[a].p.distanceTo(N[b].p)
    N[a].to.push({ i: b, d })
    N[b].to.push({ i: a, d })
  }
  const heads: number[] = []
  for (const e of nestEdges()) {
    let prev = -1
    e.pts.forEach((q, k) => {
      if (k % 2 && k !== e.pts.length - 1) return
      N.push({ p: q.p, to: [], gate: e.seal !== undefined && Math.abs(k - e.seal) < 2 ? (e.gate ?? null) : null, room: false })
      const i = N.length - 1
      if (prev >= 0) link(prev, i)
      else heads.push(i)
      prev = i
    })
    heads.push(prev)
  }
  // rooms: in from the mouth, to a little inside the door
  const DOOR: Record<string, string> = { command: 'command-seal', alientech: 'military', weapons: 'military', shield: 'military' }
  for (const c of CHAMBERS) {
    if (c.key === 'heart') continue
    const f = chamberFrame(c)
    let prev = -1
    for (const z of [c.r + 13, c.r + 8, c.r + 3, c.r - 3, c.r * 0.62]) {
      const y = z > c.r + 1.5 ? Math.max(groundY(0, z), (groundY(0, c.r + 14) * (z - c.r - 1.5)) / 12.5) : 0
      N.push({ p: f.origin.clone().addScaledVector(f.z, z).addScaledVector(f.up, y), to: [], gate: z === c.r + 3 ? (DOOR[c.key] ?? null) : null, room: true })
      const i = N.length - 1
      if (prev >= 0) link(prev, i)
      else heads.push(i)
      prev = i
    }
  }
  // where things meet
  for (const h of heads) for (let j = 0; j < N.length; j++) if (j !== h && N[j].p.distanceToSquared(N[h].p) < 42) link(h, j)
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) if (!N[i].to.some((t) => t.i === j) && N[i].p.distanceToSquared(N[j].p) < 14) link(i, j)
  return N
}
export const closest = (N: NP[], p: THREE.Vector3) => {
  let b = 0,
    d = Infinity
  for (let i = 0; i < N.length; i++) {
    const q = N[i].p.distanceToSquared(p)
    if (q < d) {
      d = q
      b = i
    }
  }
  return b
}
/** Every distance from `from` (through open gates). */
export function spread(N: NP[], from: number) {
  const g = new Float64Array(N.length).fill(1e9) // (as exact as the heap's: rounded, every way looked shut)
  const pre = new Int32Array(N.length).fill(-1)
  g[from] = 0
  const heap: [number, number][] = [[0, from]]
  while (heap.length) {
    let m = 0
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i
    const [d, i] = heap[m]
    heap[m] = heap[heap.length - 1]
    heap.pop()
    if (d > g[i]) continue
    for (const t of N[i].to) {
      const gate = N[t.i].gate
      if (gate && !gateOpen(gate as never)) continue
      const v = d + t.d
      if (v < g[t.i]) {
        g[t.i] = v
        pre[t.i] = i
        heap.push([v, t.i])
      }
    }
  }
  return { g, pre }
}

