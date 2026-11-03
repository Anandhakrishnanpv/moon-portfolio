import { Suspense, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { STATIONS, type StationDef } from '../../content/stations'
import { EARTH_DIR, SUN_DIR } from '../world/constants'
import { groundPoint } from '../world/planet'
import { STATION_POS, STATION_QUAT, STATION_FRAME, stationLocal } from './stationPlace'
import { HoloAstronaut } from './HoloAstronaut'
import { useWaypoint } from '../../systems/interaction/waypoint'
import { useInteraction } from '../../systems/interaction/interaction'
import { stationGlow } from './stationGlow'

/**
 * The stations: small surface instrument packages in the manner of the Apollo surface experiments, one
 * per portfolio section. Each has a gold-foil base, a white electronics box, a solar panel turned square
 * to the Sun, a mast with a small dish aimed at Earth, and a beacon. A beam of light rises from it, seen
 * from afar so it can be found, fading as the rover arrives, and a holographic astronaut guide
 * (HoloAstronaut.tsx) powers up beside it as the rover nears. Solid: the rover can't drive through it.
 * Each stands upright on the little moon in its own local frame (stationPlace.ts); the Sun and Earth are
 * where they stand over every place (the sky turns with the rover: world/skyFrame.ts).
 */
export function Stations() {
  const mats = useMemo(
    () => ({
      foil: new THREE.MeshStandardMaterial({ color: '#c5933a', metalness: 1, roughness: 0.38 }),
      white: new THREE.MeshStandardMaterial({ color: '#e6e4de', metalness: 0, roughness: 0.5 }),
      cells: new THREE.MeshStandardMaterial({ color: '#18213a', metalness: 0.5, roughness: 0.22 }),
      steel: new THREE.MeshStandardMaterial({ color: '#c3c7cc', metalness: 1, roughness: 0.3 }),
      beacon: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.85, 1).multiplyScalar(3), toneMapped: false }),
    }),
    [],
  )
  return (
    <group name="stations">
      {STATIONS.map((s, i) => (
        <Station key={s.id} def={s} index={i} mats={mats} />
      ))}
    </group>
  )
}

type Mats = Record<'foil' | 'white' | 'cells' | 'steel' | 'beacon', THREE.Material>

function Station({ def, index, mats }: { def: StationDef; index: number; mats: Mats }) {
  // Facing: the panel square to the Sun, the dish at Earth (both fixed in the sky at the epoch).
  const sunYaw = Math.atan2(-SUN_DIR.z, SUN_DIR.x)
  const panelTilt = Math.asin(SUN_DIR.y) // from vertical: the Sun is 13° up, so nearly upright
  const earthYaw = Math.atan2(-EARTH_DIR.z, EARTH_DIR.x)
  const earthEl = Math.asin(EARTH_DIR.y)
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
      </RigidBody>
      {/* Base (gold foil thermal blanket) and electronics box. */}
      <mesh material={mats.foil} position={[0, 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.3, 0.24, 1.0]} />
      </mesh>
      <mesh material={mats.white} position={[0.1, 0.48, -0.05]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.48, 0.6]} />
      </mesh>
      {/* Solar panel on a post, square to the Sun. */}
      <group position={[0.35, 0.3, 0.42]} rotation={[0, sunYaw, 0]}>
        <mesh material={mats.steel} position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.7, 8]} />
        </mesh>
        <mesh material={mats.cells} position={[0.02, 0.75, 0]} rotation={[0, 0, panelTilt]} castShadow receiveShadow>
          <boxGeometry args={[0.025, 0.7, 0.95]} />
        </mesh>
      </group>
      {/* Mast, dish aimed at Earth, beacon. */}
      <mesh material={mats.steel} position={[-0.45, 1.2, 0.35]} castShadow>
        <cylinderGeometry args={[0.025, 0.03, 2.4, 10]} />
      </mesh>
      <group position={[-0.45, 2.25, 0.35]} rotation={[0, earthYaw, 0]}>
        <mesh material={mats.white} rotation={[0, 0, earthEl - Math.PI / 2]} position={[0.08, 0, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.02, 0.12, 24, 1, true]} />
        </mesh>
      </group>
      <mesh ref={beacon} material={mats.beacon} position={[-0.45, 2.48, 0.35]}>
        <sphereGeometry args={[0.05, 12, 8]} />
      </mesh>
      <Beam id={def.id} index={index} />
      <HoloAstronaut index={index} />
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
  // The next waypoint's beam: gold, and brighter.
  vec3 col = mix(vec3(0.32, 0.82, 1.0) * mix(0.5, 0.25, uFound), vec3(1.0, 0.72, 0.3) * 0.9, uNext);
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
    mat.uniforms.uFade.value = stationGlow.beam[index] ?? 1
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
