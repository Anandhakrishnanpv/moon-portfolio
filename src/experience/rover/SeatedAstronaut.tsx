import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ASTRO_URL, astroShared } from '../astronaut/Astronaut'
import { createAstronaut } from '../astronaut/astroModel'
import { astroPose, blend } from '../astronaut/astroMotion'
import { useOnFoot } from '../../systems/player/onFoot'
import { driver } from './rig/RigAnimator'
import type { RoverRig } from './Rover'

/**
 * The driver: the same rigged astronaut you walk as (astronaut/astroModel.ts), seated where the model's
 * own crew sat (sized and placed to it), driving. Both hands hold the hand controller's grips — each arm
 * solved by two-bone IK every frame to the grip where the controller is now, the elbow hanging down and
 * out — so as the controller rolls with the steering and tips with the throttle, the arms follow it.
 * The body lives with the drive: leans into turns, braces when braking, sways over the bumps; the
 * helmet turns into the turn and looks about when stopped. Gone while the player walks (the walker is out).
 */
const UP = new THREE.Vector3(0, 1, 0)
const sides = [
  { s: 'L' as const, sign: -1 },
  { s: 'R' as const, sign: 1 },
]

export function SeatedAstronaut({ model }: { model: THREE.Object3D }) {
  const { scene } = useGLTF(ASTRO_URL)
  const fig = useMemo(() => {
    const { geo, mats } = astroShared(scene)
    return createAstronaut(geo, mats)
  }, [scene])
  const onFoot = useOnFoot((s) => s.onFoot)
  const placed = useRef(false)
  const seat = useMemo(() => new THREE.Vector3(), [])
  const st = useRef({ reachLean: 0.12, slideX: 0, slideZ: 0, t: 0, lean: 0, brace: 0, look: 0, lookT: 0, lookNext: 2, sway: 0, prevSpeed: 0 })
  const bones = useMemo(() => {
    const b = (n: string) => fig.skeleton.getBoneByName(n)!
    return {
      shoulderL: b('shoulderL'),
      elbowL: b('elbowL'),
      wristL: b('wristL'),
      handL: b('handL'),
      shoulderR: b('shoulderR'),
      elbowR: b('elbowR'),
      wristR: b('wristR'),
      handR: b('handR'),
    }
  }, [fig])
  const v = useMemo(
    () => ({
      S: new THREE.Vector3(),
      E: new THREE.Vector3(),
      W: new THREE.Vector3(),
      H: new THREE.Vector3(),
      T: new THREE.Vector3(),
      E2: new THREE.Vector3(),
      n: new THREE.Vector3(),
      p: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      up: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      qw: new THREE.Quaternion(),
      qp: new THREE.Quaternion(),
    }),
    [],
  )
  useEffect(() => () => void fig.group.removeFromParent(), [fig])

  /** Turn `bone` (in the world) so the direction from `pivot` to `from` points at `to`. */
  const swing = (bone: THREE.Bone, pivot: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3) => {
    v.a.copy(from).sub(pivot).normalize()
    v.b.copy(to).sub(pivot).normalize()
    v.q.setFromUnitVectors(v.a, v.b)
    bone.getWorldQuaternion(v.qw)
    bone.parent!.getWorldQuaternion(v.qp)
    // local' = parent⁻¹ · (Δ · world)
    bone.quaternion.copy(v.qp.invert().multiply(v.q.multiply(v.qw)))
    bone.updateMatrixWorld(true)
  }

  useFrame((_, rawDt) => {
    const rig = model.userData.rig as RoverRig | undefined
    if (!rig) return
    const dt = Math.min(rawDt, 0.1)
    const s = st.current
    s.t += dt
    const g = fig.group
    // Seat it once: in the model's space, scaled to the crew as modelled, facing forward (+x), its helmet
    // where the modelled helmet was and its seat on the seat.
    if (!placed.current) {
      placed.current = true
      model.add(g)
      g.rotation.set(0, Math.PI / 2, 0)
      g.scale.setScalar(1)
      g.position.set(0, 0, 0)
      fig.pose(astroPose('sit', 0))
      g.updateMatrixWorld(true)
      const inv = new THREE.Matrix4().copy(model.matrixWorld).invert()
      const box = new THREE.Box3()
      const tmp = new THREE.Vector3()
      for (const m of fig.meshes) {
        const pos = m.geometry.attributes.position
        for (let i = 0; i < pos.count; i += 5) box.expandByPoint(m.getVertexPosition(i, tmp).applyMatrix4(m.matrixWorld).applyMatrix4(inv))
      }
      // (a size up on the modelled crew's: that figure is stylised, its arms long for its body; at its exact
      // size the rigged one couldn't reach the controller)
      const k = (1.16 * (rig.crew.box.max.y - rig.crew.box.min.y)) / (box.max.y - box.min.y)
      g.scale.setScalar(k)
      g.updateMatrixWorld(true)
      const head = fig.joint('head', new THREE.Vector3()).applyMatrix4(inv)
      const helmet = rig.crew.helmet.getCenter(new THREE.Vector3())
      seat.set(helmet.x - head.x + 0.012, rig.crew.box.min.y - box.min.y * k - 0.012, helmet.z - head.z)
      g.position.copy(seat)
    }
    g.visible = !onFoot
    if (onFoot) return

    // ── The body: the sit, breathing, leaning into turns, bracing on the brakes, swaying on the bumps ──
    const steer = driver.steer,
      thr = driver.throttle
    s.lean += (steer - s.lean) * (1 - Math.exp(-dt * 3))
    const accel = (driver.speed - s.prevSpeed) / Math.max(dt, 1e-3)
    s.prevSpeed = driver.speed
    s.brace += (THREE.MathUtils.clamp(-accel / 4, -1, 1) - s.brace) * (1 - Math.exp(-dt * 4))
    // The helmet: into the turn when steering; when still, it looks about now and then.
    s.lookNext -= dt
    if (s.lookNext <= 0) {
      s.lookNext = 2 + Math.random() * 4
      s.lookT = Math.abs(driver.speed) < 0.5 ? (Math.random() - 0.5) * 1.1 : 0
    }
    const lookWant = s.lookT + steer * 0.45
    s.look += (lookWant - s.look) * (1 - Math.exp(-dt * 2.5))
    const b = Math.sin(s.t * 0.9)
    const E = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z)
    fig.pose(
      blend(astroPose('sit', 0), {
        // (leaning in as far as the grips need: a driver sits up to the controls)
        chest: E(s.reachLean - 0.03 * s.brace - 0.03 * thr + 0.015 * b, 0.12 * s.lean, -0.1 * s.lean), // (into the push, back on the brakes)
        // (the head held level, eyes on the way ahead, however far the body leans in)
        neck: E(-s.reachLean * 1.1 + 0.03 * s.brace + 0.03 * thr, 0.5 * s.look, 0.05 * s.lean),
      }),
    )
    g.updateMatrixWorld(true)

    // ── The hands to the grips: two-bone IK per arm ──
    const yoke = rig.yoke
    yoke.pivot.updateMatrixWorld(true)
    model.getWorldQuaternion(v.qw)
    v.up.copy(UP).applyQuaternion(v.qw)
    v.fwd.set(1, 0, 0).applyQuaternion(v.qw)
    const reach = [0, 0]
    for (const { s: side, sign } of sides) {
      const sh = bones[`shoulder${side}`],
        el = bones[`elbow${side}`],
        wr = bones[`wrist${side}`],
        hd = bones[`hand${side}`]
      sh.getWorldPosition(v.S)
      el.getWorldPosition(v.E)
      wr.getWorldPosition(v.W)
      hd.getWorldPosition(v.H)
      const a = v.S.distanceTo(v.E),
        c = v.E.distanceTo(v.W),
        handLen = v.W.distanceTo(v.H)
      // The grip: near the bar's end, on its top (the palm over it), the wrist a hand's length back from it.
      v.T.set(0, yoke.thick * 0.45, sign * yoke.half * 0.62)
      yoke.pivot.localToWorld(v.T)
      v.n.copy(v.S).sub(v.T).normalize()
      v.T.addScaledVector(v.n, handLen * 0.75).addScaledVector(v.up, handLen * 0.25)
      // Elbow: on the circle the two bones allow, hanging down and a little out (pole).
      reach[sign < 0 ? 0 : 1] = v.S.distanceTo(v.T) / (a + c)
      const d = THREE.MathUtils.clamp(v.S.distanceTo(v.T), Math.abs(a - c) + 1e-4, a + c - 1e-4)
      v.n.copy(v.T).sub(v.S).normalize()
      const out = v.a.set(0, 0, sign).applyQuaternion(v.qw) // (the figure's side, across the rover)
      v.p.copy(v.up).multiplyScalar(-1).addScaledVector(out, 0.55).addScaledVector(v.fwd, -0.2)
      v.p.addScaledVector(v.n, -v.p.dot(v.n)).normalize()
      const cosA = (a * a + d * d - c * c) / (2 * a * d)
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
      v.E2.copy(v.S)
        .addScaledVector(v.n, a * cosA)
        .addScaledVector(v.p, a * sinA)
      swing(sh, v.S, v.E, v.E2)
      wr.getWorldPosition(v.W)
      swing(el, v.E2, v.W, v.T)
      // The hand: over the grip, fingers wrapping forward and down onto it.
      wr.getWorldPosition(v.W)
      hd.getWorldPosition(v.H)
      v.b.set(0, -yoke.thick * 0.1, sign * yoke.half * 0.62)
      yoke.pivot.localToWorld(v.b)
      swing(wr, v.W, v.H, v.b)
    }
    // Settling in: the driver shifts in the seat until both hands sit on the grips with the arms a little
    // bent — over toward the farther grip, up toward the controls, leaning in only as much as that needs.
    const over = Math.max(reach[0], reach[1]) - 0.9
    s.slideZ = THREE.MathUtils.clamp(s.slideZ + (reach[1] - reach[0]) * dt * 0.02, -0.025, 0.025)
    s.slideX = THREE.MathUtils.clamp(s.slideX + over * dt * 0.02, 0, 0.03)
    s.reachLean = THREE.MathUtils.clamp(s.reachLean + over * dt * 0.8, 0.05, 0.3)
    g.position.set(seat.x + s.slideX, seat.y, seat.z + s.slideZ)
    if (import.meta.env.DEV)
      (window as unknown as { __driver?: unknown }).__driver = {
        reach,
        lean: s.reachLean,
        slide: [s.slideX, s.slideZ],
        crew: rig.crew,
        yoke: { half: rig.yoke.half, thick: rig.yoke.thick, at: rig.yoke.pivot.position.toArray() },
        scale: g.scale.x,
        pos: g.position.toArray(),
      }
  })
  return null
}
