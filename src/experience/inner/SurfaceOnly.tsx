import { useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { cinema } from '../world/cinema'
import { skipWhenHidden } from './skipHidden'

/** What's on the moon's surface: not drawn while the player is in the hollow (all of it behind the crust). */
export function SurfaceOnly({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const set = useRef(false)
  useFrame(() => {
    if (g.current && !set.current) {
      set.current = true
      skipWhenHidden(g.current)
    }
    if (g.current) g.current.visible = cinema.innerOpen < 0.97
  })
  return <group ref={g}>{children}</group>
}
