import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NPC_SHADOW_URL, NPC_URL, npcGeometry } from '../npc/NpcRover'
import { makeFinishes, MAST_PIVOT, MAST_TILT_Y, NPC_SCALE, RIG, SHOULDER } from '../npc/npcRoverParts'
import { altitude } from '../world/planet'
import { PAINTS, useRewards } from '../../systems/rewards/rewards'

/** What the vehicle tells the ride each frame (RoverVehicle.tsx): its speed and each wheel's steering
 *  (left front, middle, rear; right front, middle, rear), drawn between physics steps. */
export interface RideDrive {
  speed: number
  steer: Float32Array
  ready: boolean
}

// The wheels on the rig: side (−1 left, +1 right), along (F/M/R) — the twins' order (npc/NpcRover.tsx).
const WHEEL_AT = [-1, 1].flatMap((s) => [
  { s, z: RIG.zF },
  { s, z: RIG.zM },
  { s, z: RIG.zR },
])
// The wheelbase centred on the chassis (model units along the rover).
const CENTRE_Z = -(RIG.zF + RIG.zR) / 2

/**
 * The player's Perseverance-class ride (key 2): the twins' rover (npc/NpcRover.tsx, the same geometry and
 * finishes, so nothing new to download or compile) drawn on the player's own chassis in place of the buggy.
 * The vehicle underneath is unchanged — same controls, same handling — and the ride poses itself on it:
 *
 *  - the six wheels steer as the vehicle's wheels do and roll with its speed;
 *  - each side's rocker and bogie swing to keep their three wheels on the drawn ground, and the body rides
 *    up and down on them by what's left over (eased, limited to the suspension's travel);
 *  - the remote sensing mast looks into the turn; the arm stays stowed.
 *
 * Painted the garage's paint job. Lives in the chassis' frame (+x forward, origin on the ground under the
 * middle), turned so the model's +z points forward.
 */
