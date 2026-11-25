import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { cinema } from '../world/cinema'
import { CHAMBERS, type Chamber } from './plan'
import { buildChamber, createKitMats, type BuiltChamber, type KitMats } from './kit'
import { BUILDERS } from './chambers/index'
import { precompile } from './precompile'
import { overHorizon } from './horizon'
import { StaticColliders } from './StaticColliders'

/** One chamber, stood where the plan puts it: drawn while the player is inside and within reach of it. */
/** Work waiting to be done a piece a frame, so no frame is held up: rooms being built (one at a time). */
const queue: { step: () => boolean }[] = []
export function workQueue() {
  const t0 = performance.now()
  while (queue.length && performance.now() - t0 < 4) if (queue[0].step()) queue.shift()
}
function ChamberView({ c, mats, uT, onBuilt }: { c: Chamber; mats: KitMats; uT: { value: number }; onBuilt: () => void }) {
  const [b, setB] = useState<BuiltChamber | null>(null)
  const { gl, camera, scene } = useThree()
  useEffect(() => {
    const gen = buildChamber(c, BUILDERS[c.key]!, mats, uT)
    let built: BuiltChamber | null = null
    const job = {
      step: () => {
        const n = gen.next()
        if (!n.done) return false
        built = n.value
        built.root.visible = false
        setB(built)
        onBuilt()
        return true
      },
    }
    queue.push(job)
    return () => {
      const i = queue.indexOf(job)
      if (i >= 0) queue.splice(i, 1)
      built?.dispose()
      setB(null)
    }
  }, [c, mats, uT, onBuilt])
  useEffect(() => {
    if (!b) return
    const t = setTimeout(() => precompile(gl, b.root, camera, scene), 180)
    return () => clearTimeout(t)
  }, [b, gl, camera, scene])
  useFrame(({ camera: cam, clock }, dt) => {
    if (!b) return
    const d = cam.position.distanceTo(b.centre)
    const on = cinema.innerOpen > 0.01 && d < c.r + 36 && !(b.reach && overHorizon(cam.position, b.reach))
    b.root.visible = on
    if (!on) return
    // (a moving part smaller than a few pixels from here isn't drawn)
    for (const p of b.parts) p.hold.visible = d < c.r + 8 || p.r > 0.013 * cam.position.distanceTo(p.at)
    for (const u of b.updates) u(clock.elapsedTime, dt, d < 40, d)
  })
  if (!b) return null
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
export function Chambers({ count, onAll }: { count: number; onAll: () => void }) {
  const n = useRef(0)
  const onBuilt = useCallback(() => {
    if (++n.current >= CHAMBERS.length) onAll()
  }, [onAll])
  const mats = useMemo(createKitMats, [])
  const uT = useMemo(() => ({ value: 0 }), [])
  useEffect(
    () => () => {
      for (const m of Object.values(mats)) m.dispose()
    },
    [mats],
  )
  useFrame(({ clock }) => {
    uT.value = clock.elapsedTime
    workQueue()
  })
  return (
    <>
      {CHAMBERS.filter((c) => BUILDERS[c.key])
        .slice(0, count)
        .map((c) => (
          <ChamberView key={c.key} c={c} mats={mats} uT={uT} onBuilt={onBuilt} />
        ))}
    </>
  )
}
