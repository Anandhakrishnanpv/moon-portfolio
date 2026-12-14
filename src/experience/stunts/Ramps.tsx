import { AutoColliders } from '../physics/AutoColliders'
import { ANISO } from '../../app/gpu'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { STUNT_JUMPS } from '../../content/stunts'
import { RAMP_POS } from '../../systems/stunts/stunts'
import { frameAt, frameQuaternion } from '../world/planet'

/**
 * The stunt ramps (content/stunts.ts): a steel deck rising 1.6 m over 7 m (13°) with hazard stripes along
 * its lip, gold side rails, braced legs, and two amber lights at the run-in that blink — solid, so the rover
 * really launches off them (systems/stunts/stunts.ts does the rest). One set of materials for all five.
 */
const L = 7 // m along the ground
const RISE = 1.6
const W = 3.6
const ANGLE = Math.atan2(RISE, L)
const DECK = L / Math.cos(ANGLE)
const SINK = 0.1 // m: the ground under 7 m is never quite flat

function stripes() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 16
  const g = c.getContext('2d')!
  g.fillStyle = '#1a1b1f'
  g.fillRect(0, 0, 128, 16)
  g.fillStyle = '#f2b632'
  for (let x = -16; x < 140; x += 16) {
    g.beginPath()
    g.moveTo(x, 16)
    g.lineTo(x + 8, 16)
    g.lineTo(x + 16, 0)
    g.lineTo(x + 8, 0)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = ANISO
  return t
}

export function Ramps() {
  const parts = useMemo(
    () => ({
      deck: new THREE.MeshStandardMaterial({ color: '#4a4e57', metalness: 0.55, roughness: 0.55 }),
      rail: new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.9, roughness: 0.3 }),
      leg: new THREE.MeshStandardMaterial({ color: '#2d3036', metalness: 0.5, roughness: 0.6 }),
      hazard: new THREE.MeshStandardMaterial({ map: stripes(), metalness: 0.2, roughness: 0.6 }),
      light: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.6, 0.15).multiplyScalar(4), toneMapped: false }),
    }),
    [],
  )
  const placed = useMemo(
    () =>
      STUNT_JUMPS.map((j, i) => ({
        id: j.id,
        pos: RAMP_POS[i].clone(),
        q: frameQuaternion(frameAt(RAMP_POS[i])).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), j.heading)),
      })),
    [],
  )
  const root = useRef<THREE.Group>(null)
  // The run-in lights blink together, half a second on, half off.
  const lights = useMemo(() => new Set<THREE.Mesh>(), [])
  useFrame(({ clock }) => {
    const on = clock.elapsedTime % 1 < 0.5
    for (const l of lights) l.visible = on
  })
  return (
    <>
      {/* The supports solid too (physics/AutoColliders.tsx). */}
      <AutoColliders root={root} />
      <group name="ramps" ref={root}>
        {placed.map((r) => (
          <group key={r.id} position={r.pos} quaternion={r.q}>
            <group position={[0, RISE / 2 - SINK, 0]} rotation={[0, 0, ANGLE]}>
              <mesh material={parts.deck} castShadow receiveShadow>
                <boxGeometry args={[DECK, 0.14, W]} />
              </mesh>
              <mesh material={parts.hazard} position={[DECK / 2 - 0.35, 0.075, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                <planeGeometry args={[W, 0.6]} />
              </mesh>
              {[-1, 1].map((s) => (
                <mesh key={s} material={parts.rail} position={[0, 0.16, s * (W / 2 - 0.06)]} castShadow>
                  <boxGeometry args={[DECK, 0.18, 0.1]} />
                </mesh>
              ))}
            </group>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[DECK / 2, 0.07, W / 2]} position={[0, RISE / 2 - SINK, 0]} rotation={[0, 0, ANGLE]} />
            </RigidBody>
            {/* Legs under the high end. */}
            {[-1, 1].map((s) =>
              [0.6, 2.4].map((x) => {
                const h = ((x + L / 2) / L) * RISE
                return (
                  <mesh key={`${s}${x}`} material={parts.leg} position={[x, h / 2 - SINK, s * (W / 2 - 0.3)]} castShadow>
                    <boxGeometry args={[0.16, h, 0.16]} />
                  </mesh>
                )
              }),
            )}
            {/* The run-in's amber lights. */}
            {[-1, 1].map((s) => (
              <group key={s} position={[-L / 2 - 0.6, 0, s * (W / 2 + 0.5)]}>
                <mesh material={parts.leg} position={[0, 0.45, 0]}>
                  <cylinderGeometry args={[0.05, 0.07, 0.9, 8]} />
                </mesh>
                <mesh ref={(m) => void (m && lights.add(m))} material={parts.light} position={[0, 0.95, 0]}>
                  <sphereGeometry args={[0.09, 12, 8]} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
    </>
  )
}
