import { useMemo } from 'react'
import * as THREE from 'three'

/**
 * A soft contact shadow under the rover, for GPUs that render without real-time shadows (integrated
 * graphics): a dark, blurred footprint that keeps it sitting on the ground. Drawn just above the terrain,
 * in the rover's frame, stretched a little away from the Sun's side as a low sun would.
 */
export function ContactShadow() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grd.addColorStop(0, 'rgba(0,0,0,0.85)')
    grd.addColorStop(0.55, 'rgba(0,0,0,0.5)')
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 128, 128)
    const t = new THREE.CanvasTexture(c)
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false })
  }, [])
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} renderOrder={1}>
      <planeGeometry args={[3.6, 2.0]} />
    </mesh>
  )
}
