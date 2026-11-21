import { useEffect, useMemo, useRef } from 'react'
import { speedFx } from './speedFx'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { revealProgress } from '../reveal/reveal'
import { useAutodrive } from '../../systems/autodrive/autopilot'
import { mouse } from '../../systems/input/mouse'
import { controls as input, pollGamepad } from '../../systems/input/controls'
import { Director, useCinematic } from './cinematic'
import { headingAt, headingDir, keepAbove, newFrame } from '../world/planet'
import { skyFrame } from '../world/skyFrame'
import { useReveal } from '../../stores/reveal'
import { STATIONS } from '../../content/stations'
import { stationLocal } from '../stations/stationPlace'
import { ensureHologram } from '../stations/holoAnchor'
import { useInteraction } from '../../systems/interaction/interaction'
import { useOnFoot } from '../../systems/player/onFoot'
import type { RoverPose } from '../rover/RoverVehicle'

const FOCUS_HEIGHT = 1.15 // m above the rover's origin: the middle of the rover
const CHASE_AFTER = 1.5 // s without looking around before the camera swings back behind a moving rover
const HANDOVER = 2.6 // s: from the opening shot to the driving view, once the hologram has finished
// Solid things the camera keeps out of: the lunar lander (a sphere round its middle).
const LANDMARKS = STATIONS.flatMap((s, i) =>
  s.landmark ? [{ c: stationLocal(i, s.landmark.offset[0], s.landmark.height * 0.45, s.landmark.offset[1]), r: s.landmark.height * 0.75 }] : [],
)
function keepOut(p: THREE.Vector3) {
  for (const { c, r } of LANDMARKS) {
    const d = p.distanceTo(c)
    if (d < r)
      p.sub(c)
        .multiplyScalar(r / Math.max(d, 1e-3))
        .add(c)
  }
  return p
}
const HOLO_DIST = 4.6 // m: the camera from the hologram, framing it (16:9; further back on narrower screens)
// The chase camera, as in a third-person driving game: low behind the rover, close enough to feel its
// speed. The zoom stays in that range — out to 16 m, no longer out to orbit (owner's request, 2026-11-20).
const MIN_DIST = 3,
  MAX_DIST = 16 // m
const PITCH = 0.13 // rad (~7°) above the rover, the chase height
const DIST = 7 // m behind it
const MAX_PITCH = 0.85 // rad (~49°): looking down, never straight down from overhead
// On foot (systems/player/onFoot.ts): closer, at the astronaut's chest.
const FOOT_DIST = 4.2,
  FOOT_FOCUS = 1.35

/**
 * The camera, in the rover's local frame (the moon is a sphere: "up" is away from its centre wherever
 * the rover is). A third-person orbit round the rover — `yaw` the heading it looks along, `pitch` how far
 * above the rover it sits, `dist` how far — that travels with it:
 *  - the opening: a slow move in to the opening shot (low behind the rover, the lunar lander beyond it)
 *    while the world is rebuilt as a hologram; once it's done, a smooth move to the driving view;
 *  - mouse (once captured by a click) or the gamepad's right stick look around; the wheel zooms from 3 to
 *    16 m; the right button pulls in over the shoulder;
 *  - left alone while driving, it swings back round behind the rover, like a chase camera;
 *  - autodrive: a side-on view, the rover crossing the screen;
 *  - R: the cinematic camera (cinematic.ts).
 */
