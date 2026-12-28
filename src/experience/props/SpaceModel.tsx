import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { asset } from '../../utils/asset'
import { bakedGeometry } from '../../utils/bakedGeometry'
import { shadowWake } from '../world/Lighting'

/**
 * One of NASA's own spacecraft models (nasa/NASA-3D-Resources, free of copyright; built for the web by
 * scripts/space-build.mjs): set on its feet, `height` m tall, its parts a mesh a material. Solid as drawn up to 3.5 m
 * (what a rover or a walker can reach), from the model's own triangles, so the rover passes under a dish or between a
 * lander's legs. `stand`: carried on a steel post with a concrete foot, its underside that high (m).
 */
export const spaceUrl = (model: string) => asset(`models/space/${model}.glb`)
const REACH = 3.5

const PLAIN: Record<string, THREE.MeshStandardMaterialParameters> = {
  // (its own file has neither colours nor normals: bare metal, flat facets)
  rassor: { color: 0xb6b0a4, roughness: 0.55, metalness: 0.3, flatShading: true },
}
const STEEL = new THREE.MeshStandardMaterial({ color: 0x7c828a, roughness: 0.45, metalness: 0.4 })
const CONCRETE = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.95, metalness: 0 })

export function SpaceModel({ model, height, stand = 0 }: { model: string; height: number; stand?: number }) {
  const { scene } = useGLTF(spaceUrl(model))
  const { parts, solid, r } = useMemo(() => {
    const src: THREE.Mesh[] = []
    scene.traverse((o) => void ((o as THREE.Mesh).isMesh && src.push(o as THREE.Mesh)))
    const parts = src.map((m) => {
      const geo = bakedGeometry(m, scene)
      let mat: THREE.MeshStandardMaterial
      if (PLAIN[model]) mat = new THREE.MeshStandardMaterial(PLAIN[model])
      else {
        mat = (m.material as THREE.MeshStandardMaterial).clone()
        // (under a black sky a metal reflects mostly black: a little sheen kept, its paint and foil let show)
        mat.metalness = Math.min(mat.metalness, 0.3)
        mat.roughness = Math.max(mat.roughness, 0.45)
      }
      return { geo, mat }
    })
    const box = new THREE.Box3()
    for (const { geo } of parts) box.union(new THREE.Box3().setFromBufferAttribute(geo.attributes.position as THREE.BufferAttribute))
    const s = height / (box.max.y - box.min.y)
    const m = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2))
    m.premultiply(new THREE.Matrix4().makeTranslation(0, stand, 0))
    const pos: number[] = []
    for (const { geo } of parts) {
      geo.applyMatrix4(m)
      const p = geo.attributes.position
      const ix = geo.index
      const n = ix ? ix.count : p.count
      for (let i = 0; i < n; i += 3) {
        const t = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k))
        if (Math.min(...t.map((v) => p.getY(v))) > REACH) continue
        for (const v of t) pos.push(p.getX(v), p.getY(v), p.getZ(v))
      }
    }
    const solid: [Float32Array, Uint32Array] | null = pos.length ? [new Float32Array(pos), Uint32Array.from({ length: pos.length / 3 }, (_, i) => i)] : null
    return { parts, solid, r: ((box.max.x - box.min.x) * s) / 2 }
  }, [scene, model, height, stand])
  useEffect(() => {
    shadowWake.frames = 4
    return () =>
      parts.forEach((p) => {
        p.geo.dispose()
        p.mat.dispose()
      })
  }, [parts])
  const foot = Math.min(1.3, r * 0.5)
  return (
    <group userData={{ noCollide: !!solid || !stand, space: model }}>
      {parts.map(({ geo, mat }, i) => (
        <mesh key={i} geometry={geo} material={mat} castShadow receiveShadow />
      ))}
      {stand > 0 && (
        <>
          <mesh material={STEEL} position-y={(stand + 0.3) / 2} castShadow receiveShadow>
            <cylinderGeometry args={[0.12, 0.2, stand + 0.3, 16]} />
          </mesh>
          <mesh material={CONCRETE} position-y={0.1} castShadow receiveShadow>
            <cylinderGeometry args={[foot, foot + 0.12, 0.5, 32]} />
          </mesh>
        </>
      )}
      {solid && (
        <RigidBody type="fixed" colliders={false}>
          <TrimeshCollider args={solid} />
        </RigidBody>
      )}
    </group>
  )
}
