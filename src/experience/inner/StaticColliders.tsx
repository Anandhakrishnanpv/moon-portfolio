import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { physicsQuery } from '../physics/physicsQuery'

type Tri = { pos: Float32Array; idx: Uint32Array }
type Part = { f: Tri | null; h: Float32Array | null }
type Cell = { x: number; y: number; z: number; r: number; parts: Part[]; next: number; body: ReturnType<ReturnType<typeof useRapier>['world']['createRigidBody']> | null; on: boolean }
const SIZE = 26 // m
const ON = 62,
  OFF = 78

/**
 * Fixed colliders, gathered into cells by where they are: a cell's are live only while the rover is near it
 * (the physics goes through every live collider each step, and the inner world has some 2,500), made a few at a
 * time (about 3 ms a frame) the first time it is.
 */
function cellsOf(hulls: Float32Array[], floors: Tri[]) {
  const map = new Map<string, Cell>()
  const add = (p: Float32Array, part: Part) => {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < p.length; i++) {
      const k = i % 3
      if (p[i] < lo[k]) lo[k] = p[i]
      if (p[i] > hi[k]) hi[k] = p[i]
    }
    const c = lo.map((v, k) => (v + hi[k]) / 2)
    const r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
    const g = c.map((v) => Math.round(v / SIZE))
    const key = g.join()
    let cell = map.get(key)
    if (!cell) map.set(key, (cell = { x: g[0] * SIZE, y: g[1] * SIZE, z: g[2] * SIZE, r: 0, parts: [], next: 0, body: null, on: false }))
    cell.r = Math.max(cell.r, Math.hypot(c[0] - cell.x, c[1] - cell.y, c[2] - cell.z) + r)
    cell.parts.push(part)
  }
  for (const f of floors) add(f.pos, { f, h: null })
  for (const h of hulls) add(h, { f: null, h })
  return [...map.values()]
}
const NONE: Tri[] = []
export function StaticColliders({ hulls, floors = NONE }: { hulls: Float32Array[]; floors?: Tri[] }) {
  const { world, rapier } = useRapier()
  const cells = useRef<Cell[]>([])
  useEffect(() => {
    const list = (cells.current = cellsOf(hulls, floors))
    return () => {
      for (const c of list) if (c.body) world.removeRigidBody(c.body)
      cells.current = []
    }
  }, [world, rapier, hulls, floors])
  useFrame(() => {
    const rover = physicsQuery.rover
    if (!rover) return
    const p = rover.translation()
    const t0 = performance.now()
    for (const c of cells.current) {
      const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - c.r
      const on = d < (c.on ? OFF : ON)
      if (on !== c.on) {
        c.on = on
        c.body?.setEnabled(on)
      }
      if (!on || c.next >= c.parts.length) continue
      c.body ??= world.createRigidBody(rapier.RigidBodyDesc.fixed())
      // (right beside it, all of it now; farther off, a little at a time)
      while (c.next < c.parts.length && (d < 14 || performance.now() - t0 < 2)) {
        const q = c.parts[c.next++]
        const desc = q.f ? rapier.ColliderDesc.trimesh(q.f.pos, q.f.idx) : rapier.ColliderDesc.convexHull(q.h!)
        if (desc) world.createCollider(desc, c.body)
      }
    }
  })
  return null
}
