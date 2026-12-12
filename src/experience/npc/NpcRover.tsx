import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ARM, finishOf, isSuspension, makeFinishes, MAST_HEAD, MAST_PIVOT, MAST_TILT_Y, NPC_SCALE, partNumber, RIG, SHOULDER, WHEEL_PART, WHEELS, type Finish } from './npcRoverParts'
import { rearSteer, setSiteOffsets, type Npc } from '../../systems/npc/npcDriver'
import { stepTwins, TWIN_NPCS } from '../../systems/npc/twins'
import { view } from '../../systems/interaction/view'
import { STATIONS } from '../../content/stations'
import { TWINS, type Who } from '../../content/twins'
import { SITES } from '../stations/Sites'
import { CENTRE, groundHeight, PLANET_R } from '../world/planet'
import { shadowWake } from '../world/Lighting'
import { asset } from '../../utils/asset'

/**
 * The twins (systems/npc/twins.ts): two Perseverance-class rovers, Percy in white and Opti in orange, on
 * one rig each built from public/models/npc/perseverance.glb (npcRoverParts.ts):
 *
 *  - the body, mast and arm from the model, merged per finish;
 *  - running gear built here, symmetric and articulated, as on the real rover: on each side a rocker,
 *    pivoting on the body (the differential), carries the front wheel and, at its rear end, the bogie, which
 *    pivots and carries the middle and rear wheels; titanium tubes, dark joints. Each frame the ground under
 *    each of the six wheels sets the body's height, pitch and roll and each rocker's and bogie's angle, so
 *    every wheel keeps to the ground over bumps and crater rims;
 *  - the four corner wheels steer on their actuators: Ackermann angles from the turn rate when driving
 *    (front and rear opposite, turning about the middle axle), angled in to turn on the spot; the wheels roll
 *    with the ground speed (and with the turn, turning on the spot);
 *  - the remote sensing mast's head pans and tilts like a servo (a spring, damped) toward what the rover is
 *    looking at; the robotic arm unstows slowly about its shoulder and lowers its turret to the rock, and
 *    stows again;
 *  - the SuperCam laser from the mast head to the rock (a red beam and a flickering spot).
 * Solid: a kinematic body each. Their shadows come from a coarse copy (shadow only).
 */
export const NPC_URL = asset('models/npc/perseverance.glb')
export const NPC_SHADOW_URL = asset('models/npc/perseverance-shadow.glb')
setSiteOffsets((i) => SITES[STATIONS[i].id]?.at)

type Geo = THREE.BufferGeometry

/** The shared geometry: body, mast head and arm per finish (at their pivots), the wheel, the running gear. */
function buildGeometry(scene: THREE.Object3D, shadowScene: THREE.Object3D) {
  const body = new Map<Finish, Geo[]>()
  const mast = new Map<Finish, Geo[]>()
  const arm = new Map<Finish, Geo[]>()
  let wheel: Geo | null = null
  scene.updateMatrixWorld(true)
  const c = new THREE.Vector3()
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const n = partNumber(m.name || m.parent?.name || '')
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    g.computeBoundingBox()
    g.boundingBox!.getCenter(c)
    if (n === WHEEL_PART) {
      // The cleanest wheel, centred on its axle.
      const b = g.boundingBox!
      const r = (b.max.z - b.min.z) / 2
      g.translate(-c.x, -(b.min.y + r), -c.z)
      wheel = g
      return
    }
    if (WHEELS.includes(n) || isSuspension(c)) return // (the lopsided originals: replaced by the rig)
    const f = finishOf(n)
    let into = body
    if (MAST_HEAD.includes(n)) {
      into = mast
      g.translate(-MAST_PIVOT[0], -MAST_TILT_Y, -MAST_PIVOT[1])
    } else if (ARM.includes(n)) {
      into = arm
      g.translate(0, -SHOULDER.y, -SHOULDER.z)
    }
    const list = into.get(f) ?? []
    list.push(g)
    into.set(f, list)
  })
  const merge = (m: Map<Finish, Geo[]>) =>
    [...m].map(([f, list]) => {
      const g = mergeGeometries(list)!
      list.forEach((x) => x.dispose())
      return { f, g }
    })
  // The shadow caster (the coarse copy, one mesh).
  const sg: Geo[] = []
  shadowScene.updateMatrixWorld(true)
  shadowScene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k)
    sg.push(g)
  })
  const shadow = mergeGeometries(sg)!
  sg.forEach((g) => g.dispose())
  const w = wheel as unknown as Geo
  return { body: merge(body), mast: merge(mast), arm: merge(arm), wheelR: w, wheelL: w.clone().rotateY(Math.PI), gear: runningGear(), shadow }
}

