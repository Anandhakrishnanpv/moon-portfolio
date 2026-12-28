import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { asset } from '../../utils/asset'
import { bakedGeometry } from '../../utils/bakedGeometry'
import { GPU } from '../../app/gpu'

/**
 * Real equipment, scanned or modelled by others (docs/ASSETS.md), set about the sites: each kind of thing
 * is one instanced mesh a part, so twenty crates are one draw call. Only what stands near the camera is drawn (the
 * lists are made again as it moves).
 */
const PROPS_URL = asset('models/props/props.glb')
const space = (n: string) => asset(`models/space/${n}.glb`)
/** Things with a file of their own; everything else is a node of props.glb, by its name. */
const OWN: Record<string, string> = { suit: space('suit') }

export interface Placed {
  prop: string
  /** Where its foot stands (the field's frame), its turn about the upright, its size. */
  p: [number, number, number]
  yaw?: number
  s?: number
  /** Leant over: about its own x and z (rad). */
  lean?: [number, number]
}
interface Part {
  mesh: THREE.InstancedMesh
  /** every piece of this kind: its matrix, its place */
  all: { m: THREE.Matrix4; p: THREE.Vector3 }[]
}

export function PropField({ items, show = 85, shadows = false }: { items: Placed[]; show?: number; shadows?: boolean }) {
  const used = useMemo(() => [...new Set(items.map((i) => i.prop))], [items])
  const urls = useMemo(() => [PROPS_URL, ...used.filter((u) => OWN[u]).map((u) => OWN[u])], [used])
  const files = useGLTF(urls)
  const camera = useThree((s) => s.camera)
  const group = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const parts: Part[] = []
    const e = new THREE.Euler()
    for (const u of used) {
      const of = items.filter((i) => i.prop === u)
      const root = OWN[u] ? files[urls.indexOf(OWN[u])].scene : files[0].scene.getObjectByName(u)
      if (!root) continue
      const src: THREE.Mesh[] = []
      root.traverse((o) => void ((o as THREE.Mesh).isMesh && src.push(o as THREE.Mesh)))
      // (props.glb's things stand on their own feet already; the spacecraft are set on theirs here)
      const geos = src.map((m) => bakedGeometry(m, files[urls.indexOf(OWN[u] ?? PROPS_URL)].scene))
      const box = new THREE.Box3()
      geos.forEach((g) => box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute)))
      const foot = OWN[u] ? new THREE.Vector3(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2) : new THREE.Vector3()
      const all = of.map((i) => {
        const s = i.s ?? 1
        const p = new THREE.Vector3(...i.p)
        const m = new THREE.Matrix4().compose(
          p,
          new THREE.Quaternion().setFromEuler(e.set(i.lean?.[0] ?? 0, i.yaw ?? 0, i.lean?.[1] ?? 0, 'YXZ')),
          new THREE.Vector3(s, s, s),
        )
        return { m, p }
      })
      src.forEach((m, k) => {
        const g = geos[k].translate(foot.x, foot.y, foot.z)
        if (!g.attributes.normal) g.computeVertexNormals()
        const mat = (m.material as THREE.MeshStandardMaterial).clone()
        // (a wholly metallic surface is black under a black sky)
        mat.metalness = Math.min(mat.metalness, 0.45)
        const mesh = new THREE.InstancedMesh(g, mat, of.length)
        mesh.count = 0
        mesh.frustumCulled = false
        mesh.castShadow = mesh.receiveShadow = shadows
        parts.push({ mesh, all })
      })
    }
    return parts
  }, [files, items, shadows, urls, used])
  useEffect(
    () => () =>
      parts.forEach(({ mesh }) => {
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
        mesh.dispose()
      }),
    [parts],
  )
  const at = useRef({ parts: null as Part[] | null, p: new THREE.Vector3(1e9, 0, 0), v: new THREE.Vector3() })
  useFrame(() => {
    const g = group.current,
      s = at.current
    if (!g) return
    g.worldToLocal(s.v.copy(camera.position))
    if (s.parts === parts && s.v.distanceToSquared(s.p) < 16) return
    s.parts = parts
    s.p.copy(s.v)
    const far = GPU.dedicated ? show : show * 0.6
    for (const { mesh, all } of parts) {
      let n = 0
      for (const i of all) {
        if (i.p.distanceToSquared(s.v) > far * far) continue
        mesh.setMatrixAt(n, i.m)
        n++
      }
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group ref={group} userData={{ noCollide: true }}>
      {parts.map(({ mesh }, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  )
}
