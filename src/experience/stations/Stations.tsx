import { SpaceModel, spaceUrl } from '../props/SpaceModel'
import { Later } from '../Later'
import { AutoColliders } from '../physics/AutoColliders'
import { Suspense, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { STATIONS, type StationDef } from '../../content/stations'
import { groundPoint } from '../world/planet'
import { STATION_POS, STATION_QUAT, STATION_FRAME, stationLocal } from './stationPlace'
import { SignalBeam } from './SignalBeam'
import { Site } from './Sites'
import { BaseNetwork } from './BaseNetwork'
import { buildStationGeometry, createStationMaterials, SPIRE, STATION_FINISHES } from './stationModel'
import { stationGlow } from './stationGlow'

/**
 * The stations: one Relay Spire per portfolio section (the model: stationModel.ts — a paved hexagonal pad,
 * an equipment cabinet, a truss mast with three vertical solar blades, a relay head with a laser terminal
 * aimed at Earth, a console at the pad's edge), and a beacon on top. Its signal rises from it
 * (SignalBeam.tsx: a beam with transmission rings and a label), seen from afar so it can be found, fading as
 * the rover arrives; the spire's lights (the pad's corners, the cabinet's status band, the head's ring, the
 * console's screen) come up as the rover nears and pulse once it is in reach. (The holographic astronaut
 * guide over the old instrument package was removed with it, at the owner's request, 2026-12-10.)
 * Solid: the rover can't drive through it.
 * Each stands upright on the little moon in its own local frame (stationPlace.ts); the Sun and Earth are
 * where they stand over every place (the sky turns with the rover: world/skyFrame.ts).
 */
export function Stations() {
  const beaconMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.85, 1).multiplyScalar(3), toneMapped: false }), [])
  const root = useRef<THREE.Group>(null)
  return (
    <>
      {/* Every prop solid where it's drawn: the sites, the landers (physics/AutoColliders.tsx). */}
      <AutoColliders root={root} delay={1500} />
      <group name="stations" ref={root}>
        <StationModels />
      {/* The base's power cables and comms links between the sites (docs/LUNAR-BASE.md). */}
      <BaseNetwork />
        {STATIONS.map((s, i) => (
          <Station key={s.id} def={s} index={i} beaconMat={beaconMat} />
        ))}
      </group>
    </>
  )
}

/**
 * Every station's instrument package (stationModel.ts): one merged geometry per material, drawn for all
 * eight stations as instances at their places.
 */
function StationModels() {
  const { geos, lights } = useMemo(buildStationGeometry, [])
  const mats = useMemo(createStationMaterials, [])
  const lightMat = useMemo(() => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [])
  const lightMesh = useRef<THREE.InstancedMesh>(null)
  const col = useMemo(() => new THREE.Color(), [])
  // The lights: a dim cyan from afar, brightening as the rover nears (stationGlow.holo: 0 → 1 from 34 to 18 m),
  // and breathing slowly once it is close.
  useFrame(({ clock }) => {
    const mesh = lightMesh.current
    if (!mesh) return
    STATIONS.forEach((_, i) => {
      const n = stationGlow.holo[i]
      const k = 0.55 + 1.9 * n * (0.85 + 0.15 * Math.sin(clock.elapsedTime * 2.4 + i))
      mesh.setColorAt(i, col.setRGB(0.32 * k, 0.86 * k, 1.0 * k))
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  const set = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return
    const m = new THREE.Matrix4(),
      one = new THREE.Vector3(1, 1, 1)
    STATIONS.forEach((_, i) => mesh.setMatrixAt(i, m.compose(STATION_POS[i], STATION_QUAT[i], one)))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }
  return (
    <>
      {STATION_FINISHES.map((f) => (
        <instancedMesh key={f} ref={set} args={[geos[f], mats[f], STATIONS.length]} castShadow receiveShadow />
      ))}
      <instancedMesh
        ref={(m) => {
          lightMesh.current = m
          set(m)
        }}
        args={[lights, lightMat, STATIONS.length]}
      />
    </>
  )
}

function Station({ def, index, beaconMat }: { def: StationDef; index: number; beaconMat: THREE.Material }) {
  const beacon = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    // The beacon blinks once every 2 s, a short flash (as on a real instrument).
    const t = (clock.elapsedTime + index * 0.37) % 2
    if (beacon.current) beacon.current.scale.setScalar(t < 0.18 ? 1 : 0.35)
  })
  return (
    <group position={STATION_POS[index]} quaternion={STATION_QUAT[index]}>
      <RigidBody type="fixed" colliders={false}>
        {/* The cabinet and mast, the solar blades' reach, the console (stationModel.ts: SPIRE). */}
        <CylinderCollider args={[(SPIRE.mastTop + 0.6) / 2, SPIRE.baseR + 0.05]} position={[0, (SPIRE.mastTop + 0.6) / 2, 0]} />
        <CylinderCollider args={[(SPIRE.mastTop - 1.6) / 2, 1.3]} position={[0, 1.8 + (SPIRE.mastTop - 1.6) / 2, 0]} />
        <CuboidCollider args={[0.35, 0.6, 0.3]} position={[SPIRE.terminal[0], 0.6, SPIRE.terminal[2]]} />
      </RigidBody>
      <mesh ref={beacon} material={beaconMat} position={[0.22, SPIRE.beaconY, -0.1]}>
        <sphereGeometry args={[0.08, 12, 8]} />
      </mesh>
      <SignalBeam id={def.id} index={index} />
      <Site index={index} />
      {def.landmark && (
        <Suspense fallback={null}>
          <Machines def={def} index={index} />
        </Suspense>
      )}
      {def.real && (
        <Later delay={600}>
          <Machines def={def} index={index} />
        </Later>
      )}
    </group>
  )
}

/**
 * A station's real machines (content/stations.ts): the lunar module the rover drove off, at true scale, by the start;
 * Clementine, Voyager, a habitat and its rover, Hubble and a deep-space dish by the others. Each stands level on the
 * lowest ground under its feet, its front toward the station.
 */
function Machines({ def, index }: { def: StationDef; index: number }) {
  const list = useMemo(() => {
    const all = [
      ...(def.landmark ? [{ ...def.landmark, turn: undefined, stand: undefined }] : []),
      ...(def.real ?? []).map((r) => ({ ...r, yaw: Math.atan2(-r.offset[0], -r.offset[1]) + (r.turn ?? 0) })),
    ]
    const f = STATION_FRAME[index]
    const g = new THREE.Vector3()
    return all.map((m) => {
      let y = Infinity
      const r = m.stand ? 0.8 : Math.min(4.5, m.height * 0.6)
      for (const [a, c] of [
        [0, 0],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        groundPoint(stationLocal(index, m.offset[0] + a * r * 0.7, 0, m.offset[1] + c * r * 0.7), g)
        y = Math.min(y, g.sub(STATION_POS[index]).dot(f.up))
      }
      return { ...m, y }
    })
  }, [def, index])
  return list.map((m) => (
    <group key={m.model} position={[m.offset[0], m.y - 0.05, m.offset[1]]} rotation-y={m.yaw}>
      <SpaceModel model={m.model} height={m.height} stand={m.stand} />
    </group>
  ))
}

useGLTF.preload(spaceUrl('lunar-module'))
