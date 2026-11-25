import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { firstHit } from '../physics/physicsQuery'
import type { RoverPose } from '../rover/RoverVehicle'
import { cinema } from '../world/cinema'
import { hunt } from '../world/hunt'
import { CENTRE } from '../world/planet'
import { shriek, sting } from './horrorSound'
import { useUnder } from '../../systems/hud/underMap'
import { hollowSound } from './sound'
import { createMatron, type Pose } from './matron'
import type { MatronMesh } from './matronBody'
import { useMatronBody } from './matronLoad'
import { precompile } from './precompile'
import { speak } from './voices'

/**
 * The scares: the Matron's brood, out of the dark. Never while she hunts you, never twice in the same breath:
 *  - the lunge: it is there in the light, and then it is on you;
 *  - the drop: out of the roof, head down, in your face;
 *  - the crossing: something runs over the tunnel ahead;
 *  - the one behind: a whisper, and if you turn round, it is there;
 *  - the crawl: it comes along the roof toward you, and away.
 * One waits in certain rooms, the first time; the rest come every forty to ninety seconds.
 */
type Kind = 'lunge' | 'drop' | 'cross' | 'behind' | 'crawl'
const ROOMS: Record<string, Kind> = { 'Medical Bay': 'lunge', 'Cryogenic Chamber': 'drop', 'Human Testing Chamber': 'behind', 'The Brood Gallery': 'drop', 'Crew Dormitories': 'lunge', 'Alien Technology Research Lab': 'behind', 'Biological Research Laboratory': 'drop', 'The Fallen Gallery': 'cross', 'The Larder': 'lunge' }
const V3 = THREE.Vector3

