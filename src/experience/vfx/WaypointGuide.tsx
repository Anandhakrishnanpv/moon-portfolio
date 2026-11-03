import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useWaypoint } from '../../systems/interaction/waypoint'
import { useReveal } from '../../stores/reveal'
import { STATION_POS } from '../stations/stationPlace'
import { CENTRE, groundPoint, PLANET_R } from '../world/planet'
import { useCinematic } from '../camera/cinematic'
import type { RoverPose } from '../rover/RoverVehicle'

const COUNT = 7
const START = 6 // m ahead of the rover, the first chevron
const STEP = 4 // m between chevrons

/**
 * The way to the next waypoint, drawn on the ground: a line of glowing gold chevrons along the great
 * circle from the rover to the station, a pulse running along them toward it. Hidden near the station,
 * before the game starts and in the cinematic camera.
 */
export function WaypointGuide({ pose }: { pose: React.RefObject<RoverPose> }) {
  const { mesh, mat } = useMemo(() => {
    // A flat chevron (an arrowhead pointing along +z), 1.2 m across.
    const s = new THREE.Shape()
    s.moveTo(-0.6, -0.35)
    s.lineTo(0, 0.25)
    s.lineTo(0.6, -0.35)
    s.lineTo(0.6, -0.05)
    s.lineTo(0, 0.55)
    s.lineTo(-0.6, -0.05)
    s.closePath()
    const g = new THREE.ShapeGeometry(s)
    g.rotateX(-Math.PI / 2) // lie on the ground (its tip toward −z… turned below)
    g.rotateY(Math.PI)
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute float aPhase; varying float vPhase; void main() { vPhase = aPhase; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying float vPhase;
void main() {
  float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 4.0 - vPhase * 1.3), 3.0);
  gl_FragColor = vec4(vec3(1.0, 0.68, 0.18) * (0.9 + 0.8 * pulse), 0.55 + 0.4 * pulse);
}`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.InstancedMesh(g, mat, COUNT)
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => i), 1))
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    return { mesh, mat }
  }, [])
  const v = useMemo(
    () => ({ d0: new THREE.Vector3(), d1: new THREE.Vector3(), axis: new THREE.Vector3(), perp: new THREE.Vector3(), d: new THREE.Vector3(), t: new THREE.Vector3(), p: new THREE.Vector3(), m: new THREE.Matrix4(), x: new THREE.Vector3() }),
    [],
  )

  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.elapsedTime
    const p = pose.current
    const next = useWaypoint.getState().next
    const show = p.ready && next >= 0 && useReveal.getState().stage === 'done' && !useCinematic.getState().on
    if (!show) {
      mesh.visible = false
      return
    }
    // The great circle from the rover's direction (from the centre) to the station's.
    v.d0.copy(p.position).sub(CENTRE).normalize()
    v.d1.copy(STATION_POS[next]).sub(CENTRE).normalize()
    const total = PLANET_R * Math.acos(THREE.MathUtils.clamp(v.d0.dot(v.d1), -1, 1))
    v.axis.crossVectors(v.d0, v.d1)
    if (total < START + 3 || v.axis.lengthSq() < 1e-12) {
      mesh.visible = false
      return
    }
    v.axis.normalize()
    v.perp.crossVectors(v.axis, v.d0) // along the ground, toward the station
    mesh.visible = true
    let n = 0
    for (let i = 0; i < COUNT; i++) {
      const s = START + i * STEP
      if (s > total - 4) break
      const a = s / PLANET_R
      v.d.copy(v.d0).multiplyScalar(Math.cos(a)).addScaledVector(v.perp, Math.sin(a))
      v.t.copy(v.d0).multiplyScalar(-Math.sin(a)).addScaledVector(v.perp, Math.cos(a)) // the way on
      groundPoint(v.p.copy(v.d).multiplyScalar(PLANET_R).add(CENTRE), v.p)
      v.p.addScaledVector(v.d, 0.12)
      // Basis: x across, y up (the local vertical), z along the way.
      v.x.crossVectors(v.d, v.t)
      v.m.makeBasis(v.x, v.d, v.t).setPosition(v.p)
      mesh.setMatrixAt(n++, v.m)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}
