import { useEffect, useMemo } from 'react'
import { GPU } from '../../app/gpu'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { VILLAGES } from '../../content/villages'
import { view } from '../../systems/interaction/view'
import { createMinis, MOOD, minis, minisSummary, stepMinis, villagePoint, villages, voices, type CrowdWorld } from '../../systems/crowd/minis'
import { ritualHooks, ritualState } from '../../systems/crowd/ritual'
import { createRacers, racers, RACER_COLOURS, stepRacers, standings } from '../../systems/crowd/racers'
import { layoutReady } from '../../systems/workers/layout'
import { clock, dayNight } from '../world/daynight'
import { skyFrame } from '../world/skyFrame'
import { buildWorker, time, workerMaterial } from '../workers/workerLook'
import { instanced, shadowMaterial } from '../workers/Workers'
import { asset } from '../../utils/asset'
import { physicsQuery } from '../physics/physicsQuery'
import type RAPIER from '@dimforge/rapier3d-compat'
import '../../systems/audio/miniVoices'

/**
 * The mini workers (systems/crowd/minis.ts), their villages' things, and their faces.
 *
 * The same bot as the worker rovers (experience/workers: "ByteBuddy - The Rover Bot", credited in docs/ASSETS.md)
 * at half size and less, in their villages' colours, drawn the same way: within NEAR_DRAW m (the nearest MAX_NEAR)
 * as body, head and wheel, each with its pose — the lean and bank of a bot balancing on one wheel, the hop and its
 * squash on landing, the head turned to what it looks at — further out as one coarse copy, off screen not at all.
 * Their faces (the screen) show what they feel: calm, happy (^ ^), surprised (wide), sleepy (half shut), cross,
 * rapt, talking (a mouth that moves), and at night in the hall, red (workerLook.ts `moods`).
 *
 * The villages: crates in a ring, lamps round the edge (lit at night), a storyteller's stone, a rock to race to, a
 * solar-panel tent. Instanced, a few draw calls for all six. Their own ground shadows, as the workers'.
 */
const URL = asset('models/worker/worker.glb')
const FAR_URL = asset('models/worker/worker-far.glb')
const BASE = 1.15 // (the worker rovers' scale; a mini's size multiplies it)
// (further on a dedicated card: owner, 2026-12-14)
const NEAR_DRAW = GPU.dedicated ? 90 : 55
const FAR_DRAW = 320
const MAX_NEAR = GPU.dedicated ? 120 : 90
const SHADOW_DRAW = 90
export const MINI_COUNT = () => minis.length

/** The light in their eyes, by mood (MOOD). */
const MOOD_LIGHT = [
  new THREE.Color(0.75, 0.92, 1.0).multiplyScalar(1.6), // calm
  new THREE.Color(1.0, 0.85, 0.35).multiplyScalar(2.0), // happy
  new THREE.Color(1.0, 1.0, 1.0).multiplyScalar(2.4), // surprised
  new THREE.Color(0.45, 0.6, 1.0).multiplyScalar(0.8), // sleepy
  new THREE.Color(1.0, 0.42, 0.2).multiplyScalar(2.0), // cross
  new THREE.Color(0.75, 0.55, 1.0).multiplyScalar(1.8), // rapt
  new THREE.Color(0.45, 1.0, 0.85).multiplyScalar(1.8), // talking
  new THREE.Color(1.0, 0.08, 0.06).multiplyScalar(3.2), // red
]
const VCOL = VILLAGES.map((v) => new THREE.Color(v.colour))
const RCOL = RACER_COLOURS.map((c) => new THREE.Color(c))
const RACERS = 5

