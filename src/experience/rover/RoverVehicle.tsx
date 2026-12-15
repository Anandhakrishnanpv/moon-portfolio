import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useAfterPhysicsStep, useBeforePhysicsStep, useRapier, type RapierRigidBody } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { Rover, ROVER_SCALE, type RoverRig } from './Rover'
import { CHASSIS_COLLIDERS } from './chassis'
import { createVehicle, drive, staticSag, VEHICLE, type DriveState, type WheelDef } from './vehicle'
import { createRockerBogie } from './rockerBogie'
import { GroundTracker } from '../physics/groundPatch'
import { MOON_GRAVITY } from '../world/constants'
import { isDeep } from '../world/deep'
import { altitude, chartPoint, frameAt, headingAt, newFrame } from '../world/planet'
import { controls } from '../../systems/input/controls'
import { useDrive } from '../../stores/drive'
import { RigAnimator } from './rig/RigAnimator'
import { PercyRide, type RideDrive } from './PercyRide'
import { useRide } from '../../stores/ride'
import { useReveal } from '../../stores/reveal'
import { RevealSparks } from '../reveal/RevealSparks'
import { ContactShadow } from './ContactShadow'
import { GPU } from '../../app/gpu'
import { readWheels, roverInput, wheelContacts } from './telemetry'
import { PHYSICS_STEP } from '../physics/step'
import { Autopilot, CRUISE, useAutodrive } from '../../systems/autodrive/autopilot'
import { CAVE_RUN_SPEED, caveApproach, ENTRY_SPEED, mouthToWorld, useCaveRun, worldToMouth } from '../../systems/autodrive/caveRun'
import { useCave } from '../../stores/cave'
import { useOnFoot } from '../../systems/player/onFoot'
import { currentTarget } from '../../systems/route/target'
import { stuntStep } from '../../systems/stunts/stunts'
import { guide } from '../../systems/route/guide'
import { STEP } from '../../systems/route/route'
import { roverDust } from './roverMaterials'
import { updateRoverAudio } from '../../systems/audio/roverAudio'
import { updateHaptics } from '../../systems/input/haptics'
import { markSince } from '../../utils/perfMarks'

import type { RoverPose } from './pose'
import { roverControl } from './roverControl'
import { view } from '../../systems/interaction/view'
import { physicsQuery } from '../physics/physicsQuery'
export type { RoverPose }

/**
 * The drivable rover: a Rapier rigid body (the chassis) carried by a six-wheel ray-cast vehicle
 * (vehicle.ts) over a patch of physics ground that follows it (groundPatch.ts), with the model's wheels
 * spun, steered and sprung from the simulation every frame. Publishes its pose for the camera, the
 * shadow light and the HUD.
 */
