import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/RoverVehicle'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import { DAY, floorAt, makeColony, phaseAt, sendTo, spotFor, type Member } from './colonyLife'
import { createKeeper, keeperTime, type Keeper, type KeeperPose } from './keeper'
import type { BodyMesh } from './matronBody'
import { useKeeperBody } from './keeperLoad'
import { precompile } from './precompile'
import { speak } from './voices'
import { GPU } from '../../app/gpu'

/**
 * The Keepers at their work (inner/colonyLife.ts, keeper.ts): about two hundred and fifty of them, every one living its day whether you
 * see it or not; the ones near you are drawn (finer close by), the nearest moved every frame and the rest less often.
 * They know you are there: they turn their heads as you pass, stop and watch if you come close, wait for the rover
 * to pass, step back out of its way, and go back to what they were doing. Some of them talk among themselves.
 */
const SEEN = GPU.mobile ? 38 : 55 // m: drawn within
const CLOSE = GPU.mobile ? 0 : 6.5 // m: in fine detail within
const MAX = GPU.mobile ? 10 : 22 // drawn at once at most
const WALK = 1.15 // m/s
const V3 = THREE.Vector3
const WORDS = ['ka’tuun', 'shriv eth', 'oo-maal', 'tek tek', 'vaa ruun', 'hiss’ath', 'nn-kor', 'el’ seth vaa', 'thuun', 'kriv a’ka']

export function Colony({ pose }: { pose: React.RefObject<RoverPose> }) {
  const body = useKeeperBody()
  return body ? <People pose={pose} body={body} /> : null
}

function People({ pose, body }: { pose: React.RefObject<RoverPose>; body: [BodyMesh, BodyMesh] }) {
  const members = useMemo(makeColony, [])
  const group = useMemo(() => new THREE.Group(), [])
  const drawn = useRef(new Map<number, { k: Keeper; pose: KeeperPose; lift: number; check: number; acc: number }>())
  const { gl, camera, scene } = useThree()
  const v = useMemo(() => ({ a: new V3(), b: new V3(), c: new V3(), m: new THREE.Matrix4(), q: new THREE.Quaternion() }), [])
  const st = useRef({ t: 0, started: false, frame: 0, talk: 6, queue: [] as Member[] })
  // the shaders ready before the first is seen: one of each caste, unseen
  useEffect(() => {
    const seen = new Set<string>()
    const tmp: Keeper[] = []
    for (const m of members)
      if (!seen.has(m.caste)) {
        seen.add(m.caste)
        tmp.push(createKeeper(body, m.caste))
      }
    for (const k of tmp) {
      k.root.position.set(0, -1e4, 0)
      group.add(k.root)
    }
    precompile(gl, group, camera, scene)
    for (const k of tmp) group.remove(k.root)
    if (import.meta.env.DEV) (window as unknown as { __colony?: unknown }).__colony = { members, drawn: drawn.current, st: st.current }
  }, [members, body, group, gl, camera, scene])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const S = st.current
    // (their day goes on only while you're down here: it starts where it was)
    if (cinema.inner < 0.5) {
      group.visible = false
      return
    }
    group.visible = true
    S.t += dt
    S.frame++
    keeperTime.value = S.t
    const R = pose.current.position
    const first = !S.started
    S.started = true
    // ── everyone's day ──
    // (a new shift sends dozens walking at once: their ways are worked out a few each frame, in turn)
    const q = S.queue
    for (const m of members) {
      const ph = phaseAt(m, S.t + DAY * 0.02)
      if (ph !== m.phase) {
        m.phase = ph
        m.leg = 0
        // (the first time they're simply there)
        if (first) sendTo(m, spotFor(m, ph), true)
        else if (!q.includes(m)) q.push(m)
      }
      step(m, dt, R)
    }
    const t0 = performance.now()
    while (q.length && performance.now() - t0 < 2.5) {
      const m = q.shift()!
      sendTo(m, spotFor(m, m.phase!), false)
    }
    // ── who's drawn ──
    const near = members
      .map((m) => ({ m, d: m.p.distanceTo(R) }))
      .filter((x) => x.d < SEEN)
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX)
    const want = new Set(near.map((x) => x.m.id))
    for (const [id, d] of drawn.current)
      if (!want.has(id)) {
        group.remove(d.k.root)
        drawn.current.delete(id)
      }
    near.forEach(({ m, d }, rank) => {
      let D = drawn.current.get(m.id)
      if (!D) {
        const k = createKeeper(body, m.caste)
        group.add(k.root)
        D = { k, pose: { dist: m.dist, speed: 0, task: 'none', work: 0, carry: 0, yaw: 0, pitch: 0, attn: 0, seed: m.seed }, lift: 0, check: 0, acc: 0 }
        drawn.current.set(m.id, D)
      }
      // feet on the floor: felt for a few times a second, eased
      D.check -= dt
      if (D.check <= 0) {
        D.check = 0.12 + rank * 0.02
        const f = floorAt(v.a.copy(m.p), m.up)
        D.lift = f.distanceTo(CENTRE) - m.p.distanceTo(CENTRE)
      }
      const k = D.k
      k.detail(d < CLOSE)
      k.root.position.copy(m.p).addScaledVector(m.up, D.lift)
      v.c.crossVectors(m.up, m.f).normalize()
      k.root.quaternion.setFromRotationMatrix(v.m.makeBasis(v.c, m.up, v.b.crossVectors(v.c, m.up)))
      // what it's doing
      const P = D.pose
      const there = m.path.length === 0
      P.dist = m.dist
      P.speed = m.speed
      P.task = there && m.spot ? m.spot.task : 'none'
      P.work = there ? 1 : 0
      P.carry = m.carry
      // you: watched as you pass, more closely as you come
      v.a.copy(R).sub(m.p)
      const dR = v.a.length()
      const attn = THREE.MathUtils.clamp(1 - (dR - 4) / 9, 0, 1)
      if (attn > 0) {
        const lx = v.a.dot(v.c),
          lz = v.a.dot(v.b.crossVectors(v.c, m.up)),
          ly = v.a.dot(m.up) - 1.7
        P.yaw = THREE.MathUtils.lerp(0, Math.atan2(-lx, lz), attn)
        P.pitch = THREE.MathUtils.lerp(0, -Math.atan2(ly, Math.hypot(lx, lz)) * 0.6, attn)
      } else P.yaw = P.pitch = 0
      P.attn = attn
      if (attn > 0.85 && there) P.work = 0.35 // (it stops what it's doing to look)
      // (moved every frame close by; further off every second, then every third)
      const every = rank < 6 ? 1 : rank < 14 ? 2 : 3
      D.acc += dt
      if ((S.frame + m.id) % every === 0) {
        k.update(S.t, D.acc, P)
        D.acc = 0
      }
    })
    // ── voices: a few words now and then, from the nearest ──
    S.talk -= dt
    if (S.talk < 0 && near.length) {
      S.talk = 2.5 + Math.random() * 5
      const x = near[Math.floor(Math.random() * Math.min(3, near.length))]
      if (x.d < 16) speak(WORDS[Math.floor(Math.random() * WORDS.length)], x.m.caste === 'tender' ? 'child' : Math.random() < 0.5 ? 'chitter' : 'elder', { near: 1 - x.d / 16, level: 0.35 })
    }
  })
  return <primitive object={group} />
}

