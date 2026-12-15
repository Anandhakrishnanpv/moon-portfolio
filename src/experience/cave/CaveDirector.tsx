import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/pose'
import { useCave } from '../../stores/cave'
import { useMaze } from '../../stores/maze'
import { controls } from '../../systems/input/controls'
import { roverControl } from '../rover/roverControl'
import { useOnFoot } from '../../systems/player/onFoot'
import { cinema } from '../world/cinema'
import { LAMP_GAP } from './consts'
import { cavePad, DEPTH_A, lift, liftMouth, onPlatform, PLATFORM_R, ROVER_H, roverOnPlatform, setGate, SWAP_H, updateLift, worldToGate } from './lift'

/**
 * Going down and coming back (stores/cave.ts), on the lift (lift.ts, LiftShaft.tsx), as one shot:
 *  - Down: drive onto the platform in the cave's mouth and it takes the rover (held to it: roverControl.carry), the
 *    camera easing from the chase to a shot over the rover's shoulder down the shaft. The platform sinks; past
 *    DEPTH_A the shaft's walls loop past while the caves are fetched and built (that is the loading: at least
 *    MIN_RIDE s). Then the ride crosses into the caves' own shaft (same radius, lamps in step) and slows onto
 *    the pad at the Shaft Foot; the camera eases back behind the rover and it's yours.
 *  - Up: stop on the pad and press E. The same ride reversed: up the caves' shaft, across, up the shaft under the
 *    mouth, the platform turning so the rover faces out at the top. The caves are dropped once you're up.
 */
const MIN_RIDE = 7 // s from leaving the mouth to crossing over (the ride is 650 m; it is never a blink)
const TOP_SPEED = 9 // m/s down the shaft
const BOARD = 1.2 // s at least: the rover drawn onto the platform's middle (longer the faster it came: s.board)
const BOARD_MAX = 3.2
const BRAKE = 3.2 // m/s²: the platform keeps its speed until it must brake at this to stop on the pad (an even v² = 2·a·h over the whole way took 9 s and seemed stuck)
const CATCH_R = PLATFORM_R + 3.5 // m from the platform's middle: the lift takes a rover heading in from this far out
const LOOP = 3 // s of looping shaft on the way up
const HAND = 1.4 // s: the camera easing back to the chase

type Stage = 'board' | 'run' | 'land' | 'hand'
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const mod = (a: number, m: number) => ((a % m) + m) % m

