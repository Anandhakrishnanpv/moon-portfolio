import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'
import { createKitMats, chamberFrame } from './kit'
import { PIT_R } from './ground'
import { nestEdges } from './nest'
import { CHAMBERS, chartToDir, GATES, R_IN, RHO_MAX, type GateId } from './plan'
import { useHollow } from './progress'
import { hollowHooks } from './hooks'

/**
 * The Hollow Moon's progression (inner/plan.ts GATES, PROGRESSION; docs/HOLLOW-MOON.md phase 5): the gates
 * themselves and what opens them.
 *  - Seals: doors that stand across the way, slide down into the ground when their gate opens — the Command
 *    Bridge's (the Command Seal), the military roads' and the Alien Technology Lab's (Military Clearance).
 *  - The deep tunnels: four of them, sealed until the power relay in the Main Hangar is thrown; and a fifth,
 *    hidden past the Fallen Gallery, sealed until you find it.
 *  - The Last Descent: the Heart's pit, sealed until the Power Core has been restarted (having seen the
 *    Earth Surveillance Centre).
 * Every chamber reached is noted ("Discovered"); the gates' triggers are where the plan puts them.
 */
const P = (rho: number, th: number, lift = 0) => {
  const d = chartToDir(rho, th)
  return new THREE.Vector3(d[0], d[1], d[2]).multiplyScalar(R_IN + lift).add(CENTRE)
}
/** A frame on the inner ground at chart (rho, th): its axes (z along rho, outward). */
function frameOn(rho: number, th: number) {
  const o = P(rho, th)
  const up = o.clone().sub(CENTRE).normalize()
  const z = P(rho + 1, th).sub(o)
  z.addScaledVector(up, -z.dot(up)).normalize()
  const x = new THREE.Vector3().crossVectors(up, z).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z))
  return { o, up, x, z, q }
}

type Seal = { gate: GateId; o: THREE.Vector3; q: THREE.Quaternion; w: number; h: number }
const MESSAGES: Record<GateId, [string, string]> = {
  'command-seal': ['The AI has noticed you', 'The Command Bridge unseals'],
  military: ['Military clearance', 'The restricted roads open'],
  'rift-bridges': ['Power relay thrown', 'The deep tunnels unseal'],
  undercroft: ['The Undercroft', 'A hidden tunnel opens'],
  'last-descent': ['The Power Core wakes', 'The Last Descent opens'],
}

