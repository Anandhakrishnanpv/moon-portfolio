import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import { hullOf } from './city/cityKit'
import { wallSpot } from './fieldSpots'
import { measure, mergeKids, overHorizon, skipWhenHidden } from './horizon'
import { createKitMats } from './kit'
import { at, nodeOf } from './nest'
import { dressGroup } from './surface'
import { StaticColliders } from './StaticColliders'

/**
 * The Human Testing Chamber: where the Matron brings what she catches. A tilted table under a ring of lamps and three
 * jointed instruments; tanks with people in them, long drowned; suits hung from the roof, some not empty; a tray, a
 * drain, a wall of readouts still drawing a pulse that isn't anyone's.
 */
const V3 = THREE.Vector3
const TAU = Math.PI * 2
export const testing = { frame: null as null | { o: THREE.Vector3; up: THREE.Vector3; x: THREE.Vector3; z: THREE.Vector3 }, tools: 0, on: 0 }

/** Someone, in a suit. */
function person(suit: THREE.Material, glass: THREE.Material, dark: THREE.Material) {
  const g = new THREE.Group()
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    o.rotation.set(rx, 0, rz)
    g.add(o)
  }
  put(new THREE.CapsuleGeometry(0.2, 0.36, 6, 16), suit, 0, 1.18, 0)
  put(new THREE.BoxGeometry(0.36, 0.46, 0.18), suit, 0, 1.24, -0.22)
  put(new THREE.SphereGeometry(0.17, 24, 18), suit, 0, 1.62, 0)
  put(new THREE.SphereGeometry(0.15, 20, 14, 0, TAU, 0, 1.6), glass, 0, 1.62, 0.04, 1.45)
  put(new THREE.TorusGeometry(0.16, 0.03, 8, 24), dark, 0, 1.47, 0, Math.PI / 2)
  for (const s of [-1, 1]) {
    put(new THREE.CapsuleGeometry(0.075, 0.3, 4, 12), suit, s * 0.29, 1.26, 0.02, 0.1, s * 0.16)
    put(new THREE.CapsuleGeometry(0.066, 0.28, 4, 12), suit, s * 0.36, 0.92, 0.08, -0.35, s * 0.08)
    put(new THREE.SphereGeometry(0.07, 12, 8), dark, s * 0.39, 0.74, 0.14)
    put(new THREE.CapsuleGeometry(0.1, 0.32, 4, 12), suit, s * 0.12, 0.72, 0, 0.06, s * 0.03)
    put(new THREE.CapsuleGeometry(0.085, 0.3, 4, 12), suit, s * 0.13, 0.33, -0.03, 0.1)
    put(new THREE.BoxGeometry(0.15, 0.12, 0.3), dark, s * 0.13, 0.08, 0.04)
  }
  mergeKids(g)
  return g
}

