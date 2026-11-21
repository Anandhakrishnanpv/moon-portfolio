import { useLayoutEffect, useMemo, useRef } from 'react'
import { timed } from '../../utils/perfMarks'
import * as THREE from 'three'
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GRAVEL, TIERS, VARIANTS, scatter, type Rock } from './rockScatter'
import { GPU } from '../../app/gpu'
import { PLANET_R } from './heightfield'

const COBBLE_LITE = 22 // m
const WHITE = new THREE.Color(1, 1, 1)

const CAPACITY = [2600, 700, 2400] // instances per shape variant: cobbles, boulders, gravel (above the densest fields)
// Level of detail: past NEAR metres (from the scatter centre, which is the rover's 16 m cell) a rock is
// drawn with a coarser mesh of the same shape (FAR_DETAIL subdivisions): at that distance it's a few
// dozen pixels and the difference doesn't show, but the triangles (and their shadow-pass copies) do.
const NEAR = [18, 45, 14] // m: cobbles, boulders, gravel
const FAR_DETAIL = [1, 2, 0]
const LODS = 2
import { NOISE_GLSL, PERTURB_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
import { REVEAL_GLSL, revealUniforms } from '../reveal/reveal'

/**
 * Rocks (placed by rockScatter.ts) around `center`, drawn with one instanced mesh per tier and shape
 * variant, regenerated when the center moves to another 32 m cell.
 */

/**
 * A rock as in the Apollo photographs: a broken block of basalt or breccia, its fracture faces worn round
 * at the edges by a few billion years of micrometeorites, lumpy, sitting a little buried. Built from a
 * subdivided icosahedron: low-frequency lumps, then cut by 7–11 random planes close in (the fracture faces,
 * met with a small soft minimum: edges worn, not glassy), a flattened, deeply buried base; normals creased
 * at 32°, so the fracture faces read as faces and the lumps stay smooth (the pits and grain are in the
 * shader). Shapes vary: blocks, flat slabs, tall shards. (With fewer, farther cuts, softly blended and
 * smooth-shaded, they came out as eggs and potatoes.)
 */
function rockGeometry(seed: number, detail: number): THREE.BufferGeometry {
  let st = seed * 9301 + 49297
  const rnd = () => (st = (st * 233280 + 49297) % 233280) / 233280
  const planes = Array.from({ length: 7 + Math.floor(rnd() * 5) }, () => {
    const n = new THREE.Vector3(rnd() * 2 - 1, rnd() * 1.6 - 0.4, rnd() * 2 - 1).normalize()
    return { n, d: 0.19 + rnd() * 0.14 }
  })
  const kind = rnd()
  const stretch =
    kind < 0.3
      ? new THREE.Vector3(1.2 + rnd() * 0.4, 0.42 + rnd() * 0.15, 1 + rnd() * 0.3) // a flat slab
      : kind < 0.45
        ? new THREE.Vector3(0.8 + rnd() * 0.2, 1 + rnd() * 0.3, 0.75 + rnd() * 0.2) // a tall shard
        : new THREE.Vector3(1 + rnd() * 0.35, 0.65 + rnd() * 0.25, 0.85 + rnd() * 0.3) // a block
  const g0 = new THREE.IcosahedronGeometry(0.5, detail)
  g0.deleteAttribute('normal')
  g0.deleteAttribute('uv')
  const g = mergeVertices(g0)
  g0.dispose()
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const s = seed * 17.3
  const smin = (a: number, b: number, k: number) => {
    const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k))
    return b * (1 - h) + a * h - k * h * (1 - h)
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const lump = Math.sin(v.x * 2.1 + s) * Math.sin(v.y * 2.5 - s) * Math.sin(v.z * 1.9 + s * 0.5)
    const fine = Math.sin(v.x * 7.3 - s) * Math.sin(v.y * 6.1 + s * 0.3) * Math.sin(v.z * 8.2 + s)
    let r = 0.5 * (1 + 0.2 * lump + 0.035 * fine)
    // Fractures: the ray from the centre stops at each plane it meets (soft minimum: worn edges).
    for (const pl of planes) {
      const c = v.dot(pl.n)
      if (c > 0.05) r = smin(r, pl.d / c, 0.012)
    }
    v.multiplyScalar(r).multiply(stretch)
    if (v.y < -0.1) v.y = -0.1 + (v.y + 0.1) * 0.25 // the buried base, flattened (sunk deeper by the placement)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  const creased = toCreasedNormals(g, THREE.MathUtils.degToRad(32))
  g.dispose()
  return creased
}

function rockMaterial(): THREE.MeshStandardMaterial {
  // Rock is a little brighter than mature soil (albedo ~0.12–0.18), dusted on top.
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, revealUniforms, noiseUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;\nvarying float vRockS;\nvarying vec3 vRockC;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRockP = position;\nvRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);\nvRockW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\nvRockS = length(instanceMatrix[0].xyz);\nvRockC = instanceMatrix[3].xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\nvarying vec3 vRockW;\nvarying float vRockS;\nvarying vec3 vRockC;\n${NOISE_GLSL}\n${TNOISE_GLSL}\n${PERTURB_GLSL}\n${REVEAL_GLSL}`,
      )
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\ngl_FragColor = revealGround(gl_FragColor, vRockW, length(fwidth(vRockW)) * 0.7);',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float grain = tnoise3(vRockP * 23.0) * 0.6 + tnoise3(vRockP * 61.0) * 0.4;
// Each rock its own stone: dark basalt to lighter, speckled breccia (from its position: varies per rock).
float stone = fract(sin(dot(floor(vRockC * 7.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
float clast = smoothstep(0.62, 0.7, tnoise3(vRockP * 9.0)) * step(0.55, stone);
float dusty = smoothstep(0.25, 0.85, dot(vRockN, normalize(vRockW + vec3(0.0, ${PLANET_R.toFixed(3)}, 0.0)))); // (local up)
diffuseColor.rgb *= mix(0.13, 0.22, stone) * (0.78 + 0.5 * grain) * (1.0 + 0.6 * clast);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.108, 0.105), dusty * 0.6);`,
      )
      // Surface relief, in true metres (the shape is stored at unit size, vRockS its scale): a few vesicles
      // (gas pits in the basalt) and grain, each faded out before it's finer than a couple of pixels.
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 q = vRockP * vRockS; // metres, the rock's own frame
  float fwR = length(fwidth(vRockW));
  float pits = -smoothstep(0.66, 0.8, tnoise3(q * 14.0)) * 0.003 * (1.0 - smoothstep(0.01, 0.03, fwR));
  float grain = (tnoise3(q * 40.0) - 0.5) * 0.003 * (1.0 - smoothstep(0.004, 0.012, fwR)) + (tnoise3(q * 5.0) - 0.5) * 0.02 * (1.0 - smoothstep(0.04, 0.12, fwR));
  float hr = pits + grain;
  normal = perturbNormalH(-vViewPosition, normal, vec2(dFdx(hr), dFdy(hr)), faceDirection);
}`,
      )
  }
  m.customProgramCacheKey = () => 'lunar-rock-v8'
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
  const geos = useMemo(
    () =>
      TIERS.flatMap((t, ti) =>
        Array.from({ length: VARIANTS }, (_, i) => [rockGeometry(i + 1, t.detail), rockGeometry(i + 1, Math.min(t.detail, FAR_DETAIL[ti]))]).flat(),
      ),
    [],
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
