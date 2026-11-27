import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { createTerrainMaterial } from '../terrain/terrainMaterial'
import { cinema } from '../world/cinema'
import type { RoverPose } from '../rover/RoverVehicle'
import { CHAMBERS, chartPoint, RINGS } from './plan'
import { axial, buildThroat } from './throat'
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
import { Nest } from './NestView'
import { TestingChamber } from './TestingChamber'
import { MatronHunt } from './MatronHunt'
import { Scares } from './Scares'
import { Colony } from './Colony'
import { Navigator } from './Navigator'
import { Gates } from './Gates'
import { Director } from './Director'

/**
 * The Hollow Moon's inside (docs/HOLLOW-MOON.md, inner/plan.ts): the Throat down from the research hall,
 * the crust's underside as a ceiling, the inner world's ground, the Arrival Plaza and the roads. Built at
 * load (shaders compiled behind the loader), drawn only while the player is inside.
 */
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
    return { rock, deck, pave, stone, metal, cyan, amber, ground }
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
      for (const g of [throat.deck, throat.rock, throat.stone, throat.metal, throat.cyan, throat.amber, throat.collider, groundGeo, plaza.disc, ...plaza.rings]) g.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [throat, mats, groundGeo, land, plaza],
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
  const nestDone = useRef(false)
  const roomsDone = useRef(false)
  const roomsReady = useCallback(() => void (roomsDone.current = true), [])
  const nestReady = useCallback(() => void (nestDone.current = true), [])
  useEffect(() => {
    stageRef.current = stage
    if (stage < 3 && root.current) precompile(gl, root.current, camera, scene)
    if (stage >= LAST) return
    const t = setTimeout(() => setStage(stage + 1), 420)
    return () => clearTimeout(t)
  }, [stage, gl, camera, scene, LAST])
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __inner?: unknown }).__inner = { throat, zone: hollowZone, axial, plan, kit, hollow: useHollow, cinema, builders: BUILDERS, gl, ready: () => stageRef.current >= LAST && nestDone.current && roomsDone.current }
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
      <mesh geometry={groundGeo} material={mats.ground} receiveShadow />
      <mesh geometry={plaza.disc} material={mats.pave} receiveShadow />
      {plaza.rings.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.metal} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[collider.pos, collider.idx]} />
      </RigidBody>
      {/* The twenty chambers (inner/ChamberSet.tsx, built from inner/chambers/). */}
      <Chambers count={Math.max(0, stage - 2)} onAll={roomsReady} />
      {/* The nest: the rock, its tunnels and caverns (inner/nest.ts). */}
      <Nest onReady={nestReady} pose={pose} />
      {/* The builders' writing: the plaza, the pillar, the ceiling, the standing stones (inner/Inscriptions.tsx). */}
      {stage >= 2 && <Inscriptions pose={pose} />}
      {/* The builders' machines in the open, the voices, and the working of every machine (inner/FieldTech.tsx). */}
      {stage >= 3 && <FieldTech pose={pose} />}
      {/* The gates, the Rift bridges, the seals and what opens them (inner/Gates.tsx). */}
      <Gates pose={pose} />
      {/* Where the Matron brings you; the Matron; her children (inner/MatronHunt.tsx, Scares.tsx). */}
      {stage >= 2 && <TestingChamber />}
      {stage >= 3 && <MatronHunt pose={pose} />}
      {stage >= 3 && <Scares pose={pose} />}
      {/* The Keepers, the nest's people, at their work (inner/Colony.tsx). */}
      {stage >= 3 && <Colony pose={pose} />}
      <Navigator pose={pose} throat={throat} />
      {/* The horror director, the hollow's sound and its lighting states (inner/Director.tsx, inner/sound.ts). */}
      <Director pose={pose} />
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[land.groundCollider.pos, land.groundCollider.idx]} />
      </RigidBody>
    </group>
  )
}
