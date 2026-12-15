import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { CAVE_EAST, CAVE_SOUTH, CAVE_UP, dirOfLocal } from '../world/cavePlace'
import { heightAtDir, PLANET_R } from '../terrain/heightfield'
import { CENTRE } from '../world/planet'
import { caveRockMaterial } from './caveMaterial'
import { BAKE_SCALE, MOUTH_PAD_Z, SHAFT_R } from './consts'

/**
 * The cave's mouth, on the hidden crater's floor (the only part of the caves on the surface: the rest is
 * loaded when you go in — Experience.tsx). A low outcrop of the same dark rock as the caves, set against
 * the crater's north wall, an arch in its face, and inside, past where the sunlight reaches, nothing: the
 * dark of the shaft. Two expedition beacons blink amber either side. Drive in and the lift takes you down
 * (CaveDirector.tsx).
 *
 * Its frame: x east, y up, z south (the crater's), the origin on the ground at the crater-local point
 * MOUTH_AT. The arch faces south, toward the crater's middle.
 */
export const MOUTH_AT: [number, number] = [0, -10]
/** How far in (local −z) the lift takes you. */
export const MOUTH_TRIGGER_Z = -2.5

/** The mouth's frame in world space: origin and rotation. */
export function mouthFrame() {
  const d = new THREE.Vector3(...dirOfLocal(MOUTH_AT[0], MOUTH_AT[1]))
  const origin = d
    .clone()
    .multiplyScalar(PLANET_R + heightAtDir(d.x, d.y, d.z, 0.45))
    .add(CENTRE)
  const q = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(...CAVE_EAST), new THREE.Vector3(...CAVE_UP), new THREE.Vector3(...CAVE_SOUTH)),
  )
  return { origin, q }
}

// ── the outcrop: a small field meshed with surface nets (as the caves are: cave/build.ts) ──
const h3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function vn(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
    l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  )
}
const ell = (x: number, y: number, z: number, c: number[], r: number[]) => {
  const u = (x - c[0]) / r[0],
    v = (y - c[1]) / r[1],
    w = (z - c[2]) / r[2]
  const k0 = Math.sqrt(u * u + v * v + w * w),
    k1 = Math.sqrt((u / r[0]) ** 2 + (v / r[1]) ** 2 + (w / r[2]) ** 2)
  return (k0 * (k0 - 1)) / (k1 || 1)
}
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
/** Negative in the air, positive in the rock (`rock` inside is a distance, positive in the air: its negation). */
function mouthField(x: number, y: number, z: number) {
  let rock = ell(x, y, z, [0, 2.6, -7], [13, 9.5, 11])
  rock = smin(rock, ell(x, y, z, [-10, 1.4, -1.5], [6, 5, 6.5]), 3)
  rock = smin(rock, ell(x, y, z, [10, 1.8, -2], [6.5, 5.6, 7]), 3)
  rock = smin(rock, ell(x, y, z, [0, 4, -17], [13, 9, 7.5]), 3)
  rock +=
    (vn(x * 0.35, y * 0.35, z * 0.35) - 0.5) * 1.6 +
    (vn(x * 0.9 + 9, y * 0.9, z * 0.9) - 0.5) * 0.5 +
    Math.sin(y * 1.3 + vn(x * 0.2, y * 0.2, z * 0.2) * 4) * 0.2
  // the arch and its passage: an upright oval bore running in, under the ground at its floor
  const t = Math.max(-10, Math.min(9, z))
  const bx = x,
    by = (y - 2.1) * 0.78
  const bore = Math.hypot(bx, by, z - t) - 3.9
  rock = Math.max(rock, -bore)
  // the lift hall, carved in behind the arch (LiftHall.tsx furnishes it)
  rock = Math.max(rock, -ell(x, y, z, HALL.c, HALL.r))
  // the lift's shaft, bored on down through the rock under the hall (its hollow's foot curves back in across it: the
  // platform sank through a ledge)
  rock = Math.max(rock, -Math.max(Math.hypot(x, z - MOUTH_PAD_Z) - (SHAFT_R + 1), y + 0.3))
  rock = Math.max(rock, -3.2 - y) // (nothing below the ground's level)
  return -rock
}