export function TestingChamber() {
  const B = useMemo(() => {
    const mats = createKitMats()
    const uT = { value: 0 }
    const n = nodeOf('testing')
    const w = wallSpot('testing', 4.6, 4)
    const o = at(w.rho, w.th)
    const mid = at(n.rho, n.th)
    const up = o.clone().sub(CENTRE).normalize()
    // z: from her (at the wall) to the middle of the room
    const z = mid.clone().sub(o)
    z.addScaledVector(up, -z.dot(up)).normalize()
    const x = new V3().crossVectors(up, z)
    testing.frame = { o, up, x, z }
    const M = new THREE.Matrix4().makeBasis(x, up, z).setPosition(o)
    const root = new THREE.Group()
    root.applyMatrix4(M)
    const hulls: Float32Array[] = []
    const stain = new THREE.MeshStandardMaterial({ color: 0x1b0506, roughness: 0.22, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    const suit = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.85 })
    const visor = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.08, metalness: 0.6 })
    const water = new THREE.MeshStandardMaterial({ color: 0x35584a, roughness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, emissive: 0x0a1c14 })
    const leather = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.7 })
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 1.6), toneMapped: false })
    const own: THREE.Material[] = [stain, suit, visor, water, leather, lampM]
    const still = new THREE.Group()
    root.add(still)
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, into: THREE.Object3D = still) => {
      const q = new THREE.Mesh(geo, m)
      q.position.set(px, py, pz)
      q.rotation.set(rx, ry, rz)
      into.add(q)
      return q
    }
    const solid = (geo: THREE.BufferGeometry, px: number, py: number, pz: number) => hulls.push(hullOf(geo.translate(px, py, pz), M))
    // ── the table ──
    put(new THREE.CylinderGeometry(0.34, 0.55, 0.85, 8), mats.dark, 0, 0.42, 0)
    put(new THREE.BoxGeometry(1.1, 0.14, 2.5), mats.worn, 0, 0.94, 0, 0.06)
    put(new THREE.BoxGeometry(0.9, 0.08, 2.2), leather, 0, 1.03, 0, 0.06)
    for (const zz of [-0.72, 0.1, 0.8]) {
      put(new THREE.BoxGeometry(1.14, 0.03, 0.12), leather, 0, 1.15, zz)
      for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.08, 0.16, 0.16), mats.gold, s * 0.56, 1.06, zz)
    }
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.05, 0.1, 2.5), mats.metal, s * 0.58, 0.9, 0)
    put(new THREE.CircleGeometry(1.9, 40), stain, 0.3, 0.06, 0.5, -Math.PI / 2)
    put(new THREE.CircleGeometry(0.7, 30), stain, 1.9, 0.07, 1.6, -Math.PI / 2)
    put(new THREE.PlaneGeometry(0.34, 1.6), stain, 0.2, 1.08, 0.2, -Math.PI / 2 + 0.06)
    put(new THREE.TorusGeometry(0.34, 0.05, 6, 24), mats.metal, 1.5, 0.06, 0.2, Math.PI / 2)
    solid(new THREE.BoxGeometry(1.2, 1.1, 2.5), 0, 0.55, 0)
    // ── the ring of lamps ──
    put(new THREE.TorusGeometry(0.85, 0.1, 8, 40), mats.dark, 0, 3.75, 0.2, Math.PI / 2)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      put(new THREE.CylinderGeometry(0.13, 0.17, 0.12, 14), lampM, Math.cos(a) * 0.85, 3.66, 0.2 + Math.sin(a) * 0.85)
    }
    put(new THREE.CylinderGeometry(0.06, 0.06, 5, 8), mats.metal, 0, 6.2, 0.2)
    // ── the instruments: three jointed arms ──
    const arms = [0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + 0.5
      const base = new THREE.Group()
      base.position.set(Math.cos(a) * 0.45, 3.7, 0.2 + Math.sin(a) * 0.45)
      base.rotation.y = -a
      const u = new THREE.Group(),
        f = new THREE.Group()
      put(new THREE.SphereGeometry(0.12, 14, 10), mats.gold, 0, 0, 0, 0, 0, 0, base)
      put(new THREE.BoxGeometry(0.09, 0.95, 0.12).translate(0, -0.47, 0), mats.hull, 0, 0, 0, 0, 0, 0, u)
      put(new THREE.SphereGeometry(0.09, 12, 8), mats.dark, 0, -0.95, 0, 0, 0, 0, u)
      f.position.y = -0.95
      put(new THREE.BoxGeometry(0.06, 0.85, 0.08).translate(0, -0.42, 0), mats.metal, 0, 0, 0, 0, 0, 0, f)
      if (i === 0) put(new THREE.ConeGeometry(0.02, 0.6, 8).rotateX(Math.PI), mats.metal, 0, -1.1, 0, 0, 0, 0, f)
      let blade: THREE.Mesh | null = null
      if (i === 1) {
        blade = put(new THREE.CylinderGeometry(0.22, 0.22, 0.015, 24), mats.metal, 0, -0.9, 0, 0, 0, Math.PI / 2, f)
        for (let k = 0; k < 14; k++) put(new THREE.ConeGeometry(0.03, 0.07, 4).translate(0, 0.24, 0).rotateX((k / 14) * TAU), mats.metal, 0, 0, 0, 0, 0, Math.PI / 2, blade)
      }
      if (i === 2) for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.03, 0.34, 0.05), mats.gold, s * 0.06, -0.98, 0, 0, 0, s * 0.2, f)
      u.add(f)
      base.add(u)
      root.add(base)
      mergeKids(u)
      mergeKids(f)
      return { u, f, blade }
    })
    // ── the tray ──
    put(new THREE.BoxGeometry(0.7, 0.06, 0.5), mats.metal, 1.35, 1.0, -0.6)
    put(new THREE.CylinderGeometry(0.04, 0.05, 1.0, 8), mats.dark, 1.35, 0.5, -0.6)
    for (let i = 0; i < 7; i++) put(i % 2 ? new THREE.BoxGeometry(0.02, 0.015, 0.3) : new THREE.CylinderGeometry(0.012, 0.004, 0.34, 6).rotateX(Math.PI / 2), mats.metal, 1.1 + i * 0.08, 1.04, -0.6, 0, (i - 3) * 0.06)
    // ── tanks along one side ──
    const inside: THREE.Object3D[] = []
    for (let i = 0; i < 3; i++) {
      const tx = -3.4 - (i % 2) * 0.3,
        tz = -1.2 + i * 2.5
      put(new THREE.CylinderGeometry(0.85, 0.95, 0.5, 24), mats.dark, tx, 0.25, tz)
      put(new THREE.CylinderGeometry(0.72, 0.72, 2.5, 28, 1, true), mats.glass, tx, 1.75, tz)
      put(new THREE.CylinderGeometry(0.69, 0.69, 2.2, 28), water, tx, 1.6, tz)
      put(new THREE.CylinderGeometry(0.9, 0.8, 0.4, 24), mats.dark, tx, 3.2, tz)
      put(new THREE.TorusGeometry(0.8, 0.06, 6, 28), mats.gold, tx, 0.52, tz, Math.PI / 2)
      const b = person(suit, visor, leather)
      b.position.set(tx, 0.75, tz)
      b.rotation.set(0.2, Math.PI / 2 + i, 0.12 * (i - 1))
      b.scale.setScalar(0.95)
      root.add(b)
      inside.push(b)
      solid(new THREE.CylinderGeometry(0.95, 0.95, 3.3, 10), tx, 1.6, tz)
    }
    // ── hung from the roof ──
    const hung = [0, 1, 2, 3].map((i) => {
      const piv = new THREE.Group()
      piv.position.set(2.6 + (i % 2) * 1.1, 5.6, -1 + i * 1.7)
      put(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 5), mats.dark, 0, -1.1, 0, 0, 0, 0, piv)
      put(new THREE.TorusGeometry(0.12, 0.025, 6, 16, 4.4), mats.metal, 0, -2.25, 0, 0, 0, 0, piv)
      const b = person(suit, visor, leather)
      b.position.y = -4.15
      b.rotation.set(0.15, i * 1.4, 0)
      piv.add(b)
      root.add(piv)
      return piv
    })
    // ── the readouts ──
    const scr = new THREE.ShaderMaterial({
      uniforms: { uT },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; varying vec2 vU; void main(){ float x = vU.x * 3.0 - uT * 0.35; float f = fract(x); float y = 0.5 + 0.28 * exp(-pow((f - 0.5) * 26.0, 2.0)) - 0.16 * exp(-pow((f - 0.56) * 22.0, 2.0)) + 0.01 * sin(f * 40.0); float l = smoothstep(0.02, 0.0, abs(vU.y - y)); float s = 0.8 + 0.2 * sin(vU.y * 260.0); gl_FragColor = vec4((vec3(0.02, 0.035, 0.03) + vec3(0.35, 0.75, 0.5) * l) * s, 1.0); }`,
    })
    own.push(scr)
    for (let i = 0; i < 3; i++) {
      put(new THREE.BoxGeometry(1.3, 0.9, 0.2), mats.dark, -1.6 + i * 1.6, 2.6, -2.6, 0.15)
      put(new THREE.PlaneGeometry(1.15, 0.75), scr, -1.6 + i * 1.6, 2.6, -2.49, 0.15)
    }
    mergeKids(still)
    dressGroup(root)
    root.traverse((q) => ((q as THREE.Mesh).isMesh ? ((q.castShadow = !(((q as THREE.Mesh).material as THREE.Material).transparent)), (q.receiveShadow = true)) : 0))
    skipWhenHidden(root)
    const reach = measure(root, 2)
    return { root, hulls, arms, inside, hung, uT, lampM, own, mats, reach, o }
  }, [])
  useEffect(
    () => () => {
      B.root.traverse((q) => (q as THREE.Mesh).geometry?.dispose())
      for (const m of [...B.own, ...Object.values(B.mats)]) m.dispose()
      // (its place stays known: React may put the same room straight back)
    },
    [B],
  )
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime
    B.root.visible = cinema.inner > 0 && B.o.distanceTo(camera.position) < 55 && !(B.reach && overHorizon(camera.position, B.reach))
    if (!B.root.visible) return
    B.uT.value = t
    const k = testing.tools
    B.arms.forEach((a, i) => {
      const idle = Math.sin(t * 0.5 + i * 2) * 0.06
      a.u.rotation.z = 1.15 + idle - k * 0.85
      a.f.rotation.z = -2.3 - idle + k * (1.75 + 0.12 * Math.sin(t * 9 + i))
      if (a.blade) a.blade.rotation.x = t * (1 + 45 * k)
    })
    B.inside.forEach((b, i) => {
      b.position.y = 0.75 + 0.06 * Math.sin(t * 0.5 + i * 2)
      b.rotation.y += 0.0015 * Math.sin(t * 0.2 + i)
    })
    B.hung.forEach((b, i) => b.rotation.set(0.04 * Math.sin(t * 0.7 + i), 0, 0.05 * Math.sin(t * 0.53 + i * 1.7)))
    const f = Math.sin(t * 13) * Math.sin(t * 5.1) > 0.75 ? 0.25 : 1
    B.lampM.color.setRGB(1.5 * f, 1.6 * f, 1.5 * f)
  })
  return (
    <>
      <primitive object={B.root} />
      <StaticColliders hulls={B.hulls} />
    </>
  )
}
