import { useEnding } from '../../systems/story/ending'
import { mood } from '../../systems/audio/moodState'
import { firstHit } from '../physics/physicsQuery'
import { story } from '../world/story'
import { cinema } from '../world/cinema'
import { useEffect, useMemo, useRef } from 'react'
import { speedFx } from './speedFx'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { revealProgress } from '../reveal/reveal'
import { useAutodrive } from '../../systems/autodrive/autopilot'
import { mouse } from '../../systems/input/mouse'
import { usePrefs } from '../../systems/settings/prefs'
import { controls as input, pollGamepad } from '../../systems/input/controls'
import { Director, useCinematic } from './cinematic'
import { TourCamera } from './tourCamera'
import { useTour } from '../../systems/tour/tour'
import { headingAt, headingDir, keepAbove, newFrame } from '../world/planet'
import { skyFrame } from '../world/skyFrame'
import { useReveal } from '../../stores/reveal'
import { useFlight } from '../../systems/flight/flight'
import { STATIONS } from '../../content/stations'
import { stationLocal } from '../stations/stationPlace'
import { ensureHologram } from '../stations/holoAnchor'
import { useInteraction } from '../../systems/interaction/interaction'
import { useOnFoot } from '../../systems/player/onFoot'
import type { RoverPose } from '../rover/RoverVehicle'
import { CRACK_H, crackToWorld, DAIS_R, worldToCrack } from '../temple/crackPlace'
import { SHAFT_R } from '../cave/consts'

const FOCUS_HEIGHT = 1.15 // m above the rover's origin: the middle of the rover
const CHASE_AFTER = 1.5 // s without looking around before the camera swings back behind a moving rover
const HANDOVER = 2.6 // s: from the opening shot to the driving view, once the hologram has finished
// Solid things the camera keeps out of: the lunar lander (a sphere round its middle).
const LANDMARKS = STATIONS.flatMap((s, i) =>
  s.landmark ? [{ c: stationLocal(i, s.landmark.offset[0], s.landmark.height * 0.45, s.landmark.offset[1]), r: s.landmark.height * 0.75 }] : [],
)
/**
 * Follow a moving point with exponential lag, exactly for any frame time: the solution of dx/dt = k(w − x) for
 * a target w moving in a straight line from w0 to w1 over the frame (k along the ground, kUp along `up`).
 * The usual x += (w1 − x)(1 − e^(−k·dt)) is exact only for a still target: chasing one moving at v, its lag
 * changes with the frame time by ~v·dt/2 — at 10 m/s and frames of 25 to 50 ms, 12 cm back and forth each
 * frame: the rover jittered on screen while the camera trailed it (owner's recording, 2026-12-10).
 */
const fo = new THREE.Vector3(),
  fd = new THREE.Vector3()
function follow(x: THREE.Vector3, w0: THREE.Vector3, w1: THREE.Vector3, k: number, kUp: number, dt: number, up: THREE.Vector3) {
  if (dt <= 0) return
  fo.copy(x).sub(w0) // where it trails the target
  fd.copy(w1).sub(w0) // the target's move this frame
  const oUp = fo.dot(up),
    dUp = fd.dot(up)
  fo.addScaledVector(up, -oUp)
  fd.addScaledVector(up, -dUp)
  const e = Math.exp(-k * dt),
    eu = Math.exp(-kUp * dt)
  x.copy(w1)
    .addScaledVector(fo, e)
    .addScaledVector(fd, -(1 - e) / (k * dt))
    .addScaledVector(up, oUp * eu - (dUp * (1 - eu)) / (kUp * dt))
}

