import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { HALL, U0 } from '../cave/layout'
import { OwnerFigure } from '../cave/OwnerFigure'
import { buildWorker, workerMaterial } from '../workers/workerLook'
import { instanced } from '../workers/Workers'
import { VILLAGES } from '../../content/villages'
import { MOOD } from '../../systems/crowd/minis'
import { hallCount } from '../../systems/crowd/ritual'
import { clock } from '../world/daynight'
import { hallChant } from '../../systems/audio/hallChant'
import { asset } from '../../utils/asset'

/**
 * The Hall of the Maker (cave/layout.ts addTemple): where the mini workers go at night (systems/crowd/ritual.ts).
 *
 * In its middle, the owner's figure as the dotted hologram the Heart has (cave/OwnerFigure.tsx), but ~40 m tall,
 * turning very slowly. Round it, the minis who are below at this hour (ritual.ts hallCount: by the clock), in rings
 * facing it, eyes red: they bow together — a wave that starts at the inner ring and rolls outward — and look up
 * between bows. Their chant (systems/audio/hallChant.ts) swells with the bows. By day the Hall is empty.
 *
 * Drawn in the caves' frame (inside CaveWorld's group at U0). Instanced: three draw calls for the crowd.
 */
const URL = asset('models/worker/worker.glb')
const FIGURE_H = 38
const N = 200
const BASE = 1.15
const RED = new THREE.Color(1.0, 0.08, 0.06).multiplyScalar(3.2)

/** The places in the rings: inner first, ~2.3 m apart, from 12 m out towards the walls. */
function rings() {
  const out: { x: number; z: number; yaw: number; ring: number; size: number; home: number }[] = []
  let r = 12,
    ring = 0
  const rMax = Math.min(HALL.rx, HALL.rz) - 4
  while (out.length < N && r < rMax) {
    const n = Math.floor((2 * Math.PI * r) / 2.3)
    for (let i = 0; i < n && out.length < N; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.37
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r
      out.push({ x, z, yaw: Math.atan2(-x, -z), ring, size: 0.5 + ((out.length * 0.618) % 1) * 0.12, home: out.length % VILLAGES.length })
    }
    r += 2.6
    ring++
  }
  return out
}

export function MakerHall() {
  const gltf = useGLTF(URL)
  const rig = useMemo(() => {
    const near = buildWorker(gltf.scene)
    const mat = workerMaterial({ moods: true })
    const attr = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(N * k), k)
    const team = attr(4),
      light = attr(4),
      mood = attr(2)
    const mk = (g: THREE.BufferGeometry) => {
      const m = instanced(g, mat, N, team, light, false)
      m.geometry.setAttribute('aMood', mood)
      m.frustumCulled = false
      m.userData.noCollide = true
      return m
    }
    const places = rings()
    const tm = team.array as Float32Array,
      lm = light.array as Float32Array,
      mm = mood.array as Float32Array
    places.forEach((p, i) => {
      const c = new THREE.Color(VILLAGES[p.home].colour)
      tm.set([c.r, c.g, c.b, (i * 0.618) % 1], i * 4)
      lm.set([RED.r, RED.g, RED.b, 1], i * 4)
      mm[i * 2] = MOOD.red
    })
    return { near, mat, body: mk(near.body), head: mk(near.head), wheel: mk(near.wheel), places }
  }, [gltf])
  useEffect(
    () => () => {
      for (const m of [rig.body, rig.head, rig.wheel]) {
        m.geometry.dispose()
        m.dispose()
      }
      rig.mat.dispose()
    },
    [rig],
  )
  const t = useMemo(() => ({ M: new THREE.Matrix4(), B: new THREE.Matrix4(), X: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), Y: new THREE.Vector3(0, 1, 0) }), [])

  useFrame(({ clock: c }) => {
    const n = Math.min(hallCount(clock.t), rig.places.length)
    const time = c.elapsedTime
    const { axle, neck } = rig.near
    // the bow: a slow wave from the middle outward (one every ~7 s)
    for (let i = 0; i < n; i++) {
      const p = rig.places[i]
      const bow = Math.max(0, Math.sin(time * 0.9 - p.ring * 0.45)) ** 2
      const sz = BASE * p.size
      t.q.setFromAxisAngle(t.Y, p.yaw)
      t.B.compose(t.p.set(HALL.x + p.x, HALL.floor, HALL.z + p.z), t.q, t.s.set(sz, sz, sz))
      t.M.copy(t.B)
        .multiply(t.X.makeTranslation(axle.x, axle.y, axle.z))
        .multiply(t.X.makeRotationX(0.55 * bow))
        .multiply(t.X.makeTranslation(-axle.x, -axle.y, -axle.z))
      rig.body.setMatrixAt(i, t.M)
      rig.wheel.setMatrixAt(i, t.B.copy(t.M).multiply(t.X.makeTranslation(axle.x, axle.y, axle.z)))
      // between bows they look up at the figure
      rig.head.setMatrixAt(i, t.B.copy(t.M).multiply(t.X.makeTranslation(neck.x, neck.y, neck.z)).multiply(t.X.makeRotationX(-0.5 * (1 - bow) + 0.4 * bow)))
    }
    for (const m of [rig.body, rig.head, rig.wheel]) {
      m.count = n
      m.instanceMatrix.needsUpdate = true
    }
    hallChant.on = n > 0
    hallChant.level = n / N
    hallChant.bow = Math.max(0, Math.sin(time * 0.9 - 1)) ** 2
    hallChant.at.set(U0[0] + HALL.x, U0[1] + HALL.floor + 4, U0[2] + HALL.z)
  })
  useEffect(
    () => () => {
      hallChant.on = false
    },
    [],
  )

  return (
    <>
      <OwnerFigure at={[HALL.x, HALL.floor, HALL.z]} height={FIGURE_H} spin={0.025} />
      <primitive object={rig.body} />
      <primitive object={rig.head} />
      <primitive object={rig.wheel} />
    </>
  )
}
