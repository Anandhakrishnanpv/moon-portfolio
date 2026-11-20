import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { stationGlow } from './stationGlow'
import { STATION_POS, STATION_QUAT } from './stationPlace'
import { useInteraction } from '../../systems/interaction/interaction'
import { STATIONS } from '../../content/stations'

/**
 * The station's guide: a holographic astronaut projected over the station's pad — a figure in a
 * spacesuit drawn in light (glowing at its edges, scan lines running up it, a faint flicker), on a
 * projector disc with a beam of light rising from it. It powers up as the rover nears (built from the
 * feet up), turns to face the rover, breathes and sways while idle, waves when the rover is in reach, and
 * opens its arms while the station's panel is open. Lives in the station's frame (metres, y up).
 */
const HOLO_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const HOLO_FS = /* glsl */ `
uniform float uTime, uOn, uBeam, uGain;
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  float scan = 0.55 + 0.45 * sin(gl_FragCoord.y * 0.9 - uTime * 14.0);
  float band = smoothstep(0.0, 0.08, fract(gl_FragCoord.y * 0.004 - uTime * 0.35)) * 0.35 + 0.65;
  float flicker = 0.9 + 0.1 * sin(uTime * 37.0) * sin(uTime * 23.0);
  float a = (0.22 + 0.78 * rim) * scan * band * flicker * uOn;
  // The projector's beam: a faint glow fading up from the pad, no scan lines.
  if (uBeam > 0.5) a = pow(1.0 - vUv.y, 2.5) * 0.18 * flicker * uOn;
  gl_FragColor = vec4(uColor * a * uGain, 1.0);
}`

function holoMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uBeam: { value: 0 }, uGain: { value: 2.4 }, uColor: { value: new THREE.Color(0.32, 0.82, 1.0) } },
    vertexShader: HOLO_VS,
    fragmentShader: HOLO_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14)