/** A tube between two points (model units). */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r, r, d.length(), 10, 1)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}
const ball = (p: THREE.Vector3, r: number) => new THREE.SphereGeometry(r, 12, 8).translate(p.x, p.y, p.z)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** (merge, with every geometry reduced to position + normal so they all merge) */
const join = (list: Geo[]) => mergeGeometries(list.map((g) => (g.deleteAttribute('uv'), g)))!

/**
 * The rocker-bogie for side s (−1 left, +1 right), each part in its own pivot's frame: the rocker (origin
 * at its pivot on the body), the bogie (origin at its pivot on the rocker), a corner wheel's steering fork
 * and actuator (origin at the wheel's centre: it turns with the wheel), the middle wheel's bracket.
 */
function runningGear() {
  const out: Record<number, { rocker: [Geo, Geo]; bogie: [Geo, Geo] }> = {}
  const { r, x, zF, zM, zR, rocker: P, bogie: B } = RIG
  const T = 0.012 // tube radius (~3.6 cm)
  for (const s of [-1, 1]) {
    const o = V(s * P.x, P.y, P.z)
    const rel = (p: THREE.Vector3) => p.clone().sub(o)
    const knee = V(s * x, 0.198, 0.07)
    const fTop = V(s * x, r + 0.098, zF)
    const bp = V(s * x, B.y, B.z)
    const rockerTubes = join([tube(rel(o), rel(knee), T * 1.15), tube(rel(knee), rel(fTop), T), tube(rel(o), rel(bp), T * 1.15)])
    const rockerJoints = join([ball(rel(o), 0.022), ball(rel(knee), 0.015), ball(rel(fTop), 0.017), ball(rel(bp), 0.02)])
    const relB = (p: THREE.Vector3) => p.clone().sub(bp)
    const mTop = V(s * x, r + 0.072, zM)
    const kneeR = V(s * x, 0.168, -0.305)
    const rTop = V(s * x, r + 0.098, zR)
    const bogieTubes = join([tube(relB(bp), relB(mTop), T), tube(relB(bp), relB(kneeR), T), tube(relB(kneeR), relB(rTop), T)])
    const bogieJoints = join([ball(relB(mTop), 0.015), ball(relB(kneeR), 0.013), ball(relB(rTop), 0.017)])
    out[s] = { rocker: [rockerTubes, rockerJoints], bogie: [bogieTubes, bogieJoints] }
  }
  // Fork (an inboard plate down to the hub motor, a top plate over the wheel) and, on corner wheels, the
  // steering actuator above it; built for the right side, turned a half turn for the left.
  const fork = (actuator: boolean) =>
    join([
      new THREE.BoxGeometry(0.012, 0.075, 0.03).translate(-0.05, 0.035, 0),
      new THREE.BoxGeometry(0.06, 0.012, 0.034).translate(-0.022, 0.075, 0),
      new THREE.CylinderGeometry(0.014, 0.014, 0.02, 12).rotateZ(Math.PI / 2).translate(-0.04, 0, 0),
      actuator ? new THREE.CylinderGeometry(0.017, 0.017, 0.03, 14).translate(0, 0.093, 0) : new THREE.BoxGeometry(0.02, 0.025, 0.02).translate(0, 0.088, 0),
    ])
  const corner = fork(true),
    middle = fork(false)
  return { side: out, corner: { R: corner, L: corner.clone().rotateY(Math.PI) }, middle: { R: middle, L: middle.clone().rotateY(Math.PI) } }
}

