import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { HALL_LAMPS, mouthFrame } from './CaveMouth'
import { lift, liftMouth, MOUTH_PAD_Z, PLATFORM_R } from './lift'
import { COLLAR_R } from './consts'
import { Later } from '../Later'
import { PropField, type Placed } from '../props/PropField'

/**
 * The lift hall behind the cave's arch (CaveMouth.tsx carves it): how an expedition would fit out a mine's
 * head. Round the shaft a concrete apron with a painted hazard ring and a guard rail open toward the arch; over it
 * a steel headframe — four columns, braced, two beams, two cable wheels turning as the lift runs, the cables
 * running down to the platform's arms; four caged amber lamps, a control console with a lit screen by the way in,
 * cable trays along the floor.
 *
 * Lit without lamps of the renderer's (one would recompile every material in the world): the metal's own shading
 * takes the hall's four lamps by hand (their light on the rock is baked: CaveMouth.tsx), plus a little sky from the
 * arch.
 */
const SHEAVE_R = 1.1
const TOP = 4.8 // the headframe's beams, over the floor

const FLOOR = liftMouth('mouth').floorY
/** What stands about the hall: the lamps' cages on the columns, the lift's switchgear, stores and tools. */
const HALL_THINGS: Placed[] = [
  ...HALL_LAMPS.map((p) => ({ prop: 'sconce', p: [p[0] - Math.sign(p[0]) * 0.07, p[1] - 0.42, p[2]] as [number, number, number], yaw: p[0] < 0 ? Math.PI / 2 : -Math.PI / 2, s: 2 })),
  { prop: 'utility', p: [5.75, FLOOR, MOUTH_PAD_Z + 2.2], yaw: -Math.PI / 2, s: 1.3 },
  { prop: 'powerbox', p: [4.72, FLOOR + 1.1, MOUTH_PAD_Z - 4.4], yaw: -Math.PI / 2, s: 1.2 },
  { prop: 'toolchest', p: [5.7, FLOOR, MOUTH_PAD_Z - 1.2], yaw: -1.5 },
  { prop: 'crateClosed', p: [-5.8, FLOOR, MOUTH_PAD_Z + 1.4], yaw: 1.5, s: 1.3 },
  { prop: 'crateClosed', p: [-5.8, FLOOR + 0.39, MOUTH_PAD_Z + 1.35], yaw: 1.7, s: 1.3 },
  { prop: 'crateOpen', p: [-5.7, FLOOR, MOUTH_PAD_Z - 0.2], yaw: 1.4, s: 1.3 },
  { prop: 'barrel', p: [-5.8, FLOOR, MOUTH_PAD_Z - 2], yaw: 0.4 },
  { prop: 'barrel', p: [-5.6, FLOOR, MOUTH_PAD_Z - 2.7], yaw: 2.2 },
  { prop: 'ladder', p: [-5.1, FLOOR, MOUTH_PAD_Z + 3.4], yaw: Math.PI / 2, s: 1.2, lean: [-0.12, 0] },
]
const HALL_GLOW = HALL_LAMPS.map((p) => ({ p: [p[0] * 0.8, p[1], p[2]] as [number, number, number], c: [1.1, 0.72, 0.38] as [number, number, number], range: 11 }))

