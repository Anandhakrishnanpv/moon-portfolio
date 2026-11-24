import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ConvexHullCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import { cinema } from '../world/cinema'
import { CHAMBERS } from './plan'
import { buildChamber, createKitMats, type BuiltChamber } from './kit'
import { BUILDERS } from './chambers/index'

/**
 * The Hollow Moon's chambers (inner/plan.ts CHAMBERS), each built by its builder in inner/chambers/ on the
 * shared kit (inner/kit.ts), stood where the plan puts it. Drawn only while the player is in the hollow,
 * and only those within reach of the camera; their machinery runs while drawn.
 */
export function Chambers() {
  const mats = useMemo(createKitMats, [])
  const uT = useMemo(() => ({ value: 0 }), [])
  const built = useMemo(() => {
    const out: BuiltChamber[] = []
    for (const c of CHAMBERS) {
      const b = BUILDERS[c.key]
      if (!b) continue
      out.push(buildChamber(c, b, mats, uT))
    }
    return out
  }, [mats, uT])
  useEffect(
    () => () => {
      for (const b of built) b.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [built, mats],
  )
  const ageRef = useRef(0)
  useFrame(({ camera, clock }, dt) => {
    const age = (ageRef.current += dt)
    uT.value = clock.elapsedTime
    const inside = cinema.inner > 0 || age < 3 // (all drawn for the first frames: shaders compile behind the loader)
    for (const b of built) {
      const d = camera.position.distanceTo(b.centre)
      const on = inside && (age < 3 || d < 230)
      b.root.visible = on
      if (!on) continue
      const near = d < 40
      for (const u of b.updates) u(clock.elapsedTime, dt, near)
    }
  })
  return (
    <>
      {built.map((b, i) => (
        <primitive key={i} object={b.root} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {built.flatMap((b, i) => b.hulls.map((h, j) => <ConvexHullCollider key={`h${i}-${j}`} args={[h]} />))}
        {built.flatMap((b, i) => b.floors.map((f, j) => <TrimeshCollider key={`f${i}-${j}`} args={[f.pos, f.idx]} />))}
      </RigidBody>
    </>
  )
}
