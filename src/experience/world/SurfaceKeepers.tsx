import { L } from '../../content/scale'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/RoverVehicle'
import { CENTRE, chartPoint, groundPoint } from './planet'
import { CRATER_CHART, dirOfLocal, FLOOR, PAD } from './craterPlace'
import { story } from './story'
import { cinema } from './cinema'
import { createKeeper, keeperTime, type Caste, type KeeperPose, type Task } from '../keepers/keeper'
import type { BodyMesh } from '../keepers/bodyMesh'
import { useKeeperBody } from '../keepers/keeperLoad'
import { precompile } from './precompile'
import { GPU } from '../../app/gpu'

/**
 * Keepers up on the surface (inner/keeper.ts): small parties of three or four out on the plains — surveying, taking
 * samples, mending, talking — moving between a few places of their own, and the visitor's crew round its ship while
 * it stands landed by the hidden crater (world/AlienShip.tsx): at the ramp's console, at the hull, carrying cargo
 * between the ship and a stack beside it, and keeping watch. They watch the rover as it comes, and step back from it.
 */
const V3 = THREE.Vector3
const SEEN = GPU.mobile ? 55 : 80
type Place = { p: THREE.Vector3; face: THREE.Vector3; task: Task; carry?: boolean }
type One = {
  caste: Caste
  places: Place[]
  at: number
  p: THREE.Vector3
  f: THREE.Vector3
  dist: number
  speed: number
  to: number
  next: number
  seed: number
  ship: boolean
  carry: number
}

const up = (p: THREE.Vector3) => p.clone().sub(CENTRE).normalize()
const flat = (v: THREE.Vector3, u: THREE.Vector3) => v.addScaledVector(u, -v.dot(u)).normalize()
/** A place `e` m east and `s` m south of a chart point, facing `look` (another such offset). */
function chartPlace(cx: number, cz: number, e: number, s: number, task: Task, look: [number, number]): Place {
  const p = groundPoint(chartPoint(cx + e, cz + s))
  const q = groundPoint(chartPoint(cx + look[0], cz + look[1]))
  return { p, face: flat(q.sub(p), up(p)), task }
}
function parties(): One[] {
  const out: One[] = []
  const add = (caste: Caste, places: Place[], ship = false) =>
    out.push({
      caste,
      places,
      at: 0,
      p: places[0].p.clone(),
      f: places[0].face.clone(),
      dist: 0,
      speed: 0,
      to: 0,
      next: 8 + Math.random() * 20,
      seed: Math.random(),
      ship,
      carry: 0,
    })
  // four parties out on the plains (clear of the stations and their roads)
  const SITES: [number, number][] = [
    [L(118), L(150)],
    [L(-170), L(40)],
    [L(40), L(-205)],
    [CRATER_CHART.x - 52, CRATER_CHART.z + 24],
  ]
  SITES.forEach(([x, z], k) => {
    const c: [number, number] = [0, 0]
    add('watcher', [chartPlace(x, z, 3, 0, 'console', c), chartPlace(x, z, -5, 4, 'console', [-9, 8])])
    add('harvester', [chartPlace(x, z, -2, -3, 'scoop', [-3, -5]), chartPlace(x, z, 5, -6, 'scoop', [6, -9])])
    add('miner', [chartPlace(x, z, 0, 5, 'strike', [0, 8]), chartPlace(x, z, -6, 0, 'reach', [-9, 0])])
    if (k % 2 === 0) add('engineer', [chartPlace(x, z, 1.1, 0.4, 'talk', [3, 0]), chartPlace(x, z, -3, 2.5, 'console', [-6, 4])])
  })
  // the visitor's crew: by its ramp (aft), at its hull, at a stack of cargo beside it, on watch
  const [dx, dy, dz] = dirOfLocal(PAD.e, PAD.s)
  const u = new V3(dx, dy, dz)
  const centre = groundPoint(u.clone().multiplyScalar(500).add(CENTRE))
  const [cx, cy, cz] = dirOfLocal(...FLOOR)
  const toCrater = flat(new V3(cx, cy, cz).sub(u), u)
  const right = new V3().crossVectors(u, toCrater)
  const at = (f: number, r: number, task: Task, face: THREE.Vector3, carry = false): Place => {
    const p = groundPoint(centre.clone().addScaledVector(toCrater, f).addScaledVector(right, r))
    return { p, face: flat(face.clone(), up(p)), task, carry }
  }
  const aft = toCrater.clone().negate()
  add('engineer', [at(-12.5, 1.5, 'console', toCrater)], true)
  add('engineer', [at(-12, -1.8, 'talk', right), at(-11, 4, 'console', toCrater)], true)
  add('miner', [at(-2, 10.5, 'strike', right.clone().negate()), at(6, 9.8, 'reach', right.clone().negate())], true)
  add('hauler', [at(-12.5, -4, 'reach', toCrater, true), at(-15, -13, 'sort', aft)], true)
  add('hauler', [at(-15, -14.5, 'reach', aft, true), at(-13, -3, 'sort', toCrater)], true)
  add('watcher', [at(4, -13, 'console', right.clone().negate()), at(14, 2, 'console', toCrater)], true)
  return out
}