let shared: ReturnType<typeof buildGeometry> | null = null
export type NpcGeometry = ReturnType<typeof buildGeometry>
/** The shared geometry, built once (the twins and the player's Perseverance ride: rover/PercyRide.tsx). */
export const npcGeometry = (scene: THREE.Object3D, shadowScene: THREE.Object3D) => (shared ??= buildGeometry(scene, shadowScene))

/** Both twins, and the story that moves them (stepped once a frame, before either rig poses itself). */
export function NpcRovers() {
  const { scene } = useGLTF(NPC_URL)
  const { scene: shadowScene } = useGLTF(NPC_SHADOW_URL)
  const geo = useMemo(() => npcGeometry(scene, shadowScene), [scene, shadowScene])
  return (
    <>
      <TwinsBrain />
      <RoverRig who="percy" geo={geo} />
      <RoverRig who="opti" geo={geo} />
      <RoverRig who="vega" geo={geo} />
      <RoverRig who="juno" geo={geo} />
    </>
  )
}

function TwinsBrain() {
  useFrame((_, rawDt) => stepTwins(Math.min(rawDt, 0.1), view.ready ? view.pos : null))
  return null
}

// The wheels on the rig: side, along (F/M/R).
const WHEEL_AT = [-1, 1].flatMap((s) => [
  { s, z: RIG.zF, k: 'F' as const },
  { s, z: RIG.zM, k: 'M' as const },
  { s, z: RIG.zR, k: 'R' as const },
])
// Turning on the spot: each corner wheel's angle (tangent to the turn about the rover's centre), which
// way it then rolls, and every wheel's lever arm (m) to the centre.
const PIVOT = WHEEL_AT.map(({ s, z }) => {
  const x = s * RIG.x
  let a = Math.atan2(z, -x) // (the way a point there moves, turning about +y)
  let roll = 1
  if (a > Math.PI / 2) {
    a -= Math.PI
    roll = -1
  } else if (a < -Math.PI / 2) {
    a += Math.PI
    roll = -1
  }
  return { a, roll, lever: Math.hypot(x, z) * NPC_SCALE }
})

const basis = new THREE.Matrix4()
const right = new THREE.Vector3()
const q = new THREE.Quaternion()
const qInv = new THREE.Quaternion()
const tilt = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
const v2 = new THREE.Vector3()

