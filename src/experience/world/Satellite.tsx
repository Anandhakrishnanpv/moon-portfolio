import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from './planet'
import { skyFrame } from './skyFrame'
import { useCave } from '../../stores/cave'
import { asset } from '../../utils/asset'

/**
 * The relay satellite: a big one (~57 m across its solar wings), going round the moon on a circular orbit 420 m
 * up, one turn every five minutes, over the landing point once a turn and inclined to it, so it comes over the
 * horizon, crosses the sky and sets. It keeps its antenna turned to Earth and sends to it all the while: a faint
 * beam toward Earth and pulses of signal running out along it, ring after ring.
 *
 * The model is "Space Satellite" by assetfactory (sketchfab.com/assetfactory), Sketchfab Standard licence (credit in
 * docs/ASSETS.md), supplied by the owner and built for the web by scripts/model-build.mjs
 * (public/models/satellite/satellite.glb: 7 500 triangles, 0.65 MB). Loaded after the landing (Experience.tsx).
 * Three draw calls: its two parts and the signal (beam and rings in one).
 */
const URL = asset('models/satellite/satellite.glb')
/** Metres a model unit (the model: 4.06 across its wings, 1.75 tall, its dish down, −y: turned over here, so it
 * faces +y, the satellite's way to Earth). */
const SCALE = 14
const SAT_ORBIT_R = PLANET_R + 420
/** Seconds a turn. */
const PERIOD = 300
/** The orbit's plane: through the moon's pole over the landing point (+y), turned 31° from x. */
const U = new THREE.Vector3(0, 1, 0)
const N = new THREE.Vector3(1, 0, 0.6).normalize()
const V = new THREE.Vector3().crossVectors(N, U).normalize()
/** How far out the signal runs toward Earth (m) and how many rings are on it at once. */
const BEAM = 1800
const RINGS = 6

/** Where the satellite is at time t (s), world space. */
function satelliteAt(t: number, out = new THREE.Vector3()) {
  const a = (t / PERIOD) * Math.PI * 2 + 0.6
  return out
    .copy(CENTRE)
    .addScaledVector(U, Math.cos(a) * SAT_ORBIT_R)
    .addScaledVector(V, Math.sin(a) * SAT_ORBIT_R)
}

const sigVert = /* glsl */ `
attribute float aRing;
uniform float uTime;
varying float vA;
varying float vRing;
void main() {
  vec3 p = position;
  float a;
  if (aRing < 0.0) {
    // the beam: brightest at the antenna, gone by its end
    a = 0.22 * pow(1.0 - p.y, 2.0);
    p.y *= ${BEAM.toFixed(1)};
  } else {
    // a ring: running out along the beam, opening as it goes
    float k = fract(uTime * 0.11 + aRing / ${RINGS.toFixed(1)});
    float r = 6.0 + k * 70.0;
    p.xz *= r;
    p.y = 14.0 + k * ${BEAM.toFixed(1)};
    a = smoothstep(0.0, 0.06, k) * pow(1.0 - k, 1.6);
  }
  vA = a;
  vRing = aRing;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const sigFrag = /* glsl */ `
varying float vA;
varying float vRing;
void main() {
  vec3 c = vRing < 0.0 ? vec3(0.45, 0.85, 1.6) : vec3(0.6, 1.1, 1.9);
  gl_FragColor = vec4(c * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** The signal, in the satellite's frame (+y toward Earth): a thin beam and RINGS rings, merged into one mesh. */
function signalGeometry() {
  const pos: number[] = [],
    ring: number[] = [],
    idx: number[] = []
  // the beam: a narrow cross of two quads, 0…1 along y (scaled in the shader)
  for (const [ax, az] of [
    [1, 0],
    [0, 1],
  ]) {
    const b = pos.length / 3,
      w = 1.6
    pos.push(-ax * w, 0, -az * w, ax * w, 0, az * w, ax * w * 0.2, 1, az * w * 0.2, -ax * w * 0.2, 1, -az * w * 0.2)
    ring.push(-1, -1, -1, -1)
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  // the rings: flat bands of unit radius, a little wide
  const seg = 48
  for (let r = 0; r < RINGS; r++) {
    const b = pos.length / 3
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const c = Math.cos(a),
        s = Math.sin(a)
      pos.push(c * 0.94, 0, s * 0.94, c, 0, s)
      ring.push(r, r)
    }
    for (let i = 0; i < seg; i++) {
      const k = b + i * 2
      idx.push(k, k + 1, k + 3, k, k + 3, k + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 1))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, BEAM / 2, 0), BEAM / 2 + 80)
  return g
}

export function Satellite() {
  const gltf = useGLTF(URL)
  const group = useRef<THREE.Group>(null)
  const model = useMemo(() => {
    const root = gltf.scene
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = false
      m.receiveShadow = false
    })
    // (its middle at the group's origin)
    const box = new THREE.Box3().setFromObject(root)
    root.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1)
    return root
  }, [gltf])
  const signal = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: sigVert,
      fragmentShader: sigFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
    return new THREE.Mesh(signalGeometry(), mat)
  }, [])
  useEffect(
    () => () => {
      signal.geometry.dispose()
      ;(signal.material as THREE.Material).dispose()
    },
    [signal],
  )
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __satellite: group.current })
  }, [])
  const s = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), spin: new THREE.Quaternion(), y: new THREE.Vector3(0, 1, 0), first: true }), [])
  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g) return
    // (under the rock in the caves: nothing of it to see)
    g.visible = useCave.getState().phase !== 'below'
    if (!g.visible) return
    const t = clock.elapsedTime
    g.position.copy(satelliteAt(t, s.p))
    // antenna to Earth (the sky turns with the rover's place: skyFrame.ts), turning slowly about that axis
    s.q.setFromUnitVectors(s.y, skyFrame.earth).multiply(s.spin.setFromAxisAngle(s.y, t * 0.05))
    if (s.first) g.quaternion.copy(s.q)
    else g.quaternion.slerp(s.q, 1 - Math.exp(-dt * 2))
    s.first = false
    ;(signal.material as THREE.ShaderMaterial).uniforms.uTime.value = t
  })
  return (
    <group ref={group} userData={{ orbitKeep: true, noCollide: true }}>
      <group scale={SCALE} rotation={[Math.PI, 0, 0]}>
        <primitive object={model} />
      </group>
      <primitive object={signal} />
    </group>
  )
}
