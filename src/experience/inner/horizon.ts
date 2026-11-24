import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE } from '../world/planet'
import { R_IN } from './plan'

/**
 * What needn't be drawn, with nothing lost:
 *  - the inner world is a small ball (110 m): most of it is always over its own horizon. `measure` finds how far
 *    round and how high a thing reaches; `overHorizon` says whether the ball hides all of it from the camera;
 *  - hidden things cost nothing: `skipWhenHidden` stops three.js walking a hidden group's children every frame;
 *  - `mergeKids` draws a moving group's own fixed pieces as one piece per material;
 *  - `pack` stores a finished mesh's normals in a quarter of the space and lets go of the copy kept in memory.
 */
export { skipWhenHidden } from './skipHidden'
export type Reach = { dir: THREE.Vector3; ang: number; top: number }
const v = new THREE.Vector3()
/** Meshes (and points) under `root` as they stand; null if it has none. */
export function measure(root: THREE.Object3D, moves = 0): Reach | null {
  root.updateWorldMatrix(true, true)
  const pts: THREE.Vector3[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.geometry) return
    const inst = o as THREE.InstancedMesh
    if (inst.isInstancedMesh) {
      if (!inst.boundingSphere) inst.computeBoundingSphere()
      const s = inst.boundingSphere!
      for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).multiplyScalar(s.radius).add(s.center).applyMatrix4(m.matrixWorld))
      return
    }
    // (its own points, some of them: a box round a thing this size on a ball reaches far past it)
    const p = m.geometry.getAttribute('position')
    if (!p) return
    const step = Math.max(1, Math.floor(p.count / 3000))
    for (let i = 0; i < p.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld))
  })
  if (!pts.length) return null
  const dir = new THREE.Vector3()
  for (const p of pts) dir.add(v.copy(p).sub(CENTRE).normalize())
  dir.normalize()
  let ang = 0,
    top = R_IN
  for (const p of pts) {
    v.copy(p).sub(CENTRE)
    top = Math.max(top, v.length())
    ang = Math.max(ang, Math.acos(THREE.MathUtils.clamp(v.normalize().dot(dir), -1, 1)))
  }
  return { dir, ang: ang + 0.012 + moves / R_IN, top: top + moves + 0.5 }
}
export function overHorizon(cam: THREE.Vector3, r: Reach) {
  v.copy(cam).sub(CENTRE)
  const rc = v.length()
  if (rc < R_IN) return false // (down in the Rift or the pit: the rims are the horizon)
  const a = Math.acos(THREE.MathUtils.clamp(v.divideScalar(rc).dot(r.dir), -1, 1))
  // (0.05 rad: 5.5 m of grace, for the ground's openings)
  return a > Math.acos(R_IN / rc) + Math.acos(R_IN / r.top) + r.ang + 0.05
}
export function mergeKids(g: THREE.Object3D) {
  const by = new Map<THREE.Material, THREE.Mesh[]>()
  for (const c of [...g.children]) {
    const m = c as THREE.Mesh
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.children.length || Array.isArray(m.material) || m.material.type === 'ShaderMaterial') continue
    by.set(m.material, [...(by.get(m.material) ?? []), m])
  }
  for (const [mat, list] of by) {
    if (list.length < 2) continue
    const merged = mergeGeometries(
      list.map((m) => {
        m.updateMatrix()
        const n = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
        for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a)
        return n.applyMatrix4(m.matrix)
      }),
    )
    if (!merged) continue
    for (const m of list) {
      g.remove(m)
      m.geometry.dispose()
    }
    merged.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count * 2), 2))
    const o = new THREE.Mesh(merged, mat)
    o.castShadow = list[0].castShadow
    o.receiveShadow = list[0].receiveShadow
    g.add(o)
  }
}
/** For a static, finished mesh: smaller normals, and the arrays let go once they're on the graphics card. */
export function pack(g: THREE.BufferGeometry) {
  const n = g.getAttribute('normal')
  if (n && n.array instanceof Float32Array) {
    const a = new Int8Array(n.count * 4)
    for (let i = 0; i < n.count; i++) {
      a[i * 4] = Math.round(n.getX(i) * 127)
      a[i * 4 + 1] = Math.round(n.getY(i) * 127)
      a[i * 4 + 2] = Math.round(n.getZ(i) * 127)
    }
    g.setAttribute('normal', new THREE.BufferAttribute(a, 4, true))
  }
  g.computeBoundingSphere()
  g.computeBoundingBox()
  for (const k of Object.keys(g.attributes)) {
    const at = g.attributes[k] as THREE.BufferAttribute
    at.onUpload(function (this: THREE.BufferAttribute) {
      ;(this as unknown as { array: unknown }).array = new (this.array.constructor as Float32ArrayConstructor)(0)
    })
  }
}