export function PercyRide({ drive, onReady }: { drive: RideDrive; onReady: (on: boolean) => void }) {
  const { scene } = useGLTF(NPC_URL)
  const { scene: shadowScene } = useGLTF(NPC_SHADOW_URL)
  const geo = useMemo(() => npcGeometry(scene, shadowScene), [scene, shadowScene])
  const mats = useMemo(() => makeFinishes(), [])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [])
  useEffect(() => () => shadowMat.dispose(), [shadowMat])
  // The garage's paint job on the body (its white is the twins' white).
  const paint = useRewards((s) => s.paint)
  useEffect(() => {
    const p = PAINTS.find((x) => x.id === paint) ?? PAINTS[0]
    mats.paint.color.set(p.color)
    mats.paint.metalness = p.metal
  }, [paint, mats])
  // Shown: the buggy hides (RoverVehicle.tsx).
  useLayoutEffect(() => {
    onReady(true)
    return () => onReady(false)
  }, [onReady])

  const lift = useRef<THREE.Group>(null)
  const pan = useRef<THREE.Group>(null)
  const rockers = useRef<(THREE.Group | null)[]>([])
  const bogies = useRef<(THREE.Group | null)[]>([])
  const steers = useRef<(THREE.Group | null)[]>([])
  const spins = useRef<(THREE.Mesh | null)[]>([])
  const st = useMemo(() => ({ ra: [0, 0], ba: [0, 0], h: 0, roll: 0, yaw: 0, d: new Float32Array(6), p: new THREE.Vector3() }), [])

  useFrame((_, rawDt) => {
    const g = lift.current
    if (!g || !drive.ready) return
    const dt = Math.min(rawDt, 0.1)
    const S = NPC_SCALE
    const k = 1 - Math.exp(-dt * 18)
    // ── How far each wheel's footprint is off the drawn ground (m, + = ground higher) ──
    g.updateWorldMatrix(true, false)
    let mean = 0
    for (let i = 0; i < 6; i++) {
      const w = WHEEL_AT[i]
      st.p.set(w.s * RIG.x * S, -st.h, (w.z + CENTRE_Z) * S) // (where it would touch with the body unlifted)
      g.localToWorld(st.p)
      const a = altitude(st.p)
      st.d[i] = Number.isFinite(a) ? THREE.MathUtils.clamp(-a, -0.36, 0.36) : 0
      mean += st.d[i] / 6
    }
    // The body rides on what the rockers can't take up (as far as the suspension goes).
    st.h += (THREE.MathUtils.clamp(mean, -0.15, 0.15) - st.h) * k
    g.position.y = st.h
    // ── Each side's rocker and bogie (as the twins': npc/NpcRover.tsx), in model units ──
    for (let side = 0; side < 2; side++) {
      const o = side * 3
      const dF = (st.d[o] - st.h) / S,
        dM = (st.d[o + 1] - st.h) / S,
        dR = (st.d[o + 2] - st.h) / S
      const beta = THREE.MathUtils.clamp(Math.atan2(dM - dR, RIG.zM - RIG.zR), -0.45, 0.45)
      const alpha = THREE.MathUtils.clamp(Math.atan2(dF - (dM + dR) / 2, RIG.zF - RIG.bogie.z), -0.4, 0.4)
      st.ra[side] += (alpha - st.ra[side]) * k
      st.ba[side] += (beta - st.ba[side]) * k
      const rk = rockers.current[side],
        bg = bogies.current[side]
      if (rk) rk.rotation.x = -st.ra[side]
      if (bg) bg.rotation.x = -(st.ba[side] - st.ra[side])
    }
    // ── Wheels: steered as the vehicle's, rolled with its speed ──
    st.roll += (drive.speed * dt) / (RIG.r * S)
    for (let i = 0; i < 6; i++) {
      const sg = steers.current[i]
      if (sg) sg.rotation.y = drive.steer[i]
      const w = spins.current[i]
      if (w) w.rotation.x = st.roll
    }
    // ── The mast looks into the turn ──
    const look = THREE.MathUtils.clamp((drive.steer[0] + drive.steer[3]) * 0.9, -0.7, 0.7)
    st.yaw += (look - st.yaw) * (1 - Math.exp(-dt * 3))
    if (pan.current) pan.current.rotation.y = st.yaw
  })

  const { gear } = geo
  const P = RIG.rocker,
    B = RIG.bogie
  return (
    <group rotation={[0, Math.PI / 2, 0]}>
      <group ref={lift}>
        <group scale={NPC_SCALE} position={[0, 0, CENTRE_Z * NPC_SCALE]}>
          {geo.body.map(({ f, g }) => (
            <mesh key={f} geometry={g} material={mats[f]} receiveShadow />
          ))}
          <mesh geometry={geo.shadow} material={shadowMat} castShadow />
          <group ref={pan} position={[MAST_PIVOT[0], MAST_TILT_Y, MAST_PIVOT[1]]}>
            {geo.mast.map(({ f, g }) => (
              <mesh key={f} geometry={g} material={mats[f]} receiveShadow />
            ))}
          </group>
          <group position={[0, SHOULDER.y, SHOULDER.z]}>
            {geo.arm.map(({ f, g }) => (
              <mesh key={f} geometry={g} material={mats[f]} receiveShadow />
            ))}
          </group>
          {[-1, 1].map((side, i) => {
            const wheel = side > 0 ? geo.wheelR : geo.wheelL
            const corner = side > 0 ? gear.corner.R : gear.corner.L
            const middle = side > 0 ? gear.middle.R : gear.middle.L
            const at = (j: number) => i * 3 + j
            return (
              <group key={side} ref={(r) => void (rockers.current[i] = r)} position={[side * P.x, P.y, P.z]}>
                <mesh geometry={gear.side[side].rocker[0]} material={mats.titanium} receiveShadow />
                <mesh geometry={gear.side[side].rocker[1]} material={mats.dark} />
                <group ref={(r) => void (steers.current[at(0)] = r)} position={[side * (RIG.x - P.x), RIG.r - P.y, RIG.zF - P.z]}>
                  <mesh geometry={corner} material={mats.dark} />
                  <mesh ref={(m) => void (spins.current[at(0)] = m)} geometry={wheel} material={mats.wheel} receiveShadow />
                </group>
                <group ref={(r) => void (bogies.current[i] = r)} position={[side * (RIG.x - P.x), B.y - P.y, B.z - P.z]}>
                  <mesh geometry={gear.side[side].bogie[0]} material={mats.titanium} receiveShadow />
                  <mesh geometry={gear.side[side].bogie[1]} material={mats.dark} />
                  <group ref={(r) => void (steers.current[at(1)] = r)} position={[0, RIG.r - B.y, RIG.zM - B.z]}>
                    <mesh geometry={middle} material={mats.dark} />
                    <mesh ref={(m) => void (spins.current[at(1)] = m)} geometry={wheel} material={mats.wheel} receiveShadow />
                  </group>
                  <group ref={(r) => void (steers.current[at(2)] = r)} position={[0, RIG.r - B.y, RIG.zR - B.z]}>
                    <mesh geometry={corner} material={mats.dark} />
                    <mesh ref={(m) => void (spins.current[at(2)] = m)} geometry={wheel} material={mats.wheel} receiveShadow />
                  </group>
                </group>
              </group>
            )
          })}
        </group>
      </group>
    </group>
  )
}