const t1 = new V3(),
  t2 = new V3()
/** One Keeper's moment: along its way, or at its place. */
function step(m: Member, dt: number, rover: THREE.Vector3) {
  if (m.path.length) {
    // in the rover's way: it waits for it to pass
    const dR = m.p.distanceTo(rover)
    if (dR < 3.2) m.wait = 0.8
    if (m.wait > 0) {
      m.wait -= dt
      m.speed += (0 - m.speed) * (1 - Math.exp(-dt * 6))
      return
    }
    const i = Math.min(m.path.length - 1, Math.floor(m.at))
    const to = m.path[i]
    t1.copy(to).sub(m.p)
    t1.addScaledVector(m.up, -t1.dot(m.up))
    const left = t1.length()
    const want = m.caste === 'hauler' && m.carry > 0.5 ? WALK * 0.9 : WALK * (0.92 + m.seed * 0.18)
    m.speed += (want - m.speed) * (1 - Math.exp(-dt * 2.5))
    const go = Math.min(left, m.speed * dt)
    if (left > 1e-3) {
      t1.multiplyScalar(1 / left)
      m.p.addScaledVector(t1, go)
      // its facing follows its going, turning as a body does
      m.f.lerp(t1, 1 - Math.exp(-dt * 4)).normalize()
    }
    m.dist += go
    m.up.copy(m.p).sub(CENTRE).normalize()
    if (left < 0.4) {
      m.at = i + 1
      if (m.at >= m.path.length) {
        m.path = []
        m.at = 0
        if (m.spot) m.busy = m.caste === 'hauler' ? 10 + m.seed * 8 : 0
      }
    }
    return
  }
  // at its place: settling to face the work
  m.speed += (0 - m.speed) * (1 - Math.exp(-dt * 6))
  // the rover too close: it steps back out of the way (and returns when it's gone)
  t1.copy(m.p).sub(rover)
  t1.addScaledVector(m.up, -t1.dot(m.up))
  const dR = t1.length()
  if (dR < 3 && dR > 1e-3) {
    const back = (3 - dR) * 2.2 * dt
    m.p.addScaledVector(t1, back / dR)
    m.dist += back
    m.speed = Math.max(m.speed, 0.9)
    m.wait = 1.5
    return
  }
  if (m.wait > 0) {
    m.wait -= dt
    return
  }
  if (m.spot) {
    t2.copy(m.spot.face)
    m.f.lerp(t2, 1 - Math.exp(-dt * 3)).normalize()
    m.f.addScaledVector(m.up, -m.f.dot(m.up)).normalize()
    m.p.lerp(m.spot.p, 1 - Math.exp(-dt * 2))
  }
  // haulers: load up, carry it over, set it down, back for more
  if (m.caste === 'hauler' && m.phase === 'work') {
    m.busy -= dt
    if (m.busy <= 0) {
      m.leg++
      m.carry = m.leg % 2 // (the first leg's end is where it picks up)
      sendTo(m, m.work[m.leg % m.work.length], false)
    }
  } else if (m.phase !== 'work') m.carry = 0
}
