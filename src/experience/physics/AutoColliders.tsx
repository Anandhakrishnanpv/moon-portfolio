import { useEffect } from 'react'
import { useRapier } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { altitude } from '../world/planet'

/**
 * Solid where it's drawn: a convex hull collider fitted to every static mesh under `root` that stands
 * where a rover or the astronaut could touch it (the props of the station sites, the landers, the ramps'
 * supports, the cave's furnishings). The hand-placed boxes before this covered the main shapes only, and
 * a collision audit (scripts/qa/collide.js) found most props open: driven and walked through.
 *
 * Skipped: what can't be touched (glowing, see-through or shader-drawn things: beams, holograms, decals),
 * flat things on the ground (pads, rings: driven over), anything wholly above 3 m, and skinned figures.
 * Each mesh is one hull (a mesh's parts are usually convex enough; a hull fills a mesh's hollows, which is
 * what a vehicle should meet). Built once, `delay` ms after mounting (so loaded models are in place).
 */
export function AutoColliders({ root, delay = 600, minHeight = 0.12 }: { root: React.RefObject<THREE.Object3D | null>; delay?: number; minHeight?: number }) {
  const { world, rapier } = useRapier()
  useEffect(() => {
    let body: RAPIER.RigidBody | null = null
    const id = window.setTimeout(() => {
      const r = root.current
      if (!r) return
      r.updateMatrixWorld(true)
      body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
      const v = new THREE.Vector3()
      r.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.geometry?.attributes?.position) return
        if (m.userData.noCollide) return
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material & { colorWrite?: boolean }
        if (
          !mat ||
          mat.transparent ||
          (mat as THREE.ShaderMaterial).isShaderMaterial ||
          (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial ||
          mat.colorWrite === false
        )
          return
        for (let p: THREE.Object3D | null = m; p; p = p.parent) if (p.userData.noCollide) return
        const pos = m.geometry.attributes.position
        const step = Math.max(1, Math.floor(pos.count / 600))
        const pts: number[] = []
        let lo = Infinity,
          hi = -Infinity
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
          const a = altitude(v, 1)
          lo = Math.min(lo, a)
          hi = Math.max(hi, a)
          pts.push(v.x, v.y, v.z)
        }
        if (pts.length < 12 || hi - lo < minHeight || lo > 3) return
        // (guy wires and cables: long and a few centimetres thick — a rover would hang on them)
        m.geometry.computeBoundingBox()
        const size = m.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(m.getWorldScale(new THREE.Vector3()))
        const dims = [size.x, size.y, size.z].sort((a, b) => a - b)
        if (dims[1] < 0.05 && dims[2] > 1.5) return
        const desc = rapier.ColliderDesc.convexHull(new Float32Array(pts))
        if (desc) world.createCollider(desc.setFriction(0.7), body!)
      })
    }, delay)
    return () => {
      window.clearTimeout(id)
      if (body && world.getRigidBody(body.handle)) world.removeRigidBody(body)
    }
  }, [world, rapier, root, delay, minHeight])
  return null
}
