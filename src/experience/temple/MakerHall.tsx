import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { HALL, TUNNELS, U0 } from '../cave/layout'
import { useRapier } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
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
 * Drawn in the caves' frame (inside CaveWorld's group at U0). Instanced: near ones as body, head and wheel (the
 * head looks up), further ones as the coarse copy — four draw calls for the crowd. Measured (GTX 1650): the Hall
 * full ~1 ms more than empty.
 */
const URL = asset('models/worker/worker.glb')
const FAR_URL = asset('models/worker/worker-far.glb')
/** Nearer than this to the camera, body, head and wheel, each posed; further, one coarse copy (as on the surface). */
// (14 m at first: the coarse copies, faceless grey wedges, showed plainly round the rover — owner: "a glitch in the
// models", 2026-12-14. Past 30 m they are small enough not to read.)
const NEAR_DRAW = 30
const FIGURE_H = 38
const N = 200
const BASE = 1.15
const RED = new THREE.Color(1.0, 0.08, 0.06).multiplyScalar(3.2)

/** Where the tunnels come into the Hall (unit directions from its middle, on the floor). */
const MOUTHS = TUNNELS.filter((t) => t.a === HALL.id || t.b === HALL.id).map((t) => {
  const e = t.a === HALL.id ? t.path[0] : t.path[t.path.length - 1]
  const x = e[0] - HALL.x,
    z = e[2] - HALL.z
  const l = Math.hypot(x, z)
  return [x / l, z / l] as const
})
/** Half-width (m) of the aisle kept clear from each tunnel's mouth to the middle (the way in: owner, 2026-12-14). */
const AISLE = 4.5

/** The places in the rings: inner first, ~2.3 m apart, from 12 m out towards the walls, the aisles left clear. */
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
      if (MOUTHS.some(([mx, mz]) => x * mx + z * mz > 0 && Math.abs(x * mz - z * mx) < AISLE)) continue
      out.push({ x, z, yaw: Math.atan2(-x, -z), ring, size: 0.5 + ((out.length * 0.618) % 1) * 0.12, home: out.length % VILLAGES.length })
    }
    r += 2.6
    ring++
  }
  return out
}

/** One worshipper's colours: its village's on its body, red in its eyes. */
function paint(
  team: THREE.InstancedBufferAttribute,
  light: THREE.InstancedBufferAttribute,
  mood: THREE.InstancedBufferAttribute,
  k: number,
  c: THREE.Color,
  i: number,
) {
  ;(team.array as Float32Array).set([c.r, c.g, c.b, (i * 0.618) % 1], k * 4)
  ;(light.array as Float32Array).set([RED.r, RED.g, RED.b, 1], k * 4)
  ;(mood.array as Float32Array)[k * 2] = MOOD.red
}

export function MakerHall() {
  const gltf = useGLTF(URL)
  const farG = useGLTF(FAR_URL)
  const rig = useMemo(() => {
    const near = buildWorker(gltf.scene)
    const farGeo = buildWorker(farG.scene, { far: true }).body
    const mat = workerMaterial({ moods: true })
    const attr = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage)
    const team = attr(4),
      light = attr(4),
      mood = attr(2)
    const fTeam = attr(4),
      fLight = attr(4),
      fMood = attr(2)
    const mk = (g: THREE.BufferGeometry, far = false) => {
      const m = instanced(g, mat, N, far ? fTeam : team, far ? fLight : light, false)
      m.geometry.setAttribute('aMood', far ? fMood : mood)
      m.frustumCulled = false
      m.userData.noCollide = true
      return m
    }
    const places = rings()
    const cols = places.map((p) => new THREE.Color(VILLAGES[p.home].colour))
    return {
      near,
      mat,
      body: mk(near.body),
      head: mk(near.head),
      wheel: mk(near.wheel),
      far: mk(farGeo, true),
      places,
      cols,
      team,
      light,
      mood,
      fTeam,
      fLight,
      fMood,
    }
  }, [gltf, farG])
  useEffect(
    () => () => {
      for (const m of [rig.body, rig.head, rig.wheel, rig.far]) {
        m.geometry.dispose()
        m.dispose()
      }
      rig.mat.dispose()
    },
    [rig],
  )
  const t = useMemo(
    () => ({
      M: new THREE.Matrix4(),
      B: new THREE.Matrix4(),
      X: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      p: new THREE.Vector3(),
      s: new THREE.Vector3(),
      Y: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  // Solid at night: an upright cylinder per worshipper, on while they're there (the rover stopped by them, not driving
  // through: owner, 2026-12-14). Fixed: they bow in place.
  const { world, rapier } = useRapier()
  const cols = useMemo(() => ({ list: [] as RAPIER.Collider[], on: -1 }), [])
  useEffect(() => {
    const body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
    cols.list = rig.places.map((p) => {
      const sz = BASE * p.size
      const d = rapier.ColliderDesc.cylinder(0.55 * sz, 0.42 * sz).setTranslation(U0[0] + HALL.x + p.x, U0[1] + HALL.floor + 0.55 * sz, U0[2] + HALL.z + p.z)
      const c = world.createCollider(d, body)
      c.setEnabled(false)
      return c
    })
    // and the figure's feet: you drive up to them, not into the hologram's legs
    world.createCollider(rapier.ColliderDesc.cylinder(2, 6.5).setTranslation(U0[0] + HALL.x, U0[1] + HALL.floor + 2, U0[2] + HALL.z), body)
    cols.on = -1
    return () => {
      if (world.getRigidBody(body.handle)) world.removeRigidBody(body)
      cols.list = []
    }
  }, [world, rapier, rig, cols])

  useFrame(({ clock: c, camera }) => {
    const n = Math.min(hallCount(clock.t), rig.places.length)
    if (n !== cols.on && cols.list.length) {
      cols.list.forEach((col, i) => col.setEnabled(i < n))
      cols.on = n
    }
    const time = c.elapsedTime
    const { axle, neck } = rig.near
    // (the camera in the caves' frame)
    const cx = camera.position.x - U0[0],
      cy = camera.position.y - U0[1],
      cz = camera.position.z - U0[2]
    let nn = 0,
      nf = 0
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
      const col = rig.cols[i]
      if (Math.hypot(HALL.x + p.x - cx, HALL.floor + 1 - cy, HALL.z + p.z - cz) < NEAR_DRAW) {
        const k = nn++
        rig.body.setMatrixAt(k, t.M)
        rig.wheel.setMatrixAt(k, t.B.copy(t.M).multiply(t.X.makeTranslation(axle.x, axle.y, axle.z)))
        // between bows they look up at the figure
        rig.head.setMatrixAt(
          k,
          t.B.copy(t.M)
            .multiply(t.X.makeTranslation(neck.x, neck.y, neck.z))
            .multiply(t.X.makeRotationX(-0.5 * (1 - bow) + 0.4 * bow)),
        )
        paint(rig.team, rig.light, rig.mood, k, col, i)
      } else {
        const k = nf++
        rig.far.setMatrixAt(k, t.M)
        paint(rig.fTeam, rig.fLight, rig.fMood, k, col, i)
      }
    }
    for (const m of [rig.body, rig.head, rig.wheel]) {
      m.count = nn
      m.instanceMatrix.needsUpdate = true
    }
    rig.far.count = nf
    rig.far.instanceMatrix.needsUpdate = true
    for (const a of [rig.team, rig.light, rig.mood, rig.fTeam, rig.fLight, rig.fMood]) a.needsUpdate = true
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
      <primitive object={rig.far} />
    </>
  )
}