/** The lift hall's air: an ellipsoid (mouth frame), its floor the crater's ground. */
export const HALL = { c: [0, 2.0, -6.8], r: [8.2, 5.3, 7.8] }
/** The hall's lamps (mouth frame) and their light on the rock (baked into it, as in the caves). */
export const HALL_LAMPS: [number, number, number][] = [
  [-4.6, 3.8, -1.2],
  [4.6, 3.8, -1.2],
  [-4.6, 3.8, -9.8],
  [4.6, 3.8, -9.8],
]

function buildMouth() {
  const V = 0.5
  const min = [-24, -3.5, -27],
    n = [96, 34, 78]
  const S = n[0] * n[1] * n[2]
  const f = new Float32Array(S)
  const id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k)
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[id(i, j, k)] = mouthField(min[0] + i * V, min[1] + j * V, min[2] + k * V)
  const cell = new Int32Array(S).fill(-1)
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = []
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        let sx = 0,
          sy = 0,
          sz = 0,
          c = 0,
          inside = 0
        const cv: number[] = []
        for (let q = 0; q < 8; q++) {
          const v = f[id(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1))]
          cv.push(v)
          if (v < 0) inside++
        }
        if (inside === 0 || inside === 8) continue
        for (const [a, b] of [
          [0, 1],
          [2, 3],
          [4, 5],
          [6, 7],
          [0, 2],
          [1, 3],
          [4, 6],
          [5, 7],
          [0, 4],
          [1, 5],
          [2, 6],
          [3, 7],
        ]) {
          if (cv[a] < 0 === cv[b] < 0) continue
          const t = cv[a] / (cv[a] - cv[b])
          sx += (a & 1) + ((b & 1) - (a & 1)) * t
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t
          c++
        }
        const gx = cv[1] - cv[0] + cv[3] - cv[2] + cv[5] - cv[4] + cv[7] - cv[6],
          gy = cv[2] - cv[0] + cv[3] - cv[1] + cv[6] - cv[4] + cv[7] - cv[5],
          gz = cv[4] - cv[0] + cv[5] - cv[1] + cv[6] - cv[2] + cv[7] - cv[3]
        const gl = Math.hypot(gx, gy, gz) || 1
        cell[id(i, j, k)] = pos.length / 3
        pos.push(min[0] + (i + sx / c) * V, min[1] + (j + sy / c) * V, min[2] + (k + sz / c) * V)
        nrm.push(-gx / gl, -gy / gl, -gz / gl) // (the field is + in the rock: its gradient points into it, the normal the other way)
      }
  // (wound by the axis and the air's side, as in cave/build.ts: a folded quad's own shape can point it wrong)
  const quad = (a: number, b: number, c: number, d: number, keep: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (keep) idx.push(a, b, c, a, c, d)
    else idx.push(a, d, c, a, c, b)
  }
  const ci = (i: number, j: number, k: number) => cell[id(i, j, k)]
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const v0 = f[id(i, j, k)] < 0 // (air)
        if (v0 !== f[id(i + 1, j, k)] < 0) quad(ci(i, j - 1, k - 1), ci(i, j, k - 1), ci(i, j, k), ci(i, j - 1, k), !v0)
        if (v0 !== f[id(i, j + 1, k)] < 0) quad(ci(i - 1, j, k - 1), ci(i, j, k - 1), ci(i, j, k), ci(i - 1, j, k), v0)
        if (v0 !== f[id(i, j, k + 1)] < 0) quad(ci(i - 1, j - 1, k), ci(i, j - 1, k), ci(i, j, k), ci(i - 1, j, k), !v0)
      }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  // (no glow out here: a little light of its own on the rock, as the caves' baked light)
  // light: a trace everywhere, and the hall's amber lamps on the rock round them
  const bake = new Uint16Array(pos.length)
  for (let v = 0; v < pos.length / 3; v++) {
    // (a cold trace from the arch, deeper in less)
    const sky = 0.02 * Math.max(0, Math.min(1, (pos[v * 3 + 2] + 16) / 20))
    let r = 0.012 + sky,
      gg = 0.012 + sky,
      b = 0.016 + sky * 1.3
    for (const L of HALL_LAMPS) {
      const dx = L[0] - pos[v * 3],
        dy = L[1] - pos[v * 3 + 1],
        dz = L[2] - pos[v * 3 + 2]
      const d = Math.hypot(dx, dy, dz) || 1
      const lam = Math.max(0, (dx * nrm[v * 3] + dy * nrm[v * 3 + 1] + dz * nrm[v * 3 + 2]) / d)
      const k = (lam * 1.3) / (1 + d * d * 0.08)
      r += k
      gg += k * 0.62
      b += k * 0.3
    }
    bake[v * 3] = Math.min(65535, (r / BAKE_SCALE) * 65535)
    bake[v * 3 + 1] = Math.min(65535, (gg / BAKE_SCALE) * 65535)
    bake[v * 3 + 2] = Math.min(65535, (b / BAKE_SCALE) * 65535)
  }
  g.setAttribute('bake', new THREE.BufferAttribute(bake, 3, true))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