function RoverRig({ who, geo }: { who: Who; geo: ReturnType<typeof buildGeometry> }) {
  const n: Npc = TWIN_NPCS[who]
  const mats = useMemo(() => makeFinishes(TWINS[who].paint), [who])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), [])
  const root = useRef<THREE.Group>(null)
  const body = useRef<RapierRigidBody>(null)
  const pan = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const arm = useRef<THREE.Group>(null)
  const rockers = useRef<(THREE.Group | null)[]>([])
  const bogies = useRef<(THREE.Group | null)[]>([])
  const steers = useRef<(THREE.Group | null)[]>([])
  const spins = useRef<(THREE.Mesh | null)[]>([])
  const laser = useRef<THREE.Mesh>(null)
  const spot = useRef<THREE.Mesh>(null)
  const st = useRef({ pitch: 0, roll: 0, h: 0, ra: [0, 0], ba: [0, 0], yaw: 0, yawV: 0, tp: 0, tpV: 0, arm: 0, roll6: [0, 0, 0, 0, 0, 0], init: false })

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const g = root.current
    if (!g) return
    const s = st.current
    const S = NPC_SCALE
    right.crossVectors(n.up, n.fwd).normalize()
    // ── The ground under each wheel ──
    const h6 = WHEEL_AT.map(({ s: side, z }) =>
      groundHeight(
        v
          .copy(n.pos)
          .addScaledVector(n.fwd, z * S)
          .addScaledVector(right, side * RIG.x * S),
        0.45,
      ),
    )
    const [lF, , lR, rF, , rR] = h6
    const front = (lF + rF) / 2,
      rear = (lR + rR) / 2,
      leftS = (h6[0] + h6[1] + h6[2]) / 3,
      rightS = (h6[3] + h6[4] + h6[5]) / 3
    const k = s.init ? Math.min(1, dt * 8) : 1
    s.pitch += (Math.atan2(front - rear, (RIG.zF - RIG.zR) * S) - s.pitch) * k
    s.roll += (Math.atan2(rightS - leftS, 2 * RIG.x * S) - s.roll) * k
    const mean = h6.reduce((a, b) => a + b, 0) / 6
    s.h += (mean - s.h) * k
    s.init = true
    // ── Each rocker and bogie: what's left of each wheel's height off the body's plane ──
    const zc = (RIG.zF + RIG.zM + RIG.zR) / 3
    const plane = (side: number, z: number) => s.h + (z - zc) * S * Math.tan(s.pitch) + side * RIG.x * S * Math.tan(s.roll)
    for (const [i, side] of [
      [0, -1],
      [1, 1],
    ] as [number, number][]) {
      const o = i * 3
      const dF = (h6[o] - plane(side, RIG.zF)) / S,
        dM = (h6[o + 1] - plane(side, RIG.zM)) / S,
        dR = (h6[o + 2] - plane(side, RIG.zR)) / S
      const beta = THREE.MathUtils.clamp(Math.atan2(dM - dR, RIG.zM - RIG.zR), -0.45, 0.45)
      const dB = (dM + dR) / 2
      const alpha = THREE.MathUtils.clamp(Math.atan2(dF - dB, RIG.zF - RIG.bogie.z), -0.4, 0.4)
      s.ra[i] += (alpha - s.ra[i]) * k
      s.ba[i] += (beta - s.ba[i]) * k
      const rk = rockers.current[i],
        bg = bogies.current[i]
      if (rk) rk.rotation.x = -s.ra[i]
      if (bg) bg.rotation.x = -(s.ba[i] - s.ra[i])
    }
    // ── The body on the ground ──
    basis.makeBasis(right, n.up, n.fwd)
    q.setFromRotationMatrix(basis)
    tilt.setFromEuler(e.set(-s.pitch, 0, s.roll))
    q.multiply(tilt)
    v.copy(n.pos).sub(CENTRE).normalize()
    g.position.copy(CENTRE).addScaledVector(v, PLANET_R + s.h + 0.01)
    g.quaternion.copy(q)
    // ── Wheels: steer and roll ──
    const sf = n.steer,
      sr = rearSteer(n.steer)
    WHEEL_AT.forEach(({ k: kind, s: side }, i) => {
      const p = PIVOT[i]
      const ack = kind === 'F' ? sf : kind === 'R' ? sr : 0
      const sg = steers.current[i]
      if (sg) sg.rotation.y = THREE.MathUtils.lerp(ack, kind === 'M' ? 0 : p.a, n.pivot)
      // Roll: with the ground speed, plus the turn on the spot (each wheel along its lever arm).
      const turnRoll = kind === 'M' ? -side * n.yawRate * p.lever : p.roll * n.yawRate * p.lever
      s.roll6[i] += ((n.speed + n.pivot * turnRoll) * dt) / (RIG.r * S)
      const w = spins.current[i]
      if (w) w.rotation.x = s.roll6[i]
    })
    // ── The mast head: pan and tilt toward what it looks at, like a servo ──
    qInv.copy(q).invert()
    if (n.look) {
      g.updateMatrixWorld()
      v.copy(n.look)
        .sub(v2.set(MAST_PIVOT[0], MAST_TILT_Y, MAST_PIVOT[1]).applyMatrix4(g.children[0].matrixWorld))
        .applyQuaternion(qInv)
    } else v.set(0, -0.2, 1)
    const yawT = THREE.MathUtils.clamp(Math.atan2(v.x, v.z), -2.6, 2.6)
    const pitchT = THREE.MathUtils.clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.85, 0.45)
    const servo = (x: number, xv: number, target: number): [number, number] => {
      const acc = 14 * (target - x) - 7 * xv
      const nv = THREE.MathUtils.clamp(xv + acc * dt, -1.4, 1.4)
      return [x + nv * dt, nv]
    }
    ;[s.yaw, s.yawV] = servo(s.yaw, s.yawV, yawT)
    ;[s.tp, s.tpV] = servo(s.tp, s.tpV, pitchT)
    if (pan.current) pan.current.rotation.y = s.yaw
    if (head.current) head.current.rotation.x = -s.tp
    // ── The arm: unstows slowly (0.35 rad/s), lowering the turret to the rock, and stows ──
    const armT = n.arm * 0.95
    s.arm += THREE.MathUtils.clamp(armT - s.arm, -0.35 * dt, 0.35 * dt)
    if (arm.current) arm.current.rotation.x = s.arm
    // ── The laser ──
    if (laser.current && spot.current) {
      if (n.laser <= 0.02) {
        laser.current.scale.setScalar(1e-6)
        spot.current.scale.setScalar(1e-6)
      } else {
        v.set(0, 0.035, 0.03)
        head.current?.localToWorld(v)
        const len = v.distanceTo(n.laserAt)
        laser.current.position.copy(v).lerp(n.laserAt, 0.5)
        laser.current.lookAt(n.laserAt)
        laser.current.scale.set(1, 1, len)
        ;(laser.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * n.laser
        spot.current.position.copy(n.laserAt).addScaledVector(n.up, 0.03)
        spot.current.scale.setScalar(0.6 + 0.8 * n.laser)
        ;(spot.current.material as THREE.MeshBasicMaterial).opacity = n.laser
      }
    }
    body.current?.setNextKinematicTranslation(v.copy(g.position).addScaledVector(n.up, 0.75))
    body.current?.setNextKinematicRotation(q)
    if (state.camera.position.distanceToSquared(g.position) < 60 * 60 && (Math.abs(n.speed) > 0.02 || n.pivot > 0.05)) shadowWake.frames = 1
  })

  const { gear } = geo
  const P = RIG.rocker,
    B = RIG.bogie
  return (
    <>
      <group ref={root}>
        <group scale={NPC_SCALE}>
          {geo.body.map(({ f, g }) => (
            <mesh key={f} geometry={g} material={mats[f]} receiveShadow />
          ))}
          <mesh geometry={geo.shadow} material={shadowMat} castShadow />
          <group ref={pan} position={[MAST_PIVOT[0], MAST_TILT_Y, MAST_PIVOT[1]]}>
            <group ref={head}>
              {geo.mast.map(({ f, g }) => (
                <mesh key={f} geometry={g} material={mats[f]} receiveShadow />
              ))}
            </group>
          </group>
          <group ref={arm} position={[0, SHOULDER.y, SHOULDER.z]}>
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
      <mesh ref={laser} scale={1e-6} renderOrder={6} frustumCulled={false}>
        <boxGeometry args={[0.012, 0.012, 1]} />
        <meshBasicMaterial color={new THREE.Color(4, 0.35, 0.2)} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={spot} scale={1e-6} renderOrder={6} frustumCulled={false}>
        <sphereGeometry args={[0.08, 12, 8]} />
        <meshBasicMaterial color={new THREE.Color(6, 0.5, 0.25)} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* (created where the rover is: left at the world's origin for its first frame it sat on the player's
          rover — it spawns there — and shoved it round, so the drive off the start went into the lander) */}
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={n.pos.clone().addScaledVector(n.up, 0.75).toArray()}>
        <CuboidCollider args={[1.3, 0.65, 1.45]} />
      </RigidBody>
    </>
  )
}

// (no preload: mounted after landing, experience/Later.tsx — off the first load)
