import { useCave } from '../../stores/cave'
import { firstHit } from '../physics/physicsQuery'
import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { buildAstroGeometry, createAstronaut, type AstroGeometry } from './astroModel'
import { makeAstroFinishes } from './astroMaterials'
import { astroPose, blend } from './astroMotion'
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
import { SHIP_KEEP_OUT } from '../world/shipPlace'
import { asset } from '../../utils/asset'
import { isDeep } from '../world/deep'

/**
 * The astronaut on foot (back 2026-12-14, owner: "get off the vehicle and walk in first person"). Getting out puts you
 * behind its eyes; C (left stick click) switches to the view from behind and back. In the caves too: there it stands on
 * the caves' rock (a ray down to it), not the surface's ground.
 *
 * F (D-pad up, the touch button) gets out of the rover — the astronaut steps down on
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
export const ASTRO_URL = asset('models/astronaut/astronaut.glb')
let sharedGeo: AstroGeometry | null = null
let sharedMats: ReturnType<typeof makeAstroFinishes> | null = null
// (no preload: mounted after landing, experience/Later.tsx — off the first load)
const WALK = 1.5 // m/s
const RUN = 3.1 // m/s
const ACCEL = 3.5 // m/s²
const TURN = 9 // rad/s at most

const LANDERS = STATIONS.flatMap((s, i) =>
  s.landmark ? [{ c: stationLocal(i, s.landmark.offset[0], 0, s.landmark.offset[1]), r: s.landmark.height * 0.55 }] : [],
)

/**
 * Where a foot at `at` stands: on the surface, the ground under it; deep in the caves, the rock found by a ray down
 * from a little above (up a step of 0.6 m at most, down any drop), or where it is if there is none.
 */
const sa = new THREE.Vector3(),
  sb = new THREE.Vector3()
function stand(at: THREE.Vector3, up: THREE.Vector3, out: THREE.Vector3) {
  if (!isDeep(at.x, at.y, at.z)) return groundPoint(at, out)
  sa.copy(at).addScaledVector(up, 0.6)
  sb.copy(at).addScaledVector(up, -6)
  const h = firstHit(sa, sb, true, true)
  return out.copy(at).addScaledVector(up, h ? 0.6 - h.toi : 0)
}

export function Astronaut({ pose, rover }: { pose: React.RefObject<RoverPose>; rover: React.RefObject<RoverPose> }) {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  // The astronaut (the owner's spacesuit model, rigged: astroModel.ts).
  const { scene } = useGLTF(ASTRO_URL)
  const fig = useMemo(() => createAstronaut((sharedGeo ??= buildAstroGeometry(scene)), (sharedMats ??= makeAstroFinishes())), [scene])
  const st = useRef({ phase: 0, rocks: [] as Rock[], rocksAt: new THREE.Vector3(1e9, 0, 0), lean: 0, foot: 0 })
  const v = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      move: new THREE.Vector3(),
      c0: new THREE.Vector3(),
      c1: new THREE.Vector3(),
      step: new THREE.Vector3(),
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
        // (not riding the lift: on the surface or below)
        const ph = useCave.getState().phase
        if (ph !== 'surface' && ph !== 'below') return
        const r = rover.current,
          p = pose.current
        if (!r.ready) return
        const s = useOnFoot.getState()
        if (!s.onFoot) {
          // Out on the rover's left, 2.4 m from its middle, facing the way it faces.
          useAutodrive.getState().set(false)
          v.a.crossVectors(r.frame.up, r.forward).normalize()
          stand(v.b.copy(r.position).addScaledVector(v.a, 2.4), r.frame.up, p.position)
          frameAt(p.position, p.frame)
          p.heading = r.heading
          p.speed = 0
          headingDir(p.frame, p.heading, p.forward)
          p.ready = true
          s.setFpv(true)
          s.set(true)
        } else if (p.position.distanceTo(r.position) < ENTER_REACH) {
          p.ready = false
          s.set(false)
        }
      }),
    [pose, rover, v],
  )
  // C: through its eyes or from behind
  useEffect(
    () =>
      controls.onPress((a) => {
        const s = useOnFoot.getState()
        if (a === 'view' && s.onFoot) s.setFpv(!s.fpv)
      }),
    [],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const g = root.current
    const p = pose.current
    if (!g) return
    // Away (driving): shrunk to nothing rather than hidden, so its skinned shaders compile with the world
    // and stepping out doesn't freeze the game while they do (a 660 ms frame, play-test 2026-11-22).
    const out = useOnFoot.getState().onFoot
    // (through its eyes: its own body out of the way of the lens)
    g.scale.setScalar(out && !useOnFoot.getState().fpv ? 1 : 1e-6)
    if (!out) {
      g.position.copy(p.position)
      return
    }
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
    const deep = isDeep(p.position.x, p.position.y, p.position.z)
    if (deep) s.rocks = []
    else if (v.a.distanceTo(s.rocksAt) > 6) {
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
    for (const k of SHIP_KEEP_OUT) push(k.c.x, k.c.y, k.c.z, 8.8) // (the starship's hull: walking between its legs is allowed)
    const rv = rover.current.position
    push(rv.x, rv.y, rv.z, 1.9)
    for (const r of s.rocks) push(r.x, r.y, r.z, r.d * 0.5 + 0.28)
    // Everything else solid (station buildings and props, the UFO, the starship's legs and ramp, the cave's
    // rock, other rovers): cast at knee and chest height along the step; a hit stops the step into it and
    // lets it slide along the surface (physics/physicsQuery.ts).
    for (const h of [0.45, 1.25]) {
      v.c0.copy(p.position).addScaledVector(f.up, h)
      v.c1.copy(v.a).addScaledVector(f.up, h)
      v.step.copy(v.c1).sub(v.c0)
      const len = v.step.length()
      if (len < 1e-5) continue
      v.c1.addScaledVector(v.step, 0.38 / len)
      const hit = firstHit(v.c0, v.c1, false)
      if (!hit) continue
      hit.normal.addScaledVector(f.up, -hit.normal.dot(f.up))
      if (hit.normal.lengthSq() < 1e-6) continue
      hit.normal.normalize()
      v.step.copy(v.a).sub(p.position)
      const into = v.step.dot(hit.normal)
      if (into < 0) v.step.addScaledVector(hit.normal, -into)
      const gap = hit.toi - 0.38
      if (gap < 0) v.step.addScaledVector(hit.normal, -gap)
      v.a.copy(p.position).add(v.step)
    }
    stand(v.a, f.up, p.position)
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
    const walkK = Math.min(1, p.speed / 0.4)
    const tt = performance.now() / 1000
    fig.pose(blend(astroPose('idle', tt, 1 - walkK), astroPose(k > 0.55 ? 'run' : 'walk', s.phase, walkK)))
    if (body.current) {
      body.current.position.y = hop + 0.012 * Math.sin(performance.now() / 700) * (1 - k)
      body.current.rotation.x = s.lean
    }
    // Stand in the local frame, turned to the heading (the figure faces +Z; heading 0 is east, +X).
    g.position.copy(p.position)
    g.quaternion.copy(frameQuaternion(f, v.q)).multiply(v.qy.setFromAxisAngle(v.Y, p.heading + Math.PI / 2))
  })

  return (
    <group ref={root}>
      <group ref={body}>
        <primitive object={fig.group} />
      </group>
    </group>
  )
}
