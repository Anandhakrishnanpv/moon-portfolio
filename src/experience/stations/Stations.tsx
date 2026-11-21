import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useTour } from '../../systems/tour/tour'
import * as THREE from 'three'
import { STATIONS, type StationDef } from '../../content/stations'
import { groundPoint } from '../world/planet'
import { STATION_POS, STATION_QUAT, STATION_FRAME, stationLocal } from './stationPlace'
import { HoloAstronaut } from './HoloAstronaut'
import { Site } from './Sites'
import { useWaypoint } from '../../systems/interaction/waypoint'
import { useInteraction } from '../../systems/interaction/interaction'
import { stationGlow } from './stationGlow'
import { buildStationGeometry, createStationMaterials, STATION_FINISHES } from './stationModel'

/**
 * The stations: lunar surface instrument packages in the manner of Apollo's ALSEP, one per portfolio
 * section (the model: stationModel.ts — central station under its sunshield, antenna dish aimed at
 * Earth, RTG, retroreflector, seismometer, cables), and a beacon on the mast. A beam of light rises from it, seen
 * from afar so it can be found, fading as the rover arrives, and a holographic astronaut guide
 * (HoloAstronaut.tsx) powers up beside it as the rover nears. Solid: the rover can't drive through it.
 * Each stands upright on the little moon in its own local frame (stationPlace.ts); the Sun and Earth are
 * where they stand over every place (the sky turns with the rover: world/skyFrame.ts).
 */
export function Stations() {
  const beaconMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.85, 1).multiplyScalar(3), toneMapped: false }), [])
  return (
    <group name="stations">
      <StationModels />
      {STATIONS.map((s, i) => (
        <Station key={s.id} def={s} index={i} beaconMat={beaconMat} />
      ))}
    </group>
  )
}

/**
 * Every station's instrument package (stationModel.ts): one merged geometry per material, drawn for all
 * eight stations as instances at their places.
 */
function StationModels() {
  const geos = useMemo(buildStationGeometry, [])
  const mats = useMemo(createStationMaterials, [])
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
        <CuboidCollider args={[0.7, 0.5, 0.55]} position={[0, 0.5, 0]} />
        <CuboidCollider args={[0.08, 1.2, 0.08]} position={[-0.45, 1.2, 0.35]} />
        {/* The RTG, the retroreflector and the seismometer (stationModel.ts). */}
        <CuboidCollider args={[0.26, 0.33, 0.26]} position={[-1.25, 0.33, -0.55]} />
        <CuboidCollider args={[0.26, 0.2, 0.2]} position={[0.3, 0.2, -1.25]} />
        <CuboidCollider args={[0.3, 0.15, 0.3]} position={[1.1, 0.15, -1.05]} />
      </RigidBody>
      <mesh ref={beacon} material={beaconMat} position={[-0.45, 2.48, 0.35]}>
        <sphereGeometry args={[0.05, 12, 8]} />
      </mesh>
      <Beam id={def.id} index={index} />
      <HoloAstronaut index={index} />
      <Site index={index} />
      {def.landmark && (
        <Suspense fallback={null}>
          <Landmark def={def} index={index} />
        </Suspense>
      )}
    </group>
  )
}

/** A tall beam of light to find the station by: visible from far, fading out as the rover arrives. */
function Beam({ id, index }: { id: string; index: number }) {
  const mesh = useRef<THREE.Mesh>(null)
  const discovered = useInteraction((s) => s.discovered.includes(id))
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uFade: { value: 1 }, uTime: { value: 0 }, uFound: { value: 0 }, uNext: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uFade, uTime, uFound, uNext; varying vec2 vUv;
void main() {
  float up = vUv.y;
  float a = (1.0 - smoothstep(0.0, 1.0, up)) * (0.55 + 0.45 * smoothstep(0.0, 0.02, up));
  a *= 0.85 + 0.15 * sin(uTime * 2.0 - up * 30.0);
  // Earthlight blue (the art direction's guidance colour: styles/global.css); the next waypoint's in
  // sunlight, and brighter.
  vec3 col = mix(vec3(0.55, 0.74, 1.0) * mix(0.5, 0.25, uFound), vec3(1.0, 0.52, 0.22) * 0.95, uNext);
  gl_FragColor = vec4(col * a * uFade, 1.0);
}`,
      }),
    [],
  )
  useFrame(({ clock, camera }) => {
    // Never thinner than ~2 px on screen, so it can be seen across the plain.
    const d = camera.position.distanceTo(STATION_POS[index])
    if (mesh.current) mesh.current.scale.set(Math.max(1, (d * 0.0025) / 0.18), 1, Math.max(1, (d * 0.0025) / 0.18))
    mat.uniforms.uTime.value = clock.elapsedTime
    // ("View the Work": the beams step aside, out of the page's type)
    const k = mat.userData.tourK ?? 1
    mat.userData.tourK = k + ((useTour.getState().mode === 'work' ? 0 : 1) - k) * 0.08
    mat.uniforms.uFade.value = (stationGlow.beam[index] ?? 1) * mat.userData.tourK
    mat.uniforms.uFound.value = discovered ? 1 : 0
    mat.uniforms.uNext.value += ((useWaypoint.getState().next === index ? 1 : 0) - mat.uniforms.uNext.value) * 0.1
  })
  return (
    <mesh ref={mesh} material={mat} position={[-0.45, 60, 0.35]} renderOrder={4} frustumCulled={false}>
      <cylinderGeometry args={[0.18, 0.18, 120, 12, 1, true]} />
    </mesh>
  )
}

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
