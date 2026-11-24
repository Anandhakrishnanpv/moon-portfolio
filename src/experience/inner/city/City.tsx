import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { cinema } from '../../world/cinema'
import { StaticColliders } from '../StaticColliders'
import { mergeShadows } from '../shadowProxy'
import { measure, overHorizon, pack, skipWhenHidden } from '../horizon'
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
  const city = useMemo(() => {
    const built = buildCity(mats)
    // (what stands still hides over the horizon; a group with something travelling in it is left alone)
    const free: (() => void)[] = []
    const reach = built.groups.map((g) => {
      skipWhenHidden(g.root)
      const still = g.root.children.every((o) => (o as THREE.Mesh).isMesh)
      const r = still ? measure(g.root) : null
      free.push(mergeShadows(g.root))
      g.root.children.forEach((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('normal') && pack((o as THREE.Mesh).geometry))
      return r
    })
    return { ...built, reach, free }
  }, [mats])
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __city?: unknown }).__city = city
    return () => {
      city.dispose()
      for (const f of city.free) f()
      for (const m of Object.values(mats)) m.dispose()
    }
  }, [city, mats])
  useFrame(({ camera, clock }, dt) => {
    const inside = cinema.inner > 0
    for (const [i, g] of city.groups.entries()) {
      const d = camera.position.distanceTo(g.centre)
      const r = city.reach[i]
      const on = inside && d - g.radius < 230 && !(r && overHorizon(camera.position, r))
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
      <StaticColliders hulls={city.hulls} />
    </>
  )
}
