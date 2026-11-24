import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'

type Tri = { pos: Float32Array; idx: Uint32Array }
/**
 * Fixed colliders, made a few at a time (about 3 ms a frame): the inner world has some 2,500, and made all at
 * once they stopped the game for a second as you neared the crater.
 */
export function StaticColliders({ hulls, floors }: { hulls: Float32Array[]; floors?: Tri[] }) {
  const { world, rapier } = useRapier()
  const st = useRef<{ body: ReturnType<typeof world.createRigidBody> | null; next: number }>({ body: null, next: 0 })
  useEffect(() => {
    const s = st.current
    s.body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
    s.next = 0
    return () => {
      if (s.body) world.removeRigidBody(s.body)
      s.body = null
    }
  }, [world, rapier, hulls, floors])
  useFrame(() => {
    const s = st.current
    const total = (floors?.length ?? 0) + hulls.length
    if (!s.body || s.next >= total) return
    const t0 = performance.now()
    while (s.next < total && performance.now() - t0 < 3) {
      const i = s.next++
      const f = floors && i < floors.length ? floors[i] : null
      const desc = f ? rapier.ColliderDesc.trimesh(f.pos, f.idx) : rapier.ColliderDesc.convexHull(hulls[i - (floors?.length ?? 0)])
      if (desc) world.createCollider(desc, s.body)
    }
  })
  return null
}