const SIZE = 0.62
export function Scares({ pose }: { pose: React.RefObject<RoverPose> }) {
  const body = useMatronBody()
  return body ? <Brood pose={pose} body={body} /> : null
}
function Brood({ pose, body }: { pose: React.RefObject<RoverPose>; body: MatronMesh }) {
  const W = useMemo(() => {
    const w = createMatron(body, true)
    w.root.visible = false
    w.mesh.castShadow = false
    w.root.scale.setScalar(SIZE)
    return w
  }, [body])
  const P = useRef<Pose>({ dist: 0, speed: 0, hunt: 0, roar: 0, grab: 0, lean: 0, yaw: 0, pitch: 0 })
  const { gl, camera: eye0, scene } = useThree()
  useEffect(() => precompile(gl, W.root, eye0, scene), [W, gl, eye0, scene])
  const spot = useMemo(() => ({ pos: new V3(), at: new V3(), k: 0 }), [])
  useEffect(
    () => () => {
      W.dispose()
      cinema.spot = null
    },
    [W],
  )
  const st = useRef({ next: 26, kind: null as Kind | null, t: 0, fired: false, from: new V3(), to: new V3(), up: new V3(), dir: new V3(), done: new Set<string>(), last: '' as string, place: '' })
  const v = useMemo(() => ({ a: new V3(), b: new V3(), m: new THREE.Matrix4(), f: new V3() }), [])
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __scare?: unknown }).__scare = { st: st.current, W }
  }, [W])
  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.06)
    const t = clock.elapsedTime
    const s = st.current
    const R = pose.current
    const ok = cinema.innerOpen > 0.9 && R.ready && hunt.mode !== 'chase' && hunt.mode !== 'alert' && hunt.mode !== 'caught'
    const up = v.a.copy(camera.position).sub(CENTRE).normalize().clone()
    const face = (at: THREE.Vector3, toward: THREE.Vector3, flip = false) => {
      v.f.copy(toward).sub(at)
      v.f.addScaledVector(up, -v.f.dot(up)).normalize()
      const y = flip ? up.clone().negate() : up
      v.b.crossVectors(y, v.f)
      W.root.position.copy(at)
      W.root.quaternion.setFromRotationMatrix(v.m.makeBasis(v.b, y, v.f))
    }
    const p = P.current
    const act = (roar: number, run: number, speed = 0) => {
      const k = 1 - Math.exp(-dt * 22)
      p.roar += (roar - p.roar) * k
      p.hunt += (run - p.hunt) * k
      p.speed = speed
      p.dist += (speed / SIZE) * dt
    }
    if (!s.kind) {
      if (!ok) return
      s.next -= dt
      // a room with one waiting in it
      const place = useUnder.getState().place
      let want: Kind | null = null
      if (place !== s.place) {
        s.place = place
        if (ROOMS[place] && !s.done.has(place) && hunt.grace < 40) {
          s.done.add(place)
          s.next = Math.min(s.next, 1.6 + Math.random() * 2)
          s.last = ROOMS[place]
        }
      }
      if (s.next > 0) return
      const kinds: Kind[] = ['lunge', 'drop', 'cross', 'behind', 'crawl']
      want = s.last && (kinds as string[]).includes(s.last) ? (s.last as Kind) : kinds[Math.floor(Math.random() * kinds.length)]
      s.last = ''
      // ahead along the view, level, with room
      const ahead = camera.getWorldDirection(new V3())
      ahead.addScaledVector(up, -ahead.dot(up)).normalize()
      const base = R.position.clone().addScaledVector(up, 1.2)
      const eye = camera.position.clone()
      const room = (dir: THREE.Vector3, d: number) => {
        const h = firstHit(base, base.clone().addScaledVector(dir, d))
        return h ? h.toi : d
      }
      const floor = (p: THREE.Vector3) => {
        const h = firstHit(p.clone().addScaledVector(up, 1), p.clone().addScaledVector(up, -5))
        return h ? p.clone().addScaledVector(up, 1 - h.toi) : null
      }
      const side = new V3().crossVectors(up, ahead)
      s.up.copy(up)
      s.t = 0
      s.fired = false
      Object.assign(p, { roar: 0, hunt: 0, speed: 0 })
      s.next = 1.5 // (if it can't be done here, soon)
      if (want === 'lunge') {
        const d = Math.min(13, room(ahead, 13) - 1)
        if (d < 6) return
        const f = floor(base.clone().addScaledVector(ahead, d))
        if (!f) return
        s.from.copy(f)
      } else if (want === 'drop') {
        const c = eye.clone().addScaledVector(ahead, 2.7)
        if (firstHit(eye, c)) return
        const h = firstHit(c, c.clone().addScaledVector(up, 16))
        if (!h || h.toi > 14) return
        s.from.copy(c).addScaledVector(up, h.toi)
        s.to.copy(c).addScaledVector(up, 0.05)
      } else if (want === 'cross' || want === 'crawl') {
        const d = Math.min(want === 'cross' ? 8 : 13, room(ahead, 14) - 1)
        if (d < 5.5) return
        const c = base.clone().addScaledVector(ahead, d)
        if (want === 'cross') {
          const h = firstHit(c, c.clone().addScaledVector(side, 9)),
            g = firstHit(c, c.clone().addScaledVector(side, -9))
          if (!h || !g) return
          const a = floor(c.clone().addScaledVector(side, h.toi - 0.6)),
            b = floor(c.clone().addScaledVector(side, -g.toi + 0.6))
          if (!a || !b) return
          s.from.copy(a)
          s.to.copy(b)
        } else {
          const h = firstHit(c, c.clone().addScaledVector(up, 14)),
            b0 = eye.clone().addScaledVector(ahead, 2.6)
          const g = firstHit(b0, b0.clone().addScaledVector(up, 14))
          if (!h || !g) return
          s.from.copy(c).addScaledVector(up, h.toi - 0.1)
          s.to.copy(b0).addScaledVector(up, Math.min(g.toi - 0.1, 1.9))
        }
      } else {
        const d = Math.min(6, room(ahead.clone().negate(), 7) - 0.8)
        if (d < 3.2) return
        const f = floor(base.clone().addScaledVector(ahead, -d))
        if (!f) return
        s.from.copy(f)
        speak('behind you', 'whisper', { near: 1, pan: Math.random() < 0.5 ? -0.9 : 0.9, level: 0.7, over: true })
      }
      s.kind = want
      return
    }
    // ── Happening ──
    s.t += dt
    const k = s.t
    const end = () => {
      s.kind = null
      W.root.visible = false
      cinema.shake = 0
      cinema.spot = null
      s.next = 40 + Math.random() * 50
      hunt.grace = Math.max(hunt.grace, 9)
    }
    if (!ok) return end()
    W.root.visible = true
    // (the lamp finds it)
    {
      const seen = s.kind === 'lunge' ? k > 0.15 : s.kind === 'behind' ? s.fired : true
      if (seen) {
        W.headAt(v.b)
        const d = v.b.distanceTo(camera.position)
        spot.pos.copy(camera.position).addScaledVector(up, -0.7)
        spot.at.copy(v.b)
        spot.k = Math.min(150, 5 + d * d * 2.4) * (Math.sin(t * 53) * Math.sin(t * 37) > -0.4 ? 1 : 0.1)
        cinema.spot = spot
      } else cinema.spot = null
    }
    p.yaw = 0
    p.pitch = 0.1
    W.update(t, dt, p)
    const boom = (pan = 0) => {
      if (s.fired) return
      s.fired = true
      sting(0.95, pan)
      shriek(pan, 1)
    }
    if (s.kind === 'lunge') {
      // a moment, standing; then
      if (k < 0.55) {
        face(s.from, camera.position)
        hunt.fail = Math.max(hunt.fail, Math.sin(t * 60) > 0 ? 0.8 : 0)
      } else {
        boom()
        const u = Math.min(1, (k - 0.55) / 0.34)
        // (its face at yours: its feet that far under and behind it)
        const at0 = camera.getWorldDirection(new V3())
        const to = camera.position.clone().addScaledVector(at0, 1.15 + 1.1 * SIZE).addScaledVector(up, -2.55 * SIZE)
        face(s.from.clone().lerp(to, u * u), camera.position)
        act(u > 0.55 ? 1 : 0, 1, u < 1 ? 14 : 0)
        cinema.shake = u > 0.5 ? 0.09 * (1.4 - k + 0.2) : 0
        if (k > 1.5) end()
      }
    } else if (s.kind === 'drop') {
      const u = Math.min(1, k / 0.2)
      const p = s.from.clone().lerp(s.to, u)
      if (u >= 1) boom()
      // (hanging by its feet: its own height down from the point)
      face(p.addScaledVector(up, 2.3 * SIZE + 0.06 * Math.sin(t * 7)), camera.position, true)
      act(u >= 1 ? 1 : 0, 0.4)
      cinema.shake = k < 0.9 ? 0.06 * (0.9 - k) : 0
      if (k > 1.5) face(s.from.clone().lerp(s.to, Math.max(0, 1 - (k - 1.5) / 0.25)).addScaledVector(up, 2.3 * SIZE), camera.position, true)
      if (k > 1.8) end()
    } else if (s.kind === 'cross') {
      const u = k / 1.15
      if (!s.fired) {
        s.fired = true
        hollowSound('skitter', 0.8, 1)
        sting(0.28)
      }
      const p = s.from.clone().lerp(s.to, Math.min(1, u)).addScaledVector(up, 0)
      face(p, s.to.clone().addScaledVector(v.f.copy(s.to).sub(s.from), 1))
      act(0, 1, s.from.distanceTo(s.to) / 1.15)
      if (u > 1) end()
    } else if (s.kind === 'behind') {
      face(s.from, camera.position)
      const see = v.a.copy(s.from).addScaledVector(up, 1.8).sub(camera.position).normalize().dot(camera.getWorldDirection(v.b))
      if (!s.fired && see > 0.82) {
        boom()
        s.t = 20
      }
      if (s.fired) {
        act(1, 0.6)
        cinema.shake = 0.08
        if (s.t > 20.75) end()
      } else if (k > 9) end()
    } else {
      const u = Math.min(1, k / 1.5)
      if (!s.fired && k > 0.02) {
        s.fired = true
        hollowSound('skitter', -0.6, 1)
      }
      face(s.from.clone().lerp(s.to, u * u), camera.position, true)
      act(k > 1.4 ? 1 : 0, 1, u < 1 ? s.from.distanceTo(s.to) / 1.5 : 0)
      if (k > 1.5 && k - dt <= 1.5) {
        sting(0.7)
        shriek(0, 0.8)
        cinema.shake = 0.05
      }
      if (k > 2.1) end()
    }
  })
  return <primitive object={W.root} />
}
