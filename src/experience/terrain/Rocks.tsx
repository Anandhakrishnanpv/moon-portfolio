import { useLayoutEffect, useMemo, useRef } from 'react'
import { timed } from '../../utils/perfMarks'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { asset } from '../../utils/asset'
import { bakedGeometry } from '../../utils/bakedGeometry'
import { GRAVEL, VARIANTS, scatter, type Rock } from './rockScatter'
import { ANISO, GPU } from '../../app/gpu'
import { PLANET_R } from './heightfield'

const COBBLE_LITE = 22 // m
const WHITE = new THREE.Color(1, 1, 1)

const CAPACITY = [2600, 700, 2400] // instances per shape variant: cobbles, boulders, gravel (above the densest fields)
// Level of detail: past NEAR metres (from the scatter centre, which is the rover's 16 m cell) a rock is
// drawn with a coarser mesh of the same shape (SHAPES): at that distance it's a few
// dozen pixels and the difference doesn't show, but the triangles (and their shadow-pass copies) do.
const NEAR = [18, 45, 14] // m: cobbles, boulders, gravel
const LODS = 2
import { NOISE_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
import { REVEAL_GLSL, revealUniforms } from '../reveal/reveal'

/**
 * Rocks (placed by rockScatter.ts) around `center`, drawn with one instanced mesh per tier and shape
 * variant, regenerated when the center moves to another 32 m cell.
 */

/**
 * The shapes: eight real stones, scanned (Poly Haven, CC0: seven of them its Moon rocks; scripts/space-build.mjs makes
 * them a unit across, the foot sunk 0.2 under the ground, each at four levels of detail — node r<shape>l<level>). Their
 * relief and tone are one atlas (scripts/surfaces-bake.py: normal x and y, and the tone), so every rock on the moon is
 * one material.
 */
const ROCKS_URL = asset('models/rocks/rocks.glb')
useGLTF.preload(ROCKS_URL)
/** For each tier (cobbles, boulders, gravel): its first shape, and the near and the far mesh's level of detail. */
const SHAPES: [number, number, number][] = GPU.dedicated
  ? [
      [4, 1, 2],
      [0, 0, 1],
      [4, 2, 3],
    ]
  : [
      [4, 2, 3],
      [0, 1, 2],
      [4, 3, 3],
    ]
const atlas = (() => {
  const t = new THREE.TextureLoader().load(asset('textures/moon/rocks-atlas.jpg'))
  t.flipY = false // (glTF's uvs)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = ANISO
  return t
})()
const rockUniforms = { tRock: { value: atlas } }

function rockMaterial(): THREE.MeshStandardMaterial {
  // Rock is a little brighter than mature soil (albedo ~0.12–0.18), dusted on top.
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, revealUniforms, noiseUniforms, rockUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;\nvarying vec2 vRockUv;\nvarying vec3 vRockC;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRockP = position;\nvRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);\nvRockW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\nvRockUv = uv;\nvRockC = instanceMatrix[3].xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;\nvarying vec2 vRockUv;\nvarying vec3 vRockC;\nuniform sampler2D tRock;\n${NOISE_GLSL}\n${TNOISE_GLSL}\n${REVEAL_GLSL}`,
      )
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor = revealGround(gl_FragColor, vRockW, length(fwidth(vRockW)) * 0.7);',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float grain = tnoise3(vRockP * 23.0) * 0.6 + tnoise3(vRockP * 61.0) * 0.4;
// Each rock its own stone: dark basalt to lighter breccia (from its position: varies per rock).
float stone = fract(sin(dot(floor(vRockC * 7.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
float dusty = smoothstep(0.25, 0.85, dot(vRockN, normalize(vRockW + vec3(0.0, ${PLANET_R.toFixed(3)}, 0.0)))); // (local up)
vec3 scan = texture2D(tRock, vRockUv).rgb; // (the scanned stone: its relief, and its tone about the middle)
diffuseColor.rgb *= mix(0.13, 0.22, stone) * (0.86 + 0.3 * grain) * (0.3 + 1.4 * scan.b);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.108, 0.105), dusty * 0.6);`,
      )
      // The scan's relief: its normals, in the frame of its uvs (worked out per pixel: no tangents to store).
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vRockUv), st1 = dFdy(vRockUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  if (det > 0.0) {
    vec2 sn = (scan.rg * 2.0 - 1.0) * vec2(1.25, -1.25);
    normal = normalize((T * sn.x + B * sn.y) * inversesqrt(det) * faceDirection + normal * sqrt(max(0.05, 1.0 - dot(sn, sn))));
  }
}`,
      )
  }
  m.customProgramCacheKey = () => 'lunar-rock-v10'
  return m
}

/** Splits each shape variant's rocks into the near and far meshes' lists. */
function split(lists: Rock[][], cx: number, cy: number, cz: number): Rock[][] {
  return lists.flatMap((list, vi) => {
    const near = NEAR[Math.floor(vi / VARIANTS)]
    const a: Rock[] = [],
      b: Rock[] = []
    for (const r of list) (Math.hypot(r.x - cx, r.y - cy, r.z - cz) < near ? a : b).push(r)
    return [a, b]
  })
}

export function Rocks({ center, keepClear = [] }: { center: [number, number, number]; keepClear?: [number, number, number, number][] }) {
  // Meshes: for each tier and shape variant, a near and a far one (index (tier × VARIANTS + variant) × 2 + lod).
  const { nodes } = useGLTF(ROCKS_URL)
  const geos = useMemo(
    () =>
      SHAPES.flatMap(([first, near, far]) =>
        Array.from({ length: VARIANTS }, (_, i) => [near, far].map((l) => bakedGeometry(nodes[`r${first + i}l${l}`] as THREE.Mesh))).flat(),
      ),
    [nodes],
  )
  const mat = useMemo(rockMaterial, [])
  // Regenerate only when the center moves to another 16 m cell (of world space).
  const [cx, cy, cz] = center.map((v) => Math.round(v / 16) * 16)
  const clearKey = JSON.stringify(keepClear)
  const rocks = useMemo(
    () =>
      timed('scatter', () => {
        const all = split(scatter({ x: cx, y: cy, z: cz }, keepClear), cx, cy, cz)
        if (GPU.dedicated) return all
        // Integrated graphics: small cobbles drawn only out to 22 m (past that they're about a pixel), and
        // no gravel. (Only the drawing: the physics, in its worker, keeps its own full list.)
        return all.map((list, i) => {
          const tier = Math.floor(i / (VARIANTS * LODS))
          return tier === 0 ? list.filter((r) => Math.hypot(r.x - cx, r.y - cy, r.z - cz) < COBBLE_LITE) : tier === GRAVEL ? [] : list
        })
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
        // Far off, the terrain is drawn coarser than the ground the rocks are set on (most on the massifs'
        // slopes): sink them a little deeper with distance, so none floats as a dark dash on the hills.
        const far = Math.min(1, Math.max(0, (Math.hypot(r.x - cx, r.y - cy, r.z - cz) - 40) / 100))
        if (far > 0) p.addScaledVector(r.up, -far * Math.min(0.5, 0.18 * r.d + 0.1))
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
  }, [rocks, cx, cy, cz])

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
          args={[g, mat, CAPACITY[Math.floor(i / (VARIANTS * LODS))]]}
          castShadow={Math.floor(i / (VARIANTS * LODS)) !== GRAVEL}
          receiveShadow
        />
      ))}
    </group>
  )
}
