import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { cinema } from '../world/cinema'
import { CHAMBERS, type Chamber } from './plan'
import { buildChamber, createKitMats, type KitMats } from './kit'
import { BUILDERS } from './chambers/index'
import { precompile } from './precompile'
import { overHorizon } from './horizon'
import { StaticColliders } from './StaticColliders'

/** One chamber, stood where the plan puts it: drawn while the player is inside and within reach of it. */
function ChamberView({ c, mats, uT }: { c: Chamber; mats: KitMats; uT: { value: number } }) {
  const b = useMemo(() => {
    const built = buildChamber(c, BUILDERS[c.key]!, mats, uT)
    built.root.visible = false
    return built
  }, [c, mats, uT])
  const { gl, camera, scene } = useThree()
  useEffect(() => {
    const t = setTimeout(() => {
      precompile(gl, b.root, camera, scene)
    }, 180)
    return () => {
      clearTimeout(t)
      b.dispose()
    }
  }, [b, gl, camera, scene])
  useFrame(({ camera: cam, clock }, dt) => {
    const d = cam.position.distanceTo(b.centre)
    const on = cinema.innerOpen > 0.01 && d < c.r + 36 && !(b.reach && overHorizon(cam.position, b.reach))
    b.root.visible = on
    if (!on) return
    // (a moving part smaller than a few pixels from here isn't drawn)
    for (const p of b.parts) p.hold.visible = d < c.r + 8 || p.r > 0.013 * cam.position.distanceTo(p.at)
    for (const u of b.updates) u(clock.elapsedTime, dt, d < 40, d)
  })
  return (
    <>
      <primitive object={b.root} />
      <StaticColliders hulls={b.hulls} floors={b.floors} />
    </>
  )
}

/**
 * The Hollow Moon's chambers (inner/plan.ts CHAMBERS), each built by its builder in inner/chambers/ on the
 * shared kit (inner/kit.ts) — the first `count` of them (InnerWorld.tsx adds one at a time).
 */
export function Chambers({ count }: { count: number }) {
  const mats = useMemo(createKitMats, [])
  const uT = useMemo(() => ({ value: 0 }), [])
  useEffect(
    () => () => {
      for (const m of Object.values(mats)) m.dispose()
    },
    [mats],
  )
  useFrame(({ clock }) => void (uT.value = clock.elapsedTime))
  return (
    <>
      {CHAMBERS.filter((c) => BUILDERS[c.key])
        .slice(0, count)
        .map((c) => (
          <ChamberView key={c.key} c={c} mats={mats} uT={uT} />
        ))}
    </>
  )
}
