import { useLayoutEffect, useMemo, useRef } from 'react'
import { timed } from '../../utils/perfMarks'
import * as THREE from 'three'
import { TIERS, VARIANTS, scatter } from './rockScatter'
import { GPU } from '../../app/gpu'

const COBBLE_LITE = 22 // m

const CAPACITY = [2600, 700] // instances per shape variant: cobbles, boulders (well above the densest fields)
import { NOISE_GLSL } from '../../shaders/common'
import { REVEAL_GLSL, revealUniforms } from '../reveal/reveal'

/**
 * Rocks (placed by rockScatter.ts) around `center`, drawn with one instanced mesh per tier and shape
 * variant, regenerated when the center moves to another 32 m cell.
 */

/** An irregular rock: a subdivided icosahedron pushed about by noise, faceted like broken basalt. */
function rockGeometry(seed: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, detail)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const s = seed * 17.3
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const n = Math.sin(v.x * 3.1 + s) * Math.sin(v.y * 2.7 - s) * Math.sin(v.z * 3.7 + s * 0.5)
    const facets = Math.floor((v.x * 2.3 + v.y * 1.7 + v.z * 2.9 + s) * 1.5) / 1.5 - (v.x * 2.3 + v.y * 1.7 + v.z * 2.9 + s)
    v.multiplyScalar(0.5 * (1 + 0.28 * n + 0.08 * facets))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals() // the icosahedron is non-indexed: per-face normals, hard-edged facets
  return g
}

function rockMaterial(): THREE.MeshStandardMaterial {
  // Rock is a little brighter than mature soil (albedo ~0.12–0.18), dusted on top.
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, revealUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRockP = position;\nvRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);\nvRockW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;\n${NOISE_GLSL}\n${REVEAL_GLSL}`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = revealGround(gl_FragColor, vRockW, length(fwidth(vRockW.xz)));')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float grain = vnoise3(vRockP * 23.0) * 0.6 + vnoise3(vRockP * 61.0) * 0.4;
float dusty = smoothstep(0.25, 0.85, vRockN.y);
diffuseColor.rgb *= 0.145 * (0.8 + 0.45 * grain);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.093, 0.09), dusty * 0.7);`,
      )
  }
  m.customProgramCacheKey = () => 'lunar-rock-v2'
  return m
}

export function Rocks({ center, keepClear = [] }: { center: [number, number]; keepClear?: [number, number, number][] }) {
  const geos = useMemo(() => TIERS.flatMap((t) => Array.from({ length: VARIANTS }, (_, i) => rockGeometry(i + 1, t.detail))), [])
  const mat = useMemo(rockMaterial, [])
  // Regenerate only when the center moves to another 32 m cell.
  const cx = Math.round(center[0] / 32) * 32,
    cz = Math.round(center[1] / 32) * 32
  const clearKey = JSON.stringify(keepClear)
  const rocks = useMemo(
    () =>
      timed('scatter', () => {
        const all = scatter(cx, cz, keepClear)
        if (GPU.dedicated) return all
        // Integrated graphics: small cobbles drawn only out to 22 m (past that they're about a pixel).
        // (Only the drawing: the physics, in its worker, keeps its own full list.)
        return all.map((list, i) => (i < VARIANTS ? list.filter((r) => Math.hypot(r.x - cx, r.z - cz) < COBBLE_LITE) : list))
      }),
    // (keepClear is read by value: clearKey stands for it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cx, cz, clearKey],
  )
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      s = new THREE.Vector3(),
      p = new THREE.Vector3(),
      c = new THREE.Color()
    rocks.forEach((list, vi) => {
      const mesh = meshes.current[vi]
      if (!mesh) return
      const n = Math.min(list.length, mesh.instanceMatrix.count)
      list.slice(0, n).forEach((r, i) => {
        q.setFromEuler(r.rot)
        s.set(r.d, r.d * r.flat, r.d * (0.75 + 0.25 * r.tone))
        p.set(r.x, r.y, r.z)
        mesh.setMatrixAt(i, m.compose(p, q, s))
        mesh.setColorAt(i, c.setScalar(0.85 + 0.3 * r.tone))
      })
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    })
  }, [rocks])

  // Fixed capacity per mesh, so moving on only rewrites instances (re-creating meshes stuttered).
  return (
    <group name="rocks">
      {geos.map((g, i) => (
        <instancedMesh key={i} ref={(el) => void (meshes.current[i] = el)} args={[g, mat, CAPACITY[Math.floor(i / VARIANTS)]]} castShadow receiveShadow />
      ))}
    </group>
  )
}