const kq = new THREE.Vector3()
function keepOut(p: THREE.Vector3) {
  for (const { c, r } of LANDMARKS) {
    const d = p.distanceTo(c)
    if (d < r)
      p.sub(c)
        .multiplyScalar(r / Math.max(d, 1e-3))
        .add(c)
  }
  // The Crack's dais: a drum of rock (temple/CrackGate.tsx), its walls drawn from outside only — the lens inside it
  // saw through them, the dais's red underside hanging over the plain (owner's screenshot, 2026-12-14). Out of it:
  // up onto its top or out past its wall, whichever is nearer. (Not in the bore: the lift's ride.)
  const q = worldToCrack(p, kq)
  const r = Math.hypot(q.x, q.z)
  if (q.y < CRACK_H + 0.5 && q.y > -8 && r > SHAFT_R + 0.5) {
    const wall = DAIS_R + 1.6 * Math.min(1, Math.max(0, (CRACK_H - q.y) / (CRACK_H + 6))) + 0.6
    if (r < wall) {
      const dUp = CRACK_H + 0.5 - q.y,
        dOut = wall - r
      if (dUp < dOut) q.y = CRACK_H + 0.5
      else {
        q.x *= wall / Math.max(r, 1e-3)
        q.z *= wall / Math.max(r, 1e-3)
      }
      crackToWorld(q.x, q.y, q.z, p)
    }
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
    ride: { last: new THREE.Vector3(), vUp: 0, off: 0, vel: 0, primed: false }, // the chase camera's landing dip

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
    // (where the chase camera and its aim were headed last frame: the follow above needs the target's move)
    lastWant: new THREE.Vector3(),
    lastAim: new THREE.Vector3(),
    chasing: false,
    frozen: false,
    holo: 0, // 0…1: how far into the station framing (a panel is open)
    under: 0, // 0…1: under an overhang (the lens dropped low beneath it)
    allow: 1e9, // m: how far the lens may be from the subject (something solid nearer pulls it in)
    holoT: 0, // s the framing has been held (its slow drift)
    inTour: false, // "View the Work" has the camera (systems/tour/tour.ts)
    caveDist: 6, // m: the cave chase's lens from its pivot, after the rock in the way (eased: in fast, out slow)
    caveFocus: new THREE.Vector3(), // the cave chase's pivot, trailing the rover (its bumps filtered out)
    caveOn: false,
    fpv: false, // through the astronaut's eyes (on foot)
    bob: 0, // the first-person view's bob, its phase
  })
  const v = useMemo(
    () => ({
      focus: new THREE.Vector3(),
      q0: new THREE.Quaternion(),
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
  const tour = useMemo(() => new TourCamera(), [])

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
  // The wheel: scrolling up pulls the camera back and up (3–16 m), scrolling down brings it in — the same sense as
  // the launch page, where scrolling down lands. Scrolling on up past the farthest takes the camera back up to orbit
  // (the dive reversed: camera/CameraShot.tsx), once a deliberate push has gathered there — never from a nudge.
  const out = useRef(0)
  useEffect(() => {
    const el = gl.domElement
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (useFlight.getState().on) return // (the rocket has the camera)
      const s = state.current
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY // + down, − up
      const rv = useReveal.getState()
      if (d < 0 && s.dist >= MAX_DIST - 0.01 && rv.started && rv.stage === 'done' && useTour.getState().mode === 'explore') {
        out.current -= d
        if (out.current > 260) {
          out.current = 0
          rv.unstart()
        }
      } else if (d > 0) out.current = 0
      s.dist = THREE.MathUtils.clamp(s.dist * Math.exp(-d * 0.0012), MIN_DIST, MAX_DIST)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [gl])

  // Dev-only handle for the headless QA scripts (scripts/qa/*.js): place the camera exactly.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __cam?: unknown; __touchLook?: unknown }
    w.__touchLook = (x: number, y: number) => input.touch.look(x, y)
    w.__cam = {
      // `frozen`: stay put instead of travelling with the rover (to watch it drive by).
      set: (p: [number, number, number], t: [number, number, number], frozen = true) => {
        camera.position.set(...p)
        state.current.target.set(...t)
        state.current.frozen = frozen
        camera.lookAt(state.current.target)
      },
      release: () => void (state.current.frozen = false),
      // (where the camera is and looks, for the QA jitter measure: scripts/qa/camjitter.js)
      pose: () => [...camera.position.toArray(), ...state.current.target.toArray()],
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
    if (useFlight.getState().on) return // (the rocket has the camera: rocket/Rocket.tsx)
    if (useEnding.getState().phase !== 'idle') return // (the ending's launch has it too, and the shot under its card: systems/story/ending.ts)
    const dt = Math.min(rawDt, 0.1)
    // (the follow below is primed only by an unbroken run of chase frames: any other branch, an early return,
    // clears it — so a stale "last target" never jolts the lens)
    const chased = state.current.chasing
    state.current.chasing = false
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
    // Something has you (inner/hunt.ts): its own shot.
    if (cinema.cut) {
      const c = cinema.cut
      camera.position.copy(c.pos)
      cam.up.copy(c.up)
      camera.lookAt(c.at)
      s.target.copy(c.at)
      if (Math.abs(cam.fov - c.fov) > 0.05) {
        cam.fov = c.fov
        cam.updateProjectionMatrix()
      }
      if (cinema.shake > 0) camera.position.add(v.b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(cinema.shake))
      s.idle = 0
      return
    }
    if (cinema.camYaw !== null) {
      // (a cut handing the camera back, framed where the chase picks up: cave/CaveDirector.tsx, the lift)
      s.yaw = cinema.camYaw
      s.pitch = PITCH
      s.dist = DIST
      s.idle = 99
      cinema.camYaw = null
    }
    // "View the Work": the tour camera flies the page's path (tourCamera.ts); back in the game, the orbit
    // picks up behind the rover (the switch is covered by the page's curtain).
    if (useTour.getState().mode === 'work') {
      if (!s.inTour) {
        tour.reset(cam, s.target)
        s.inTour = true
      }
      tour.update(cam, useTour.getState().progress, innerWidth < 820 ? 'stack' : 'side', dt)
      s.target.copy(tour.target)
      return
    }
    if (s.inTour) {
      s.inTour = false
      tour.stop()
      s.yaw = p.heading
      s.pitch = PITCH
      s.dist = DIST
      s.idle = 99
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
      // (the hologram reveal that moved k from 0 to 1 is retired: held at 0 while loading, the camera jumped a
      // quarter-turn round the rover the moment the game was ready — a cut right after the landing. It now waits at the
      // opening shot itself, which the landing glides into and the hand-over eases out of.)
      const k = revealProgress.active ? revealProgress.camera : 1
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
    // Through the astronaut's eyes (systems/player/onFoot.ts): the pitch is the eyes' (down positive: the mouse's sense
    // as in the orbit), from near straight up to near straight down — the Maker's figure in the Hall is 38 m tall.
    const fpv = foot && useOnFoot.getState().fpv && !aiming
    if (fpv !== s.fpv) {
      s.fpv = fpv
      if (fpv) {
        s.yaw = p.heading
        s.pitch = 0
      } else s.pitch = PITCH
    }
    const LOW = fpv ? -1.4 : cinema.cave > 0.3 ? -0.42 : -0.15 // (underground you can look up at the roof)
    const HIGH = fpv ? 1.4 : MAX_PITCH
    let looked = false
    const prefs = usePrefs.getState()
    const inv = prefs.invertY ? -1 : 1
    if (mouse.locked) {
      const m = mouse.take()
      if (m.dx || m.dy) {
        const sens = (aiming ? 0.0013 : 0.0022) * prefs.sensitivity
        s.yaw -= m.dx * sens
        s.pitch = THREE.MathUtils.clamp(s.pitch + m.dy * sens * inv, LOW, HIGH)
        looked = true
      }
    }
    // A finger dragged across the screen (touch): like the mouse, a little gentler.
    const pinch = input.touch.takeZoom()
    if (pinch !== 1) s.dist = THREE.MathUtils.clamp(s.dist * pinch, MIN_DIST, MAX_DIST)
    const tl = input.touch.takeLook()
    if (tl.dx || tl.dy) {
      s.yaw -= tl.dx * 0.005 * prefs.sensitivity
      s.pitch = THREE.MathUtils.clamp(s.pitch + tl.dy * 0.004 * prefs.sensitivity * inv, LOW, HIGH)
      looked = true
    }
    const pad = input.look()
    if (pad.x || pad.y) {
      s.yaw -= pad.x * dt * 2.4
      s.pitch = THREE.MathUtils.clamp(s.pitch + pad.y * dt * 1.6, LOW, HIGH)
      looked = true
    }
    s.idle = looked ? 0 : s.idle + dt
    if (fpv && !handing) {
      // First person: the eyes 1.6 m up the suit, a hand in front of its middle; a slight bob with the lope.
      speedFx.amount = 0
      const fovW = 74
      if (Math.abs(cam.fov - fovW) > 0.05) {
        cam.fov += (fovW - cam.fov) * (1 - Math.exp(-dt * 8))
        cam.updateProjectionMatrix()
      }
      s.bob += dt * Math.abs(p.speed) * 2.4
      headingDir(f, s.yaw, v.dir)
      camera.position
        .copy(p.position)
        .addScaledVector(f.up, 1.6 + 0.035 * Math.abs(Math.sin(s.bob)) * Math.min(1, Math.abs(p.speed)))
        .addScaledVector(v.dir, 0.12)
      v.aim.copy(camera.position).addScaledVector(v.dir, Math.cos(-s.pitch) * 10).addScaledVector(f.up, Math.sin(-s.pitch) * 10)
      cam.up.copy(f.up)
      s.target.copy(v.aim)
      camera.lookAt(v.aim)
      s.chasing = false
      return
    }
    // Chase: swing back round behind the rover when it's moving and nobody is looking around.
    if (!aiming && !fpv && s.idle > CHASE_AFTER && Math.abs(p.speed) > 0.8) {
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
    // (the story's directed moments narrow or widen the lens: world/story.ts)
    // (and the radio's music: a narrower or wider lens by the section, a kick on its hits — audio/mood.ts)
    const fov = THREE.MathUtils.lerp(aiming ? 48 : 62 + 11 * s.fast + (foot ? 0 : mood.fov), story.look.fov, story.look.w)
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
    // In the cave: low and close behind, swung in line with the rover (under the roof, inside the walls).
    // (free to look round, as on the surface; left alone in the passage it settles in line behind)
    // (2026-12-14, owner: "the camera underground is terrible, it needs to be smooth, like GTA's": before, the yaw was set
    // straight to the rover's heading each frame — every twitch of the steering swung the lens — and the lens snapped
    // in whenever the rough rock crossed its ray. Now the yaw and pitch only ease, on a spring whose rate grows with
    // speed, and the distance is the cave chase's below.)
    const caveChase = cinema.cave > 0.5 && !aiming && !foot && s.holo < 0.001
    if (cinema.cave > 0.01 && !aiming) {
      const under = cinema.inner > 0.5
      const k = under ? 0 : cinema.cave * THREE.MathUtils.smoothstep(s.idle, CHASE_AFTER, CHASE_AFTER + 1.5)
      if (k > 0 && Math.abs(p.speed) > 0.3) {
        const behind = p.speed < -0.2 ? p.heading + Math.PI : p.heading
        const rate = Math.min(3.2, 0.9 + 0.22 * Math.abs(p.speed))
        s.yaw += Math.atan2(Math.sin(behind - s.yaw), Math.cos(behind - s.yaw)) * (1 - Math.exp(-dt * rate)) * k
        s.pitch += (0.26 - s.pitch) * (1 - Math.exp(-dt * 1.5)) * k // (over the dish)
        yaw = s.yaw
        pitch = s.pitch
      }
      dist += (Math.min(dist, under ? 9 : 7) - dist) * cinema.cave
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
    // The chase camera of an off-road driving game: it follows the rover tightly along the ground, but
    // its height follows slowly (critically damped), so the bumps stay with the rover — you watch it work
    // its suspension over the rocks inside a steady frame — instead of being passed on to the lens. Only a
    // real landing (a fast fall stopped short) reaches the camera: one soft dip and back, no wobble. The
    // aim's height is eased the same way. (Shaking the lens with noise, as before, read as cheap.)
    const ride = s.ride
    if (caveChase) {
      // The cave chase: an orbit round a pivot that trails the rover — along the ground on a quick spring, its
      // height on a slow one (the rover's bumps stay off the lens) — and no other lag: the yaw and pitch are already
      // eased above. Rock between the pivot and the lens (five rays: a rough sphere 0.5 m round) pulls it in at once,
      // and it eases back out over a second or so — never pumping in and out along the rough walls.
      if (!s.caveOn || s.caveFocus.distanceToSquared(v.focus) > 100) {
        s.caveFocus.copy(v.focus)
        s.caveDist = Math.min(dist, camera.position.distanceTo(v.focus))
      }
      s.caveOn = true
      v.c.copy(v.focus).sub(s.caveFocus)
      const cUp = v.c.dot(f.up)
      s.caveFocus.addScaledVector(v.c.addScaledVector(f.up, -cUp), 1 - Math.exp(-dt * 16)).addScaledVector(f.up, cUp * (1 - Math.exp(-dt * 5)))
      v.a.copy(s.caveFocus).addScaledVector(f.up, 0.75) // the pivot
      headingDir(f, yaw, v.dir)
      v.d.copy(v.dir).multiplyScalar(-Math.cos(pitch)).addScaledVector(f.up, Math.sin(pitch)).normalize() // pivot → lens
      let clear = dist
      v.c.crossVectors(v.d, f.up).normalize() // (sideways)
      for (let i = 0; i < 5; i++) {
        const sx = i === 1 ? 0.5 : i === 2 ? -0.5 : 0,
          sy = i === 3 ? 0.45 : i === 4 ? -0.35 : 0
        v.b.copy(v.a).addScaledVector(v.d, dist + 0.6).addScaledVector(v.c, sx).addScaledVector(f.up, sy)
        const h = firstHit(v.a, v.b)
        if (h) clear = Math.min(clear, h.toi * ((dist + 0.6) / Math.max(1e-3, v.b.distanceTo(v.a))) - 0.25)
      }
      clear = Math.max(1.6, clear)
      s.caveDist += (clear - s.caveDist) * (1 - Math.exp(-dt * (clear < s.caveDist ? 20 : 1.6)))
      camera.position.copy(v.a).addScaledVector(v.d, s.caveDist)
      v.aim.copy(s.caveFocus).addScaledVector(f.up, 0.5).addScaledVector(headingDir(f, p.heading, v.b), 1.2 * (p.speed < -0.2 ? -1 : 1))
      ride.primed = false
    } else if (aiming || foot) {
      camera.position.lerp(v.want, aiming ? 1 : 1 - Math.exp(-dt * 12))
      ride.primed = false
    } else {
      // (tight along the ground, its height slow; from where the target was last frame, so the lag is steady)
      if (!chased || s.lastWant.distanceToSquared(v.want) > 25) s.lastWant.copy(v.want)
      follow(camera.position, s.lastWant, v.want, 11, 3.2, dt, f.up)
      // Landing: the rover's fall along the local vertical, stopped within a frame or two.
      const vUp = ride.primed && dt > 0 ? v.b.copy(p.position).sub(ride.last).dot(f.up) / dt : 0
      if (ride.primed && ride.vUp < -2.2 && vUp - ride.vUp > 1.8) ride.vel -= Math.min(1.6, (vUp - ride.vUp) * 0.35)
      ride.last.copy(p.position)
      ride.vUp = vUp
      ride.primed = true
      // (critically damped: ω = 7/s)
      ride.vel += (-49 * ride.off - 14 * ride.vel) * dt
      ride.off += ride.vel * dt
      camera.position.addScaledVector(f.up, ride.off)
    }
    if (!caveChase) s.caveOn = false
    keepOut(camera.position)
    keepAbove(camera.position, 0.4)
    // Never inside or behind a model: a ray from the subject to the lens; anything solid across it (the
    // starship, the UFO, a station's buildings, the cave's rock, a rover) pulls the lens in in front of it
    // at once, letting it back out smoothly. Under an overhang (a ceiling in the way: driving under the
    // UFO or the starship's belly) the lens drops to a low chase angle beneath it instead of climbing into it.
    if (caveChase) s.allow = 1e9
    else {
      v.a.copy(v.focus).addScaledVector(f.up, foot ? 0.5 : 0.7)
      let hit = firstHit(v.a, camera.position)
      const ceiling = !!hit && hit.normal.dot(f.up) < -0.35
      s.under += ((ceiling ? 1 : 0) - s.under) * (1 - Math.exp(-dt * (ceiling ? 6 : 1.5)))
      if (s.under > 0.01) {
        // The low angle: close behind, just above the rover's top.
        headingDir(f, s.yaw, v.b)
        v.b
          .multiplyScalar(-Math.min(dist, 5.5))
          .add(v.focus)
          .addScaledVector(f.up, foot ? 0.9 : 1.6)
        camera.position.lerp(v.b, s.under)
        hit = firstHit(v.a, camera.position)
      }
      v.b.copy(camera.position).sub(v.a)
      const len = v.b.length()
      s.allow = Math.min(hit ? Math.max(0.5, hit.toi - 0.35) : 1e9, s.allow + dt * 5)
      if (len > s.allow) camera.position.copy(v.a).addScaledVector(v.b, s.allow / len)
    }
    // The ground shivering (world/MoonEvents.tsx): the lens shakes with it.
    if (cinema.shake > 0) camera.position.add(v.b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(cinema.shake * 2))
    // (the music's bass, in its heavy outro)
    if (mood.shake > 0.0005 && !foot) camera.position.add(v.b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(mood.shake))
    cam.up.copy(f.up)
    // The aim: along the ground at once, its height eased (the rover's bounce doesn't nod the view).
    if (!chased || s.lastAim.distanceToSquared(v.aim) > 25) s.lastAim.copy(v.aim)
    follow(s.target, s.lastAim, v.aim, 14, aiming || foot ? 14 : 4.5, dt, f.up)
    s.lastAim.copy(v.aim)
    s.lastWant.copy(v.want)
    s.chasing = true
    camera.lookAt(s.target)
    // The story draws the eye (world/story.ts): the view turns toward its subject — the mothership, the
    // ship crossing the sky, what stands in the cave — as strongly as it asks, and lets go.
    if (story.look.w > 0.001) {
      v.q0.copy(camera.quaternion)
      camera.lookAt(story.look.at)
      camera.quaternion.copy(v.q0.slerp(camera.quaternion, Math.min(1, story.look.w)))
    }
  })
  return null
}