function hallLit(color: number, rough: number, metal: number, lamps: THREE.Vector3[]) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
  m.onBeforeCompile = (s) => {
    s.uniforms.uLamps = { value: lamps }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHP;\nvarying vec3 vHN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHP = (modelMatrix * vec4(position, 1.0)).xyz;\nvHN = normalize(mat3(modelMatrix) * normal);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLamps[4];\nvarying vec3 vHP;\nvarying vec3 vHN;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 n = normalize(vHN);
  float k = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 L = uLamps[i] - vHP; float d = length(L);
    k += max(dot(n, L / d), 0.0) * 9.0 / (d * d + 2.0);
  }
  totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.66, 0.34) * k + 0.025);
}`,
      )
  }
  m.customProgramCacheKey = () => 'hall-lit'
  return m
}

export function LiftHall() {
  const kit = useMemo(() => {
    const { origin, q } = mouthFrame()
    const lamps = HALL_LAMPS.map((l) => new THREE.Vector3(...l).applyQuaternion(q).add(origin))
    const m = {
      steel: hallLit(0x6d7279, 0.42, 0.85, lamps),
      paint: hallLit(0xc9a227, 0.55, 0.3, lamps), // (safety yellow)
      dark: hallLit(0x22252a, 0.6, 0.6, lamps),
      concrete: hallLit(0x7b7770, 0.95, 0, lamps),
      cable: hallLit(0x15161a, 0.5, 0.6, lamps),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.8) }),
      screen: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.9, 1.2) }),
    }
    const g = {
      apron: new THREE.RingGeometry(COLLAR_R + 0.15, 6.0, 64, 1),
      post: new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8),
      // the rail: 260° round, open toward the arch (+z)
      rail: new THREE.TorusGeometry(5.4, 0.045, 6, 64, (260 * Math.PI) / 180),
      column: new THREE.BoxGeometry(0.36, TOP, 0.36),
      beam: new THREE.BoxGeometry(10.4, 0.42, 0.36),
      brace: new THREE.BoxGeometry(0.12, 6.6, 0.12),
      sheave: new THREE.TorusGeometry(SHEAVE_R, 0.12, 8, 36),
      hub: new THREE.CylinderGeometry(0.22, 0.22, 0.4, 12),
      spoke: new THREE.BoxGeometry(SHEAVE_R * 2, 0.06, 0.06),
      cable: new THREE.CylinderGeometry(0.035, 0.035, 1, 6),
      bulb: new THREE.SphereGeometry(0.13, 10, 8),
      console: new THREE.BoxGeometry(1.3, 1.15, 0.6),
      consoleTop: new THREE.BoxGeometry(1.4, 0.08, 0.8),
      screen: new THREE.PlaneGeometry(1.0, 0.42),
      tray: new THREE.BoxGeometry(0.4, 0.12, 9),
    }
    return { m, g, origin, q }
  }, [])
  useEffect(
    () => () => {
      Object.values(kit.m).forEach((x) => x.dispose())
      Object.values(kit.g).forEach((x) => x.dispose())
    },
    [kit],
  )
  const sheaves = useRef<(THREE.Group | null)[]>([])
  const cables = useRef<(THREE.Mesh | null)[]>([])
  const floorY = liftMouth('mouth').floorY
  useFrame(() => {
    // the wheels turn with the cable paid out; the cables reach down to the platform's arms
    const here = lift.where === 'mouth' && lift.gate === 'mouth'
    const paid = here ? lift.depth + lift.scroll : DEPTH_SHOWN
    for (const s of sheaves.current) if (s) s.rotation.z = -paid / SHEAVE_R
    const len = TOP - 0.2 - SHEAVE_R + (here ? lift.depth : 30)
    for (const c of cables.current)
      if (c) {
        c.scale.y = len
        c.position.y = floorY + TOP - 0.2 - SHEAVE_R - len / 2
      }
  })
  const { m, g } = kit
  const cols: [number, number][] = [
    [-4.9, MOUTH_PAD_Z - 4.4],
    [4.9, MOUTH_PAD_Z - 4.4],
    [-4.9, MOUTH_PAD_Z + 4.4],
    [4.9, MOUTH_PAD_Z + 4.4],
  ]
  const armX = PLATFORM_R + 0.5
  return (
    <group position={kit.origin} quaternion={kit.q}>
      <group position={[0, floorY, MOUTH_PAD_Z]}>
        {/* the apron, outside the lift's collar (LiftShaft.tsx) */}
        <mesh geometry={g.apron} material={m.concrete} rotation-x={-Math.PI / 2} position-y={-0.02} />
        {/* the guard rail, open toward the arch */}
        {[0.55, 1.05].map((y) => (
          <mesh key={y} geometry={g.rail} material={m.paint} rotation={[Math.PI / 2, 0, ((90 + 50) * Math.PI) / 180]} position-y={y} />
        ))}
        {Array.from({ length: 14 }, (_, i) => {
          const a = ((90 + 50 + (i * 260) / 13) * Math.PI) / 180
          return <mesh key={i} geometry={g.post} material={m.paint} position={[Math.cos(a) * 5.4, 0.55, Math.sin(a) * 5.4]} />
        })}
      </group>
      {/* the headframe */}
      {cols.map(([x, z], i) => (
        <group key={i} position={[x, floorY + TOP / 2, z]}>
          <mesh geometry={g.column} material={m.steel} />
        </group>
      ))}
      {[-4.4, 4.4].map((dz) => (
        <mesh key={dz} geometry={g.beam} material={m.dark} position={[0, floorY + TOP, MOUTH_PAD_Z + dz]} />
      ))}
      {/* cross braces on the sides */}
      {[-4.9, 4.9].map((x) =>
        [1, -1].map((s) => (
          <mesh key={x + ':' + s} geometry={g.brace} material={m.steel} position={[x, floorY + TOP / 2, MOUTH_PAD_Z]} rotation-x={s * Math.atan2(8.8, TOP)} scale={[1, Math.hypot(8.8, TOP) / 6.6, 1]} />
        )),
      )}
      {/* two sheaves on a shaft between the beams, and the cables down to the platform's arms */}
      {[-armX, armX].map((x, i) => (
        <group key={x} ref={(r) => void (sheaves.current[i] = r)} position={[x, floorY + TOP - 0.2, MOUTH_PAD_Z]} rotation-y={Math.PI / 2}>
          <mesh geometry={g.sheave} material={m.paint} />
          <mesh geometry={g.hub} material={m.steel} rotation-x={Math.PI / 2} />
          {[0, 1, 2].map((k) => (
            <mesh key={k} geometry={g.spoke} material={m.steel} rotation-z={(k * Math.PI) / 3} />
          ))}
        </group>
      ))}
      {[-armX, armX].map((x, i) => (
        <mesh key={x} ref={(r) => void (cables.current[i] = r)} geometry={g.cable} material={m.cable} position={[x, floorY + TOP / 2, MOUTH_PAD_Z + SHEAVE_R * 0.0]} />
      ))}
      {/* the caged lamps (where the rock's baked light comes from) */}
      {HALL_LAMPS.map((p, i) => (
        <group key={i} position={p}>
          <mesh geometry={g.bulb} material={m.lamp} scale={[0.85, 1.5, 0.85]} />
        </group>
      ))}
      <Later delay={1200}>
        <PropField items={HALL_THINGS} lights={HALL_GLOW} show={90} />
      </Later>
      {/* the console by the way in, angled to the shaft */}
      <group position={[4.3, floorY, MOUTH_PAD_Z + 3.9]} rotation-y={-0.75}>
        <mesh geometry={g.console} material={m.dark} position-y={0.58} />
        <mesh geometry={g.consoleTop} material={m.steel} position-y={1.19} rotation-x={-0.35} />
        <mesh geometry={g.screen} material={m.screen} position={[0, 0.82, 0.31]} />
      </group>
      {/* cable trays along the floor, each side */}
      {[-6.6, 6.6].map((x) => (
        <mesh key={x} geometry={g.tray} material={m.dark} position={[x, floorY + 0.06, MOUTH_PAD_Z]} />
      ))}
      {/* solid: the columns and the console */}
      <RigidBody type="fixed" colliders={false}>
        {cols.map(([x, z], i) => (
          <CuboidCollider key={i} args={[0.2, TOP / 2, 0.2]} position={[x, floorY + TOP / 2, z]} />
        ))}
        <CuboidCollider args={[0.7, 0.6, 0.35]} position={[4.3, floorY + 0.6, MOUTH_PAD_Z + 3.9]} rotation={[0, -0.75, 0]} />
      </RigidBody>
    </group>
  )
}
const DEPTH_SHOWN = 0
