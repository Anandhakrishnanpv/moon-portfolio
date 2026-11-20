import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/pose'
import { frameAt, frameQuaternion, groundPoint, headingDir } from '../world/planet'
import { controls } from '../../systems/input/controls'
import { ENTER_REACH, useOnFoot } from '../../systems/player/onFoot'
import { useAutodrive } from '../../systems/autodrive/autopilot'
import { useInteraction } from '../../systems/interaction/interaction'
import { view } from '../../systems/interaction/view'
import { useReveal } from '../../stores/reveal'
import { STATIONS } from '../../content/stations'
import { STATION_POS, stationLocal } from '../stations/stationPlace'
import { scatter, type Rock } from '../terrain/rockScatter'
import { hapticEvents } from '../../systems/input/haptics'

/**
 * The astronaut on foot. F (D-pad up, the touch button) gets out of the rover — the astronaut steps down on
 * its left, and the seated one in the rover is hidden (Rover.tsx) — and back in within ENTER_REACH of it.
 *
 * Walking is kinematic, on the drawn ground: the stick or W/A/S/D moves relative to the camera (as in a
 * third-person game), the figure turning to face where it goes; Shift (Turbo) runs. In the Moon's sixth
 * of a gravity the gait is the Apollo crews' loping hop: a long, low bound per step, the body rising and
 * settling, arms out for balance. It can't pass through the stations, the lander, the rover or the bigger
 * rocks (pushed out of each one's circle on the ground).
 *
 * Writes `pose` (the same shape as the rover's) for the camera, interactions and HUD while on foot.
 * The figure faces local +Z in its own frame; its group turns it to the heading.
 */
const WALK = 1.5 // m/s
const RUN = 3.1 // m/s
const ACCEL = 3.5 // m/s²
const TURN = 9 // rad/s at most

const LANDERS = STATIONS.flatMap((s, i) =>
  s.landmark ? [{ c: stationLocal(i, s.landmark.offset[0], 0, s.landmark.offset[1]), r: s.landmark.height * 0.55 }] : [],
)

