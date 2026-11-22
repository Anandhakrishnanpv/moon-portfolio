import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { skyFrame } from './skyFrame'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * Life on and over the little moon, so the world doesn't sit still. The horizon is only 30–60 m away from
 * the driving camera (the moon is 1.2 km round), so what's happening is overhead and close by:
 *  - satellites glinting as they cross the stars, and a brighter station with its lights every ~2 min.
 * (The orbiting ships, rocket launches and micrometeorite impacts were removed at the owner's request.)
 * Everything is a handful of small meshes and GPU particle systems (positions worked out in the shaders).
 * Kept always visible (scaled to nothing when idle): hidden objects aren't precompiled behind the loader.
 */
export function Life({ player }: { player: React.RefObject<RoverPose> }) {
  return (
    <>
      {/* (owner's request, 2026-11-22: no rocket launches or impact flashes; the one starship is parked at
          the Skills station: world/Starship.tsx) */}
      <Satellites />
      {void player}
    </>
  )
}

const tmp = new THREE.Vector3()

// ── Satellites and the station ───────────────────────────────────────────────────────────────────────────
const SATS = 10
function Satellites() {
  const { points, orbits } = useMemo(() => {
    const orbits = Array.from({ length: SATS + 1 }, (_, i) => {
      const n = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      const a = new THREE.Vector3().randomDirection().cross(n).normalize()
      const b = new THREE.Vector3().crossVectors(n, a)
      // (the last is the station: slower, brighter, lit)
      return { a, b, w: i === SATS ? 0.05 : 0.02 + Math.random() * 0.05, ph: Math.random() * 6.28 }
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SATS + 1) * 3), 3))
    geo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(
        Float32Array.from({ length: SATS + 1 }, (_, i) => (i === SATS ? 7 : 2.4)),
        1,
      ),
    )
    geo.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(
        Float32Array.from({ length: SATS + 1 }, () => Math.random() * 10),
        1,
      ),
    )
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aSize; attribute float aSeed; uniform float uTime; varying float vB; varying float vStation;
void main() {
  vStation = step(5.0, aSize);
  // A tumbling satellite glints now and then; the station shows its lights.
  vB = vStation > 0.5 ? 1.0 : 0.45 + 0.55 * pow(max(0.0, sin(uTime * (0.7 + aSeed * 0.2) + aSeed * 7.0)), 18.0) + 0.25;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize;
  gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: `uniform float uTime; varying float vB; varying float vStation;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  vec3 c = vec3(0.95, 0.97, 1.0);
  if (vStation > 0.5 && fract(uTime * 0.8) < 0.08) c = vec3(1.0, 0.3, 0.25) * 2.0; // its beacon
  gl_FragColor = vec4(c * vB * exp(-r * 3.0), 1.0);
}`,
        toneMapped: false,
      }),
    )
    points.frustumCulled = false
    points.renderOrder = 904
    return { points, orbits }
  }, [])
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    ;(points.material as THREE.ShaderMaterial).uniforms.uTime.value = t
    const pos = points.geometry.getAttribute('position') as THREE.BufferAttribute
    orbits.forEach((o, i) => {
      const th = o.ph + o.w * t
      tmp.copy(o.a).multiplyScalar(Math.cos(th)).addScaledVector(o.b, Math.sin(th))
      tmp.applyQuaternion(skyFrame.q) // (they move with the sky, among its stars)
      tmp.multiplyScalar(1800).add(camera.position)
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z)
    })
    pos.needsUpdate = true
  })
  return <primitive object={points} />
}
