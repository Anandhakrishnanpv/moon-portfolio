import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { ChunkMesh } from './build'
import { CHUNK, NEAR_R } from './consts'
import { caveGlowMaterial, caveRockMaterial } from './caveMaterial'
import { CHAMBERS, CRACK_PAD, LIFT_PAD, U0 } from './layout'
import { useCave } from '../../stores/cave'
import { Heart } from './Heart'
import { OwnerFigure } from './OwnerFigure'
import { HoloMachine } from './HoloMachine'
import { Keystones } from './Keystones'
import { WallArrows } from './WallArrows'
import { MythSets } from './MythSets'
import { MakerHall } from '../temple/MakerHall'
import '../../systems/audio/hallChant'

/**
 * The caves (docs/CAVES.md): loaded only when the player goes down (Experience.tsx mounts this lazily from
 * the lift's start to its return, and drops it — geometry, colliders and all — once they're back up).
 *
 * Built in workers (build.ts, a few at once), chunk by chunk: each chunk's rock a mesh (and its collider:
 * a triangle mesh, the rover's ground and walls), its glowing things a second, unlit mesh. Chunks past
 * the fog's reach are left undrawn.
 */
const DRAW_R = 150 // m: past this the cave air's fog has swallowed everything (world/Lighting.tsx)