export function Astronaut({ pose, rover }: { pose: React.RefObject<RoverPose>; rover: React.RefObject<RoverPose> }) {
  const onFoot = useOnFoot((s) => s.onFoot)
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const limbs = useRef<Record<'armL' | 'armR' | 'legL' | 'legR' | 'shinL' | 'shinR', THREE.Group | null>>({
    armL: null,
    armR: null,
    legL: null,
    legR: null,
    shinL: null,
    shinR: null,
  })
  const st = useRef({ phase: 0, rocks: [] as Rock[], rocksAt: new THREE.Vector3(1e9, 0, 0), lean: 0, foot: 0 })
  const v = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      move: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      qy: new THREE.Quaternion(),
      Y: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  // Getting out and back in.
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a !== 'vehicle' || useReveal.getState().stage !== 'done' || useInteraction.getState().open) return
        const r = rover.current,
          p = pose.current
        if (!r.ready) return
        const s = useOnFoot.getState()
        if (!s.onFoot) {
          // Out on the rover's left, 2.4 m from its middle, facing the way it faces.
          useAutodrive.getState().set(false)
          v.a.crossVectors(r.frame.up, r.forward).normalize()
          groundPoint(v.b.copy(r.position).addScaledVector(v.a, 2.4), p.position)
          frameAt(p.position, p.frame)
          p.heading = r.heading
          p.speed = 0
          headingDir(p.frame, p.heading, p.forward)
          p.ready = true
          s.set(true)
        } else if (p.position.distanceTo(r.position) < ENTER_REACH) {
          p.ready = false
          s.set(false)
        }
      }),
    [pose, rover, v],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const g = root.current
    const p = pose.current
    if (!g) return
    g.visible = useOnFoot.getState().onFoot
    if (!g.visible) return
    const s = st.current
    // The way the camera looks, along the ground here (the view's bearing: ° from north through east).
    const f = p.frame
    const H = (view.heading * Math.PI) / 180
    v.fwd.copy(f.south).multiplyScalar(-Math.cos(H)).addScaledVector(f.east, Math.sin(H))
    v.right.copy(f.east).multiplyScalar(Math.cos(H)).addScaledVector(f.south, Math.sin(H))
    const t = controls.throttle(),
      sx = controls.steer()
    v.move.copy(v.fwd).multiplyScalar(t).addScaledVector(v.right, -sx)
    const amount = Math.min(1, v.move.length())
    const target = amount * (controls.turbo() ? RUN : WALK)
    p.speed += THREE.MathUtils.clamp(target - p.speed, -ACCEL * dt, ACCEL * dt)
    if (amount > 0.05) {
      v.move.normalize()
      const want = Math.atan2(-v.move.dot(f.south), v.move.dot(f.east))
      const d = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading))
      p.heading += THREE.MathUtils.clamp(d, -TURN * dt, TURN * dt)
    }
    headingDir(f, p.heading, p.forward)
    // Step, then stand on the ground and keep out of solid things.
    v.a.copy(p.position).addScaledVector(p.forward, p.speed * dt)
    if (v.a.distanceTo(s.rocksAt) > 6) {
      s.rocksAt.copy(v.a)
      s.rocks = scatter(v.a)
        .flat()
        .filter((r) => r.d >= 0.45 && Math.hypot(r.x - v.a.x, r.y - v.a.y, r.z - v.a.z) < 14)
    }
    const push = (cx: number, cy: number, cz: number, r: number) => {
      v.b.set(v.a.x - cx, v.a.y - cy, v.a.z - cz)
      v.b.addScaledVector(f.up, -v.b.dot(f.up))
      const d = v.b.length()
      if (d < r && d > 1e-4) v.a.addScaledVector(v.b, (r - d) / d)
    }
    for (const c of STATION_POS) push(c.x, c.y, c.z, 1.15)
    for (const l of LANDERS) push(l.c.x, l.c.y, l.c.z, l.r)
    const rv = rover.current.position
    push(rv.x, rv.y, rv.z, 1.9)
    for (const r of s.rocks) push(r.x, r.y, r.z, r.d * 0.5 + 0.28)
    groundPoint(v.a, p.position)
    frameAt(p.position, p.frame)

    // The lunar lope: a bound per step, higher and longer when running; arms out; a forward lean.
    const k = THREE.MathUtils.clamp(p.speed / RUN, 0, 1)
    s.phase += dt * (p.speed > 0.05 ? 2.6 + 1.4 * k : 0) * Math.PI
    const step = Math.sin(s.phase)
    // A soft bump in the controller each time a foot comes down (haptics.ts).
    const foot = Math.sign(step)
    if (p.speed > 0.3 && foot !== 0 && foot !== s.foot) hapticEvents.footstep(k)
    if (foot !== 0) s.foot = foot
    const hop = Math.abs(Math.sin(s.phase)) * (0.05 + 0.16 * k)
    s.lean += (k * 0.22 - s.lean) * (1 - Math.exp(-dt * 5))
    const L = limbs.current
    const swing = (0.35 + 0.35 * k) * Math.min(1, p.speed / 0.4)
    if (L.legL) L.legL.rotation.x = step * swing
    if (L.legR) L.legR.rotation.x = -step * swing
    if (L.shinL) L.shinL.rotation.x = Math.max(0, -step) * swing * 1.2
    if (L.shinR) L.shinR.rotation.x = Math.max(0, step) * swing * 1.2
    if (L.armL) L.armL.rotation.set(-step * swing * 0.6, 0, 0.18 + 0.2 * k)
    if (L.armR) L.armR.rotation.set(step * swing * 0.6, 0, -0.18 - 0.2 * k)
    if (body.current) {
      body.current.position.y = hop + 0.012 * Math.sin(performance.now() / 700) * (1 - k)
      body.current.rotation.x = s.lean
    }
    // Stand in the local frame, turned to the heading (the figure faces +Z; heading 0 is east, +X).
    g.position.copy(p.position)
    g.quaternion.copy(frameQuaternion(f, v.q)).multiply(v.qy.setFromAxisAngle(v.Y, p.heading + Math.PI / 2))
  })

  const m = useMemo(
    () => ({
      suit: new THREE.MeshStandardMaterial({ color: '#e9e8e2', roughness: 0.86 }),
      trim: new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.6, metalness: 0.2 }),
      dark: new THREE.MeshStandardMaterial({ color: '#3a3d43', roughness: 0.75 }),
      helmet: new THREE.MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.25 }),
      visor: new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.06, metalness: 1 }),
      red: new THREE.MeshStandardMaterial({ color: '#b23a32', roughness: 0.6 }),
    }),
    [],
  )
  const geo = useMemo(() => {
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 14)
    return {
      helmet: new THREE.SphereGeometry(0.19, 28, 20),
      visor: new THREE.SphereGeometry(0.155, 28, 18, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.28, Math.PI * 0.38),
      neck: new THREE.CylinderGeometry(0.15, 0.17, 0.06, 24),
      torso: cap(0.2, 0.34),
      chestBox: new THREE.BoxGeometry(0.26, 0.15, 0.08),
      pack: new THREE.BoxGeometry(0.4, 0.52, 0.22),
      packTop: new THREE.BoxGeometry(0.3, 0.1, 0.18),
      upperArm: cap(0.072, 0.24),
      foreArm: cap(0.064, 0.22),
      glove: new THREE.SphereGeometry(0.06, 12, 10),
      thigh: cap(0.092, 0.3),
      shin: cap(0.084, 0.28),
      boot: new THREE.BoxGeometry(0.15, 0.1, 0.26),
      stripe: new THREE.CylinderGeometry(0.075, 0.075, 0.035, 16),
    }
  }, [])
  useEffect(
    () => () => {
      for (const x of Object.values(m)) x.dispose()
      for (const x of Object.values(geo)) x.dispose()
    },
    [m, geo],
  )
  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => (
    <mesh geometry={g} material={mat} position={pos} rotation={rot} castShadow receiveShadow />
  )
  const set = (k: keyof typeof limbs.current) => (o: THREE.Group | null) => {
    limbs.current[k] = o
  }
  return (
    <group ref={root} visible={onFoot}>
      <group ref={body}>
        {/* Legs: hip pivots, knees, boots. */}
        <group ref={set('legL')} position={[0.11, 0.84, 0]}>
          {mesh(geo.thigh, m.suit, [0, -0.2, 0])}
          <group ref={set('shinL')} position={[0, -0.4, 0]}>
            {mesh(geo.shin, m.suit, [0, -0.19, 0])}
            {mesh(geo.boot, m.trim, [0, -0.38, 0.04])}
          </group>
        </group>
        <group ref={set('legR')} position={[-0.11, 0.84, 0]}>
          {mesh(geo.thigh, m.suit, [0, -0.2, 0])}
          <group ref={set('shinR')} position={[0, -0.4, 0]}>
            {mesh(geo.shin, m.suit, [0, -0.19, 0])}
            {mesh(geo.boot, m.trim, [0, -0.38, 0.04])}
          </group>
        </group>
        {/* Torso, the chest's control box, the life-support pack, the helmet with its gold visor. */}
        {mesh(geo.torso, m.suit, [0, 1.16, 0])}
        {mesh(geo.chestBox, m.trim, [0, 1.24, 0.19])}
        {mesh(geo.pack, m.suit, [0, 1.2, -0.25])}
        {mesh(geo.packTop, m.trim, [0, 1.5, -0.25])}
        {mesh(geo.neck, m.trim, [0, 1.47, 0])}
        {mesh(geo.helmet, m.helmet, [0, 1.62, 0.01])}
        {mesh(geo.visor, m.visor, [0, 1.62, 0.05])}
        {/* Arms: shoulder pivots; a commander's red stripe on the left arm. */}
        <group ref={set('armL')} position={[0.28, 1.36, 0]}>
          {mesh(geo.upperArm, m.suit, [0, -0.17, 0])}
          {mesh(geo.stripe, m.red, [0, -0.08, 0])}
          {mesh(geo.foreArm, m.suit, [0, -0.47, 0])}
          {mesh(geo.glove, m.dark, [0, -0.64, 0])}
        </group>
        <group ref={set('armR')} position={[-0.28, 1.36, 0]}>
          {mesh(geo.upperArm, m.suit, [0, -0.17, 0])}
          {mesh(geo.foreArm, m.suit, [0, -0.47, 0])}
          {mesh(geo.glove, m.dark, [0, -0.64, 0])}
        </group>
      </group>
    </group>
  )
}
