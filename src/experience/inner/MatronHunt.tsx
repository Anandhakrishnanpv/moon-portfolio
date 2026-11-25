import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { underMap } from '../../systems/hud/underMap'
import { controls } from '../../systems/input/controls'
import { useCinematic } from '../camera/cinematic'
import { firstHit } from '../physics/physicsQuery'
import { roverControl } from '../rover/roverControl'
import type { RoverPose } from '../rover/RoverVehicle'
import { cinema } from '../world/cinema'
import { hunt, useHunt } from '../world/hunt'
import { CENTRE } from '../world/planet'
import { blades, drag, flesh, horrorTick, matronStep, matronVoice, sting } from './horrorSound'
import { createMatron, type Matron, type Pose } from './matron'
import type { MatronMesh } from './matronBody'
import { useMatronBody } from './matronLoad'
import { at, nestEdges } from './nest'
import { CHAMBERS, R_IN } from './plan'
import { precompile } from './precompile'
import { gateOpen } from './progress'
import { chamberFrame, groundY } from './kit'
import { testing } from './TestingChamber'

/**
 * The Matron hunts you. She walks the tunnels looking; she hears a fast rover and sees what's before her; then she
 * roars and comes, at ten kilometres an hour, by the shortest way, and does not tire: you are faster, but she knows the
 * nest. Break her sight and get far enough and she loses you, searches, and goes back to walking. If she reaches you
 * she takes you, carries you to the Human Testing Chamber, and that is the end of you (you wake by the Well).
 */
const V3 = THREE.Vector3
const CHASE = 10 / 3.6 // m/s: ten kilometres an hour
const WALK = 1.35
const REACH = 2.9

// ── The ways she knows ──
type NP = { p: THREE.Vector3; to: { i: number; d: number }[]; gate: string | null; room: boolean }
function buildNav() {
  const N: NP[] = []
  const link = (a: number, b: number) => {
    const d = N[a].p.distanceTo(N[b].p)
    N[a].to.push({ i: b, d })
    N[b].to.push({ i: a, d })
  }
  const heads: number[] = []
  for (const e of nestEdges()) {
    let prev = -1
    e.pts.forEach((q, k) => {
      if (k % 2 && k !== e.pts.length - 1) return
      N.push({ p: q.p, to: [], gate: e.seal !== undefined && Math.abs(k - e.seal) < 2 ? (e.gate ?? null) : null, room: false })
      const i = N.length - 1
      if (prev >= 0) link(prev, i)
      else heads.push(i)
      prev = i
    })
    heads.push(prev)
  }
  // rooms: in from the mouth, to a little inside the door
  const DOOR: Record<string, string> = { command: 'command-seal', alientech: 'military', weapons: 'military', shield: 'military' }
  for (const c of CHAMBERS) {
    if (c.key === 'heart') continue
    const f = chamberFrame(c)
    let prev = -1
    for (const z of [c.r + 13, c.r + 8, c.r + 3, c.r - 3, c.r * 0.62]) {
      const y = z > c.r + 1.5 ? Math.max(groundY(0, z), (groundY(0, c.r + 14) * (z - c.r - 1.5)) / 12.5) : 0
      N.push({ p: f.origin.clone().addScaledVector(f.z, z).addScaledVector(f.up, y), to: [], gate: z === c.r + 3 ? (DOOR[c.key] ?? null) : null, room: true })
      const i = N.length - 1
      if (prev >= 0) link(prev, i)
      else heads.push(i)
      prev = i
    }
  }
  // where things meet
  for (const h of heads) for (let j = 0; j < N.length; j++) if (j !== h && N[j].p.distanceToSquared(N[h].p) < 42) link(h, j)
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) if (!N[i].to.some((t) => t.i === j) && N[i].p.distanceToSquared(N[j].p) < 14) link(i, j)
  return N
}
const closest = (N: NP[], p: THREE.Vector3) => {
  let b = 0,
    d = Infinity
  for (let i = 0; i < N.length; i++) {
    const q = N[i].p.distanceToSquared(p)
    if (q < d) {
      d = q
      b = i
    }
  }
  return b
}
/** Every distance from `from` (through open gates). */
function spread(N: NP[], from: number) {
  const g = new Float64Array(N.length).fill(1e9) // (as exact as the heap's: rounded, every way looked shut)
  const pre = new Int32Array(N.length).fill(-1)
  g[from] = 0
  const heap: [number, number][] = [[0, from]]
  while (heap.length) {
    let m = 0
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i
    const [d, i] = heap[m]
    heap[m] = heap[heap.length - 1]
    heap.pop()
    if (d > g[i]) continue
    for (const t of N[i].to) {
      const gate = N[t.i].gate
      if (gate && !gateOpen(gate as never)) continue
      const v = d + t.d
      if (v < g[t.i]) {
        g[t.i] = v
        pre[t.i] = i
        heap.push([v, t.i])
      }
    }
  }
  return { g, pre }
}

