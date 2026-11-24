import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ConvexHullCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { NOISE_GLSL } from '../../shaders/common'
import { createTerrainMaterial } from '../terrain/terrainMaterial'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'
import { CHAMBERS, chartPoint, EAST, NORTH, POLE, R_CEIL, R_IN, RINGS, ROADS, type Road } from './plan'
import { axial, buildThroat, SHAFT_R } from './throat'
import { hollowZone } from './zone'
import * as plan from './plan'
import * as kit from './kit'
import { useHollow } from './progress'
import { BUILDERS } from './chambers/index'
import { buildGround } from './ground'
import { precompile } from './precompile'
import { createKitMats } from './kit'
import { bakeSurfaces, dressGroup, surfaced, surfaceUniforms } from './surface'
import { skipWhenHidden } from './skipHidden'
import { Inscriptions } from './Inscriptions'
import { FieldTech } from './FieldTech'
import { Chambers } from './ChamberSet'
import { City } from './city/City'
import { Eco } from './eco/Eco'
import { Gates } from './Gates'
import { Director } from './Director'

/**
 * The Hollow Moon's inside (docs/HOLLOW-MOON.md, inner/plan.ts): the Throat down from the research hall,
 * the crust's underside as a ceiling, the inner world's ground, the Arrival Plaza and the roads. Built at
 * load (shaders compiled behind the loader), drawn only while the player is inside.
 */
const C = CENTRE
const pole = new THREE.Vector3(...POLE),
  north = new THREE.Vector3(...NORTH),
  east = new THREE.Vector3(...EAST)
const ceilingLit = { value: 0 }
const chartUniforms = {
  uPole: { value: pole },
  uNorth: { value: north },
  uEast: { value: east },
  uCentre: { value: C.clone() },
}
const CHART_GLSL = /* glsl */ `
uniform vec3 uPole, uNorth, uEast, uCentre;
// (rho m over the inner ground from the plaza, theta rad clockwise from north)
vec2 chartOf(vec3 w) {
  vec3 d = normalize(w - uCentre);
  float rho = acos(clamp(dot(d, uPole), -1.0, 1.0)) * ${R_IN.toFixed(1)};
  float th = atan(dot(d, uEast), dot(d, uNorth));
  return vec2(rho, th);
}`

/** The crust's underside: rough lunar rock overhead (lit from below by the hollow's light), opened where
 * the Throat comes through, a few far lamps set in it where something up there was built. */
function ceilingMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x5d5b57, roughness: 1, metalness: 0, side: THREE.BackSide })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, chartUniforms, { uHole: { value: Math.cos((SHAFT_R + 0.5) / R_CEIL) }, uLit: ceilingLit })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uHole, uLit;\n' + NOISE_GLSL + CHART_GLSL)
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (dot(normalize(vW - uCentre), uPole) > uHole) discard;',
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat cr = abs(vnoise3(vW * 0.11) - 0.5); float cr2 = abs(vnoise3(vW * 0.34 + 7.0) - 0.5);\ndiffuseColor.rgb *= 0.5 + 0.75 * (vnoise3(vW * 0.07) * 0.5 + vnoise3(vW * 0.35) * 0.3 + vnoise3(vW * 1.3) * 0.2);\ndiffuseColor.rgb *= 0.86 + 0.5 * cr + 0.3 * cr2 * vnoise3(vW * 2.6);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
vec3 q = vW * 0.12;
float pt = step(0.992, hash13(floor(q))) * (1.0 - smoothstep(0.03, 0.2, length(fract(q) - 0.5)));
// (the rock catches the light of the city and the hollow's sun from below: seen, not black)
totalEmissiveRadiance += diffuseColor.rgb * vec3(0.95, 0.98, 1.05) * uLit * (0.16 + 0.2 * smoothstep(0.35, 0.75, vnoise3(vW * 0.05)));
totalEmissiveRadiance += vec3(1.4, 1.35, 1.2) * pt;`,
      )
  }
  m.customProgramCacheKey = () => 'inner-ceiling-6'
  return m
}

/** A road as a band on the inner ground (chart path or ring), with lines of light at its edges. */
function roadGeometry(r: Road) {
  const pts: [number, number][] = []
  if (r.ring !== undefined) for (let t = 0; t <= 360; t += 1.5) pts.push([r.ring, t])
  else if (r.path && r.path.length > 1)
    for (let k = 0; k < r.path.length - 1; k++) {
      const [a, b] = [r.path[k], r.path[k + 1]]
      const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], ((b[1] - a[1]) * Math.PI) / 180 * 100) / 2))
      for (let i = 0; i <= n; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])
    }
  if (pts.length < 2) return null
  const pos: number[] = [],
    edge: number[] = [],
    idx: number[] = []
  const P = (rho: number, th: number, lift: number) => new THREE.Vector3(...chartPoint(rho, th, lift))
  for (let i = 0; i < pts.length; i++) {
    const [rho, th] = pts[i]
    const [rho2, th2] = pts[Math.min(pts.length - 1, i + 1)]
    const [rho1, th1] = pts[Math.max(0, i - 1)]
    const c = P(rho, th, 0.05)
    const along = P(rho2, th2, 0.05).sub(P(rho1, th1, 0.05))
    const up = c.clone().sub(C).normalize()
    const side = new THREE.Vector3().crossVectors(along, up).normalize()
    for (const s of [-1, -0.92, 0.92, 1]) {
      const p = c.clone().addScaledVector(side, (s * r.w) / 2)
      pos.push(p.x, p.y, p.z)
      edge.push(Math.abs(s) > 0.95 ? 1 : 0)
    }
  }
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < 3; j++) {
      const a = i * 4 + j,
        b = a + 1,
        c = a + 4,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const ROAD_LIGHT: Partial<Record<Road['kind'], string>> = {
  boulevard: '#bfe9ff',
  ring: '#5af2ff',
  research: '#5af2ff',
  residential: '#ffcf8a',
  industrial: '#ffb347',
  military: '#ff4a4a',
  evacuation: '#ffb347',
  bridge: '#5af2ff',
  hidden: '#000000',
}

export function InnerWorld({ pose }: { pose: React.RefObject<RoverPose> }) {
  const throat = useMemo(buildThroat, [])
  const mats = useMemo(() => {
    // (the surface's own look, inside: lunar rock, white hull plating, dark machinery, small lamps)
    const rock = surfaced(new THREE.MeshStandardMaterial({ color: 0x7c7873, roughness: 0.98, metalness: 0.02, side: THREE.DoubleSide }), 'rock')
    const deck = createKitMats().hull // (hull plating with panel seams, as the surface's hardware; scuffed grey)
    deck.color.set(0x7e858c)
    const stone = surfaced(new THREE.MeshStandardMaterial({ color: 0x8f8b86, roughness: 0.95, metalness: 0.03 }), 'rock')
    const metal = surfaced(new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.65, metalness: 0.55 }), 'mach')
    const pave = surfaced(new THREE.MeshStandardMaterial({ color: 0x747a82, roughness: 0.95, metalness: 0.12 }), 'worn', { grime: [0.13, 0.125, 0.12] })
    const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.35, 1.4), toneMapped: false, side: THREE.DoubleSide })
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.1, 0.45), toneMapped: false })
    // The inner world's ground: the surface's own regolith (terrain/terrainMaterial.ts) — craters, dust,
    // wheel tracks — in full sun of its own (aShade: lit, a little fresh).
    const ground = createTerrainMaterial()
    const ceiling = ceilingMaterial()
    const road = new THREE.MeshStandardMaterial({ color: 0x67655f, roughness: 0.88, metalness: 0.05, vertexColors: false })
    surfaced(road, 'worn', { grime: [0.14, 0.135, 0.13], accent: 0 })
    {
      const base = road.onBeforeCompile
      road.onBeforeCompile = (sh, r) => {
        base(sh, r)
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEdge; varying float vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge;')
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vEdge;')
          // (a painted edge in the district's colour, chipped — paint, not light)
          .replace('diffuseColor.rgb *= mix(0.45', 'diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.7, 0.68, 0.62), vAccent, 0.75), smoothstep(0.3, 0.9, vEdge) * (0.9 - 0.7 * sB.g));\ndiffuseColor.rgb *= mix(0.45')
      }
    }
    road.customProgramCacheKey = () => 'inner-road-3'
    return { rock, deck, pave, stone, metal, cyan, amber, ground, ceiling, road }
  }, [])
  const roads = useMemo(() => {
    const list: THREE.BufferGeometry[] = []
    for (const r of ROADS) {
      if (!r.drivable) continue
      if (r.kind === 'bridge' || r.key === 'ring-deep' || r.key === 'deep-in' || r.kind === 'hidden') continue // (the Rift and the Deep: phase 5)
      const g = roadGeometry(r)
      if (!g) continue
      const col = new THREE.Color(ROAD_LIGHT[r.kind] ?? '#5af2ff')
      const n = g.getAttribute('position').count
      const light = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) col.toArray(light, i * 3)
      g.setAttribute('aLight', new THREE.BufferAttribute(light, 3))
      list.push(g)
    }
    return list
  }, [])
  // The Arrival Plaza: a disc of dark stone round the pillar's foot, rings of light set in it.
  const plaza = useMemo(() => {
    const rows: number[] = [],
      idx: number[] = []
    const RS = 28,
      TS = 96
    for (let i = 0; i <= RS; i++)
      for (let j = 0; j < TS; j++) {
        const p = chartPoint((i / RS) * RINGS.plaza, (j / TS) * 360, 0.06)
        rows.push(...p)
      }
    for (let i = 0; i < RS; i++)
      for (let j = 0; j < TS; j++) {
        const a = i * TS + j,
          b = i * TS + ((j + 1) % TS),
          c = a + TS,
          d = b + TS
        idx.push(a, c, b, b, c, d)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const rings: THREE.BufferGeometry[] = []
    for (const rr of [10, 16, 22, 27.4]) {
      const pos: number[] = [],
        id: number[] = []
      for (let j = 0; j <= 128; j++) {
        pos.push(...chartPoint(rr - 0.12, (j / 128) * 360, 0.09), ...chartPoint(rr + 0.12, (j / 128) * 360, 0.09))
        if (j < 128) id.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3)
      }
      const rg = new THREE.BufferGeometry()
      rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      rg.setIndex(id)
      rg.computeVertexNormals() // (lit metal now: without normals it came out as a blazing ring)
      rings.push(rg)
    }
    return { disc: g, rings }
  }, [])
  const ceilingGeo = useMemo(() => new THREE.SphereGeometry(R_CEIL, 160, 96).translate(C.x, C.y, C.z), [])
  // The ground with its openings (the Rift, the Heart's pit) and the Rift itself (inner/ground.ts).
  const land = useMemo(buildGround, [])
  const groundGeo = land.ground
  const collider = useMemo(() => {
    const pos = throat.collider.getAttribute('position').array as Float32Array
    const idx = new Uint32Array(pos.length / 3)
    for (let i = 0; i < idx.length; i++) idx[i] = i
    return { pos: new Float32Array(pos), idx }
  }, [throat])
  useEffect(
    () => () => {
      for (const g of [throat.deck, throat.rock, throat.stone, throat.metal, throat.cyan, throat.amber, throat.collider, ceilingGeo, groundGeo, land.rift, plaza.disc, ...plaza.rings, ...roads]) g.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [throat, mats, ceilingGeo, groundGeo, land, plaza, roads],
  )
  const root = useRef<THREE.Group>(null)
  const open = useHollow((s) => s.open)
  useLayoutEffect(() => {
    if (root.current) dressGroup(root.current, 0) // (again when a gate opens: what it brings in)
  }, [open])
  // A piece at a time (the chambers last, one by one), each one's shaders handed to the driver as it comes.
  const [stage, setStage] = useState(0)
  const { gl, camera, scene } = useThree()
  const LAST = 2 + CHAMBERS.length
  const stageRef = useRef(0)
  useEffect(() => {
    stageRef.current = stage
    if (stage < 3 && root.current) precompile(gl, root.current, camera, scene)
    if (stage >= LAST) return
    const t = setTimeout(() => setStage(stage + 1), 420)
    return () => clearTimeout(t)
  }, [stage, gl, camera, scene, LAST])
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __inner?: unknown }).__inner = { throat, zone: hollowZone, axial, plan, kit, hollow: useHollow, cinema, builders: BUILDERS, gl, ready: () => stageRef.current >= LAST }
  }, [throat, LAST, gl])

  const bakedAll = useRef(false)
  const skipping = useRef(false)
  useFrame(({ clock }, dt) => {
    if (!bakedAll.current) bakedAll.current = bakeSurfaces(gl) // (a texture set a frame)
    surfaceUniforms.uTime.value = clock.elapsedTime
    surfaceUniforms.uLit.value = cinema.innerLight
    const P = pose.current
    const z = P.ready ? hollowZone(P.position) : { inside: 0, open: 0 }
    cinema.inner = z.inside
    ceilingLit.value = cinema.innerOpen * cinema.innerLight
    cinema.innerOpen += (z.open - cinema.innerOpen) * (1 - Math.exp(-dt * 1.5))
    if (root.current && !skipping.current) {
      skipping.current = true
      skipWhenHidden(root.current)
    }
    if (root.current) root.current.visible = z.inside > 0 || cinema.cave > 0.02
  })

  return (
    <group ref={root}>
      <mesh geometry={throat.rock} material={mats.rock} receiveShadow />
      <mesh geometry={throat.deck} material={mats.deck} receiveShadow />
      <mesh geometry={throat.stone} material={mats.stone} />
      <mesh geometry={throat.metal} material={mats.metal} />
      <mesh geometry={throat.cyan} material={mats.metal} />
      <mesh geometry={throat.amber} material={mats.amber} />
      <mesh geometry={ceilingGeo} material={mats.ceiling} />
      <mesh geometry={groundGeo} material={mats.ground} receiveShadow />
      <mesh geometry={plaza.disc} material={mats.pave} receiveShadow />
      {plaza.rings.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.metal} />
      ))}
      {roads.map((g, i) => (
        <mesh key={'r' + i} geometry={g} material={mats.road} receiveShadow />
      ))}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[collider.pos, collider.idx]} />
      </RigidBody>
      {/* The twenty chambers (inner/ChamberSet.tsx, built from inner/chambers/). */}
      <Chambers count={Math.max(0, stage - 2)} />
      {/* The megacity, the skyhooks, the maglev, the Suspended City, the landmarks (inner/city/). */}
      {stage >= 1 && <City />}
      {/* Vegetation, water, rock formations, hanging roots, atmosphere (inner/eco/). */}
      {stage >= 2 && <Eco />}
      {/* The builders' writing: the plaza, the pillar, the ceiling, the standing stones (inner/Inscriptions.tsx). */}
      {stage >= 2 && <Inscriptions pose={pose} />}
      {/* The builders' machines in the open, the voices, and the working of every machine (inner/FieldTech.tsx). */}
      {stage >= 3 && <FieldTech pose={pose} />}
      {/* The gates, the Rift bridges, the seals and what opens them (inner/Gates.tsx). */}
      <Gates pose={pose} />
      {/* The horror director, the hollow's sound and its lighting states (inner/Director.tsx, inner/sound.ts). */}
      <Director pose={pose} />
      <mesh geometry={land.rift} material={mats.rock} receiveShadow castShadow />
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[land.groundCollider.pos, land.groundCollider.idx]} />
        <TrimeshCollider args={[land.riftCollider.pos, land.riftCollider.idx]} />
        {land.lipHulls.map((h, i) => (
          <ConvexHullCollider key={'lip' + i} args={[h]} />
        ))}
      </RigidBody>
    </group>
  )
}
