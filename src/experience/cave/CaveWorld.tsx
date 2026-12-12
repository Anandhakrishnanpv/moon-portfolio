import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { chunkList, CHUNK, type ChunkKey, type ChunkMesh } from './build'
import { caveGlowMaterial, caveRockMaterial } from './caveMaterial'
import { CHAMBERS, LIFT_PAD, U0 } from './layout'
import { useCave } from '../../stores/cave'
import { Heart } from './Heart'
import { OwnerFigure } from './OwnerFigure'
import { Creatures } from './Creatures'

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
  const mats = useMemo(() => ({ rock: caveRockMaterial(), glow: caveGlowMaterial() }), [])
  const chunks = useRef<{ mesh: THREE.Group; c: THREE.Vector3 }[]>([])

  useEffect(() => {
    const g = group.current!
    const w = world as unknown as RAPIER.World
    const R = rapier as typeof RAPIER
    const body = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(U0[0], U0[1], U0[2]))
    const list = chunkList()
    let left = list.length
    useCave.setState({ built: 0, ready: false })
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))
    const workers: Worker[] = []
    // (the nearest the arrival first, so the first view is there soonest)
    const d2 = (k: ChunkKey) => ((k[0] + 0.5) * CHUNK - LIFT_PAD.x) ** 2 + ((k[1] + 0.5) * CHUNK - LIFT_PAD.y) ** 2 + ((k[2] + 0.5) * CHUNK - LIFT_PAD.z) ** 2
    list.sort((a, b) => d2(a) - d2(b))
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
      chunks.current.push({ mesh: cg, c: ctr })
      w.createCollider(R.ColliderDesc.trimesh(c.rock.pos, c.rock.idx).setFriction(0.9), body)
    }
    for (let i = 0; i < n; i++) {
      const wk = new Worker(new URL('./cave.worker.ts', import.meta.url), { type: 'module' })
      workers.push(wk)
      wk.onmessage = (e: MessageEvent<{ done?: boolean; key?: ChunkKey; chunk?: ChunkMesh; empty?: boolean }>) => {
        if (!alive) return
        if (e.data.done) return wk.terminate()
        if (e.data.chunk) add(e.data.chunk)
        left--
        useCave.setState({ built: 1 - left / list.length, ready: left === 0 })
      }
      wk.postMessage({ keys: list.filter((_, j) => j % n === i) })
    }
    if (import.meta.env.DEV) Object.assign(window, { __cave: { group: g, chunks } })
    return () => {
      alive = false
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
    cam.copy(camera.position).sub(U0v)
    const r2 = (DRAW_R + CHUNK) ** 2
    // (while the lift is still coming down, under the black, every chunk is drawn, whether in view or not:
    // its buffers go to the graphics card then, not in a stall the first time it comes into view)
    const st = useCave.getState()
    const warm = st.phase === 'down'
    // (and every material compiled then — the Heart's, the pools' — not on first sight)
    if (warm && st.ready && !compiled.current && group.current) {
      compiled.current = true
      gl.compile(group.current, camera, scene)
    }
    for (const ch of chunks.current) {
      ch.mesh.visible = warm || ch.c.distanceToSquared(cam) < r2
      for (const m of ch.mesh.children) m.frustumCulled = !warm
    }
  })

  return (
    <group ref={group} position={U0} userData={{ cave: true }}>
      <Heart />
      <OwnerFigure />
      {/* (its model loads while the lift comes down; the rest of the caves never wait for it) */}
      <Suspense fallback={null}>
        <Creatures />
      </Suspense>
      <Lift />
      {CHAMBERS.filter((c) => c.kind === 'lake').map((c) => (
        <Pool key={c.id} x={c.x} y={c.floor} z={c.z} r={Math.min(c.rx, c.rz) * 0.55} />
      ))}
    </group>
  )
}
const U0v = new THREE.Vector3(...U0)

/** The lift's pad at the Shaft Foot: a steel ring set into the floor, its amber running lights. */
function Lift() {
  const { ring, disc } = useMemo(() => {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(LIFT_PAD.r, LIFT_PAD.r, 0.3, 40),
      new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.45, metalness: 0.85 }),
    )
    const ring = new THREE.Mesh(new THREE.TorusGeometry(LIFT_PAD.r - 0.25, 0.07, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.8, 0.2) }))
    ring.rotation.x = Math.PI / 2
    return { ring, disc }
  }, [])
  useEffect(
    () => () => {
      for (const m of [ring, disc]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    },
    [ring, disc],
  )
  useFrame(({ clock }) => {
    const on = useCave.getState().onLift
    const k = 0.6 + 0.4 * Math.sin(clock.elapsedTime * (on > 0 ? 9 : 2))
    ;(ring.material as THREE.MeshBasicMaterial).color.setRGB(1.6 * k, 0.8 * k, 0.2 * k)
  })
  return (
    <group position={[LIFT_PAD.x, LIFT_PAD.y - 0.06, LIFT_PAD.z]}>
      <primitive object={disc} />
      <primitive object={ring} position={[0, 0.16, 0]} />
    </group>
  )
}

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
