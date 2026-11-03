import { useLayoutEffect, useMemo, useRef } from 'react'
import { timed } from '../../utils/perfMarks'
import * as THREE from 'three'
import { TIERS, VARIANTS, scatter } from './rockScatter'
import { GPU } from '../../app/gpu'
import { PLANET_R } from './heightfield'

const COBBLE_LITE = 22 // m
const WHITE = new THREE.Color(1, 1, 1)

const CAPACITY = [2600, 700] // instances per shape variant: cobbles, boulders (well above the densest fields)
import { NOISE_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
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
    Object.assign(shader.uniforms, revealUniforms, noiseUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRockP = position;\nvRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);\nvRockW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;\n${NOISE_GLSL}\n${TNOISE_GLSL}\n${REVEAL_GLSL}`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = revealGround(gl_FragColor, vRockW, length(fwidth(vRockW)) * 0.7);')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float grain = tnoise3(vRockP * 23.0) * 0.6 + tnoise3(vRockP * 61.0) * 0.4;
float dusty = smoothstep(0.25, 0.85, dot(vRockN, normalize(vRockW + vec3(0.0, ${PLANET_R.toFixed(3)}, 0.0)))); // (local up)
diffuseColor.rgb *= 0.145 * (0.8 + 0.45 * grain);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.093, 0.09), dusty * 0.7);`,
      )
  }
  m.customProgramCacheKey = () => 'lunar-rock-v4'
  return m
}

export function Rocks({ center, keepClear = [] }: { center: [number, number, number]; keepClear?: [number, number, number, number][] }) {
  const geos = useMemo(() => TIERS.flatMap((t) => Array.from({ length: VARIANTS }, (_, i) => rockGeometry(i + 1, t.detail))), [])
  const mat = useMemo(rockMaterial, [])
  // Regenerate only when the center moves to another 16 m cell (of world space).
  const [cx, cy, cz] = center.map((v) => Math.round(v / 16) * 16)
  const clearKey = JSON.stringify(keepClear)
  const rocks = useMemo(
    () =>
      timed('scatter', () => {
        const all = scatter({ x: cx, y: cy, z: cz }, keepClear)
        if (GPU.dedicated) return all
        // Integrated graphics: small cobbles drawn only out to 22 m (past that they're about a pixel).
        // (Only the drawing: the physics, in its worker, keeps its own full list.)
        return all.map((list, i) => (i < VARIANTS ? list.filter((r) => Math.hypot(r.x - cx, r.y - cy, r.z - cz) < COBBLE_LITE) : list))
      }),
    // (keepClear is read by value: clearKey stands for it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cx, cy, cz, clearKey],
  )
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      qUp = new THREE.Quaternion(),
      Y = new THREE.Vector3(0, 1, 0),
      s = new THREE.Vector3(),
      p = new THREE.Vector3(),
      c = new THREE.Color()
    rocks.forEach((list, vi) => {
      const mesh = meshes.current[vi]
      if (!mesh) return
      const n = Math.min(list.length, mesh.instanceMatrix.count)
      list.slice(0, n).forEach((r, i) => {
        // Stood on the local vertical, then turned and tipped as scattered.
        q.setFromEuler(r.rot).premultiply(qUp.setFromUnitVectors(Y, r.up))
        s.set(r.d, r.d * r.flat, r.d * (0.75 + 0.25 * r.tone))
        p.set(r.x, r.y, r.z)
        mesh.setMatrixAt(i, m.compose(p, q, s))
        mesh.setColorAt(i, c.setScalar(0.85 + 0.3 * r.tone))
      })
      // Never zero instances: an empty mesh isn't drawn at all, and its first draw later, mid-drive, set up
      // its pipeline on the spot (a freeze on Direct3D). An empty one draws one invisible (zero-size) rock.
      if (n === 0) mesh.setMatrixAt(0, m.makeScale(0, 0, 0))
      mesh.count = Math.max(1, n)
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    })
  }, [rocks])

  // Fixed capacity per mesh, so moving on only rewrites instances (re-creating meshes stuttered).
  return (
    <group name="rocks">
      {geos.map((g, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            meshes.current[i] = el
            // Per-instance colour from the start: adding it later switches the shader to another variant,
            // compiled on first use mid-drive (~0.45 s on Direct3D: a visible freeze).
            if (el && !el.instanceColor) el.setColorAt(0, WHITE)
          }}
          args={[g, mat, CAPACITY[Math.floor(i / VARIANTS)]]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}