export function CaveMouth() {
  const { world, rapier } = useRapier()
  const { origin, q } = useMemo(() => mouthFrame(), [])
  const parts = useMemo(() => {
    const geo = buildMouth()
    const mat = caveRockMaterial()
    const rock = new THREE.Mesh(geo, mat)
    rock.castShadow = true
    rock.receiveShadow = true
    rock.userData.noCollide = true
    // the dark past the light: a black bore-shaped plug deep in
    const dark = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32), new THREE.MeshBasicMaterial({ color: 0x000000 }))
    dark.position.set(0, 2.1, -8.5)
    dark.scale.set(1, 1.3, 1)
    const fade = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 7),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vUv; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 0.55 * smoothstep(0.0, 0.35, vUv.y)); }',
      }),
    )
    fade.position.set(0, 2, -5.2)
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.35) })
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.5, metalness: 0.7 })
    const post = new THREE.CylinderGeometry(0.05, 0.07, 1.6, 6)
    const head = new THREE.SphereGeometry(0.12, 10, 8)
    const beacons = new THREE.Group()
    for (const x of [-4.8, 4.8]) {
      const p = new THREE.Mesh(post, postMat)
      p.position.set(x, 0.8, 4.2)
      const h = new THREE.Mesh(head, beaconMat)
      h.position.set(x, 1.65, 4.2)
      beacons.add(p, h)
    }
    return { geo, mat, rock, dark, fade, beacons, beaconMat, postMat, post, head }
  }, [])
  useEffect(() => {
    const w = world as unknown as RAPIER.World
    const R = rapier as typeof RAPIER
    const body = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(origin.x, origin.y, origin.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }))
    const pos = parts.geo.attributes.position.array as Float32Array
    const idx = new Uint32Array(parts.geo.index!.array)
    w.createCollider(R.ColliderDesc.trimesh(pos, idx), body)
    return () => {
      if (w.getRigidBody(body.handle)) w.removeRigidBody(body)
    }
  }, [world, rapier, origin, q, parts])
  useEffect(
    () => () => {
      for (const d of [
        parts.geo,
        parts.mat,
        parts.dark.geometry,
        parts.dark.material as THREE.Material,
        parts.fade.geometry,
        parts.fade.material as THREE.Material,
        parts.beaconMat,
        parts.postMat,
        parts.post,
        parts.head,
      ])
        d.dispose()
    },
    [parts],
  )
  useFrame(({ clock }) => {
    const k = (Math.sin(clock.elapsedTime * 3.2) > 0.6 ? 1 : 0.15) * 3
    parts.beaconMat.color.setRGB(k, k * 0.5, k * 0.12)
  })
  return (
    <group position={origin} quaternion={q}>
      <primitive object={parts.rock} />
      <primitive object={parts.beacons} />
    </group>
  )
}
