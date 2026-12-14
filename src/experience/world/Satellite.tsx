import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from './planet'
import { useCave } from '../../stores/cave'
import { asset } from '../../utils/asset'

/**
 * Two relay satellites going round the moon (~28 m across their solar wings, a real one's size: SCALE), each on its own circular orbit over the landing point, so they come
 * over the horizon, cross the sky and set. One flies flat (its wings level with the ground below it, its dish down
 * to the moon); the other flies on edge (its wings standing up from the moon, like a wall turning through the
 * sky). Their orbits are at different heights, so they never meet.
 *
 * Lit as metal in sunlight should be over a black sky: the model's metal toned down (the scene's reflections are
 * black above the horizon, so full metal read as dark), a little cold fill on the shadow side (light off the moon
 * and Earth), and running lights on the wingtips and mast: red and green, and a white strobe.
 *
 * The model is "Space Satellite" by assetfactory (sketchfab.com/assetfactory), Sketchfab Standard licence (credit in
 * docs/ASSETS.md), supplied by the owner and built for the web by scripts/model-build.mjs
 * (public/models/satellite/satellite.glb: 7 500 triangles, 0.65 MB). Loaded after the landing (Experience.tsx).
 * Three draw calls a satellite: its two parts and its lights.
 */
const URL = asset('models/satellite/satellite.glb')
/**
 * Metres a model unit (the model: 4.06 across its wings, along z; 1.75 tall; its dish down, −y). 7: ~28 m across its
 * wings, a large real relay satellite's size (owner, 2026-12-14: "make it as the actual size"; it was 285 m, before
 * that 570 m) — a small bright shape crossing the sky, its running lights the easiest to see.
 */
const SCALE = 7

interface Orbit {
  /** Its radius (m from the moon's centre), seconds a turn, phase, and the plane's normal. */
  r: number
  period: number
  phase: number
  n: THREE.Vector3
  /** Wings level (horizontal) or standing up from the moon (vertical). */
  attitude: 'horizontal' | 'vertical'
}
/** Both planes pass through the landing point's pole (+y), turned apart, so both cross the sky over the start. */
const ORBITS: Orbit[] = [
  { r: PLANET_R + 720, period: 320, phase: 0.6, n: new THREE.Vector3(1, 0, 0.6).normalize(), attitude: 'horizontal' },
  { r: PLANET_R + 1100, period: 430, phase: 3.4, n: new THREE.Vector3(-0.5, 0, 1).normalize(), attitude: 'vertical' },
]
const UP = new THREE.Vector3(0, 1, 0)

/** Where a satellite on orbit o is at time t (s), and which way it's going (unit), world space. */
function orbitAt(o: Orbit, t: number, out: THREE.Vector3, vel: THREE.Vector3) {
  const v = new THREE.Vector3().crossVectors(o.n, UP).normalize()
  const a = (t / o.period) * Math.PI * 2 + o.phase
  out.copy(CENTRE).addScaledVector(UP, Math.cos(a) * o.r).addScaledVector(v, Math.sin(a) * o.r)
  vel.copy(UP).multiplyScalar(-Math.sin(a)).addScaledVector(v, Math.cos(a)).normalize()
  return out
}

function tuneMaterial(m: THREE.MeshStandardMaterial) {
  // (the metal maps kept, scaled down: half metal, so the sunlit side shows its paint and foil, not a black mirror)
  m.metalness = 0.45
  m.roughness = 1
  m.envMapIntensity = 1.4
  // A faint cold fill on the side away from the Sun (moonlight and earthlight), from its own colour.
  if (m.map) m.emissiveMap = m.map
  m.emissive = new THREE.Color(0.07, 0.08, 0.1)
  m.needsUpdate = true
}

/** The running lights: red on the port wingtip, green on the starboard, a white strobe on the mast (model units). */
function lightsFor(box: THREE.Box3) {
  const g = new THREE.BufferGeometry()
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, box.min.z * 0.98, 0, 0, box.max.z * 0.98, 0, box.max.y * 0.95, 0, 0, box.min.y * 0.95, 0], 3),
  )
  g.setAttribute('color', new THREE.Float32BufferAttribute([3, 0.25, 0.2, 0.25, 3, 0.6, 3, 3, 3, 3, 3, 3], 3))
  const m = new THREE.PointsMaterial({
    size: 3.5,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  return new THREE.Points(g, m)
}

export function Satellite() {
  const gltf = useGLTF(URL)
  const groups = useRef<(THREE.Group | null)[]>([])
  const built = useMemo(() => {
    const root = gltf.scene
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = false
      m.receiveShadow = false
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) tuneMaterial(mat as THREE.MeshStandardMaterial)
    })
    // (its middle at the group's origin)
    const box = new THREE.Box3().setFromObject(root)
    root.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1)
    box.translate(root.position)
    return ORBITS.map((_, i) => ({ model: i === 0 ? root : root.clone(), lights: lightsFor(box) }))
  }, [gltf])
  useEffect(
    () => () => {
      for (const b of built) {
        b.lights.geometry.dispose()
        ;(b.lights.material as THREE.Material).dispose()
      }
    },
    [built],
  )
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __satellite: groups.current[0], __satellites: groups.current })
  }, [])
  const s = useMemo(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), x: new THREE.Vector3(), m: new THREE.Matrix4() }), [])
  useFrame(({ clock }) => {
    const below = useCave.getState().phase === 'below'
    const t = clock.elapsedTime
    ORBITS.forEach((o, i) => {
      const g = groups.current[i]
      if (!g) return
      // (under the rock in the caves: nothing of it to see)
      g.visible = !below
      if (below) return
      orbitAt(o, t, s.p, s.v)
      g.position.copy(s.p)
      // Its frame from the orbit alone (the same at any frame rate): forward along its way, the moon below it.
      s.r.copy(s.p).sub(CENTRE).normalize() // (up, away from the moon)
      s.x.crossVectors(s.r, s.v).normalize() // (across its way)
      // (the model's wings run along its z, its dish down −y) Flat: wings across its way, dish to the moon.
      // On edge: wings standing up from the moon, the dish to one side.
      if (o.attitude === 'horizontal') s.m.makeBasis(s.v.negate(), s.r, s.x)
      else s.m.makeBasis(s.v, s.x, s.r)
      g.quaternion.setFromRotationMatrix(s.m)
      // The lights: the wingtips blink once a second, the strobe a double flash every two.
      const k = (t + i * 0.37) % 2
      const blink = k % 1 < 0.12 ? 1 : 0.15
      const strobe = k < 0.06 || (k > 0.2 && k < 0.26) ? 1 : 0
      const col = built[i].lights.geometry.attributes.color as THREE.BufferAttribute
      col.setXYZ(0, 3 * blink, 0.25 * blink, 0.2 * blink)
      col.setXYZ(1, 0.25 * blink, 3 * blink, 0.6 * blink)
      col.setXYZ(2, 3 * strobe, 3 * strobe, 3 * strobe)
      col.setXYZ(3, 3 * strobe, 3 * strobe, 3 * strobe)
      col.needsUpdate = true
    })
  })
  return (
    <>
      {built.map((b, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)} userData={{ orbitKeep: true, noCollide: true }}>
          <group scale={SCALE}>
            <primitive object={b.model} />
            <primitive object={b.lights} />
          </group>
        </group>
      ))}
    </>
  )
}
