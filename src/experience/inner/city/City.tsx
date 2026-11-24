import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ConvexHullCollider, RigidBody } from '@react-three/rapier'
import { cinema } from '../../world/cinema'
import { buildCity } from './build'
import { createCityMats } from './cityKit'

/**
 * The Central Megacity, the skyhooks, the maglev and its dead hub, the skywalks, the Suspended City, the
 * Ancient Observatory and the Fallen Civilisation (inner/plan.ts: DISTRICTS B, SKYHOOKS, ROADS transit and
 * walkway, LANDMARKS), built once at load (inner/city/build.ts). Drawn only while the player is inside, and
 * only the groups within reach of the camera; everything drawn for the first frames so its shaders compile
 * behind the loader.
 */
export function City() {
  const mats = useMemo(createCityMats, [])
  const city = useMemo(() => buildCity(mats), [mats])
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __city?: unknown }).__city = city
    return () => {
      city.dispose()
      for (const m of Object.values(mats)) m.dispose()
    }
  }, [city, mats])
  const age = useRef(0)
  useFrame(({ camera, clock }, dt) => {
    const a = (age.current += dt)
    const inside = cinema.inner > 0 || a < 3
    for (const g of city.groups) {
      const d = camera.position.distanceTo(g.centre)
      const on = inside && (a < 3 || d - g.radius < 230)
      g.root.visible = on
      if (!on) continue
      const near = d < g.radius + 40
      for (const u of g.updates) u(clock.elapsedTime, dt, near)
    }
  })
  return (
    <>
      {city.groups.map((g) => (
        <primitive key={g.name} object={g.root} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {city.hulls.map((h, i) => (
          <ConvexHullCollider key={i} args={[h]} />
        ))}
      </RigidBody>
    </>
  )
}