export function Gates({ pose }: { pose: React.RefObject<RoverPose> }) {
  const mats = useMemo(createKitMats, [])
  const open = useHollow((s) => s.open)
  // ── Seals: posts of rock, a door of hull plate between them, warning lamps ──
  const seals = useMemo<Seal[]>(() => {
    const out: Seal[] = []
    const cmd = CHAMBERS.find((c) => c.key === 'command')!
    const f = chamberFrame(cmd)
    // (at the top of the Command Bridge's ramp: its door)
    out.push({ gate: 'command-seal', o: f.origin.clone().addScaledVector(f.z, cmd.r + 1.2), q: f.q, w: 11, h: 8 })
    const tech = CHAMBERS.find((c) => c.key === 'alientech')!
    const ft = chamberFrame(tech)
    out.push({ gate: 'military', o: ft.origin.clone().addScaledVector(ft.z, tech.r + 1.2), q: ft.q, w: 11, h: 8 })
    for (const key of ['weapons', 'shield']) {
      const c = CHAMBERS.find((x) => x.key === key)!
      const w = chamberFrame(c)
      out.push({ gate: 'military', o: w.origin.clone().addScaledVector(w.z, c.r + 1.2), q: w.q, w: 11, h: 8 })
    }
    // the ways into the deep, and the hidden one: each shut where it crosses (nest.ts)
    for (const e of nestEdges()) {
      if (e.seal === undefined || !e.gate) continue
      const a = e.pts[e.seal],
        b = e.pts[Math.min(e.pts.length - 1, e.seal + 1)]
      const z = b.p.clone().sub(a.p)
      z.addScaledVector(a.up, -z.dot(a.up)).normalize()
      const x = new THREE.Vector3().crossVectors(a.up, z).normalize()
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, a.up, z))
      out.push({ gate: e.gate, o: a.p.clone().addScaledVector(a.up, -0.5), q, w: 11, h: 8 })
    }
    return out
  }, [])
  const sealGroups = useRef<(THREE.Group | null)[]>([])
  // ── The Heart's seal: a lid over the pit ──
  const heart = useMemo(() => frameOn(RHO_MAX - 0.01, 0), [])
  useEffect(
    () => () => {
      for (const m of Object.values(mats)) m.dispose()
    },
    [mats],
  )

  // (where each chamber and trigger stands: worked out once)
  const spots = useMemo(() => CHAMBERS.map((c) => ({ c, at: chamberFrame(c).origin })), [])
  const triggers = useMemo(() => GATES.filter((g) => g.trigger).map((g) => ({ g, at: P(g.trigger!.rho, g.trigger!.theta), r: g.trigger!.r + 2.5 })), [])
  const nagged = useRef(0)
  const say = useHollow((s) => s.say)
  useFrame((_, dt) => {
    // Seals: slide down when open.
    seals.forEach((s, i) => {
      const g = sealGroups.current[i]
      if (!g) return
      const target = open.includes(s.gate) ? -s.h - 0.5 : 0
      g.position.y += (target - g.position.y) * (1 - Math.exp(-dt * 0.9))
    })
    // Triggers.
    const p = pose.current
    if (!p.ready) return
    const H = useHollow.getState()
    for (const { c, at } of spots) {
      if (H.seen.includes(c.key)) continue
      if (p.position.distanceTo(at) < c.r + 2) {
        H.see(c.key)
        // (its name comes up as you go in: inner/Navigator.tsx)
      }
    }
    nagged.current -= dt
    for (const { g, at, r } of triggers) {
      if (H.open.includes(g.id) || p.position.distanceTo(at) > r) continue
      if (g.id === 'military' && !H.open.includes('command-seal')) continue
      if (g.id === 'last-descent' && !H.seen.includes('surveillance')) {
        // (said once in a while, not every frame you stand there)
        if (nagged.current <= 0) say('The Power Core', 'Something is missing. Have you seen what they watch?')
        nagged.current = 12
        continue
      }
      H.openGate(g.id, ...MESSAGES[g.id])
    }
    // The Core and the Heart follow their gate.
    hollowHooks.coreAwake(open.includes('last-descent') ? 1 : 0, dt)
    hollowHooks.heartOpen(open.includes('last-descent') ? 1 : 0, dt)
  })

  return (
    <>
      {seals.map((s, i) => (
        <group key={'seal' + i} position={s.o.toArray()} quaternion={s.q.toArray() as [number, number, number, number]}>
          {/* posts of rock (stay) */}
          {[-1, 1].map((k) => (
            <mesh key={k} position={[(k * (s.w + 2.4)) / 2, s.h / 2, 0]} material={mats.stone} castShadow receiveShadow>
              <boxGeometry args={[2.2, s.h + 1.5, 2.6]} />
            </mesh>
          ))}
          <mesh position={[0, s.h + 1.1, 0]} material={mats.stone} castShadow>
            <boxGeometry args={[s.w + 4.6, 1.6, 2.6]} />
          </mesh>
          {/* the door: slides down into the ground */}
          <group ref={(g) => void (sealGroups.current[i] = g)} position={[0, open.includes(s.gate) ? -s.h - 0.5 : 0, 0]}>
            <mesh position={[0, s.h / 2, 0]} material={mats.hull} castShadow receiveShadow>
              <boxGeometry args={[s.w, s.h, 0.7]} />
            </mesh>
            <mesh position={[0, s.h / 2, 0.37]} material={mats.dark}>
              <boxGeometry args={[0.25, s.h * 0.92, 0.05]} />
            </mesh>
            {[-1, 1].map((k) => (
              <mesh key={k} position={[k * (s.w / 2 - 0.7), s.h - 0.6, 0.38]} material={s.gate === 'military' ? mats.red : mats.amber}>
                <boxGeometry args={[0.5, 0.3, 0.05]} />
              </mesh>
            ))}
          </group>
          {!open.includes(s.gate) && (
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[s.w / 2, s.h / 2, 0.5]} position={[0, s.h / 2, 0]} />
            </RigidBody>
          )}
          <RigidBody type="fixed" colliders={false}>
            {[-1, 1].map((k) => (
              <CuboidCollider key={k} args={[1.1, (s.h + 1.5) / 2, 1.3]} position={[(k * (s.w + 2.4)) / 2, s.h / 2, 0]} />
            ))}
          </RigidBody>
        </group>
      ))}
      {!open.includes('last-descent') && (
        <RigidBody type="fixed" colliders={false} position={heart.o.toArray()} quaternion={heart.q.toArray() as [number, number, number, number]}>
          <CylinderCollider args={[0.4, PIT_R + 1]} position={[0, -0.2, 0]} />
        </RigidBody>
      )}
    </>
  )
}