export default function CaveWorld() {
  const { world, rapier } = useRapier()
  const group = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const compiled = useRef(false)
  const pending = useRef<{ key: [number, number, number]; chunk: ChunkMesh | null }[]>([])
  const drain = useRef<null | (() => void)>(null)
  const mats = useMemo(() => ({ rock: caveRockMaterial(), glow: caveGlowMaterial() }), [])
  const chunks = useRef<{ mesh: THREE.Group; c: THREE.Vector3; fresh: number; col: ChunkMesh['rock'] | null }[]>([])
  const addCollider = useRef<null | ((r: ChunkMesh['rock']) => void)>(null)

  useEffect(() => {
    const g = group.current!
    const w = world as unknown as RAPIER.World
    const R = rapier as typeof RAPIER
    const body = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(U0[0], U0[1], U0[2]))
    // (how many chunks in all: the workers make the list and say — until then, unknown)
    let left = Infinity
    let total = 0
    // (the lift lands once the chunks near its pad are in — `near` of them, nearest first — the rest stream in after)
    let near = Infinity
    let nearIn = 0
    const pad = useCave.getState().gate === 'crack' ? CRACK_PAD : LIFT_PAD
    const isNear = (k: [number, number, number]) =>
      ((k[0] + 0.5) * CHUNK - pad.x) ** 2 + ((k[1] + 0.5) * CHUNK - pad.y) ** 2 + ((k[2] + 0.5) * CHUNK - pad.z) ** 2 < NEAR_R * NEAR_R
    useCave.setState({ built: 0, ready: false })
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))
    const workers: Worker[] = []
    const geos: THREE.BufferGeometry[] = []
    let alive = true
    const add = (c: ChunkMesh) => {
      const cg = new THREE.Group()
      const rock = new THREE.BufferGeometry()
      rock.setAttribute('position', new THREE.BufferAttribute(c.rock.pos, 3))
      rock.setAttribute('normal', new THREE.BufferAttribute(c.rock.nrm, 3))
      rock.setAttribute('bake', new THREE.BufferAttribute(c.rock.bake, 3, true))
      rock.setIndex(new THREE.BufferAttribute(c.rock.idx, 1))
      rock.computeBoundingSphere()
      geos.push(rock)
      const rm = new THREE.Mesh(rock, mats.rock)
      rm.matrixAutoUpdate = false
      rm.userData.noCollide = true // (its own collider below: physics/AutoColliders.tsx leaves it alone)
      cg.add(rm)
      if (c.glow) {
        const gl = new THREE.BufferGeometry()
        gl.setAttribute('position', new THREE.BufferAttribute(c.glow.pos, 3))
        gl.setAttribute('color', new THREE.BufferAttribute(c.glow.col, 3, true))
        gl.setIndex(new THREE.BufferAttribute(c.glow.idx, 1))
        gl.computeBoundingSphere()
        geos.push(gl)
        const gm = new THREE.Mesh(gl, mats.glow)
        gm.matrixAutoUpdate = false
        cg.add(gm)
      }
      cg.matrixAutoUpdate = false
      g.add(cg)
      cg.updateMatrixWorld(true)
      const ctr = new THREE.Vector3((c.key[0] + 0.5) * CHUNK, (c.key[1] + 0.5) * CHUNK, (c.key[2] + 0.5) * CHUNK)
      chunks.current.push({ mesh: cg, c: ctr, fresh: 2, col: c.rock })
    }
    for (let i = 0; i < n; i++) {
      const wk = new Worker(new URL('./cave.worker.ts', import.meta.url), { type: 'module' })
      workers.push(wk)
      wk.onmessage = (e: MessageEvent<{ done?: boolean; total?: number; near?: number; key?: [number, number, number]; chunk?: ChunkMesh; empty?: boolean }>) => {
        if (!alive) return
        if (e.data.done) return wk.terminate()
        if (e.data.total !== undefined) {
          if (!total) {
            left = total = e.data.total
            near = e.data.near ?? total
          }
          return
        }
        // (queued: set up a few at a time each frame, never all in one stall — useFrame below)
        pending.current.push({ key: e.data.key!, chunk: e.data.chunk ?? null })
      }
      wk.postMessage({ i, n, gate: useCave.getState().gate })
    }
    // (a chunk's collider is made when the camera comes near it, one a frame: a trimesh's tree is tens of ms)
    addCollider.current = (r) => {
      w.createCollider(R.ColliderDesc.trimesh(r.pos, r.idx).setFriction(0.9), body)
    }
    // Each frame: chunks set up (meshes, colliders) within a small time budget, so the ride down never stalls.
    drain.current = () => {
      const t0 = performance.now()
      while (pending.current.length && performance.now() - t0 < 4) {
        const c = pending.current.shift()!
        if (c.chunk) add(c.chunk)
        if (isNear(c.key)) nearIn++
        left--
      }
      if (total) {
        const ready = nearIn >= near || left === 0
        const st = useCave.getState()
        const built = Math.min(1, nearIn / Math.max(1, near))
        if (st.ready !== ready || Math.abs(st.built - built) > 0.01) useCave.setState({ built, ready })
      }
    }
    if (import.meta.env.DEV) Object.assign(window, { __cave: { group: g, chunks } })
    return () => {
      alive = false
      drain.current = null
      addCollider.current = null
      pending.current = []
      for (const wk of workers) wk.terminate()
      for (const geo of geos) geo.dispose()
      for (const { mesh } of chunks.current) g.remove(mesh)
      chunks.current = []
      if (w.getRigidBody(body.handle)) w.removeRigidBody(body)
      useCave.setState({ built: 0, ready: false })
    }
  }, [world, rapier, mats])
  useEffect(
    () => () => {
      mats.rock.dispose()
      mats.glow.dispose()
    },
    [mats],
  )

  // Only what the fog leaves visible is drawn.
  const cam = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    if (pending.current.length) drain.current?.()
    cam.copy(camera.position).sub(U0v)
    const r2 = (DRAW_R + CHUNK) ** 2
    // (a chunk just set up is drawn for its first frames, in view or not: its buffers go to the graphics card then,
    // a few at a time while the lift comes down, not in a stall the first time it comes into view)
    const st = useCave.getState()
    // (and every material compiled while the lift comes down — the Heart's, the pools' — not on first sight)
    if (st.phase === 'down' && st.ready && !compiled.current && group.current) {
      compiled.current = true
      // (in the background: KHR_parallel_shader_compile where there is one — a synchronous compile froze the ride)
      // (everything, hidden or not: the compile walks only what's visible, and what came into view after crossing —
      // a far set, a pool — compiled there and then, a 0.4 s hitch)
      const hid: THREE.Object3D[] = []
      group.current.traverse((o) => {
        if (!o.visible) {
          hid.push(o)
          o.visible = true
        }
      })
      void gl.compileAsync(group.current, camera, scene)
      for (const o of hid) o.visible = false
    }
    let made = false
    const near2 = (CHUNK * 2.6) ** 2
    for (const ch of chunks.current) {
      if (ch.col && !made && addCollider.current && ch.c.distanceToSquared(cam) < near2) {
        addCollider.current(ch.col)
        ch.col = null
        made = true
      }
      const fresh = ch.fresh > 0
      if (fresh) ch.fresh--
      ch.mesh.visible = fresh || ch.c.distanceToSquared(cam) < r2
      for (const m of ch.mesh.children) m.frustumCulled = !fresh
    }
  })

  return (
    <group ref={group} position={U0} userData={{ cave: true }}>
      <Heart />
      <OwnerFigure />
      <HoloMachine />
      <Keystones />
      <WallArrows />
      <MythSets />
      <Suspense fallback={null}>
        <MakerHall />
      </Suspense>
      {CHAMBERS.filter((c) => c.kind === 'lake').map((c) => (
        <Pool key={c.id} x={c.x} y={c.floor} z={c.z} r={Math.min(c.rx, c.rz) * 0.55} />
      ))}
    </group>
  )
}
const U0v = new THREE.Vector3(...U0)

/** Still water on a lake chamber's floor: a dark, glassy sheet a hand deep (the rover wades it). */
function Pool({ x, y, z, r }: { x: number; y: number; z: number; r: number }) {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48),
      new THREE.MeshStandardMaterial({ color: 0x050b12, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.88 }),
    )
    m.rotation.x = -Math.PI / 2
    m.userData.noCollide = true
    return m
  }, [r])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
    [mesh],
  )
  return <primitive object={mesh} position={[x, y + 0.22, z]} />
}
