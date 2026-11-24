import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CAVE_UP } from '../world/cavePlace'
import { cinema } from '../world/cinema'
import { CENTRE, PLANET_R } from '../world/planet'
import { useReveal } from '../../stores/reveal'
import type { RoverPose } from '../rover/RoverVehicle'

const InnerWorld = lazy(() => import('./InnerWorld').then((m) => ({ default: m.InnerWorld })))
const crater = new THREE.Vector3(...CAVE_UP)
const NEAR = 120 // m from the hidden crater

/**
 * The hollow moon is fetched and built only when you come near the way in (most visitors never do; built at
 * load it cost every one of them ~10 s): from 120 m off the hidden crater, a piece at a time (InnerWorld.tsx),
 * done long before the door at the end of the research hall.
 */
export function InnerGate({ pose }: { pose: React.RefObject<RoverPose> }) {
  const [on, setOn] = useState(false)
  const v = useRef(new THREE.Vector3())
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __loadInner?: () => void }).__loadInner = () => setOn(true)
  }, [])
  useFrame(() => {
    if (on || !pose.current.ready || useReveal.getState().stage !== 'done') return
    const d = v.current.copy(pose.current.position).sub(CENTRE).normalize()
    if (cinema.cave > 0.01 || PLANET_R * Math.acos(Math.min(1, d.dot(crater))) < NEAR) setOn(true)
  })
  return on ? (
    <Suspense fallback={null}>
      <InnerWorld pose={pose} />
    </Suspense>
  ) : null
}