export function CaveDirector({ pose }: { pose: React.RefObject<RoverPose> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const S = useRef({
    stage: 'board' as Stage,
    t: 0, // s in this stage
    board: BOARD, // s this boarding takes (its curve slows the rover to a stop at the middle, never past it)
    ride: 0, // s since the platform started moving
    v: 0, // m/s along the shaft
    psi: Math.PI / 2, // the rover's facing on the platform
    yaw0: 0,
    p0: new THREE.Vector3(),
    v0: new THREE.Vector3(),
    q0: new THREE.Quaternion(),
    c0: new THREE.Vector3(),
    a0: new THREE.Vector3(),
    fov: 50,
    crossed: false,
    deep: false,
    shown: 0, // the depth reading so far (it never goes back)
    hx: 1, // m left to the stop when it crossed over (the reading's last part runs over it)
    turn: 0, // rad still to turn (coming up: to face out)
    told: false,
    armed: true, // the platform in the mouth takes the rover (not until it has driven off, after coming up)
    jump: false, // crossed this frame: the rover is moved across at once
  })
  const v = useRef({
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
    c: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    up: new THREE.Vector3(),
    cut: { pos: new THREE.Vector3(), at: new THREE.Vector3(), up: new THREE.Vector3(), fov: 50 },
    carry: { p: new THREE.Vector3(), q: new THREE.Quaternion(), jump: false },
  })

  // (QA handle, dev or a VITE_QA=1 build: the lift, the store and the Crack's frame — scripts/qa/crackride.js)
  useEffect(() => {
    if (!import.meta.env.DEV && !import.meta.env.VITE_QA) return
    void import('../temple/crackPlace').then((cp) => Object.assign(window, { __lift: { lift, useCave, cp, THREE } }))
  }, [])

  // E on the pad below: up.
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a !== 'interact') return
        const st = useCave.getState()
        if (st.phase === 'below' && st.liftHere) begin('up')
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  /** Takes the rover and the camera: the ride starts (dir 'down' from the mouth, 'up' from the pad). */
  function begin(dir: 'down' | 'up') {
    const p = pose.current
    if (!p) return
    const s = S.current
    useCave.setState({ phase: dir, liftHere: false, depth: dir === 'down' ? 0 : 1 })
    controls.setLock('cave', true)
    s.stage = 'board'
    s.t = s.ride = s.v = s.shown = 0
    s.crossed = false
    s.deep = dir === 'up'
    s.p0.copy(p.position)
    s.v0.copy(p.forward).multiplyScalar(p.speed)
    // (as long as it takes to slow from its speed to a stop at the middle with an even, gentle braking; the curve's
    // start speed is kept, so there's no jolt as the lift takes over)
    const dist = Math.hypot(p.position.x - lift.pos.x, p.position.y - lift.pos.y, p.position.z - lift.pos.z)
    s.board = dir === 'down' ? Math.max(BOARD, Math.min(BOARD_MAX, (2.2 * dist) / Math.max(0.5, Math.abs(p.speed)))) : BOARD
    if (dir === 'down' && s.v0.length() * s.board > 2.6 * dist) s.v0.setLength((2.6 * dist) / s.board) // (never past the middle)
    const b = window as unknown as { __rover?: { body: { current: { rotation(): THREE.QuaternionLike } | null } } }
    const r = b.__rover?.body.current?.rotation()
    if (r) s.q0.set(r.x, r.y, r.z, r.w)
    else s.q0.identity()
    updateLift()
    // facing on the platform: down, into the mouth (−z); up, the way it stands, squared to the deck
    if (dir === 'down') s.psi = Math.PI / 2 - lift.yaw
    else {
      v.current.a.copy(p.forward).applyQuaternion(v.current.q.copy(lift.q).invert())
      s.psi = Math.atan2(-v.current.a.z, v.current.a.x)
    }
    s.yaw0 = lift.yaw
    camera.getWorldDirection(s.a0).multiplyScalar(10).add(camera.position)
    s.c0.copy(camera.position)
    s.fov = camera.fov
    if (dir === 'down') import('./layout').then((m) => {
      lift.lay = m
      useCave.setState({ layout: true })
    })
  }

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1)
    const st = useCave.getState()
    const p = pose.current
    const s = S.current
    const V = v.current
    if (!p?.ready) return
    if (st.phase === 'surface') {
      lift.where = 'mouth'
      lift.depth = lift.scroll = 0
      lift.moving = false
      // (the platform waits in the nearer gate: they're far apart, so it never moves in sight; the other is a bare hole)
      const near = p.position.distanceToSquared(liftMouth('crack').origin) < p.position.distanceToSquared(liftMouth('mouth').origin) ? 'crack' : 'mouth'
      if (near !== lift.gate) {
        setGate(near)
        updateLift()
      }
      if (useOnFoot.getState().onFoot) return
      // (either way down: the cave's mouth, or the Crack)
      let onGate: 'mouth' | 'crack' | null = null
      for (const gate of ['mouth', 'crack'] as const) {
        const l = worldToGate(p.position, gate, V.a)
        const m = liftMouth(gate)
        const r = Math.hypot(l.x, l.z - m.padZ)
        if (Math.abs(l.y - m.floorY) > 2.5 || r > CATCH_R) continue
        // (on the deck; or nearing it and heading in, so the lift takes it smoothly from a little way out)
        const fl = V.c.copy(p.forward).applyQuaternion(V.q.copy(m.q).invert())
        const inward = r > 0.01 ? (-l.x * fl.x - (l.z - m.padZ) * fl.z) / r : 1
        // (creeping on counts too, once its front wheels are on the collar)
        if (r < PLATFORM_R - 0.7 || (p.speed > (r < PLATFORM_R + 1.5 ? 0.3 : 1) && inward > 0.55)) onGate = gate
      }
      // (armed only once the rover has been off it: come up, it doesn't take you straight back down)
      if (!onGate) s.armed = true
      else if (s.armed) {
        setGate(onGate)
        updateLift()
        begin('down')
      }
      return
    }
    if (st.phase === 'below') {
      setDeep(true)
      lift.where = 'cave'
      lift.h = 0
      lift.moving = false
      // (two pads below: the platform waits at the one nearer the rover — they're far apart, so it never moves in sight)
      if (lift.lay) {
        const U = lift.lay.U0
        const dm = Math.hypot(p.position.x - U[0] - lift.lay.LIFT_PAD.x, p.position.z - U[2] - lift.lay.LIFT_PAD.z)
        const dc = Math.hypot(p.position.x - U[0] - lift.lay.CRACK_PAD.x, p.position.z - U[2] - lift.lay.CRACK_PAD.z)
        setGate(dc < dm ? 'crack' : 'mouth')
      }
      updateLift()
      const d = Math.hypot(p.position.x - lift.pos.x, p.position.z - lift.pos.z)
      const here = d < PLATFORM_R - 0.6 && Math.abs(p.speed) < 1 && !useOnFoot.getState().onFoot
      if (here !== st.liftHere) useCave.setState({ liftHere: here })
      return
    }
    const down = st.phase === 'down'
    s.t += dt
    const lay = lift.lay

    // ── the platform ──
    if (s.stage === 'run' || s.stage === 'land') {
      s.ride += dt
      lift.moving = true
      if (down) {
        if (!s.crossed) {
          s.v = Math.min(TOP_SPEED, s.v + 2.4 * dt)
          const go = s.v * dt
          const sink = Math.min(go, DEPTH_A - lift.depth)
          lift.depth += sink
          lift.scroll += go - sink
          if (lift.depth > 8 && !s.deep) setDeep((s.deep = true))
          // loaded and long enough: across into the caves' shaft, the lamps in step
          if (lay && st.ready && s.ride > MIN_RIDE && lift.depth >= DEPTH_A) {
            const phi = mod(-DEPTH_A - mod(lift.scroll, LAMP_GAP), LAMP_GAP)
            lift.where = 'cave'
            lift.h = SWAP_H + mod(phi - (SWAP_H + 0.38), LAMP_GAP)
            // turned so that at the foot the rover faces the first way out
            const foot = lift.gate === 'crack' ? lay.CRACK_FOOT : lay.ARRIVAL
            const pad = cavePad(lay)
            const t = lay.TUNNELS[foot.links[0]]
            const far = t.a === foot.id ? t.path[t.path.length - 1] : t.path[0]
            const heading = Math.atan2(-(far[2] - pad.z), far[0] - pad.x)
            const rel = lift.yaw - lift.railMouth // (the deck's angle to the rails, kept across)
            lift.yaw = heading - s.psi
            lift.railCave = lift.yaw - rel
            s.crossed = true
            s.jump = true
            s.stage = 'land'
            s.hx = Math.max(1, lift.h)
          }
        } else {
          // on at speed, then braking evenly to stop on the pad
          s.v = Math.max(0.5, Math.min(TOP_SPEED, s.v + 2.4 * dt, Math.sqrt(2 * BRAKE * Math.max(0, lift.h))))
          lift.h = Math.max(0, lift.h - s.v * dt)
          if (lift.h <= 0) {
            lift.moving = false
            s.stage = 'hand'
            s.t = 0
            captureCam(s)
          }
        }
        // (the reading never stands still: past MIN_RIDE, still loading, it creeps on toward the bottom)
        const run = s.ride <= MIN_RIDE ? (s.ride / MIN_RIDE) * 0.9 : 0.9 + 0.06 * (1 - Math.exp(-(s.ride - MIN_RIDE) / 6))
        const shown = s.crossed ? s.shown + (1 - s.shown) * Math.min(1, dt / Math.max(dt, lift.h / Math.max(0.5, s.v))) : run
        s.shown = Math.max(s.shown, shown)
        useCave.setState({ depth: s.shown })
      } else {
        if (!s.crossed) {
          s.v = Math.min(TOP_SPEED, s.v + 2.4 * dt)
          lift.h += s.v * dt
          if (lift.h >= SWAP_H) {
            // across into the shaft under the mouth, the lamps in step
            const phiC = mod(lift.h + 0.38, LAMP_GAP)
            lift.where = 'mouth'
            lift.railMouth = lift.railCave // (the deck keeps its angle to the rails)
            s.jump = true
            lift.depth = DEPTH_A
            lift.scroll = -mod(-DEPTH_A - phiC, LAMP_GAP)
            s.crossed = true
            s.ride = 0
            s.turn = wrap(-Math.PI / 2 - s.psi - lift.yaw) // (to face out of the mouth, +z, at the top)
          }
        } else if (s.ride < LOOP) {
          lift.scroll -= s.v * dt // (a few seconds of shaft: it is a long way up)
        } else {
          s.v = Math.max(0.5, Math.min(TOP_SPEED, Math.sqrt(2 * BRAKE * Math.max(0, lift.depth))))
          lift.depth = Math.max(0, lift.depth - s.v * dt)
          if (lift.depth <= 0) {
            lift.moving = false
            s.stage = 'hand'
            s.t = 0
            captureCam(s)
          }
        }
        // (the deep look until it's near the top, as going down: no Sun on the shaft's walls)
        if (s.crossed && s.deep && lift.depth < 8) setDeep((s.deep = false))
        if (s.crossed && s.turn !== 0) {
          const step = Math.sign(s.turn) * Math.min(Math.abs(s.turn), 0.35 * dt)
          lift.yaw += step
          s.turn -= step
        }
        // (the reading runs on evenly: the caves' shaft, the few seconds of looping walls, the last of it)
        useCave.setState({ depth: !s.crossed ? 1 - (lift.h / SWAP_H) * 0.45 : s.ride < LOOP ? 0.55 - 0.3 * (s.ride / LOOP) : (lift.depth / DEPTH_A) * 0.25 })
      }
    }
    updateLift()

    // ── the rover, held to the platform ──
    const target = onPlatform(0, ROVER_H, 0, V.b)
    const tq = roverOnPlatform(s.psi, V.q)
    if (s.stage === 'board') {
      const k = Math.min(1, s.t / s.board)
      // (a curve from where it was, moving as it was, to the deck's middle, stopped)
      const h00 = 2 * k ** 3 - 3 * k ** 2 + 1,
        h10 = k ** 3 - 2 * k ** 2 + k,
        h01 = -2 * k ** 3 + 3 * k ** 2
      V.carry.p
        .copy(s.p0)
        .multiplyScalar(h00)
        .addScaledVector(s.v0, h10 * s.board)
        .addScaledVector(target, h01)
      V.carry.q.copy(s.q0).slerp(tq, ss(0, 1, k))
      if (k >= 1) {
        s.stage = 'run'
        s.t = 0
      }
    } else {
      V.carry.p.copy(target)
      V.carry.q.copy(tq)
    }
    if (s.jump) {
      V.carry.jump = true
      s.jump = false
    }
    roverControl.carry = V.carry

    // ── the camera: over the rover's shoulder down the shaft ──
    // (in the platform's frame, behind the rover: it faces psi)
    const bx = -Math.cos(s.psi),
      bz = Math.sin(s.psi) // behind
    const sx = -bz,
      sz = bx // its right-ish side
    const liftPos = onPlatform(bx * 2.3 + sx * 1.3, ROVER_H + 3.1, bz * 2.3 + sz * 1.3, V.cut.pos)
    const liftAt = onPlatform(-bx * 1.2, ROVER_H + 0.3, -bz * 1.2, V.cut.at)
    V.up.set(0, 1, 0).applyQuaternion(lift.q)
    if (s.stage === 'hand') {
      // back to the chase: behind the rover, a little above, as the rig will pick it up
      const k = ss(0, HAND, s.t)
      const f = V.c.set(Math.cos(s.psi), 0, -Math.sin(s.psi)).applyQuaternion(lift.q)
      const focus = V.a.copy(target).addScaledVector(V.up, 1.15)
      const chase = V.b.copy(focus).addScaledVector(f, -Math.cos(0.28) * 6.5).addScaledVector(V.up, Math.sin(0.28) * 6.5 + 0.4)
      liftPos.copy(s.c0).lerp(chase, k)
      liftAt.copy(s.a0).lerp(focus.addScaledVector(f, 1.3).addScaledVector(V.up, 0.4), k)
      if (s.t >= HAND) {
        finish(down, p)
        return
      }
    } else if (s.stage === 'board' || s.ride < 0.6) {
      const k = ss(0, s.board + 0.6, s.t + (s.stage === 'board' ? 0 : s.board))
      liftPos.lerpVectors(s.c0, liftPos, k)
      liftAt.lerpVectors(s.a0, liftAt, k)
    }
    V.cut.up.copy(V.up)
    V.cut.fov = s.fov
    cinema.cut = V.cut
  }, -1) // (first in the frame: the deck, the camera and the rover are then all drawn from this frame's ride)
  // (and after the physics has drawn its bodies, before the render: the rover back on the deck)
  useFrame(() => roverControl.place?.(), 0.5)

  function captureCam(s: (typeof S)['current']) {
    s.c0.copy(camera.position)
    camera.getWorldDirection(s.a0).multiplyScalar(6).add(camera.position)
  }

  function finish(down: boolean, p: RoverPose) {
    roverControl.carry = null
    cinema.cut = null
    cinema.camYaw = p.heading
    controls.setLock('cave', false)
    lift.moving = false
    if (down) {
      useCave.setState({ phase: 'below', depth: 1 })
      // (the first time down: what the Deep asks of you)
      if (lift.gate === 'crack') {
        const msg = 'The Crack Foot. The minis’ maze leads on to the Hall of the Maker.'
        useMaze.setState({ caption: msg })
        setTimeout(() => useMaze.getState().caption === msg && useMaze.setState({ caption: null }), 7000)
      } else if (!useMaze.getState().awake.some(Boolean) && !S.current.told) {
        S.current.told = true
        const msg = 'The Heart lies at the centre of the maze, sealed. Find the three keystones to open it.'
        useMaze.setState({ caption: msg })
        setTimeout(() => useMaze.getState().caption === msg && useMaze.setState({ caption: null }), 8000)
      }
    }
    else {
      lift.yaw = mod(lift.yaw, Math.PI * 2)
      lift.railMouth = 0 // (its arms are under the collar now: back in line with the posts)
      S.current.armed = false
      useCave.setState({ phase: 'surface', depth: 0, ready: false, built: 0, layout: false })
    }
  }
  return null
}

/** The look underground: the Sun and sky gone, the surface undrawn (world/SurfaceOnly.tsx), the cave air. */
function setDeep(on: boolean) {
  const k = on ? 1 : 0
  cinema.cave = k
  cinema.innerOpen = k
  cinema.innerLight = on ? 0 : 1
  // (a trace of fill, so the rover isn't a black cut-out against the lit rock; the dark grade eased a little)
  cinema.lab = on ? 0.15 : 0
  if (typeof document !== 'undefined') document.body.classList.toggle('is-deep', on)
}