function Crowd() {
  const gltf = useGLTF(URL)
  const far = useGLTF(FAR_URL)
  const { camera } = useThree()
  const rig = useMemo(() => {
    const near = buildWorker(gltf.scene)
    const farGeo = buildWorker(far.scene, { far: true }).body
    const mat = workerMaterial({ moods: true })
    const attr = (n: number, k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage)
    const team = attr(MAX_NEAR, 4),
      light = attr(MAX_NEAR, 4),
      mood = attr(MAX_NEAR, 2)
    const N = minis.length + RACERS
    const fTeam = attr(N, 4),
      fLight = attr(N, 4),
      fMood = attr(N, 2)
    const mk = (g: THREE.BufferGeometry, n: number, t: THREE.InstancedBufferAttribute, l: THREE.InstancedBufferAttribute, md: THREE.InstancedBufferAttribute) => {
      const m = instanced(g, mat, n, t, l, false)
      m.geometry.setAttribute('aMood', md)
      return m
    }
    const body = mk(near.body, MAX_NEAR, team, light, mood)
    const head = mk(near.head, MAX_NEAR, team, light, mood)
    const wheel = mk(near.wheel, MAX_NEAR, team, light, mood)
    const farMesh = mk(farGeo, N, fTeam, fLight, fMood)
    const shadowGeo = new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, 0.5)
    const shade = new THREE.InstancedMesh(shadowGeo, shadowMaterial(), N)
    shade.count = 0
    shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    shade.setColorAt(0, new THREE.Color())
    shade.renderOrder = -1

    // ── the villages' things ──
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.8, metalness: 0.15 })
    const crateGeo = new THREE.BoxGeometry(0.8, 0.6, 0.8).translate(0, 0.3, 0)
    const nCrates = villages.reduce((n, v) => n + v.crates.length * 2, 0)
    const crates = new THREE.InstancedMesh(crateGeo, crateMat, nCrates + 24)
    crates.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    crates.setColorAt(0, new THREE.Color())
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.6, metalness: 0.6 })
    const postGeo = new THREE.CylinderGeometry(0.05, 0.07, 2.4, 6).translate(0, 1.2, 0)
    const nLamps = villages.reduce((n, v) => n + v.lamps.length, 0)
    const posts = new THREE.InstancedMesh(postGeo, postMat, nLamps)
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffb860, toneMapped: false })
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 6).translate(0, 2.45, 0), bulbMat, nLamps)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2c2a2e, roughness: 0.9 })
    const stones = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1.1, 0.5).translate(0, 0.45, 0), stoneMat, villages.length)
    const rockGeo = new THREE.IcosahedronGeometry(1.2, 1).scale(1.2, 0.8, 1).translate(0, 0.5, 0)
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x77736e, roughness: 0.95, flatShading: true }), villages.length)
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1b2a4a, roughness: 0.25, metalness: 0.7 })
    const tents = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.06, 2.2).rotateX(0.35).translate(0, 1.3, 0), panelMat, villages.length)
    const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5).translate(0, 0.7, 0), postMat, villages.length * 4)
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      p = new THREE.Vector3(),
      one = new THREE.Vector3(1, 1, 1),
      Y = new THREE.Vector3(0, 1, 0)
    const place = (vi: number, off: THREE.Vector3, yaw: number, s = one) => {
      villagePoint(vi, off.x, off.z, p)
      q.setFromUnitVectors(Y, villages[vi].up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw))
      return M.compose(p, q, s)
    }
    let ci = 0,
      li = 0
    villages.forEach((v, vi) => {
      v.crates.forEach((c, k) => {
        crates.setMatrixAt(ci, place(vi, c, k * 1.3))
        crates.setColorAt(ci++, VCOL[vi].clone().lerp(new THREE.Color(0x8a8378), 0.6))
        crates.setMatrixAt(ci, place(vi, c.clone().add(new THREE.Vector3(0.9, 0, 0.3)), k * 0.7, new THREE.Vector3(0.9, 0.9, 0.9)))
        crates.setColorAt(ci++, new THREE.Color(0x8a8378))
      })
      for (const l of v.lamps) {
        posts.setMatrixAt(li, place(vi, l, 0))
        bulbs.setMatrixAt(li++, M)
      }
      stones.setMatrixAt(vi, place(vi, v.stone, 0.6))
      rocks.setMatrixAt(vi, place(vi, v.rock, vi))
      tents.setMatrixAt(vi, place(vi, new THREE.Vector3(10, 0, -14), 0.8 + vi))
      const tc = new THREE.Vector3(10, 0, -14)
      for (let k = 0; k < 4; k++) legs.setMatrixAt(vi * 4 + k, place(vi, tc.clone().add(new THREE.Vector3(k & 1 ? 1.4 : -1.4, 0, k & 2 ? 0.9 : -0.9).applyAxisAngle(Y, 0.8 + vi)), 0))
    })
    const staticCrates = ci
    crates.count = ci
    for (const m of [crates, posts, bulbs, stones, rocks, tents, legs]) {
      m.computeBoundingSphere()
      m.receiveShadow = true
    }
    return { near, body, head, wheel, farMesh, shade, team, light, mood, fTeam, fLight, fMood, mat, crates, staticCrates, posts, bulbs, bulbMat, stones, rocks, tents, legs }
  }, [gltf, far])
  useEffect(
    () => () => {
      for (const m of [rig.body, rig.head, rig.wheel, rig.farMesh, rig.shade, rig.crates, rig.posts, rig.bulbs, rig.stones, rig.rocks, rig.tents, rig.legs]) {
        m.geometry.dispose()
        ;(Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x !== rig.mat && x.dispose())
        m.dispose()
      }
      rig.mat.dispose()
    },
    [rig],
  )

  // The villages' things are solid (owner, 2026-12-14: the rover drove through them): a box for each crate left
  // standing and each marker stone, a post's thin upright, a ball for the rock. (Minis is outside <Physics>: the
  // world comes from physics/physicsQuery.ts, there by the time the villages are mounted, after landing.)
  useEffect(() => {
    const { world, rapier } = physicsQuery
    if (!world || !rapier) return
    const body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
    const M = new THREE.Matrix4(),
      p = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      sc = new THREE.Vector3(),
      c = new THREE.Vector3()
    const each = (m: THREE.InstancedMesh, n: number, make: (sx: number) => RAPIER.ColliderDesc, lift: number) => {
      for (let i = 0; i < n; i++) {
        m.getMatrixAt(i, M)
        M.decompose(p, q, sc)
        c.set(0, lift, 0).applyMatrix4(M)
        world.createCollider(make(sc.x).setTranslation(c.x, c.y, c.z).setRotation(q).setFriction(0.7), body)
      }
    }
    each(rig.crates, rig.staticCrates, (k) => rapier.ColliderDesc.cuboid(0.4 * k, 0.3 * k, 0.4 * k), 0.3)
    each(rig.stones, rig.stones.count, () => rapier.ColliderDesc.cuboid(0.7, 0.55, 0.25), 0.45)
    each(rig.posts, rig.posts.count, () => rapier.ColliderDesc.cylinder(1.2, 0.12), 1.2)
    each(rig.rocks, rig.rocks.count, () => rapier.ColliderDesc.ball(1.0), 0.45)
    return () => {
      if (world.getRigidBody(body.handle)) world.removeRigidBody(body)
    }
  }, [rig])

  const t = useMemo(
    () => ({
      world: { cam: new THREE.Vector3(), player: null, playerSpeed: 0, clock: 0, night: 0 } as CrowdWorld,
      last: new THREE.Vector3(),
      have: false,
      frustum: new THREE.Frustum(),
      pv: new THREE.Matrix4(),
      sphere: new THREE.Sphere(new THREE.Vector3(), 1),
      M: new THREE.Matrix4(),
      B: new THREE.Matrix4(),
      R: new THREE.Matrix4(),
      X: new THREE.Matrix4(),
      left: new THREE.Vector3(),
      at: new THREE.Vector3(),
      c: new THREE.Color(),
      s: new THREE.Vector3(),
      S: new THREE.Matrix4(),
      sd: new THREE.Vector3(),
      sx: new THREE.Vector3(),
      v: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      Y: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const w = t.world
    w.cam.copy(camera.position)
    if (view.ready) {
      if (t.have && dt > 0) w.playerSpeed = THREE.MathUtils.lerp(w.playerSpeed, t.v.copy(view.pos).sub(t.last).length() / dt, Math.min(1, dt * 5))
      t.last.copy(view.pos)
      t.have = true
      w.player = view.pos
    } else w.player = null
    w.clock = clock.t
    w.night = dayNight.k
    stepMinis(dt, w, ritualHooks)
    if (!racers.length && layoutReady()) createRacers()
    stepRacers(dt, w.player, clock.t)
    voices.length = Math.min(voices.length, 32)

    // ── draw ──
    t.frustum.setFromProjectionMatrix(t.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const { axle, neck } = rig.near
    let nn = 0,
      nf = 0,
      nsh = 0
    const night = dayNight.k
    const team = rig.team.array as Float32Array,
      light = rig.light.array as Float32Array,
      mood = rig.mood.array as Float32Array,
      fTeam = rig.fTeam.array as Float32Array,
      fLight = rig.fLight.array as Float32Array,
      fMood = rig.fMood.array as Float32Array
    let ci = rig.staticCrates
    for (let k = 0, all = minis.length + racers.length; k < all; k++) {
      const m = k < minis.length ? minis[k] : racers[k - minis.length]
      if (m.line === -2) continue // (below ground: in the temple, ritual.ts)
      t.at.copy(m.pos).addScaledVector(m.fwd, m.speed * Math.min(m.ext, 0.6))
      const d = t.at.distanceTo(w.cam)
      if (d > FAR_DRAW) continue
      t.sphere.center.copy(t.at).addScaledVector(m.up, 0.5)
      t.sphere.radius = 1.2 * m.size + 0.3
      if (!t.frustum.intersectsSphere(t.sphere)) continue
      const sz = BASE * m.size
      t.left.crossVectors(m.up, m.fwd)
      t.B.makeBasis(t.left, m.up, m.fwd).setPosition(t.v.copy(t.at).addScaledVector(m.up, m.hop * m.size))
      t.B.scale(t.s.set(sz * (1 + m.squash * 0.5), sz * (1 - m.squash), sz * (1 + m.squash * 0.5)))
      t.M.copy(t.B)
        .multiply(t.X.makeTranslation(axle.x, axle.y, axle.z))
        .multiply(t.R.makeRotationX(m.lean))
        .multiply(t.X.makeRotationZ(m.roll))
        .multiply(t.X.makeTranslation(-axle.x, -axle.y, -axle.z))
      if (d < SHADOW_DRAW && night < 0.99) {
        const su = skyFrame.sun.dot(m.up)
        if (su > 0.02) {
          t.sd.copy(skyFrame.sun).addScaledVector(m.up, -su).negate()
          const flat = t.sd.length()
          t.sd.divideScalar(Math.max(flat, 1e-4))
          const len = Math.min((1.63 * m.size) / Math.max(su / Math.max(flat, 1e-4), 0.14), 8)
          t.sx.crossVectors(m.up, t.sd)
          t.S.makeBasis(t.sx, m.up, t.sd)
            .scale(t.v.set(0.72 * m.size, 1, len))
            .setPosition(t.v.copy(t.at).addScaledVector(m.up, 0.03))
          rig.shade.setMatrixAt(nsh, t.S)
          rig.shade.setColorAt(nsh, t.c.setRGB((1 - night) * THREE.MathUtils.smoothstep(su, 0.02, 0.08) * (1 - Math.min(1, m.hop * 2)), 0, 0))
          nsh++
        }
      }
      const tc = m.home < 0 ? RCOL[m.id - 1000] : VCOL[m.home]
      const lc = MOOD_LIGHT[m.mood] ?? MOOD_LIGHT[0]
      const level = (m.mood === MOOD.sleepy ? 0.5 : 1) + (m.scanning > 0.5 ? 3 : 0)
      if (d < NEAR_DRAW && nn < MAX_NEAR) {
        const i = nn++
        rig.body.setMatrixAt(i, t.M)
        rig.wheel.setMatrixAt(i, t.R.copy(t.M).multiply(t.X.makeTranslation(axle.x, axle.y, axle.z)).multiply(t.X.makeRotationX(m.wheel)))
        const H = t.R.copy(t.M).multiply(t.X.makeTranslation(neck.x, neck.y, neck.z)).multiply(t.X.makeRotationY(m.headYaw)).multiply(t.X.makeRotationX(m.headPitch))
        rig.head.setMatrixAt(i, H)
        team.set([tc.r, tc.g, tc.b, (m.id * 0.6180339) % 1], i * 4)
        light.set([lc.r, lc.g, lc.b, level], i * 4)
        mood[i * 2] = m.mood
        mood[i * 2 + 1] = m.talk
        if (m.carry && ci < rig.crates.instanceMatrix.count) {
          // the crate rides on its back
          t.S.copy(t.M).multiply(t.X.makeTranslation(0, 1.05, -0.35)).multiply(t.X.makeScale(0.8, 0.8, 0.8))
          rig.crates.setMatrixAt(ci, t.S)
          rig.crates.setColorAt(ci++, tc)
        }
      } else {
        const i = nf++
        rig.farMesh.setMatrixAt(i, t.M)
        fTeam.set([tc.r, tc.g, tc.b, (m.id * 0.6180339) % 1], i * 4)
        fLight.set([lc.r, lc.g, lc.b, level], i * 4)
        fMood[i * 2] = m.mood
        fMood[i * 2 + 1] = 0
      }
    }
    for (const m of [rig.body, rig.head, rig.wheel]) {
      m.count = nn
      m.instanceMatrix.needsUpdate = true
      if (nn) m.computeBoundingSphere()
    }
    rig.team.needsUpdate = rig.light.needsUpdate = rig.mood.needsUpdate = nn > 0
    rig.farMesh.count = nf
    rig.farMesh.instanceMatrix.needsUpdate = true
    if (nf) rig.farMesh.computeBoundingSphere()
    rig.fTeam.needsUpdate = rig.fLight.needsUpdate = rig.fMood.needsUpdate = nf > 0
    rig.shade.count = nsh
    rig.shade.instanceMatrix.needsUpdate = true
    if (rig.shade.instanceColor) rig.shade.instanceColor.needsUpdate = true
    if (nsh) rig.shade.computeBoundingSphere()
    if (ci !== rig.crates.count || ci > rig.staticCrates) {
      rig.crates.count = ci
      rig.crates.instanceMatrix.needsUpdate = true
      if (rig.crates.instanceColor) rig.crates.instanceColor.needsUpdate = true
      rig.crates.computeBoundingSphere()
    }
    // the lamps: lit from dusk to dawn (and dimly by day)
    rig.bulbMat.color.setRGB(1, 0.62, 0.3).multiplyScalar(0.25 + 3.5 * night)
  })

  return (
    <>
      <primitive object={rig.body} />
      <primitive object={rig.head} />
      <primitive object={rig.wheel} />
      <primitive object={rig.farMesh} />
      <primitive object={rig.shade} />
      <primitive object={rig.crates} />
      <primitive object={rig.posts} />
      <primitive object={rig.bulbs} />
      <primitive object={rig.stones} />
      <primitive object={rig.rocks} />
      <primitive object={rig.tents} />
      <primitive object={rig.legs} />
    </>
  )
}

export function Minis() {
  createMinis()
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __minis: { minis, villages, racers, standings, summary: minisSummary, ritual: ritualState } })
  }, [])
  void time
  return <Crowd />
}
