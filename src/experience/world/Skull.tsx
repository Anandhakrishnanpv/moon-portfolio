import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { CENTRE, groundHeight, PLANET_R } from './planet'
import { SHIP_FWD, SHIP_RIGHT, SHIP_UP, SKULL_AT } from './shipPlace'
import { GPU } from '../../app/gpu'
import { asset } from '../../utils/asset'

/**
 * The hover bike's rider: a giant to fit a 140 m craft, long dead. His skull lies a third buried just past the
 * craft's tail (shipPlace.ts), ~16 m long and ~11 m high, turned to look back along the approach from the Skills
 * station, tipped onto one cheek and nosed down as it settled.
 *
 * The model is "Crime Scene Skull" by Mirko Westermeier (sketchfab.com/memowe), CC BY 4.0 (credit in
 * docs/ASSETS.md), supplied by the owner: converted from specular-glossiness to metal-roughness and built for the
 * web (scripts/model-build.mjs; all its triangles, both textures as WebP; 37.9 MB → 4.6 MB). It loads after the
 * reveal (Starship.tsx mounts it in Later); its collider is there from the start.
 */
const URL = asset('models/skull/skull.glb')
/** The model's bounds (its own units: up +y; its length along x). */
const MODEL = { min: new THREE.Vector3(-0.43, -0.02, -0.32), max: new THREE.Vector3(0.47, 0.59, 0.32) }
const LENGTH = 16 // m, back of the cranium to the teeth
const K = LENGTH / (MODEL.max.x - MODEL.min.x)
const HEIGHT = (MODEL.max.y - MODEL.min.y) * K
/** Its attitude: a turn about the ground's up (toward the approach), then tipped onto a cheek and nosed down. */
const YAW = 0.55,
  ROLL = 0.22,
  PITCH = -0.12

/** The skull's frame on the ground: x along the craft's right (toward the station), y up, z along its length. */
const FRAME = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(SHIP_RIGHT, SHIP_UP, SHIP_FWD))
const ATTITUDE = FRAME.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(PITCH, YAW, ROLL, 'YXZ')))

/** The mean ground height under its footprint, in its frame (y), so a third of it is under on average. */
function meanGround() {
  const toLocal = FRAME.clone().invert()
  let sum = 0,
    n = 0
  for (const x of [-0.4, 0, 0.4])
    for (const z of [-0.4, 0, 0.4]) {
      const w = SKULL_AT.clone().addScaledVector(SHIP_RIGHT, x * LENGTH).addScaledVector(SHIP_FWD, z * LENGTH)
      const d = w.clone().sub(CENTRE).normalize()
      sum += CENTRE.clone().addScaledVector(d, PLANET_R + groundHeight(w)).sub(SKULL_AT).applyQuaternion(toLocal).y
      n++
    }
  return sum / n
}
/** Its base (the model's lowest point) a third of its height below the ground. */
const BASE = meanGround() - HEIGHT / 3

export function SkullModel() {
  const gltf = useGLTF(URL)
  const { root, mats } = useMemo(() => {
    const root = gltf.scene
    const mats: THREE.Material[] = []
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      // Bone, dry and dusty: its own colour and normal maps on a plain rough surface (the converted model came
      // with no specular map, and a mirror-smooth roughness of 0).
      const src = m.material as THREE.MeshStandardMaterial
      const mat = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: 0.82, metalness: 0 })
      for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = GPU.dedicated ? 8 : 4
      m.material = mat
      mats.push(mat)
      m.castShadow = false // (a third buried: its shadow adds little, and the shadow pass is not cheap)
      m.receiveShadow = true
    })
    return { root, mats }
  }, [gltf])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const cx = (MODEL.min.x + MODEL.max.x) / 2,
    cz = (MODEL.min.z + MODEL.max.z) / 2
  return (
    <group position={SKULL_AT} quaternion={ATTITUDE}>
      <group position={[0, BASE, 0]} scale={K}>
        <primitive object={root} position={[-cx, -MODEL.min.y, -cz]} />
      </group>
    </group>
  )
}

/** Solid: the part above ground (a box round it, in its turned frame). */
export function SkullCollider() {
  const h = HEIGHT + BASE // (its top above the ground's mean)
  return (
    <RigidBody type="fixed" colliders={false} position={SKULL_AT.toArray()} quaternion={ATTITUDE.toArray() as [number, number, number, number]}>
      <CuboidCollider args={[LENGTH * 0.42, Math.max(1, h / 2), (MODEL.max.z - MODEL.min.z) * K * 0.42]} position={[0, h / 2 - 0.5, 0]} />
    </RigidBody>
  )
}