export function CameraRig({ pose }: { pose: React.RefObject<RoverPose> }) {
  const { camera, gl } = useThree()
  const state = useRef({
    fast: 0, // the speed effects' smoothed strength (0…1)
    ride: { last: new THREE.Vector3(), vUp: 0, off: 0, vel: 0, trauma: 0, t: 0, heading: 0, roll: 0, primed: false },

    placed: false,
    yaw: 0,
    pitch: PITCH,
    dist: DIST,
    foot: false,
    idle: 99,
    side: 0,
    wasCine: false,
    handover: -1, // seconds into the move to the driving view (−1: not started)
    shot: { pos: new THREE.Vector3(), target: new THREE.Vector3() }, // the opening shot, in local coordinates
    target: new THREE.Vector3(),
    frozen: false,
    holo: 0, // 0…1: how far into the station framing (a panel is open)
    holoT: 0, // s the framing has been held (its slow drift)
  })
  const v = useMemo(
    () => ({
      focus: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      want: new THREE.Vector3(),
      aim: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      d: new THREE.Vector3(),
      sf: newFrame(),
    }),
    [],
  )
  const director = useMemo(() => new Director(), [])

  // R (or View on a gamepad): the cinematic camera on and off.
  useEffect(
    () =>
      input.onPress((a) => {
        if (a !== 'cinematic' || revealProgress.active) return
        useCinematic.getState().toggle()
      }),
    [director],
  )
  // However it's switched on (R, or a stunt jump: systems/stunts/stunts.ts), the director starts with a cut.
  useEffect(
    () =>
      useCinematic.subscribe((s, prev) => {
        if (s.on && !prev.on) {
          director.reset(s.prefer)
          if (s.prefer) useCinematic.setState({ prefer: null })
        }
      }),
    [director],
  )
  // The wheel zooms (3–16 m).
  useEffect(() => {
    const el = gl.domElement
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const s = state.current
      s.dist = THREE.MathUtils.clamp(s.dist * Math.exp(e.deltaY * 0.0012), MIN_DIST, MAX_DIST)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [gl])

  // Dev-only handle for the headless QA scripts (scripts/qa/*.js): place the camera exactly.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __cam?: unknown }
    w.__cam = {
      // `frozen`: stay put instead of travelling with the rover (to watch it drive by).
      set: (p: [number, number, number], t: [number, number, number], frozen = true) => {
        camera.position.set(...p)
        state.current.target.set(...t)
        state.current.frozen = frozen
        camera.lookAt(state.current.target)
      },
      release: () => void (state.current.frozen = false),
      fov: (f: number) => {
        const c = camera as THREE.PerspectiveCamera
        c.fov = f
        c.updateProjectionMatrix()
      },
    }
    return () => void delete w.__cam
  }, [camera])

  useFrame((_, rawDt) => {
    pollGamepad()
    const dt = Math.min(rawDt, 0.1)
    const p = pose.current
    const s = state.current
    const cam = camera as THREE.PerspectiveCamera
    if (!p.ready) return
    const f = p.frame
    cam.up.copy(f.up)
    // Getting out or in: the camera moves to the astronaut's (closer) or the rover's chase distance.
    const foot = useOnFoot.getState().onFoot
    if (foot !== s.foot) {
      s.foot = foot
      s.dist = foot ? FOOT_DIST : DIST
      s.pitch = PITCH
    }
    v.focus.copy(p.position).addScaledVector(f.up, foot ? FOOT_FOCUS : FOCUS_HEIGHT)
    // Local coordinates (east, up, south) of the focus's frame → world.
    const toWorld = (l: THREE.Vector3, out: THREE.Vector3) =>
      out.copy(v.focus).addScaledVector(f.east, l.x).addScaledVector(f.up, l.y).addScaledVector(f.south, l.z)
    const look = (target: THREE.Vector3) => {
      s.target.copy(target)
      camera.lookAt(target)
    }
    if (s.frozen) {
      camera.lookAt(s.target)
      return
    }

    if (!s.placed) {
      // The opening shot: low behind the rover, looking past it to the lunar lander it drove off (the
      // start: content/stations.ts), Earth up in the sky.
      const lm = STATIONS[0].landmark
      const lookH = lm ? headingAt(f, stationLocal(0, lm.offset[0], 0, lm.offset[1]).sub(p.position)) : headingAt(f, skyFrame.earth)
      const lx = Math.cos(lookH),
        lz = -Math.sin(lookH) // (local east, south)
      s.shot.pos.set(-lx * 7.8 + -lz * 2.0, -0.45, -lz * 7.8 + lx * 2.0)
      s.shot.target.set(lx * 2.5, 1.9, lz * 2.5)
      s.yaw = p.heading
      s.placed = true
    }

    // The opening (reveal/reveal.ts): a slow move in to the opening shot, starting closer, higher and a
    // quarter-turn round the rover, while it is scanned into being.
    const stage = useReveal.getState().stage
    if (revealProgress.active || (stage !== 'done' && s.handover < 0)) {
      const k = revealProgress.active ? revealProgress.camera : stage === 'loading' ? 0 : 1
      const a1 = Math.atan2(s.shot.pos.z, s.shot.pos.x),
        r1 = Math.hypot(s.shot.pos.x, s.shot.pos.z)
      const a = a1 + 1.25 * (1 - k),
        r = r1 * (0.5 + 0.5 * k),
        h = s.shot.pos.y + 1.8 * (1 - k)
      toWorld(v.a.set(Math.cos(a) * r, h, Math.sin(a) * r), camera.position)
      toWorld(
        v.b
          .copy(s.shot.target)
          .multiplyScalar(k)
          .add(v.dir.set(0, 0.2 * (1 - k), 0)),
        v.aim,
      )
      look(v.aim)
      return
    }
    // Then, once: a smooth move from the opening shot to the driving view behind the rover.
    if (s.handover < 0) {
      s.handover = 0
      s.yaw = p.heading
      s.pitch = PITCH
      s.dist = DIST
    }
    const handing = s.handover < HANDOVER
    if (handing) s.handover += dt

    // The cinematic camera: the director has the camera; the orbit picks up from wherever it leaves it.
    if (useCinematic.getState().on && !handing) {
      director.update(cam, p, v.focus, dt)
      s.target.copy(director.look)
      s.wasCine = true
      return
    }
    if (s.wasCine) {
      // Back from the cinematic camera: pick the orbit up from where the camera is, then swing behind.
      s.wasCine = false
      v.dir.copy(v.focus).sub(camera.position)
      s.yaw = headingAt(f, v.dir)
      s.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(-v.dir.dot(f.up) / Math.max(1e-3, v.dir.length()), -1, 1)), -0.1, MAX_PITCH)
      s.idle = 99
    }

    // Looking around: the captured mouse, a finger on the screen, or the gamepad's right stick.
    const aiming = mouse.locked && mouse.aim
    let looked = false
    if (mouse.locked) {
      const m = mouse.take()
      if (m.dx || m.dy) {
        const sens = aiming ? 0.0013 : 0.0022
        s.yaw -= m.dx * sens
        s.pitch = THREE.MathUtils.clamp(s.pitch + m.dy * sens, -0.15, MAX_PITCH)
        looked = true
      }
    }
    // A finger dragged across the screen (touch): like the mouse, a little gentler.
    const tl = input.touch.takeLook()
    if (tl.dx || tl.dy) {
      s.yaw -= tl.dx * 0.005
      s.pitch = THREE.MathUtils.clamp(s.pitch + tl.dy * 0.004, -0.15, MAX_PITCH)
      looked = true
    }
    const pad = input.look()
    if (pad.x || pad.y) {
      s.yaw -= pad.x * dt * 2.4
      s.pitch = THREE.MathUtils.clamp(s.pitch + pad.y * dt * 1.6, -0.15, MAX_PITCH)
      looked = true
    }
    s.idle = looked ? 0 : s.idle + dt
    // Chase: swing back round behind the rover when it's moving and nobody is looking around.
    if (!aiming && s.idle > CHASE_AFTER && Math.abs(p.speed) > 0.8) {
      const behind = p.speed < 0 ? p.heading + Math.PI : p.heading
      const k = 1 - Math.exp(-dt * 1.6)
      s.yaw += Math.atan2(Math.sin(behind - s.yaw), Math.cos(behind - s.yaw)) * k
      s.pitch += (PITCH - s.pitch) * k
    }
    // Autodrive: the side-on view of a hill-climb game — the rover crossing the screen left to right.
    s.side += ((useAutodrive.getState().on && !aiming ? 1 : 0) - s.side) * (1 - Math.exp(-dt * 2.5))

    // Speed: from cruising (~4 m/s) to turbo top speed the view widens, the camera eases back and the
    // picture streaks at the edges (speedFx → RenderPipeline), as racing games make speed felt.
    const fast = foot || aiming || s.side > 0.5 ? 0 : THREE.MathUtils.clamp((Math.abs(p.speed) - 4) / 6, 0, 1)
    s.fast += (fast - s.fast) * (1 - Math.exp(-dt * 2.5))
    speedFx.amount = s.fast * s.fast
    // Where the orbit puts the camera.
    const fov = aiming ? 48 : 62 + 11 * s.fast
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 10))
      cam.updateProjectionMatrix()
    }
    let yaw = s.yaw,
      pitch = s.pitch,
      dist = aiming ? 4.6 : s.dist * (1 + 0.14 * s.fast)
    let lead = 2.5 // m ahead of the rover the camera aims (to see the ground coming)
    if (s.side > 0.001) {
      const sideYaw = p.heading + Math.PI / 2
      yaw += Math.atan2(Math.sin(sideYaw - yaw), Math.cos(sideYaw - yaw)) * s.side
      pitch += (0.1 - pitch) * s.side
      dist += (13 - dist) * s.side
      lead += 0.5 * s.side
    }
    headingDir(f, yaw, v.dir) // the way the camera looks, along the ground
    v.want
      .copy(v.focus)
      .addScaledVector(v.dir, -Math.cos(pitch) * dist)
      .addScaledVector(f.up, Math.sin(pitch) * dist + 0.4)
    if (aiming) v.want.addScaledVector(v.a.crossVectors(v.dir, f.up), 0.9) // over the shoulder
    keepOut(v.want)
    keepAbove(v.want, 0.5)
    v.aim.copy(v.focus).addScaledVector(headingDir(f, p.heading, v.b), lead * Math.min(1, dist / 12) * (p.speed < -0.2 ? -1 : 1))
    // (aimed a little above it: the subject in the lower third, the horizon in view, as in a driving game)
    v.aim.addScaledVector(f.up, 0.45 * Math.min(1, dist / DIST))
    if (dist > 60) v.aim.copy(v.focus) // (far out: the moon itself is the subject)

    // A station's panel open: the camera glides round to face its hologram (stations/holoAnchor.ts: a
    // projector beside the station, on the rover's side) from the front, a little above the pad, close
    // enough that the panel reads at about a pixel per CSS pixel, and drifts slowly sideways while it is up
    // (the hologram stays put in the world: the drift shows it in perspective). Closing glides back.
    const openIdx = STATIONS.findIndex((st) => st.id === useInteraction.getState().open)
    s.holo += ((openIdx >= 0 ? 1 : 0) - s.holo) * (1 - Math.exp(-dt * 1.8))
    s.holoT = openIdx >= 0 ? s.holoT + dt : 0
    if (s.holo > 0.001 && openIdx >= 0) {
      const A = ensureHologram(openIdx, p.position)
      const aspect = (camera as THREE.PerspectiveCamera).aspect || 16 / 9
      const back = HOLO_DIST * Math.max(1, (16 / 9 / aspect) * 0.85)
      const drift = 0.45 * Math.sin(s.holoT * 0.22)
      const e = s.holo * s.holo * (3 - 2 * s.holo)
      v.a.copy(A.pos).addScaledVector(A.fwd, back).addScaledVector(A.up, 1.75).addScaledVector(A.right, drift)
      keepOut(v.a)
      keepAbove(v.a, 1)
      v.want.lerp(v.a, e)
      v.aim.lerp(
        v.b
          .copy(A.pos)
          .addScaledVector(A.up, 1.95)
          .addScaledVector(A.right, 0.55 + drift * 0.4),
        e,
      )
    }

    if (handing) {
      // Ease from the opening shot to the driving view.
      const x = Math.min(1, s.handover / HANDOVER),
        e = x * x * x * (x * (x * 6 - 15) + 10)
      toWorld(s.shot.pos, v.a)
      toWorld(s.shot.target, v.b)
      camera.position.copy(v.a).lerp(v.want, e)
      keepAbove(camera.position, 0.5)
      look(v.b.lerp(v.aim, e))
      return
    }
    camera.position.lerp(v.want, aiming ? 1 : 1 - Math.exp(-dt * 12))
    // Riding feel: the camera rides on a spring, so the rover's bumps reach it a moment late — a jolt up
    // over a rock, a dip as it lands, settling after — and hard knocks (a landing, a rock struck) shake it
    // briefly; a fine judder grows with speed over the ground; and the horizon leans a little into turns.
    const ride = s.ride
    const vUp = dt > 0 ? v.a.copy(p.position).sub(ride.last).dot(f.up) / dt : 0
    const acc = dt > 0 ? (vUp - ride.vUp) / dt : 0
    ride.last.copy(p.position)
    ride.vUp = vUp
    if (ride.primed && !foot) {
      const kick = THREE.MathUtils.clamp(acc, -40, 40)
      ride.vel += (-90 * ride.off - 11 * ride.vel - kick * 0.05) * dt
      ride.off = THREE.MathUtils.clamp(ride.off + ride.vel * dt, -0.22, 0.22)
      if (Math.abs(acc) > 14) ride.trauma = Math.min(1, ride.trauma + Math.abs(acc) * 0.012)
    } else ride.off = ride.vel = 0
    if (!ride.primed) ride.vUp = 0 // (the first frame has no previous position to measure from)
    ride.primed = true
    ride.trauma = Math.max(0, ride.trauma - dt * 1.8)
    ride.t += dt
    const judder = foot ? 0 : 0.006 * Math.min(1, Math.abs(p.speed) / 6) + 0.05 * ride.trauma * ride.trauma
    const n = (a: number, b: number) => Math.sin(ride.t * a) * 0.6 + Math.sin(ride.t * b + 1.3) * 0.4
    v.b.crossVectors(v.dir, f.up).normalize()
    camera.position.addScaledVector(f.up, ride.off + judder * n(37, 59)).addScaledVector(v.b, judder * n(29, 47) * 0.7)
    keepOut(camera.position)
    keepAbove(camera.position, 0.4)
    // The lean: with the turn rate (heading change) times speed — sideways acceleration — up to ~2°.
    const turn = dt > 0 ? Math.atan2(Math.sin(p.heading - ride.heading), Math.cos(p.heading - ride.heading)) / dt : 0
    ride.heading = p.heading
    const lean = foot ? 0 : THREE.MathUtils.clamp(turn * p.speed * 0.006, -0.035, 0.035)
    ride.roll += (lean - ride.roll) * (1 - Math.exp(-dt * 4))
    v.dir.copy(s.target).sub(camera.position).normalize()
    cam.up.copy(f.up).applyAxisAngle(v.dir, ride.roll)
    look(s.target.lerp(v.aim, 1 - Math.exp(-dt * 14)))
  })
  return null
}
