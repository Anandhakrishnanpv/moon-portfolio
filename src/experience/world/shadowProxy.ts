import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * A structure's still pieces cast their shadow as one: the same triangles, merged (positions only), drawn in the
 * shadow map alone. Piece by piece they were a third of the hollow's draw calls. `shadowPass(true)` when the
 * shadow map is about to be drawn, `shadowPass(false)` at the start of each picture (world/Lighting.tsx).
 */
const proxies = new Set<THREE.Mesh>()
const mats = new Map<THREE.Side, THREE.MeshBasicMaterial>()
export function shadowPass(on: boolean) {
  for (const p of proxies) p.visible = on
}
/** Merges the shadows of `root`'s own static meshes (not their children's); before their arrays are let go. */
export function mergeShadows(root: THREE.Object3D) {
  const by = new Map<THREE.Side, THREE.Mesh[]>()
  for (const o of root.children) {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.castShadow || m.matrixAutoUpdate || (m as THREE.InstancedMesh).isInstancedMesh || m.customDepthMaterial || Array.isArray(m.material)) continue
    by.set(m.material.side, [...(by.get(m.material.side) ?? []), m])
  }
  const made: THREE.Mesh[] = []
  for (const [side, list] of by) {
    if (list.length < 2) continue
    const geo = mergeGeometries(
      list.map((m) => {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry
        const n = new THREE.BufferGeometry()
        n.setAttribute('position', (g.getAttribute('position') as THREE.BufferAttribute).clone())
        return n.applyMatrix4(m.matrix)
      }),
    )
    if (!geo) continue
    geo.computeBoundingSphere()
    geo.computeBoundingBox()
    if (!mats.has(side)) mats.set(side, new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false }))
    const p = new THREE.Mesh(geo, mats.get(side))
    p.matrixAutoUpdate = false
    p.castShadow = true
    p.visible = false
    for (const m of list) m.castShadow = false
    root.add(p)
    proxies.add(p)
    made.push(p)
  }
  return () => {
    for (const p of made) {
      // (kept on the list: React may take a structure down and put the same one straight back, and one
      // forgotten while it was switched on stayed in the picture, white)
      p.visible = false
      p.geometry.dispose()
    }
  }
}