export function HoloAstronaut({ index }: { index: number }) {
  const mat = useMemo(holoMaterial, [])
  const padMat = useMemo(() => {
    const m = holoMaterial()
    m.uniforms.uColor.value = new THREE.Color(0.25, 0.65, 0.9)
    m.uniforms.uGain.value = 1.4
    return m
  }, [])
  const beamMat = useMemo(() => {
    const m = holoMaterial()
    m.uniforms.uBeam.value = 1
    return m
  }, [])
  const geo = useMemo(
    () => ({
      helmet: new THREE.SphereGeometry(0.2, 24, 18),
      visor: new THREE.SphereGeometry(0.15, 20, 14, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.3, Math.PI * 0.35),
      torso: capsule(0.21, 0.36),
      pack: new THREE.BoxGeometry(0.34, 0.46, 0.2),
      upperArm: capsule(0.075, 0.24),
      foreArm: capsule(0.065, 0.22),
      thigh: capsule(0.095, 0.3),
      shin: capsule(0.085, 0.3),
      boot: new THREE.BoxGeometry(0.14, 0.09, 0.24),
      pad: new THREE.CylinderGeometry(0.75, 0.82, 0.06, 40, 1, true),
      padTop: new THREE.RingGeometry(0.2, 0.75, 40, 1),
      cone: new THREE.CylinderGeometry(0.42, 0.75, 2.3, 32, 1, true),
    }),
    [],
  )
  const root = useRef<THREE.Group>(null)
  const fig = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const foreL = useRef<THREE.Group>(null)
  const foreR = useRef<THREE.Group>(null)
  const st = useRef({ on: 0, yaw: 0, wave: 0, open: 0 })
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), q: new THREE.Quaternion() }), [])

  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime
    const s = st.current
    dt = Math.min(dt, 0.1)
    s.on += (stationGlow.holo[index] - s.on) * (1 - Math.exp(-dt * 3))
    const it = useInteraction.getState()
    const id = STATIONS[index].id
    const inReach = it.nearby === id
    const isOpen = it.open === id
    s.wave += ((inReach && !isOpen ? 1 : 0) - s.wave) * (1 - Math.exp(-dt * 4))
    s.open += ((isOpen ? 1 : 0) - s.open) * (1 - Math.exp(-dt * 4))
    for (const m of [mat, padMat, beamMat]) {
      m.uniforms.uTime.value = t
      m.uniforms.uOn.value = s.on
    }
    if (!root.current || !fig.current) return
    root.current.visible = s.on > 0.01
    if (!root.current.visible) return
    // Built from the feet up as it powers on.
    fig.current.scale.set(1, Math.max(0.02, Math.min(1, s.on * 1.3)), 1)
    // Turn to face the camera (in the station's frame, about its vertical).
    tmp.v.copy(camera.position).sub(STATION_POS[index]).applyQuaternion(tmp.q.copy(STATION_QUAT[index]).invert())
    const want = Math.atan2(tmp.v.x - 1.4, tmp.v.z - 0.6)
    let d = want - s.yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    s.yaw += d * (1 - Math.exp(-dt * 2.5))
    fig.current.rotation.y = s.yaw
    // Idle: breathing, a slow sway.
    if (body.current) {
      body.current.position.y = 0.02 * Math.sin(t * 1.6)
      body.current.rotation.z = 0.03 * Math.sin(t * 0.7)
    }
    // Arms: at rest by the sides; a wave (right arm up, forearm swinging); open wide while the panel is up.
    const wave = s.wave,
      open = s.open
    if (armR.current && foreR.current) {
      armR.current.rotation.z = -0.15 - wave * 2.5 - open * 1.1
      armR.current.rotation.x = 0.05
      foreR.current.rotation.z = -wave * (0.35 + 0.45 * Math.sin(t * 7)) - open * 0.2
    }
    if (armL.current && foreL.current) {
      armL.current.rotation.z = 0.15 + open * 1.1 + 0.02 * Math.sin(t * 1.6)
      foreL.current.rotation.z = open * 0.2
    }
  })

  const part = (g: THREE.BufferGeometry, p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => (
    <mesh geometry={g} material={mat} position={p} rotation={r} renderOrder={5} />
  )
  return (
    <group ref={root} position={[1.4, 0, 0.6]} visible={false}>
      {/* Projector pad and the light rising from it. */}
      <mesh geometry={geo.pad} material={padMat} position={[0, 0.03, 0]} renderOrder={5} />
      <mesh geometry={geo.padTop} material={padMat} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5} />
      <mesh geometry={geo.cone} material={beamMat} position={[0, 1.2, 0]} renderOrder={4} />
      <group ref={fig} position={[0, 0.08, 0]}>
        <group ref={body}>
          {/* Legs. */}
          {part(geo.thigh, [-0.11, 0.66, 0])}
          {part(geo.shin, [-0.11, 0.3, 0])}
          {part(geo.boot, [-0.11, 0.05, 0.03])}
          {part(geo.thigh, [0.11, 0.66, 0])}
          {part(geo.shin, [0.11, 0.3, 0])}
          {part(geo.boot, [0.11, 0.05, 0.03])}
          {/* Torso, life-support pack, helmet and visor. */}
          {part(geo.torso, [0, 1.14, 0])}
          {part(geo.pack, [0, 1.18, -0.2])}
          {part(geo.helmet, [0, 1.6, 0.01])}
          {part(geo.visor, [0, 1.6, 0.06])}
          {/* Arms: shoulder pivots, elbows. */}
          <group ref={armL} position={[0.29, 1.36, 0]}>
            {part(geo.upperArm, [0, -0.17, 0])}
            <group ref={foreL} position={[0, -0.34, 0]}>
              {part(geo.foreArm, [0, -0.16, 0])}
            </group>
          </group>
          <group ref={armR} position={[-0.29, 1.36, 0]}>
            {part(geo.upperArm, [0, -0.17, 0])}
            <group ref={foreR} position={[0, -0.34, 0]}>
              {part(geo.foreArm, [0, -0.16, 0])}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