export function SurfaceKeepers({ pose }: { pose: React.RefObject<RoverPose> }) {
  const body = useKeeperBody()
  return body ? <Parties pose={pose} body={body} /> : null
}
function Parties({ pose, body }: { pose: React.RefObject<RoverPose>; body: [BodyMesh, BodyMesh] }) {
  const ones = useMemo(parties, [])
  // (made together: a group made apart would take the keepers from another render's group)
  const { keepers, group } = useMemo(() => {
    const ks = ones.map((o) => createKeeper(body, o.caste))
    const g = new THREE.Group()
    ks.forEach((k) => g.add(k.root))
    return { keepers: ks, group: g }
  }, [ones, body])
  const poses = useMemo(
    () => ones.map((o): KeeperPose => ({ dist: 0, speed: 0, task: o.places[0].task, work: 1, carry: 0, yaw: 0, pitch: 0, attn: 0, seed: o.seed })),
    [ones],
  )
  const { gl, camera, scene } = useThree()
  // (a stack of cargo by the ship, for the haulers)
  const stack = useMemo(() => {
    const g = new THREE.Group()
    const m = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.45, metalness: 0.7 })
    const geo = new THREE.BoxGeometry(0.4, 0.28, 0.3)
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(geo, m)
      b.position.set((i % 3) * 0.44 - 0.44, 0.14 + Math.floor(i / 3) * 0.29, (i % 2) * 0.05)
      g.add(b)
    }
    const h = ones.find((o) => o.ship && o.caste === 'hauler')!
    const p = h.places[1].p
    g.position.copy(p).addScaledVector(h.places[1].face, 0.9)
    g.quaternion.setFromUnitVectors(new V3(0, 1, 0), up(p))
    return g
  }, [ones])
  useEffect(() => {
    precompile(gl, group, camera, scene)
    if (import.meta.env.DEV) (window as unknown as { __surfaceKeepers?: unknown }).__surfaceKeepers = { ones, keepers, centre: CENTRE }
  }, [gl, group, camera, scene, ones, keepers])
  const v = useMemo(() => ({ a: new V3(), b: new V3(), c: new V3(), m: new THREE.Matrix4() }), [])
  const clock = useRef(0)
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    if (cinema.inner > 0.5) return
    clock.current += dt
    const t = clock.current
    keeperTime.value = t
    const R = pose.current.position
    // the ship's crew are out only while it stands landed
    const shipDown = story.phase === 'landed'
    stack.visible = shipDown
    ones.forEach((o, i) => {
      const k = keepers[i]
      const P = poses[i]
      const out = o.ship ? shipDown : true
      const d = o.p.distanceTo(R)
      k.root.visible = out && d < SEEN
      if (!out) return
      // its round: a while at each place, then on to the next
      const goal = o.places[o.to]
      const u0 = up(o.p)
      v.a.copy(goal.p).sub(o.p)
      v.a.addScaledVector(u0, -v.a.dot(u0))
      const left = v.a.length()
      // (the rover close: back out of its way)
      v.b.copy(o.p).sub(R)
      v.b.addScaledVector(u0, -v.b.dot(u0))
      const dR = v.b.length()
      let moving = false
      if (dR < 3.2 && dR > 1e-3) {
        const back = (3.2 - dR) * 2 * dt
        o.p.addScaledVector(v.b, back / dR)
        o.dist += back
        o.speed = 0.9
        moving = true
      } else if (left > 0.25) {
        o.speed += (1.05 - o.speed) * (1 - Math.exp(-dt * 2.5))
        const go = Math.min(left, o.speed * dt)
        v.a.multiplyScalar(1 / left)
        o.p.addScaledVector(v.a, go)
        o.f.lerp(v.a, 1 - Math.exp(-dt * 4)).normalize()
        o.dist += go
        moving = true
      } else {
        o.speed += (0 - o.speed) * (1 - Math.exp(-dt * 6))
        o.f.lerp(goal.face, 1 - Math.exp(-dt * 3)).normalize()
        o.next -= dt
        if (o.next < 0 && o.places.length > 1) {
          o.to = (o.to + 1) % o.places.length
          o.next = (o.caste === 'hauler' ? 6 : 20) + Math.random() * 25
          if (o.caste === 'hauler') o.carry = goal.carry ? 1 : 0
        }
      }
      groundPoint(o.p, o.p)
      const uu = up(o.p)
      flat(o.f, uu)
      if (!k.root.visible) return
      k.root.position.copy(o.p)
      v.c.crossVectors(uu, o.f).normalize()
      k.root.quaternion.setFromRotationMatrix(v.m.makeBasis(v.c, uu, v.b.crossVectors(v.c, uu)))
      k.detail(d < (GPU.mobile ? 0 : 6.5))
      P.dist = o.dist
      P.speed = moving ? o.speed : 0
      P.task = moving ? 'none' : goal.task
      P.work = moving ? 0 : 1
      P.carry = o.carry
      v.a.copy(R).sub(o.p)
      const attn = THREE.MathUtils.clamp(1 - (v.a.length() - 4) / 12, 0, 1)
      const lx = v.a.dot(v.c),
        lz = v.a.dot(v.b.crossVectors(v.c, uu))
      P.yaw = attn > 0 ? Math.atan2(-lx, lz) * attn : 0
      P.pitch = 0
      P.attn = attn
      if (attn > 0.85 && !moving) P.work = 0.35
      k.update(t, dt, P)
    })
  })
  return (
    <>
      <primitive object={group} />
      <primitive object={stack} />
    </>
  )
}
