import { LANDMARK_MODELS } from '../landmarks/models'
import { AutoColliders } from '../physics/AutoColliders'
import { Suspense, useEffect, useMemo, useRef } from 'react'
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
          <Landmark def={def} index={index} />
        </Suspense>
      )}
      {def.built && <BuiltLandmark def={def} index={index} />}
    </group>
  )
}

/** A tall beam of light to find the station by: visible from far, fading out as the rover arrives. */

/**
 * A station's landmark: a supplied model standing beside it at true scale (the lunar lander at Skills),
 * set level on the lowest ground under its footprint, solid, casting and receiving shadows. Its position
 * is relative to the station (this group sits at the station's centre).
 */
function Landmark({ def, index }: { def: StationDef; index: number }) {
  const lm = def.landmark!
  const { scene } = useGLTF(lm.url)
  const { model, scale, half, ground } = useMemo(() => {
    const model = scene.clone(true)
    model.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = m.receiveShadow = true
      // The model's material is exported fully metallic; under a black sky a metal reflects mostly black.
      // Its foil and paint are mostly dielectric: keep a little metal sheen, let the colours show.
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      mat.metalness = Math.min(mat.metalness, 0.25)
      m.material = mat
    })
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const scale = lm.height / size.y
    const half = size.clone().multiplyScalar(scale / 2)
    // Level on the lowest ground under its footprint (legs may sink a little into the regolith, as they
    // would): heights measured up the station's own vertical, from the station.
    const f = STATION_FRAME[index]
    const g = new THREE.Vector3()
    let ground = Infinity
    for (const [a, b] of [
      [0, 0],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      groundPoint(stationLocal(index, lm.offset[0] + a * half.x, 0, lm.offset[1] + b * half.z), g)
      ground = Math.min(ground, g.sub(STATION_POS[index]).dot(f.up))
    }
    model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
    return { model, scale, half, ground }
  }, [scene, lm, index])
  // The landmark never moves: its matrices are worked out once and the scene's per-frame matrix pass
  // skips its ~30 nodes (eight landmarks: most of the scene's objects).
  useEffect(() => {
    model.updateWorldMatrix(true, true)
    model.traverse((o) => {
      o.matrixAutoUpdate = false
      o.matrixWorldAutoUpdate = false
    })
  }, [model])
  return (
    <group position={[lm.offset[0], ground, lm.offset[1]]} rotation={[0, lm.yaw, 0]}>
      <group scale={scale}>
        <primitive object={model} />
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[half.x * 0.7, half.y * 0.55, half.z * 0.7]} position={[0, half.y * 0.55, 0]} />
      </RigidBody>
    </group>
  )
}

for (const s of STATIONS) if (s.landmark) useGLTF.preload(s.landmark.url)

/**
 * A landmark built in code (experience/landmarks/models.ts) — a satellite, a probe, a habitat, a spaceplane, an
 * observatory, an antenna — standing beside its station, facing it, level on the lowest ground under its footprint,
 * solid (a box round its body), its matrices worked out once.
 */
function BuiltLandmark({ def, index }: { def: StationDef; index: number }) {
  const b = def.built!
  const { model, half, ground, yaw } = useMemo(() => {
    const model = LANDMARK_MODELS[b.kind]()
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const half = size.clone().multiplyScalar(0.5)
    const yaw = Math.atan2(-b.offset[0], -b.offset[1]) // (its front, +z, toward the station)
    const f = STATION_FRAME[index]
    const g = new THREE.Vector3()
    let ground = Infinity
    const r = Math.max(half.x, half.z) * 0.7
    for (const [a, c] of [
      [0, 0],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      groundPoint(stationLocal(index, b.offset[0] + a * r, 0, b.offset[1] + c * r), g)
      ground = Math.min(ground, g.sub(STATION_POS[index]).dot(f.up))
    }
    model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
    return { model, half, ground, yaw }
  }, [b, index])
  useEffect(() => {
    model.updateWorldMatrix(true, true)
    model.traverse((o) => {
      o.matrixAutoUpdate = false
      o.matrixWorldAutoUpdate = false
    })
    // (for the QA scripts: where each built landmark stands, its up, and its size)
    if (import.meta.env.DEV) {
      const w = window as unknown as { __landmarks?: Record<string, unknown> }
      ;(w.__landmarks ??= {})[b.kind] = { p: model.getWorldPosition(new THREE.Vector3()), up: STATION_FRAME[index].up.clone(), size: half.length() * 2 }
    }
  }, [model, b, index, half])
  return (
    <group position={[b.offset[0], ground - 0.15, b.offset[1]]} rotation={[0, yaw, 0]}>
      <primitive object={model} />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[half.x * 0.6, half.y * 0.5, half.z * 0.6]} position={[0, half.y * 0.5, 0]} />
      </RigidBody>
    </group>
  )
}
