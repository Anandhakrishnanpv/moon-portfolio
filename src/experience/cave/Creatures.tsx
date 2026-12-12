import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { asset } from '../../utils/asset'
import { view } from '../../systems/interaction/view'
import { HOMES, nextSpot, startSpot, type Home, type Keep } from './roam'
import { U0 } from './layout'

/**
 * The void creatures of the Deep: ten great long-tailed, many-legged things, three in the Heart Hall (~12 m tall)
 * and seven in the biggest open chambers (~7 m), that roam their homes slowly and never come for you — they walk
 * from spot to spot (roam.ts: every spot and the way to it checked against the rock), stop a while, and move off;
 * they keep away from the rover. Their own idle animation plays all the while (the model has only that clip).
 *
 * The model is "Void Creature" by Derrick Storm Bilodeau (sketchfab.com/derrick.storm), Sketchfab Standard
 * licence (credit in docs/ASSETS.md), supplied by the owner and built for the web by scripts/model-build.mjs
 * (public/models/creature/void-creature.glb). Its meshes, materials and textures are shared by all ten (each its
 * own skeleton); a creature out of the fog's reach is neither drawn nor animated. Loaded with the caves, dropped
 * with them.
 */
const URL = asset('models/creature/void-creature.glb')
/** The model's body centre (its own units, along its length: it faces −z, its tail trails to +z). */
const BODY_Z = 7
const DRAW_R = 150 // m (the cave air's fog: CaveWorld.tsx)
const SPEED = 1.1 // m/s at scale 0.45 (bigger ones stride a little faster)
const TURN = 0.4 // rad/s

interface Walker {
  home: Home
  obj: THREE.Group
  mixer: THREE.AnimationMixer
  x: number
  z: number
  yaw: number
  goal: [number, number] | null
  wait: number
  rand: () => number
  /** For QA: where it is (cave frame). */
  pos: [number, number, number]
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function Creatures() {
  const gltf = useGLTF(URL)
  const walkers = useMemo(() => {
    // the shared materials: a faint violet glow from within (the caves are dark), the textures as they come
    gltf.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (!m.isMesh) return
      const s = m.material as THREE.MeshStandardMaterial
      if (s.map && !s.emissiveMap) {
        s.emissiveMap = s.map
        s.emissive.setRGB(0.32, 0.22, 0.5)
      }
    })
    const starts: Keep[] = []
    return HOMES.map((home, i): Walker => {
      const rand = rng(0xc0ffee + i * 977)
      const obj = new THREE.Group()
      const model = cloneSkinned(gltf.scene) as THREE.Group
      model.scale.setScalar(home.scale)
      model.position.set(0, 0, -BODY_Z * home.scale)
      model.traverse((o) => {
        const m = o as THREE.SkinnedMesh
        if (!m.isMesh) return
        m.castShadow = false
        m.receiveShadow = false
        m.userData.noCollide = true
      })
      obj.add(model)
      obj.userData.noCollide = true
      const [x, z] = startSpot(home, rand, starts)
      starts.push([x, z, 2 * home.reach + 6])
      const mixer = new THREE.AnimationMixer(model)
      return { home, obj, mixer, x, z, yaw: rand() * Math.PI * 2, goal: null, wait: rand() * 6, rand, pos: [x, home.chamber.floor, z] }
    })
  }, [gltf])

  useEffect(() => {
    const clip = gltf.animations[0]
    for (const w of walkers) {
      const a = w.mixer.clipAction(clip)
      a.time = w.rand() * clip.duration // (out of step with each other)
      a.play()
      w.mixer.timeScale = 0.8 + w.rand() * 0.25
      w.mixer.update(0)
      // bounds for culling: their posed ones, padded (the legs and tail swing)
      w.obj.updateMatrixWorld(true)
      w.obj.traverse((o) => {
        const m = o as THREE.SkinnedMesh
        if (!m.isSkinnedMesh) return
        m.computeBoundingSphere()
        m.boundingSphere.radius *= 1.6
      })
    }
    if (import.meta.env.DEV) Object.assign(window, { __creatures: walkers })
    return () => {
      for (const w of walkers) w.mixer.stopAllAction()
    }
  }, [walkers, gltf])
  // (dropped with the caves: the model's buffers and textures freed, and out of the loader's cache)
  useEffect(
    () => () => {
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.geometry.dispose()
        const s = m.material as THREE.MeshStandardMaterial
        for (const t of [s.map, s.normalMap, s.roughnessMap, s.metalnessMap, s.emissiveMap]) t?.dispose()
        s.dispose()
      })
      useGLTF.clear(URL)
    },
    [gltf],
  )

  const cam = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1)
    cam.set(camera.position.x - U0[0], camera.position.y - U0[1], camera.position.z - U0[2])
    const rx = view.roverPos.x - U0[0],
      rz = view.roverPos.z - U0[2]
    for (const w of walkers) {
      const h = w.home
      // ── walk ──
      const roverD = Math.hypot(rx - w.x, rz - w.z)
      // (away from the rover, and from the others sharing its home and where they are headed)
      const keep = (): Keep[] => {
        const k: Keep[] = [[rx, rz, 18]]
        for (const o of walkers)
          if (o !== w && o.home.chamber === h.chamber) {
            k.push([o.x, o.z, h.reach + o.home.reach + 6])
            if (o.goal) k.push([o.goal[0], o.goal[1], h.reach + o.home.reach + 6])
          }
        return k
      }
      if (roverD < h.reach + 9 && !w.goal) w.goal = nextSpot(h, w.x, w.z, w.rand, keep()) // (shy: it moves off)
      if (w.goal) {
        const dx = w.goal[0] - w.x,
          dz = w.goal[1] - w.z
        const d = Math.hypot(dx, dz)
        const want = Math.atan2(-dx, -dz)
        let turn = want - w.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn))
        w.yaw += Math.sign(turn) * Math.min(Math.abs(turn), TURN * dt)
        const along = Math.max(0, Math.cos(turn)) ** 3 // (turns first, then walks)
        const v = SPEED * (h.scale / 0.45) ** 0.5 * along * Math.min(1, d / 3 + 0.25)
        w.x -= Math.sin(w.yaw) * v * dt
        w.z -= Math.cos(w.yaw) * v * dt
        if (d < 1.2) {
          w.goal = null
          w.wait = 3 + w.rand() * 8
        }
      } else {
        w.wait -= dt
        if (w.wait <= 0) {
          w.goal = nextSpot(h, w.x, w.z, w.rand, keep())
          if (!w.goal) w.wait = 2
        }
      }
      w.pos[0] = w.x
      w.pos[2] = w.z
      // ── draw and animate only what the fog leaves visible ──
      const far = Math.hypot(cam.x - w.x, cam.y - h.chamber.floor, cam.z - w.z) > DRAW_R + 20
      w.obj.visible = !far
      if (far) continue
      w.obj.position.set(w.x, h.chamber.floor, w.z)
      w.obj.rotation.y = w.yaw
      w.mixer.update(dt)
    }
  })

  return (
    <group userData={{ noCollide: true }}>
      {walkers.map((w, i) => (
        <primitive key={i} object={w.obj} />
      ))}
    </group>
  )
}