export function MatronHunt({ pose }: { pose: React.RefObject<RoverPose> }) {
  const body = useMatronBody()
  return body ? <Hunter pose={pose} body={body} /> : null
}

function Hunter({ pose, body }: { pose: React.RefObject<RoverPose>; body: MatronMesh }) {
  const M = useMemo<Matron>(() => createMatron(body), [body])
  const N = useMemo(buildNav, [])
  const P = useRef<Pose>({ dist: 0, speed: 0, hunt: 0, roar: 0, grab: 0, lean: 0, yaw: 0, pitch: 0 })
  const st = useRef({
    p: new V3(),
    up: new V3(0, 1, 0),
    f: new V3(0, 0, 1),
    path: [] as number[],
    goal: -1,
    plan: 0,
    t: 0,
    lost: 0,
    seen: new V3(),
    far: 0,
    pd: 999,
    los: false,
    look: 0,
    growl: 6,
    placed: false,
    stuck: 0,
    ghost: 0,
    mark: new V3(),
    cam: new THREE.Object3D(),
    caught: 0,
    stage: -1,
    cut: { pos: new V3(), at: new V3(), up: new V3(), fov: 62, light: { pos: new V3(), at: new V3(), k: 0 } },
    grabbed: false,
  })
  const v = useMemo(() => ({ a: new V3(), b: new V3(), c: new V3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), cam: null as THREE.Camera | null }), [])
  const { gl, camera: eye, scene } = useThree()
  useEffect(() => {
    // (her skin handed to the driver before she is ever seen: the first sight of her held the picture)
    precompile(gl, M.root, eye, scene)
    M.root.visible = false
    M.onStep = () => v.cam && matronStep(st.current.p, v.cam, P.current.hunt)
    if (import.meta.env.DEV) (window as unknown as { __matron?: unknown }).__matron = { M, st: st.current, P: P.current, hunt, N, useHunt, cinema, skip: () => (st.current.caught = 14.6) }
    return () => {
      M.dispose()
      cinema.cut = null
      controls.setLock('hunt', false)
      useHunt.setState({ black: 0, vein: 0, text: '', small: '' })
    }
  }, [M, v, gl, eye, scene])
  const say = useHunt.setState

  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.06)
    const t = clock.elapsedTime
    const s = st.current
    const p = P.current
    v.cam = camera
    const R = pose.current
    const on = cinema.innerOpen > 0.9 && R.ready
    if (!on && s.caught <= 0) {
      M.root.visible = false
      hunt.mode = 'away'
      hunt.near = hunt.chase = hunt.fail = 0
      cinema.dread += (0 - cinema.dread) * Math.min(1, dt)
      underMap.contact = null
      s.placed = false
      horrorTick(null, camera, 0, 0, 0)
      return
    }
    const you = R.position
    const floorAt = (q: THREE.Vector3, up: THREE.Vector3) => {
      const h = firstHit(v.a.copy(q).addScaledVector(up, 2.2), v.b.copy(q).addScaledVector(up, -3))
      if (h) q.addScaledVector(up, 2.2 - h.toi)
    }
    const stand = () => {
      s.up.copy(s.p).sub(CENTRE).normalize()
      s.f.addScaledVector(s.up, -s.f.dot(s.up)).normalize()
      v.c.crossVectors(s.up, s.f)
      M.root.position.copy(s.p)
      M.root.quaternion.setFromRotationMatrix(v.m.makeBasis(v.c, s.up, s.f))
    }
    // ═════════ Caught ═════════
    if (s.caught > 0) {
      s.caught += dt
      const c = s.caught
      const cut = s.cut
      cinema.cut = cut
      cinema.dread = 1
      M.root.visible = true
      hunt.mode = 'caught'
      const stage = c < 1.7 ? 0 : c < 2.3 ? 1 : c < 8 ? 2 : c < 8.7 ? 3 : c < 15 ? 4 : 5
      const enter = stage !== s.stage
      s.stage = stage
      hunt.fail = 0.3 + 0.4 * (Math.sin(t * 31) > 0.5 ? 1 : 0)
      if (stage === 0) {
        // her face
        if (enter) {
          matronVoice('scream', camera.position, camera, 1.15)
          sting(1)
          s.f.copy(you).sub(s.p)
        }
        stand()
        p.roar += (1 - p.roar) * Math.min(1, dt * 14)
        p.speed = 0
        p.hunt = 0.6
        M.headAt(v.c)
        const k = Math.min(1, c / 0.35)
        cut.pos.copy(v.c).addScaledVector(s.f, 2.3 - 1.1 * k - 0.2 * Math.min(1, c / 1.7)).addScaledVector(s.up, -0.32)
        cut.at.copy(v.c).addScaledVector(s.up, 0.02)
        cut.up.copy(s.up)
        cut.fov = 58
        cut.light.pos.copy(cut.pos).addScaledVector(s.up, -0.7).addScaledVector(s.f, 0.5)
        cut.light.at.copy(v.c).addScaledVector(s.up, -0.1)
        cut.light.k = 20 * (Math.sin(t * 47) * Math.sin(t * 31) > -0.35 ? 1 : 0.12)
        cinema.shake = 0.1 * (1 - c / 2.4)
        say({ black: 0, vein: 0.5 })
      } else if (stage === 1) {
        if (enter) {
          say({ black: 1, vein: 0.5 })
          flesh(0.6)
          p.roar = 0
        }
        cinema.shake = 0
      } else if (stage === 2) {
        // carried: the roof going by, her above you
        const e = nestEdges().find((x) => x.id === 'testing-hub4')!
        const k = (c - 2.3) / 5.7
        const len = e.pts.length - 1
        const x = len - 3 - k * (CHASE * 0.62 * 5.7) / 2.4
        const i = Math.max(1, Math.min(len - 1, Math.floor(x)))
        s.p.copy(e.pts[i + 1 > len ? len : i].p).lerp(e.pts[Math.max(0, i - 0)].p, 0)
        const fr = x - i
        s.p.copy(e.pts[i].p).lerp(e.pts[Math.min(len, i + 1)].p, fr)
        s.f.copy(e.pts[i].p).sub(e.pts[Math.min(len, i + 1)].p)
        floorAt(s.p, e.pts[i].up)
        stand()
        p.speed = CHASE * 0.62
        p.dist += p.speed * dt
        p.grab = 1
        p.hunt = 0
        p.pitch = 0.55 + 0.1 * Math.sin(t * 0.9)
        p.yaw = 0.1 * Math.sin(t * 0.7)
        if (enter) {
          setTimeout(() => say({ black: 0 }), 200)
          matronVoice('growl', camera.position, camera, 0.8)
        }
        if (Math.floor((c - 2.3) / 1.6) !== Math.floor((c - dt - 2.3) / 1.6)) drag((Math.random() - 0.5) * 0.8, 0.7)
        const bob = Math.sin((p.dist / 2.3) * Math.PI * 4)
        cut.pos.copy(s.p).addScaledVector(s.up, 1.5 + bob * 0.06).addScaledVector(s.f, 1.75)
        v.c.crossVectors(s.up, s.f)
        cut.pos.addScaledVector(v.c, Math.sin((p.dist / 2.3) * Math.PI * 2) * 0.08)
        M.headAt(v.b)
        cut.at.copy(v.b).addScaledVector(s.f, -0.1).addScaledVector(s.up, 0.1)
        cut.up.copy(s.f).multiplyScalar(0.5).add(s.up).addScaledVector(v.c, 0.35).normalize()
        cut.fov = 70
        cut.light.pos.copy(cut.pos).addScaledVector(v.c, 1.3).addScaledVector(s.f, 0.8).addScaledVector(s.up, -0.4)
        cut.light.at.copy(v.b).addScaledVector(s.up, -0.3)
        cut.light.k = 22 * (0.75 + 0.25 * Math.sin(t * 5.3)) * (Math.sin(t * 19) > 0.8 ? 0.2 : 1)
        // (you come and go)
        if (k > 0.35 && k < 0.42) say({ black: 1 })
        else if (k >= 0.42 && k < 0.5) say({ black: 0 })
        else if (k > 0.7 && k < 0.75) say({ black: 1 })
        else if (k >= 0.75 && k < 0.8) say({ black: 0 })
      } else if (stage === 3) {
        if (enter) say({ black: 1 })
      } else if (stage === 4) {
        // the table
        const T = testing.frame
        const k = c - 8.7
        if (enter && T) {
          setTimeout(() => say({ black: 0 }), 350)
          p.grab = 0
        }
        if (T) {
          s.p.copy(T.o).addScaledVector(T.z, -1.75)
          floorAt(s.p, T.up)
          s.f.copy(T.z)
          stand()
          p.speed = 0
          p.hunt = 0
          p.lean = Math.min(1, Math.max(0, (k - 1.1) / 1.8))
          p.yaw = 0.12 * Math.sin(t * 1.3)
          p.pitch = 0.5
          p.roar = k > 4.9 ? Math.min(1, (k - 4.9) * 5) : 0
          cut.pos.copy(T.o).addScaledVector(T.up, 1.3).addScaledVector(T.z, 0.55)
          cut.pos.addScaledVector(T.x, Math.sin(t * 2.2) * 0.012)
          M.headAt(v.b)
          const w = THREE.MathUtils.smoothstep(k, 0.8, 2.2)
          cut.at.copy(T.o).addScaledVector(T.up, 4.2).addScaledVector(T.z, -0.2).lerp(v.b, w)
          cut.up.copy(T.z).multiplyScalar(-1).addScaledVector(T.up, 0.25).normalize()
          cut.fov = 74 - 10 * w
          cut.light.pos.copy(T.o).addScaledVector(T.up, 3.4).addScaledVector(T.z, 0.75).addScaledVector(T.x, 0.4)
          cut.light.at.copy(T.o).addScaledVector(T.up, 1.7).addScaledVector(T.z, -0.9)
          cut.light.k = 15 * (Math.sin(t * 23) > 0.85 ? 0.25 : 1)
          testing.tools = Math.min(1, Math.max(0, (k - 2.4) / 2.6))
          testing.on = 1
          hunt.fail = Math.sin(t * 23) > 0.85 ? 0.7 : 0
          if (k > 2.4 && k - dt <= 2.4) blades(1)
          if (k > 3.7 && k - dt <= 3.7) matronVoice('growl', camera.position, camera, 1)
          if (k > 4.9 && k - dt <= 4.9) {
            matronVoice('scream', camera.position, camera, 1.1)
            blades(1.2)
          }
          cinema.shake = k > 4.9 ? 0.05 : 0
        }
      } else {
        if (enter) {
          say({ black: 1, vein: 0, text: 'The Matron has you', small: 'Human Testing Chamber' })
          flesh(1)
          cinema.shake = 0
          // set down by the Well; she is far away
          const o = at(21, 140, 1.4)
          const up = o.clone().sub(CENTRE).normalize()
          const f = at(30, 140, 1.4).sub(o)
          f.addScaledVector(up, -f.dot(up)).normalize()
          roverControl.teleport?.(o, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, up, new V3().crossVectors(f, up))))
        }
        if (c > 18.4) {
          s.caught = 0
          s.stage = -1
          cinema.cut = null
          Object.assign(p, { grab: 0, lean: 0, roar: 0, hunt: 0, speed: 0 })
          testing.tools = testing.on = 0
          controls.setLock('hunt', false)
          say({ black: 0, vein: 0, text: '', small: '' })
          s.placed = false
          hunt.grace = 70
          hunt.mode = 'away'
          hunt.fail = 0
          M.root.visible = false
        }
      }
      M.update(t, dt, p)
      horrorTick(stage < 5 ? s.p : null, camera, stage < 5 ? 1 : 0, stage === 0 ? 1 : 0.15, stage < 5 ? 1 : 0)
      return
    }
    // ═════════ Where she is ═════════
    hunt.grace = Math.max(0, hunt.grace - dt)
    const yi = closest(N, you)
    if (!s.placed) {
      if (hunt.grace > 0) {
        hunt.mode = 'away'
        hunt.near = hunt.chase = hunt.fail = 0
        cinema.dread += (0.12 - cinema.dread) * Math.min(1, dt)
        horrorTick(null, camera, 0, 0, 0.25)
        return
      }
      // somewhere out of sight, not too near
      const { g } = spread(N, yi)
      const ok = N.map((_, i) => i).filter((i) => g[i] > 55 && g[i] < 95 && !N[i].room)
      if (!ok.length) return
      s.p.copy(N[ok[Math.floor(Math.random() * ok.length)]].p)
      s.f.copy(you).sub(s.p)
      s.placed = true
      hunt.mode = 'stalk'
      s.goal = -1
      s.t = 0
      s.far = 0
    }
    const d = s.p.distanceTo(you)
    s.up.copy(s.p).sub(CENTRE).normalize()
    // sight
    s.look -= dt
    if (s.look < 0) {
      s.look = 0.2
      s.los = false
      if (d < 34) {
        v.a.copy(s.p).addScaledVector(s.up, 2.6)
        v.b.copy(you).addScaledVector(R.frame.up, 1.2)
        s.los = !firstHit(v.a, v.b)
      }
    }
    s.plan -= dt
    if (s.plan < 0) {
      s.plan = hunt.mode === 'chase' ? 0.5 : 1.1
      const from = closest(N, s.p)
      const { g, pre } = spread(N, from)
      s.pd = g[yi]
      let goal = -1
      if (hunt.mode === 'chase') goal = yi
      else if (hunt.mode === 'search') goal = closest(N, s.seen)
      else {
        // she works toward where you are, never quite straight
        if (s.goal < 0 || s.p.distanceTo(N[s.goal].p) < 4 || g[s.goal] > 1e8) {
          const back = spread(N, yi).g
          const ok = N.map((_, i) => i).filter((i) => back[i] < 34 && g[i] < 1e8)
          s.goal = ok.length ? ok[Math.floor(Math.random() * ok.length)] : from
        }
        goal = s.goal
      }
      const path: number[] = []
      for (let k = goal; k >= 0 && k !== from; k = pre[k]) path.unshift(k)
      s.path = g[goal] < 1e8 ? path : []
    }
    // ── What she does ──
    const heard = Math.abs(R.speed) > 5.4 ? 36 : Math.abs(R.speed) > 2 ? 15 : 7
    s.t += dt
    const fwd = v.c.copy(you).sub(s.p).normalize().dot(s.f)
    if ((hunt.mode === 'stalk' || hunt.mode === 'search') && ((s.los && d < 26 && (fwd > 0.05 || d < 9)) || s.pd < heard)) {
      hunt.mode = 'alert'
      s.t = 0
      matronVoice('roar', s.p, camera, 1.2)
      if (s.los) sting(0.55)
    } else if (hunt.mode === 'alert' && s.t > 1.9) {
      hunt.mode = 'chase'
      s.t = s.lost = 0
      s.plan = 0
    } else if (hunt.mode === 'chase') {
      if (s.los || s.pd < 14) s.seen.copy(you)
      s.lost = s.los || s.pd < 30 ? 0 : s.lost + dt
      if (s.pd > 62 || s.lost > 11) {
        hunt.mode = 'search'
        s.t = 0
        s.plan = 0
        matronVoice('growl', s.p, camera, 1)
      }
      if (d < REACH && s.los) {
        s.caught = 0.001
        s.stage = -1
        controls.setLock('hunt', true)
        useCinematic.setState({ on: false })
        underMap.contact = null
        return
      }
    } else if (hunt.mode === 'search' && s.t > 16) {
      hunt.mode = 'stalk'
      s.goal = -1
      s.t = 0
    }
    // (too far away for too long: she has found another way round)
    s.far = hunt.mode === 'stalk' && s.pd > 100 ? s.far + dt : 0
    if (s.far > 25) s.placed = false
    // ── Her feet ──
    const want = hunt.mode === 'chase' ? CHASE : hunt.mode === 'alert' ? 0 : hunt.mode === 'search' ? WALK * 1.35 : WALK
    let target: THREE.Vector3 | null = null
    if (hunt.mode === 'chase' && s.los && d < 30) target = you
    else {
      while (s.path.length && s.p.distanceTo(N[s.path[0]].p) < 2.2) s.path.shift()
      if (s.path.length) target = N[s.path[0]].p
    }
    if (hunt.mode === 'alert') {
      v.a.copy(you).sub(s.p)
      v.a.addScaledVector(s.up, -v.a.dot(s.up)).normalize()
      s.f.lerp(v.a, Math.min(1, dt * 5)).normalize()
    }
    const moving = !!target && want > 0
    p.speed += ((moving ? want : 0) - p.speed) * Math.min(1, dt * 3.5)
    if (moving && target) {
      v.a.copy(target).sub(s.p)
      v.a.addScaledVector(s.up, -v.a.dot(s.up)).normalize()
      // round what's in the way
      // (if she gets nowhere for a second she stops picking her way and shoulders through)
      s.stuck += dt
      if (s.stuck > 1.1) {
        s.ghost = s.p.distanceTo(s.mark) < 0.35 + 0.3 * want ? 1.6 : 0
        s.mark.copy(s.p)
        s.stuck = 0
      }
      s.ghost -= dt
      if (d < 45 && s.ghost <= 0) {
        const free = (o: THREE.Vector3) => !firstHit(v.b.copy(s.p).addScaledVector(s.up, 1.3), v.c.copy(s.p).addScaledVector(s.up, 1.3).addScaledVector(o, 1.5))
        if (target !== you || d > 4)
          if (!free(v.a))
            for (const an of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
              const o = v.a.clone().applyAxisAngle(s.up, an)
              if (free(o)) {
                v.a.copy(o)
                break
              }
            }
      }
      s.f.lerp(v.a, Math.min(1, dt * (hunt.mode === 'chase' ? 4.5 : 2.4))).normalize()
      s.p.addScaledVector(s.f, p.speed * dt)
      p.dist += p.speed * dt
    }
    // on the floor: felt for when near, the tunnel's own when far
    s.up.copy(s.p).sub(CENTRE).normalize()
    if (d < 55) floorAt(s.p, s.up)
    else {
      const n = N[closest(N, s.p)].p
      s.p.copy(s.up).multiplyScalar(n.distanceTo(CENTRE)).add(CENTRE)
    }
    if (s.p.distanceTo(CENTRE) < R_IN - 11) s.placed = false
    stand()
    // ── Her body ──
    v.a.copy(you).sub(s.p).applyQuaternion(v.q.copy(M.root.quaternion).invert())
    const seeing = hunt.mode === 'chase' || hunt.mode === 'alert'
    p.yaw = seeing ? Math.atan2(v.a.x, v.a.z) : 0.7 * Math.sin(t * 0.43) * Math.sin(t * 0.17)
    p.pitch = seeing ? THREE.MathUtils.clamp((3.0 - v.a.y) / Math.max(2, v.a.length()), -0.2, 0.7) : 0.15
    const e = (k: 'hunt' | 'roar', w: number, r: number) => (p[k] += (w - p[k]) * Math.min(1, dt * r))
    e('hunt', hunt.mode === 'chase' ? 1 : hunt.mode === 'search' ? 0.25 : 0, 3)
    e('roar', hunt.mode === 'alert' && s.t < 1.5 ? 1 : 0, 7)
    const cd = s.p.distanceTo(camera.position)
    M.root.visible = cd < 62
    if (M.root.visible) M.update(t, dt, p)
    // ── What you feel ──
    const near = THREE.MathUtils.clamp(1 - s.pd / 42, 0, 1) * (hunt.mode === 'chase' ? 1 : 0.7)
    hunt.near += (near - hunt.near) * Math.min(1, dt * 2)
    hunt.chase += ((hunt.mode === 'chase' ? 1 : hunt.mode === 'alert' ? 0.5 : 0) - hunt.chase) * Math.min(1, dt * 2)
    const fl = Math.max(0, 1 - d / 22)
    hunt.fail = fl * (Math.sin(t * 27) * Math.sin(t * 11.3) > 0.15 ? 0.75 : 0.1)
    cinema.dread += (Math.max(0.12, hunt.near * 0.8, hunt.chase * 0.6) - cinema.dread) * Math.min(1, dt * 1.5)
    const vein = Math.round(Math.max(0, hunt.chase * 0.7 * Math.max(0, 1 - d / 22)) * 20) / 20
    if (Math.abs(useHunt.getState().vein - vein) > 0.04) say({ vein })
    s.growl -= dt
    if (s.growl < 0) {
      s.growl = hunt.mode === 'chase' ? 5 + Math.random() * 5 : 9 + Math.random() * 12
      matronVoice(hunt.mode === 'chase' && Math.random() < 0.5 ? 'roar' : 'growl', s.p, camera, hunt.mode === 'chase' ? 0.9 : 0.55)
    }
    // (heard, not seen: a mark on the map while she moves and is near)
    underMap.contact = d < 48 && p.speed > 0.4 ? { at: s.p, k: hunt.mode === 'chase' ? 1 : 0.45 * Math.max(0, 1 - d / 48) } : null
    horrorTick(s.p, camera, hunt.near, hunt.chase, cinema.dread)
  })
  return <primitive object={M.root} />
}
