import { useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { cinema } from '../world/cinema'

/** What's on the moon's surface: not drawn while the player is in the hollow (all of it behind the crust). */
export function SurfaceOnly({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (g.current) g.current.visible = cinema.innerOpen < 0.97
  })
  return <group ref={g}>{children}</group>
}
