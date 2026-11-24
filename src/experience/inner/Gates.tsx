import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'
import { createKitMats, chamberFrame } from './kit'
import { BRIDGES, PIT_R, UNDERCROFT } from './ground'
import { CHAMBERS, chartToDir, GATES, R_IN, RHO_MAX, RINGS, type GateId } from './plan'
import { gateOpen, useHollow } from './progress'
import { hollowHooks } from './hooks'

/**
 * The Hollow Moon's progression (inner/plan.ts GATES, PROGRESSION; docs/HOLLOW-MOON.md phase 5): the gates
 * themselves and what opens them.
 *  - Seals: doors that stand across the way, slide down into the ground when their gate opens — the Command
 *    Bridge's (the Command Seal), the military roads' and the Alien Technology Lab's (Military Clearance).
 *  - The Rift Bridges: retracted into both rims until the power relay in the Main Hangar is thrown; then
 *    they run out and meet.
 *  - The Undercroft: a narrow crossing of fallen rock below the Fallen Civilisation, there once you've found it.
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
  'rift-bridges': ['Power relay thrown', 'The Rift bridges extend'],
  undercroft: ['The Undercroft', 'A way down through the fallen road'],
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
    for (const [rho, th] of [
      [RINGS.transit + 9, 268],
      [RINGS.outer + 8, 288],
    ]) {
      const g = frameOn(rho, th)
      out.push({ gate: 'military', o: g.o, q: g.q, w: 12, h: 7 })
    }
    return out
  }, [])
  const sealGroups = useRef<(THREE.Group | null)[]>([])
  // ── The bridges: two halves out of the rims ──
  const bridges = useMemo(() => {
    return BRIDGES.map((b) => {
      const a = frameOn(RINGS.rift[0] - 2, b.theta)
      const far = P(RINGS.rift[1] + 2, b.theta)
      const span = a.o.distanceTo(far)
      const dir = far.clone().sub(a.o).normalize()
      const x = new THREE.Vector3().crossVectors(a.up, dir).normalize()
      const up = new THREE.Vector3().crossVectors(dir, x).normalize()
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, dir))
      const col = new THREE.BoxGeometry(b.w, 1.1, span)
      col.translate(0, -0.45, span / 2)
      col.applyQuaternion(q)
      col.translate(a.o.x, a.o.y, a.o.z)
      const ni = col.toNonIndexed()
      const pos = new Float32Array(ni.getAttribute('position').array)
      const idx = new Uint32Array(pos.length / 3)
      for (let i = 0; i < idx.length; i++) idx[i] = i
      col.dispose()
      ni.dispose()
      return { key: b.key, o: a.o, q, span, w: b.w, collider: { pos, idx } }
    })
  }, [])
  const halves = useRef<(THREE.Group | null)[]>([])
  const ext = useRef(gateOpen('rift-bridges') ? 1 : 0)
  // ── The Undercroft crossing: rock fallen across the Rift ──
  const undercroft = useMemo(() => {
    const a = frameOn(RINGS.rift[0] - 1, 215)
    const far = P(RINGS.rift[1] + 1, 215)
    const dir = far.clone().sub(a.o).normalize()
    const x = new THREE.Vector3().crossVectors(a.up, dir).normalize()
    const up = new THREE.Vector3().crossVectors(dir, x).normalize()
    const span = a.o.distanceTo(far)
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, dir))
    const g = new THREE.BoxGeometry(10.5, 2.2, span, 6, 2, 16)
    const p = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const yy = p.getY(i)
      if (yy > 0) p.setY(i, yy + Math.sin(p.getZ(i) * 0.7) * 0.12)
      p.setX(i, p.getX(i) * (1 + 0.12 * Math.sin(p.getZ(i) * 1.3)))
    }
    g.computeVertexNormals()
    g.translate(0, -1.0, span / 2)
    const w = g.clone().applyQuaternion(q).translate(a.o.x, a.o.y, a.o.z)
    const ni = w.toNonIndexed()
    const pos = new Float32Array(ni.getAttribute('position').array)
    const idx = new Uint32Array(pos.length / 3)
    for (let i = 0; i < idx.length; i++) idx[i] = i
    w.dispose()
    ni.dispose()
    return { geo: g, o: a.o, q, collider: { pos, idx } }
  }, [])
  // ── The Heart's seal: a lid over the pit ──
  const heart = useMemo(() => frameOn(RHO_MAX - 0.01, 0), [])
  useEffect(
    () => () => {
      undercroft.geo.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [mats, undercroft],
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
    // Bridges: out from both rims over 6 s.
    const want = open.includes('rift-bridges') ? 1 : 0
    ext.current += Math.sign(want - ext.current) * Math.min(Math.abs(want - ext.current), dt / 6)
    const e = THREE.MathUtils.smoothstep(ext.current, 0, 1)
    halves.current.forEach((h) => {
      if (!h) return
      h.scale.z = Math.max(0.02, e)
    })
    // Triggers.
    const p = pose.current
    if (!p.ready) return
    const H = useHollow.getState()
    for (const { c, at } of spots) {
      if (H.seen.includes(c.key)) continue
      if (p.position.distanceTo(at) < c.r + 2) {
        H.see(c.key)
        say('Discovered', `${c.n} · ${c.name.split(' — ')[0]}`)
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

  const riftOpen = open.includes('rift-bridges')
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
      {bridges.map((b, i) => (
        <group key={b.key}>
          {[0, 1].map((half) => {
            // each half from its rim to the middle: the far half placed at the far rim, turned round
            const o = half === 0 ? b.o : b.o.clone().add(new THREE.Vector3(0, 0, b.span).applyQuaternion(b.q))
            const q = half === 0 ? b.q : b.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI))
            return (
              <group key={half} position={o.toArray()} quaternion={q.toArray() as [number, number, number, number]}>
                <group ref={(g) => void (halves.current[i * 2 + half] = g)} scale={[1, 1, Math.max(0.02, ext.current)]}>
                  <mesh position={[0, -0.45, b.span / 4]} material={mats.hull} castShadow receiveShadow>
                    <boxGeometry args={[b.w, 1.1, b.span / 2]} />
                  </mesh>
                  <mesh position={[0, -1.4, b.span / 4]} material={mats.dark} castShadow>
                    <boxGeometry args={[b.w * 0.6, 0.9, b.span / 2]} />
                  </mesh>
                  {[-1, 1].map((k) => (
                    <mesh key={k} position={[(k * (b.w - 0.3)) / 2, 0.55, b.span / 4]} material={mats.metal} castShadow>
                      <boxGeometry args={[0.25, 1.1, b.span / 2]} />
                    </mesh>
                  ))}
                </group>
                {/* the rim's housing it runs out of */}
                <mesh position={[0, -1.2, -1.2]} material={mats.dark} castShadow receiveShadow>
                  <boxGeometry args={[b.w + 2, 2.4, 2.4]} />
                </mesh>
                <mesh position={[(b.w / 2 + 0.6) * 1, 0.4, -1.2]} material={riftOpen ? mats.green : mats.amber}>
                  <boxGeometry args={[0.4, 0.4, 0.4]} />
                </mesh>
              </group>
            )
          })}
          {riftOpen && (
            <RigidBody type="fixed" colliders={false}>
              <TrimeshCollider args={[b.collider.pos, b.collider.idx]} />
            </RigidBody>
          )}
          {/* (closed: a barrier at each head, so no one drives off the rim) */}
          {!riftOpen &&
            [0, 1].map((half) => {
              const o = half === 0 ? b.o : b.o.clone().add(new THREE.Vector3(0, 0, b.span).applyQuaternion(b.q))
              return (
                <RigidBody key={half} type="fixed" colliders={false} position={o.toArray()} quaternion={b.q.toArray() as [number, number, number, number]}>
                  <CuboidCollider args={[b.w / 2 + 1, 1.2, 0.4]} position={[0, 1.2, half === 0 ? 0.6 : -0.6]} />
                </RigidBody>
              )
            })}
        </group>
      ))}
      {!open.includes('undercroft') &&
        [RINGS.rift[0] - 1.2, RINGS.rift[1] + 1.2].map((rho) => {
          const g = frameOn(rho, UNDERCROFT)
          return (
            <group key={rho} position={g.o.toArray()} quaternion={g.q.toArray() as [number, number, number, number]}>
              <mesh position={[0, 0.9, 0]} rotation={[0.1, 0.06, 0.04]} material={mats.stone} castShadow receiveShadow>
                <boxGeometry args={[14, 3, 2]} />
              </mesh>
              <RigidBody type="fixed" colliders={false}>
                <CuboidCollider args={[7, 1.5, 1]} position={[0, 0.9, 0]} />
              </RigidBody>
            </group>
          )
        })}
      {open.includes('undercroft') && (
        <group>
          <mesh geometry={undercroft.geo} position={undercroft.o.toArray()} quaternion={undercroft.q.toArray() as [number, number, number, number]} material={mats.stone} castShadow receiveShadow />
          <RigidBody type="fixed" colliders={false}>
            <TrimeshCollider args={[undercroft.collider.pos, undercroft.collider.idx]} />
          </RigidBody>
        </group>
      )}
      {!open.includes('last-descent') && (
        <RigidBody type="fixed" colliders={false} position={heart.o.toArray()} quaternion={heart.q.toArray() as [number, number, number, number]}>
          <CylinderCollider args={[0.4, PIT_R + 1]} position={[0, -0.2, 0]} />
        </RigidBody>
      )}
    </>
  )
}