export function RoverVehicle({ start, heading, pose }: { start: [number, number]; heading: number; pose: React.RefObject<RoverPose> }) {
  const { world, rapier } = useRapier()
  const body = useRef<RapierRigidBody>(null)
  const frame = useRef<THREE.Group>(null)
  const [rig, setRig] = useState<RoverRig | null>(null)
  // Key 2: the Perseverance-class ride in place of the buggy, on the same chassis (PercyRide.tsx); the buggy
  // stays drawn until the ride has loaded.
  const ride = useRide((s) => s.ride)
  const buggy = useRef<THREE.Group>(null)
  const rideDrive = useMemo<RideDrive>(() => ({ speed: 0, steer: new Float32Array(6), ready: false }), [])
  const onRideReady = useCallback((on: boolean) => {
    if (buggy.current) buggy.current.visible = !on
  }, [])
  const onRig = useCallback((r: RoverRig) => setRig(r), [])
  // The dish, the camera mast and the astronaut's hands (Phase 5).
  const animator = useMemo(() => (rig ? new RigAnimator(rig, ROVER_SCALE) : null), [rig])
  // Spawn: on the ground at the start (chart position: metres east and south of the landing point),
  // a little above it, upright in the local frame and facing `heading`.
  const spawn = useMemo(() => {
    const p = chartPoint(start[0], start[1], 0.35)
    const f = frameAt(p)
    const q = new THREE.Quaternion()
      .setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.east, f.up, f.south))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading))
    return { p, q }
    // (start is read by value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start[0], start[1], heading])

  // The physics ground, following the rover (built before the first physics step, which waits a frame).
  const ground = useRef<GroundTracker | null>(null)
  useEffect(() => {
    // The next patch is computed in a worker while driving (it costs ~170 ms: done here, it stuttered).
    const worker = new Worker(new URL('../physics/patch.worker.ts', import.meta.url), { type: 'module' })
    const g = new GroundTracker(rapier as typeof RAPIER, world as unknown as RAPIER.World, true, worker)
    g.update(chartPoint(start[0], start[1]))
    ground.current = g
    return () => {
      ground.current = null
      g.dispose()
      worker.terminate()
    }
    // (start is read by value: a new array with the same numbers keeps the ground)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rapier, world, start[0], start[1]])

  // The vehicle, built on the first physics step once the chassis body exists and the model's wheels are
  // known — and rebuilt if the body is replaced (React's dev StrictMode remounts the rigid body, which
  // would leave a vehicle driving a deleted body).
  type Sim = { vc: RAPIER.DynamicRayCastVehicleController; wheels: WheelDef[]; state: DriveState; body: RapierRigidBody; rig: RoverRig }
  const sim = useRef<Sim | null>(null)
  const drop = useCallback(() => {
    const s = sim.current
    sim.current = null
    if (s) world.removeVehicleController(s.vc as never)
  }, [world])
  useEffect(() => drop, [drop])
  // The drawn wheels' state (see the after-step hook and the frame loop below).
  const wheelState = useMemo(() => ({ prev: new Float32Array(18), cur: new Float32Array(18), n: 0, primed: false, acc: 0, settle: new Float32Array(6) }), [])
  // The story can set the rover down elsewhere (world/story.ts: waking outside the cave).
  useEffect(() => {
    physicsQuery.rover = body.current
    roverControl.teleport = (p, q) => {
      const b = body.current
      if (!b) return
      b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
      b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
      b.setLinvel({ x: 0, y: 0, z: 0 }, true)
      b.setAngvel({ x: 0, y: 0, z: 0 }, true)
      // (then set down on the ground itself, as the reset button does: vehicle.ts recover — a point worked
      // out from the cave's path stood inside the hill, and the rover woke from the hallucination buried)
      if (sim.current) sim.current.state.reset = true
    }
    roverControl.place = () => {
      const c = roverControl.carry
      const o = frame.current?.parent // (the rigid body's own object)
      if (!c || !o) return
      o.position.copy(c.p)
      o.quaternion.copy(c.q)
      o.updateMatrixWorld(true)
    }
    return () => {
      roverControl.teleport = null
      roverControl.place = null
    }
  }, [])
  // Dev-only handle for the headless QA scripts (scripts/qa/drive.js); also in a build made with VITE_QA=1.
  useEffect(() => {
    if (!import.meta.env.DEV && !import.meta.env.VITE_QA) return
    const w = window as unknown as { __rover?: unknown }
    w.__rover = { sim, body, pose, rig, animator, wheelState }
    return () => void delete w.__rover
  }, [rig, pose, animator, wheelState])

  const stepT0 = useRef(0)
  useBeforePhysicsStep((w) => {
    if (import.meta.env.DEV) stepT0.current = performance.now() // (the step's span: perfMarks, QA)
    const b = body.current
    if (!rig || !b || !b.isValid() || !ground.current) return
    let s = sim.current
    if (!s || s.body !== b || s.rig !== rig) {
      drop()
      const wheels: WheelDef[] = rig.wheels.map((wh) => ({
        x: wh.base.x * ROVER_SCALE,
        y: wh.base.y * ROVER_SCALE,
        z: wh.base.z * ROVER_SCALE,
        steer: !wh.steers ? 0 : wh.base.x > 0 ? 1 : -1,
      }))
      const vc = createVehicle(world as unknown as RAPIER.World, b as unknown as RAPIER.RigidBody, wheels, MOON_GRAVITY)
      const rb = createRockerBogie(world as unknown as RAPIER.World, wheels, MOON_GRAVITY)
      s = sim.current = { vc, wheels, state: { steer: 0, flipped: 0, rb }, body: b, rig }
    }
    // Carried by the caves' lift (roverControl.carry): a kinematic body held to the lift's pose; set free again
    // where the ride ends, still.
    const carry = roverControl.carry
    const KIN = rapier.RigidBodyType.KinematicPositionBased
    if (carry) {
      if (b.bodyType() !== KIN) b.setBodyType(KIN, true)
      if (carry.jump) {
        // (moved across at once: no sweep, and no speed from the jump)
        b.setTranslation(carry.p, true)
        b.setRotation(carry.q, true)
        b.setLinvel({ x: 0, y: 0, z: 0 }, true)
        carry.jump = false
      } else {
        b.setNextKinematicTranslation(carry.p)
        b.setNextKinematicRotation(carry.q)
      }
      // (held, never "flipped" or reset: recovering would set it down somewhere else)
      s.state.flipped = 0
      s.state.reset = false
    } else if (b.bodyType() === KIN) {
      b.setBodyType(rapier.RigidBodyType.Dynamic, true)
      b.setLinvel({ x: 0, y: 0, z: 0 }, true)
      b.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }
    const p = b.translation()
    const lv = b.linvel()
    // (deep in the moon the caves' own rock is the ground: experience/cave/)
    const deep = isDeep(p.x, p.y, p.z)
    if (!deep) ground.current.update(p, lv)
    // Autodrive (Q) drives the ORBIT circuit until any driving key takes over.
    const auto = useAutodrive.getState()
    if (auto.on && (controls.driving() || deep)) auto.set(false)
    // The cave run (Y: systems/autodrive/caveRun.ts) is autodrive with the cave mouth as its target: it ends
    // with autodrive, or once the lift has taken the rover (braking while the screen is black).
    const run = useCaveRun.getState()
    const cavePhase = useCave.getState().phase
    if (run.on && (!auto.on || cavePhase !== 'surface') && cavePhase !== 'down') run.set(false)
    const q = b.rotation()
    pv.set(p.x, p.y, p.z)
    pf.set(1, 0, 0).applyQuaternion(pq.set(q.x, q.y, q.z, q.w))
    // Autodrive goes to the target when it was switched on (the next station, or the map waypoint:
    // systems/route/target.ts; round the moon when there's neither), following the planned route
    // (systems/route/guide.ts) where there is one, stops there and hands back.
    if (!auto.on) goal.current = -2
    else if (goal.current === -2) {
      const t = currentTarget()
      goal.current = t ? t.key : -1
      if (t) goalPos.copy(t.pos)
    }
    let aim: THREE.Vector3 | undefined
    const route = goal.current !== -1 && guide.goal === goal.current ? guide.route : null
    if (route && auto.on) {
      // Pure pursuit along the route: a point further ahead the faster it goes.
      const ahead = Math.round((9 + 1.6 * Math.abs(s.vc.currentVehicleSpeed())) / STEP)
      aim = route.points[Math.min(route.points.length - 1, guide.at + ahead)]
    }
    pilot.cruise = run.on ? CAVE_RUN_SPEED : CRUISE
    pilot.through = run.on ? ENTRY_SPEED : null
    pilot.direct = false
    if (run.on && auto.on) {
      // Near the mouth the pilot steers itself (not the route, nor the planner): to a point in front of the
      // arch, then, once inside a cone opening south from its face, along the centreline in (a point 8 m
      // on along it), through the lift's trigger.
      const l = worldToMouth(pv, ml)
      if (Math.hypot(l.x, l.z) < 60) {
        pilot.direct = true
        if (l.z > 5 && Math.abs(l.x) < 1.5 + 0.4 * (l.z - 5)) {
          // (the bore is 7 m wide at the floor: in slowly, square to the arch)
          pilot.cruise = ENTRY_SPEED + 3
          mouthToWorld(0, 0, -11, goalPos)
          aim = mouthToWorld(0, 0, Math.max(-11, l.z - 8), mAim)
        } else if (l.z < 10) {
          // (beside or behind the outcrop: round its side first)
          mouthToWorld(Math.sign(l.x || 1) * 18, 0, 16, goalPos)
          aim = undefined
        } else {
          goalPos.copy(caveApproach())
          aim = undefined
        }
      }
    }
    // Out on foot (systems/player/onFoot.ts): the rover stands parked, brake on; the controls walk.
    const away = useOnFoot.getState().onFoot
    const input =
      away || carry || (run.on && cavePhase === 'down')
        ? { throttle: 0, steer: 0, turbo: false, brake: true }
        : auto.on && !controls.locked()
          ? pilot.drive(pv, headingAt(frameAt(pv, pfr), pf), s.vc.currentVehicleSpeed(), w.timestep, goal.current !== -1 ? goalPos : undefined, aim)
          : { throttle: controls.throttle(), steer: controls.steer(), turbo: controls.turbo(), brake: controls.brake() }
    if (auto.on && pilot.arrived) {
      pilot.arrived = false
      auto.set(false)
    }
    roverInput.throttle = input.throttle
    roverInput.brake = input.brake
    roverInput.turbo = input.turbo
    drive(s.vc, s.wheels, input, s.state, w.timestep)
    readWheels(s.vc, w.timestep)
    // Stunt jumps (systems/stunts/stunts.ts): wheels on the ground, how upright, how fast.
    let contacts = 0
    for (let i = 0; i < s.wheels.length; i++) if (s.vc.wheelIsInContact(i)) contacts++
    stuntUp.set(0, 1, 0).applyQuaternion(pq)
    stuntStep(pv, stuntUp.dot(frameAt(pv, pfr).up), Math.abs(s.vc.currentVehicleSpeed()), contacts, w.timestep)
  })

  // The wheels' state after each of the last two physics steps (suspension length, spin, steering). The
  // chassis is drawn interpolated between steps (<Physics interpolate>); the wheels must be too, or at any
  // frame rate other than exactly 60 they advance in uneven jumps (0, 1 or 2 steps a frame) against a
  // smoothly moving body: the wheel jitter.
  const [armDir, armUp] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3(0, 1, 0)], [])
  const [wc, wa, wb, wDown, wFwd] = useMemo(
    () => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const,
    [],
  )
  useAfterPhysicsStep(() => {
    if (import.meta.env.DEV) markSince('step', stepT0.current) // (the drive and Rapier's step)
    const s = sim.current
    if (!s) return
    const ws = wheelState
    const n = s.wheels.length
    ws.n = n
    ws.prev.set(ws.cur)
    for (let i = 0; i < n; i++) {
      ws.cur[i * 3] = s.vc.wheelSuspensionLength(i) ?? VEHICLE.restLength - staticSag(MOON_GRAVITY)
      ws.cur[i * 3 + 1] = s.vc.wheelRotation(i) ?? 0
      ws.cur[i * 3 + 2] = s.vc.wheelSteering(i) ?? 0
    }
    if (!ws.primed) {
      ws.prev.set(ws.cur)
      ws.primed = true
    }
  })

  const pilot = useMemo(() => new Autopilot(), [])
  const goal = useRef(-2) // autodrive's target key (target.ts; −1: round the moon; −2: off)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __pilot?: unknown }
    w.__pilot = pilot // (scripts/qa/caverun.js)
    return () => void delete w.__pilot
  }, [pilot])
  const goalPos = useMemo(() => new THREE.Vector3(), [])
  const [ml, mAim] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], [])
  const stuntUp = useMemo(() => new THREE.Vector3(), [])
  const [pv, pf, pq, pfr] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), newFrame()] as const, [])
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a === 'autodrive' && !controls.locked() && !useOnFoot.getState().onFoot) useAutodrive.getState().set(!useAutodrive.getState().on)
        // Y: autodrive to the cave mouth at 60 km/h (systems/autodrive/caveRun.ts); Y again stops it.
        if (a === 'caverun' && !controls.locked() && !useOnFoot.getState().onFoot && useCave.getState().phase === 'surface') {
          const on = !useCaveRun.getState().on
          useCaveRun.getState().set(on)
          useAutodrive.getState().set(on)
          goal.current = -2 // (pick the target afresh)
        }
        // The reset button (O / D-pad down): stuck or rolled, the rover is stood upright on the ground where
        // it is, facing the way it was going (vehicle.ts recover), on the next physics step.
        if (a === 'reset' && !controls.locked() && !useOnFoot.getState().onFoot && sim.current) sim.current.state.reset = true
        // 2: switch to the Perseverance-class rover and back (stores/ride.ts).
        if (a === 'ride' && !controls.locked() && !useOnFoot.getState().onFoot && useReveal.getState().stage === 'done') useRide.getState().toggle()
      }),
    [],
  )
  const sag = staticSag(MOON_GRAVITY)
  const q = useMemo(() => new THREE.Quaternion(), [])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const setSpeed = useDrive((s) => s.setSpeed)
  const driven = useRef(0) // m
  const ws0 = useRef(0) // 0…1: the wheels settled flat on the lift's deck
  useFrame((_, dt) => {
    const s = sim.current,
      f = frame.current
    if (!s || !f || !rig) return
    const held = !!roverControl.carry
    if (held) roverControl.place?.()
    ws0.current += ((held ? 1 : 0) - ws0.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 8))
    // The physics step's own interpolation factor, mirrored: <Physics> runs fixed 1/60 s steps from an
    // accumulator of this same frame delta (clamped to 0.5 s), and draws bodies `accumulator / timeStep`
    // of the way from the previous step to the latest.
    const ws = wheelState
    ws.acc += THREE.MathUtils.clamp(dt, 0, 0.5)
    while (ws.acc >= PHYSICS_STEP) ws.acc -= PHYSICS_STEP
    const a = ws.acc / PHYSICS_STEP
    const lerp = (k: number) => ws.prev[k] + (ws.cur[k] - ws.prev[k]) * a
    // Wheels: spring travel, steering and rolling from the simulation, between its last two steps —
    // then settled onto the ground that's drawn. The physics wheel only reaches the ground within its
    // spring's sag (13 cm; Rapier's springs have no preload), so over a dip, a crest or a slope it hung in
    // the air; and the physics ground is sampled every 0.5 m, so it can sit a few cm off the drawn terrain.
    // Each drawn wheel measures the gap from its tyre to the drawn ground (the highest point under its
    // tread: front, middle and back) and closes it — down its arm into a dip (up to 30 cm further), or up
    // where the physics ground is low (up to 12 cm) — eased so it never pops. The physics is unchanged.
    const model = rig.wheels[0]?.pivot.parent
    model?.updateWorldMatrix(true, false)
    f.getWorldQuaternion(q)
    wDown.set(0, -1, 0).applyQuaternion(q)
    wFwd.set(1, 0, 0).applyQuaternion(q)
    const ease = 1 - Math.exp(-Math.min(dt, 0.1) * 45)
    for (const [i, w] of rig.wheels.entries()) {
      if (i >= ws.n || !ws.primed) break
      const len = lerp(i * 3)
      // (on the lift: at rest on the flat deck, not the springs' rays chasing a moving floor)
      let travel = ((VEHICLE.restLength - sag - len) / ROVER_SCALE) * (1 - ws0.current) // + up (model units)
      if (model) {
        wc.set(w.base.x, w.base.y + travel, w.base.z)
        model.localToWorld(wc)
        // Height of the tyre's centre over the ground, along the chassis' down (the wheel moves that way).
        const cos = Math.max(0.5, -wDown.dot(frameAt(wc, pfr).up))
        wa.copy(wc).addScaledVector(wFwd, 0.17)
        wb.copy(wc).addScaledVector(wFwd, -0.17)
        const over = Math.min(altitude(wc), altitude(wa), altitude(wb)) / cos
        // Only close a gap the arm could reach. Further off the ground (airborne, or a wheel lifted over a
        // rock) the wheel hangs where its spring puts it: chasing the ground there pulled every wheel 30 cm
        // past its suspension's droop, off the end of its arm.
        const raw = over - VEHICLE.wheelRadius // m, + = floating
        const reach = 1 - THREE.MathUtils.smoothstep(raw, 0.2, 0.4)
        const gap = held ? 0 : THREE.MathUtils.clamp(raw, -0.12, 0.2) * reach
        ws.settle[i] += (gap - ws.settle[i]) * ease
        travel -= ws.settle[i] / ROVER_SCALE
      }
      w.pivot.position.copy(w.base)
      w.pivot.position.y += travel
      // The arm swings about its chassis end and the wheel rides on its outer end — on the arc, not straight
      // up and down: at full droop on a jump the end of a swinging arm comes in toward the chassis, and a
      // wheel that only dropped vertically was left hanging beside it, detached (fixed 2026-11-22).
      const arm = rig.arms[i]
      if (arm) {
        // Its stops: a real rocker-bogie's arms droop only ~18° below level (and lift ~35°) — past that
        // the wheel looked torn off, hanging splayed under the chassis on a jump (owner's report).
        travel = THREE.MathUtils.clamp(travel, -0.3 * arm.lever, 0.58 * arm.lever)
        const ang = Math.asin(travel / arm.lever)
        arm.pivot.quaternion.setFromAxisAngle(arm.axis, -ang)
        // The arm's direction (chassis end → wheel), along the ground: axis × up.
        armDir.crossVectors(arm.axis, armUp)
        const inward = arm.lever * (1 - Math.cos(ang))
        w.pivot.position.set(w.base.x - armDir.x * inward, w.base.y + travel, w.base.z - armDir.z * inward)
      }
      w.pivot.rotation.y = lerp(i * 3 + 2)
      w.pivot.rotation.z = -lerp(i * 3 + 1)
      // (the ride's wheel on the same corner: left front, middle, rear, then right)
      rideDrive.steer[(w.id[1] === 'L' ? 0 : 3) + (w.id[0] === 'F' ? 0 : w.id[0] === 'M' ? 1 : 2)] = w.pivot.rotation.y
    }
    rideDrive.speed = s.vc.currentVehicleSpeed()
    rideDrive.ready = ws.primed
    const steer = s.state.steer / VEHICLE.maxSteer
    const throttle = useOnFoot.getState().onFoot ? 0 : controls.brake() ? -1 : controls.throttle()
    animator?.update(Math.min(dt, 0.1), f, s.vc.currentVehicleSpeed(), steer, throttle)
    // Dust gathers with distance driven, faster when the wheels slip and spray (approaching a limit).
    const slip = wheelContacts.reduce((a, w) => a + Math.max(0, w.grip - 0.5), 0) / wheelContacts.length
    driven.current += Math.abs(s.vc.currentVehicleSpeed()) * Math.min(dt, 0.1) * (1 + slip)
    roverDust.value = 0.8 + 0.4 * (1 - Math.exp(-driven.current / 400))
    f.getWorldPosition(pose.current.position)
    f.getWorldQuaternion(q)
    fwd.set(1, 0, 0).applyQuaternion(q)
    const fr = frameAt(pose.current.position, pose.current.frame)
    pose.current.heading = headingAt(fr, fwd)
    pose.current.forward.copy(fwd).addScaledVector(fr.up, -fwd.dot(fr.up)).normalize()
    // (held on the lift: not driving — the dial reads 0, whatever the platform's speed)
    pose.current.speed = roverControl.carry ? 0 : s.vc.currentVehicleSpeed()
    pose.current.ready = true
    view.roverPos.copy(pose.current.position)
    view.roverFwd.copy(pose.current.forward)
    setSpeed(pose.current.speed, controls.turbo() && !useOnFoot.getState().onFoot)
    updateRoverAudio(dt)
    updateHaptics(dt, !controls.locked() && !useOnFoot.getState().onFoot)
  })

  return (
    <RigidBody
      ref={body}
      colliders={false}
      position={spawn.p.toArray()}
      quaternion={spawn.q.toArray() as [number, number, number, number]}
      ccd
      canSleep={false}
      linearDamping={0}
      angularDamping={0.05}
    >
      {CHASSIS_COLLIDERS.map((c, i) => (
        <CuboidCollider key={i} args={c.half} position={c.at} mass={c.mass} friction={0.6} />
      ))}
      <group ref={frame}>
        <group ref={buggy}>
          <Rover onRig={onRig} />
        </group>
        {ride === 'percy' && (
          <Suspense fallback={null}>
            <PercyRide drive={rideDrive} onReady={onRideReady} />
          </Suspense>
        )}
        <RevealSparks />
        {!GPU.dedicated && <ContactShadow />}
      </group>
    </RigidBody>
  )
}
