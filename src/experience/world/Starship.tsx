import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { CENTRE, groundHeight, PLANET_R } from './planet'
import { SHIP_AT, SHIP_FWD, SHIP_LENGTH, SHIP_QUAT, SHIP_RIGHT } from './shipPlace'
import { GPU } from '../../app/gpu'
import { asset } from '../../utils/asset'
import { Later } from '../Later'
import { SkullCollider, SkullModel } from './Skull'
import { flag } from '../../stores/profileFlags'

/**
 * The one starship on the moon: "The Rocket", a colossal hover bike, ~140 m nose to tail and ~40 m high, hovering
 * beside the Skills station (shipPlace.ts) with its own idle animation on a loop (the intake fans turn, the wings
 * and flaps work, the whole craft bobs).
 *
 * The model is "Hover bike - The Rocket" by TuppsM (sketchfab.com/TuppsM), CC BY 4.0 (credit in docs/ASSETS.md),
 * supplied by the owner and built for the web by scripts/model-build.mjs (public/models/starship/hover-bike.glb:
 * all its meshes and textures, as WebP, and its animation; 39 MB → 2 MB). It loads after the reveal (Later), off
 * the first load; its colliders are there from the start.
 *
 * Ship frame: +z nose, +y up, +x starboard (right); y = 0 is the ground under its centre; metres.
 */
const URL = asset('models/starship/hover-bike.glb')
/** The model's bounds (its own units: nose +x, up +y). */
const MODEL = { min: new THREE.Vector3(-402, 17, -207), max: new THREE.Vector3(444, 262, 207), body: 115 }
/** Metres a model unit. */
const K = SHIP_LENGTH / (MODEL.max.x - MODEL.min.x)
const HALF_W = MODEL.body * K
const HEIGHT = (MODEL.max.y - MODEL.min.y) * K
/** Clearance under its belly over the highest ground beneath it (m). */
const HOVER = 8
/** How fast its idle animation runs (the clip is a 2 s loop: a little slower, for a craft this size). */
const ANIM_SPEED = 0.6

/** The highest ground under the craft's footprint, in the ship's frame (y). */
function groundTop() {
  const toShip = SHIP_QUAT.clone().invert()
  let top = -Infinity
  for (let z = -SHIP_LENGTH / 2; z <= SHIP_LENGTH / 2; z += 10)
    for (const x of [-HALF_W, 0, HALF_W]) {
      const w = SHIP_AT.clone().addScaledVector(SHIP_RIGHT, x).addScaledVector(SHIP_FWD, z)
      const d = w.clone().sub(CENTRE).normalize()
      const gp = CENTRE.clone().addScaledVector(d, PLANET_R + groundHeight(w))
      top = Math.max(top, gp.sub(SHIP_AT).applyQuaternion(toShip).y)
    }
  return top
}
/** The belly's height in the ship's frame. */
const BELLY = groundTop() + HOVER

function HoverBike() {
  const gltf = useGLTF(URL)
  const model = useMemo(() => {
    const root = gltf.scene
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      m.receiveShadow = true
      // (culled by bounds padded half again: the animated parts' own are their rest pose, and they swing a little.
      // Never culled, every part was drawn in every shadow-map pass too, ~2 ms at 1080p on the GTX 1650.)
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
      m.geometry.boundingSphere!.radius *= 1.5
      const s = m.material as THREE.MeshStandardMaterial
      for (const t of [s.map, s.emissiveMap, s.normalMap, s.roughnessMap, s.metalnessMap, s.aoMap]) if (t) t.anisotropy = GPU.dedicated ? 8 : 4
    })
    return root
  }, [gltf])
  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model])
  useEffect(() => {
    for (const clip of gltf.animations) mixer.clipAction(clip).play()
    mixer.timeScale = ANIM_SPEED
    return () => void mixer.stopAllAction()
  }, [mixer, gltf])
  useFrame((_, dt) => mixer.update(Math.min(dt, 0.1)))
  // Nose (model +x) to the ship's +z; its belly at BELLY, centred on the ship's axis.
  const cx = (MODEL.min.x + MODEL.max.x) / 2
  return (
    <group position={[0, BELLY, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <group scale={K} position={[-cx * K, -MODEL.min.y * K, 0]}>
        <primitive object={model} />
      </group>
    </group>
  )
}

export function Starship() {
  return (
    <>
      <group position={SHIP_AT} quaternion={SHIP_QUAT}>
        <Later delay={500}>
          <HoverBike />
        </Later>
      </group>
      {/* Its giant rider's skull, a third buried past its tail (Skull.tsx). */}
      {!flag('noskull') && (
        <Later delay={900}>
          <SkullModel />
        </Later>
      )}
      <SkullCollider />
      {/* Solid: the body, nose to tail (it hovers: the ground under it stays open). Given its world place itself. */}
      <RigidBody type="fixed" colliders={false} position={SHIP_AT.toArray()} quaternion={SHIP_QUAT.toArray() as [number, number, number, number]}>
        <CuboidCollider args={[HALF_W * 0.8, HEIGHT * 0.32, SHIP_LENGTH * 0.42]} position={[0, BELLY + HEIGHT * 0.35, 0.05 * SHIP_LENGTH]} />
      </RigidBody>
    </>
  )
}
