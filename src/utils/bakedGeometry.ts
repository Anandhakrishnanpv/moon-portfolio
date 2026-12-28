import * as THREE from 'three'

/**
 * A loaded mesh's geometry in its root's frame, as plain floats: the web models are quantised (integers, their scale
 * in the node), so a transform baked into them in place would clamp.
 */
export function bakedGeometry(mesh: THREE.Mesh, root?: THREE.Object3D): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  for (const k of ['position', 'normal', 'uv']) {
    const a = mesh.geometry.attributes[k]
    if (!a) continue
    const out = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) out[i * a.itemSize + j] = a.getComponent(i, j)
    g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize))
  }
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone())
  mesh.updateWorldMatrix(true, false)
  const m = mesh.matrixWorld.clone()
  if (root) m.premultiply(root.matrixWorld.clone().invert())
  return g.applyMatrix4(m)
}
