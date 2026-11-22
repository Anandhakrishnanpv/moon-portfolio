import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ANTENNA, CAMERA_HEAD, CONCENTRIC, CONSOLE, FINISH, MIRRORED_HUB, HANDS, ROVER_LENGTH_M, SUSPENSION, WHEELS, type Finish } from './roverParts'
import { createRoverMaterials } from './roverMaterials'
import { GPU } from '../../app/gpu'
import { SeatedAstronaut } from './SeatedAstronaut'

// Full detail (226k triangles) on a dedicated GPU; a lighter build (126k, 1 cm error — the same at the
// game camera's distance) on integrated graphics, where the rover was the second-largest cost.
const ROVER_URL = GPU.dedicated ? '/models/rover/rover.glb' : '/models/rover/rover-lite.glb'
/** A coarse copy (42k triangles, same parts) that casts the rover's shadow: scripts/rover-build.mjs. */
export const ROVER_SHADOW_URL = '/models/rover/rover-shadow.glb'
const MODEL_LENGTH = 0.98 // the model's length in its own units (docs/rover-inspection.json)
export const ROVER_SCALE = ROVER_LENGTH_M / MODEL_LENGTH

/** A wheel's pivot (at its axle, in model units) and what the vehicle needs to know about it. */
export interface RigWheel {
  id: string
  pivot: THREE.Group
  base: THREE.Vector3 // the pivot's modelled position (model units)
  steers: boolean
}
export interface RoverRig {
  wheels: RigWheel[]
  /** The dish: a yaw turntable on its stalk, the bowl tilting on the gimbal; `boresight` is where it
   * points at rest (model space, unit). */
  dish: { yaw: THREE.Group; tilt: THREE.Group; boresight: THREE.Vector3 }
  /** Per wheel (same order as `wheels`): its suspension arm, swinging about `axis` at its chassis end;
   * `lever` is the horizontal distance from that end to the wheel's axle (model units). */
  arms: ({ pivot: THREE.Group; axis: THREE.Vector3; lever: number } | null)[]
  /** Camera mast: pans (about the mast) and tilts (the head); the head's centre in model space. */
  mast: { pan: THREE.Group; tilt: THREE.Group; head: THREE.Vector3 }
  /** The astronaut's wrists. */
  hands: { left: THREE.Group; right: THREE.Group }
  /** The hand controller (a yoke): its pivot at the bar's middle, its half-length across (model units). */
  yoke: { pivot: THREE.Group; half: number; thick: number }
  /** The seated crew as modelled (model space): all of it, and the helmet — where the rigged driver sits. */
  crew: { box: THREE.Box3; helmet: THREE.Box3 }
}

/**
 * The rover: the supplied model, its geometry untouched, dressed in physically based finishes
 * (roverMaterials.ts) part by part (roverParts.ts), with its moving assemblies gathered on pivots: each
 * wheel at its axle (spun, steered and sprung by the vehicle), the dish on its gimbal, the camera head on
 * its mast and the astronaut's hands at the wrists (moved by rig/RigAnimator.ts). Drawn at true size
 * (ROVER_SCALE); its origin is on the ground under the middle of the rover, +x forward.
 */
export function Rover({ onRig }: { onRig?: (rig: RoverRig) => void }) {
  const { scene } = useGLTF(ROVER_URL)
  const { scene: shadowScene } = useGLTF(ROVER_SHADOW_URL)
  const model = useMemo(() => scene.clone(true), [scene])
  const caster = useMemo(() => shadowScene.clone(true), [shadowScene])
  const materials = useMemo(() => createRoverMaterials(0, ROVER_SCALE), [])

  // The seated astronaut leaves the rover while the player walks (systems/player/onFoot.ts): its suit,
  // helmet and gloves hidden, and their shadow-only copies too.
  useEffect(() => {
    const crew = new Set<THREE.Material>([materials.suit, materials.helmet, materials.glove])
    const crewFinish = (n: number) => ['suit', 'helmet', 'glove'].includes(FINISH[n] ?? '')
    const apply = (away: boolean) => {
      model.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh && crew.has(m.material as THREE.Material)) m.visible = !away
      })
      caster.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh && crewFinish(Number(m.name.replace(/\D+/g, '')))) m.visible = !away && GPU.dedicated
      })
    }
    // (always away now: the rigged driver sits in its place — SeatedAstronaut.tsx — and gets out as the walker)
    apply(true)
  }, [model, caster, materials])

  useLayoutEffect(() => {
    // Rig once per model: React may run this effect twice (dev StrictMode), and a second pass over an
    // already-rigged model would re-rig merged meshes as if they were parts (it sent pieces flying).
    if (model.userData.rig) {
      onRig?.(model.userData.rig as RoverRig)
      return
    }
    const parts = new Map<number, THREE.Mesh>()
    model.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (!/^tripo_part_\d+$/.test(m.name)) return // (only the model's own parts)
      const i = Number(m.name.replace(/\D+/g, ''))
      parts.set(i, m)
      const finish: Finish = FINISH[i] ?? 'paint'
      m.material = materials[finish]
      m.castShadow = false // the coarse copy casts the shadow
      m.receiveShadow = true
      if (finish === 'helmet') paintVisor(m)
    })
    // The shadow caster: drawn only into the shadow map (invisible in the main pass, which costs only its
    // vertices). The full model in the shadow pass cost ~20 FPS while driving (docs/PERFORMANCE.md).
    const casterParts = new Map<number, THREE.Mesh>()
    caster.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      casterParts.set(Number(m.name.replace(/\D+/g, '')), m)
      m.material = SHADOW_ONLY
      m.castShadow = true
      m.receiveShadow = false
      // Without real-time shadows (integrated graphics) it has nothing to do, and would still cost its
      // vertices in the main pass.
      if (!GPU.dedicated) m.visible = false
    })
    // Pivots are placed from the parts' bounds in model space (independent of where the model is now).
    model.updateWorldMatrix(true, true)
    caster.updateWorldMatrix(true, true)
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert()
    const boxOf = (ids: readonly number[]) => {
      const box = new THREE.Box3()
      for (const id of ids) {
        const m = parts.get(id)
        if (!m) continue
        m.geometry.computeBoundingBox()
        box.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)))
      }
      return box
    }
    // Tyres modelled off their rims: moved onto them (roverParts.ts), with their shadow copies.
    for (const { tyre, rim } of CONCENTRIC) {
      const delta = boxOf([rim])
        .getCenter(new THREE.Vector3())
        .sub(boxOf([tyre]).getCenter(new THREE.Vector3()))
      delta.z = 0 // (across the wheel they line up already)
      for (const m of [parts.get(tyre), casterParts.get(tyre)]) {
        if (!m) continue
        model.attach(m) // now in model space
        m.position.add(delta)
        m.updateMatrixWorld(true)
      }
    }
    // A pivot at `at` (model space) under `parent`, carrying the parts (and their shadow-copy parts).
    const pivotAt = (name: string, parent: THREE.Object3D, at: THREE.Vector3, ids: readonly number[]) => {
      const pivot = new THREE.Group()
      pivot.name = name
      pivot.userData.pivot = true
      model.add(pivot)
      pivot.position.copy(at)
      pivot.updateMatrixWorld(true)
      if (parent !== model) parent.attach(pivot)
      for (const id of ids) {
        if (parts.has(id)) pivot.attach(parts.get(id)!)
        if (casterParts.has(id)) pivot.attach(casterParts.get(id)!) // its shadow moves too
      }
      return pivot
    }

    const wheels = WHEELS.map((w) => {
      const pivot = pivotAt(`wheel-${w.id}`, model, boxOf(w.parts).getCenter(new THREE.Vector3()), w.parts)
      pivot.rotation.order = 'YZX' // steer about the vertical, then spin about the axle
      return { id: w.id, pivot, base: pivot.position.clone(), steers: w.steer }
    })
    // The middle-left wheel's missing hub: a copy of the middle-right one's, on its outer face (roverParts.ts).
    {
      const src = parts.get(MIRRORED_HUB.part)
      const from = wheels.find((w) => w.id === MIRRORED_HUB.from)!.pivot
      const to = wheels.find((w) => w.id === MIRRORED_HUB.to)!.pivot
      if (src) {
        from.updateMatrixWorld(true)
        const local = new THREE.Matrix4().copy(from.matrixWorld).invert().multiply(src.matrixWorld)
        // (Same placement: the right wheel's inner side is the left wheel's outer side, where it shows.)
        const hub = src.clone()
        hub.name = 'mirrored-hub'
        local.decompose(hub.position, hub.quaternion, hub.scale)
        to.add(hub)
      }
    }

    // Suspension: each wheel's arm swings about its chassis end (the point farthest from the wheel).
    const arms = WHEELS.map((w, wi) => {
      const id = SUSPENSION[w.id]
      const m = id === undefined ? null : parts.get(id)
      if (!m) return null
      const c = wheels[wi].base
      const pts = vertsOf(m, inv)
      let far = pts[0],
        fd = -1
      for (const p of pts) {
        const d = Math.hypot(p.x - c.x, p.z - c.z)
        if (d > fd) {
          fd = d
          far = p
        }
      }
      const end = new THREE.Vector3(),
        near = pts.filter((p) => Math.hypot(p.x - far.x, p.z - far.z) < 0.012)
      for (const p of near) end.add(p)
      end.divideScalar(near.length)
      const dir = new THREE.Vector3(c.x - end.x, 0, c.z - end.z)
      const lever = dir.length()
      const axis = new THREE.Vector3(0, 1, 0).cross(dir.normalize()).normalize()
      return { pivot: pivotAt(`arm-${w.id}`, model, end, [id]), axis, lever }
    })

    // Dish: a turntable on the stalk's axis (yaw) carrying the gimbal, and the bowl tilting on the gimbal.
    // Part 0 is one mesh: its triangles are split at the gimbal — the narrow block on the axis below the
    // tilt joint turns with the yaw, everything else (the bowl, its ribs and feed) tilts.
    const dishMesh = parts.get(ANTENNA.parts[0])!
    const boresight = dishAxis(dishMesh, inv)
    const [ax, az] = ANTENNA.axis
    const yawPivot = pivotAt('dish-yaw', model, new THREE.Vector3(ax, ANTENNA.tiltY, az), [])
    const tiltPivot = pivotAt('dish-tilt', yawPivot, new THREE.Vector3(ax, ANTENNA.tiltY, az), [])
    const [base, bowl] = splitMesh(dishMesh, inv, (p) => p.y < ANTENNA.tiltY && Math.hypot(p.x - ax, p.z - az) < 0.04)
    yawPivot.attach(base)
    tiltPivot.attach(bowl)
    dishMesh.removeFromParent()
    if (casterParts.has(ANTENNA.parts[0])) tiltPivot.attach(casterParts.get(ANTENNA.parts[0])!)

    // Camera mast: pan about the mast's own axis (measured at the pan unit's foot), tilt about the head.
    const pb = boxOf([CAMERA_HEAD.pan[0]])
    const pan = pivotAt('mast-pan', model, new THREE.Vector3(CAMERA_HEAD.axis[0], pb.min.y, CAMERA_HEAD.axis[1]), CAMERA_HEAD.pan)
    const head = boxOf(CAMERA_HEAD.tilt).getCenter(new THREE.Vector3())
    const tilt = pivotAt('mast-tilt', pan, head, CAMERA_HEAD.tilt)

    // Hands: at the wrists (the left wrist band; the back of the right hand, toward the astronaut).
    const lb = boxOf([HANDS.left[0]])
    const rb = boxOf(HANDS.right)
    const left = pivotAt('hand-left', model, lb.getCenter(new THREE.Vector3()), HANDS.left)
    const right = pivotAt('hand-right', model, new THREE.Vector3(rb.min.x, (rb.min.y + rb.max.y) / 2, (rb.min.z + rb.max.z) / 2), HANDS.right)
    for (const h of [left, right]) h.rotation.order = 'YXZ'

    // The hand controller: a bar across in front of the seat, gripped at both ends; it rolls as the driver
    // steers and tips as they push (rig/RigAnimator.ts). And where the modelled crew sits, for the rigged
    // driver who takes its place (SeatedAstronaut.tsx).
    const barBox = boxOf([CONSOLE])
    const yokePivot = pivotAt('yoke', model, barBox.getCenter(new THREE.Vector3()), [CONSOLE])
    yokePivot.rotation.order = 'XZY'
    const crewIds = [...parts.keys()].filter((n) => ['suit', 'helmet', 'glove'].includes(FINISH[n] ?? ''))
    const crew = { box: boxOf(crewIds), helmet: boxOf(crewIds.filter((n) => FINISH[n] === 'helmet')) }
    const yoke = { pivot: yokePivot, half: (barBox.max.z - barBox.min.z) / 2, thick: barBox.max.y - barBox.min.y }

    // Everything that doesn't move (still a direct child of the model) is merged: one mesh per finish for
    // the visible rover, one for its shadow copy — ~190 draw calls down to ~60.
    mergeStatic(model)
    mergeStatic(caster)
    const rig: RoverRig = { wheels, arms, dish: { yaw: yawPivot, tilt: tiltPivot, boresight }, mast: { pan, tilt, head }, hands: { left, right }, yoke, crew }
    model.userData.rig = rig
    onRig?.(rig)
  }, [model, caster, materials, onRig])

  return (
    <group name="rover" scale={ROVER_SCALE}>
      <primitive object={model} />
      <primitive object={caster} />
      <RoverLights />
      <SeatedAstronaut model={model} />
    </group>
  )
}

/**
 * Where the dish points at rest: the normal of the dish (the direction its vertices spread least — the
 * smallest principal axis), facing up and out of the bowl. Model space, unit length.
 */
function dishAxis(m: THREE.Mesh, inv: THREE.Matrix4) {
  const pos = m.geometry.attributes.position
  const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)
  const v = new THREE.Vector3(),
    mean = new THREE.Vector3()
  const n = pos.count
  for (let i = 0; i < n; i++) mean.add(v.fromBufferAttribute(pos, i).applyMatrix4(rel))
  mean.divideScalar(n)
  const c = [0, 0, 0, 0, 0, 0] // xx xy xz yy yz zz
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(rel).sub(mean)
    c[0] += v.x * v.x
    c[1] += v.x * v.y
    c[2] += v.x * v.z
    c[3] += v.y * v.y
    c[4] += v.y * v.z
    c[5] += v.z * v.z
  }
  // Smallest eigenvector: power iteration on (trace·I − C), whose largest eigenvector it is.
  const tr = c[0] + c[3] + c[5]
  const a = new THREE.Matrix3().set(tr - c[0], -c[1], -c[2], -c[1], tr - c[3], -c[4], -c[2], -c[4], tr - c[5])
  const axis = new THREE.Vector3(0, 1, 0)
  for (let k = 0; k < 64; k++) axis.applyMatrix3(a).normalize()
  if (axis.y < 0) axis.negate()
  return axis
}

/** A mesh's vertices in the model's space. */
function vertsOf(m: THREE.Mesh, inv: THREE.Matrix4) {
  const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)
  const a = m.geometry.attributes.position
  const out: THREE.Vector3[] = []
  for (let i = 0; i < a.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(rel))
  return out
}

/**
 * Splits a mesh in two by triangle: those whose three corners (model space) pass `inA`, and the rest.
 * Both keep the original's transform, material and attributes.
 */
function splitMesh(m: THREE.Mesh, inv: THREE.Matrix4, inA: (p: THREE.Vector3) => boolean): [THREE.Mesh, THREE.Mesh] {
  const g = m.geometry
  const pts = vertsOf(m, inv)
  const idx = g.index ? Array.from(g.index.array) : [...Array(g.attributes.position.count).keys()]
  const a: number[] = [],
    b: number[] = []
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]]
    ;(tri.every((i) => inA(pts[i])) ? a : b).push(...tri)
  }
  const make = (list: number[], suffix: string) => {
    const gg = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(g.attributes)) gg.setAttribute(name, attr)
    gg.setIndex(list)
    const mm = new THREE.Mesh(gg, m.material)
    mm.name = m.name + suffix
    mm.position.copy(m.position)
    mm.quaternion.copy(m.quaternion)
    mm.scale.copy(m.scale)
    mm.castShadow = m.castShadow
    mm.receiveShadow = m.receiveShadow
    m.parent?.add(mm)
    mm.updateMatrixWorld(true)
    return mm
  }
  return [make(a, '-base'), make(b, '-bowl')]
}

/**
 * Merges the meshes under `root` that don't move (not on a pivot: wheels, dish, mast, hands) into one
 * mesh per material, baked into `root`'s space as floats (the source is quantised per part).
 */
function mergeStatic(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true)
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const sets = new Map<THREE.Material, THREE.Mesh[]>()
  const visit = (o: THREE.Object3D) => {
    if (o !== root && o.userData.pivot) return // moving assembly: keep its parts separate
    const m = o as THREE.Mesh
    if (m.isMesh) {
      const mat = m.material as THREE.Material
      if (!sets.has(mat)) sets.set(mat, [])
      sets.get(mat)!.push(m)
    }
    for (const c of o.children) visit(c)
  }
  visit(root)
  for (const [mat, meshes] of sets) {
    if (meshes.length < 2) continue
    const geos = meshes.map((m) => {
      const src = m.geometry
      const g = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', 'aVisor']) {
        const a = src.getAttribute(name)
        if (!a) continue
        const f = new Float32Array(a.count * a.itemSize)
        for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k)
        g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize))
      }
      if (src.index) g.setIndex(Array.from(src.index.array))
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))
      return g
    })
    if (new Set(geos.map((g) => Object.keys(g.attributes).sort().join())).size > 1) continue
    const merged = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    if (!merged) continue
    const one = new THREE.Mesh(merged, mat)
    one.name = 'merged'
    one.castShadow = meshes[0].castShadow
    one.receiveShadow = meshes[0].receiveShadow
    for (const m of meshes) m.removeFromParent()
    root.add(one)
  }
}

/** The helmet's gold visor: the front of the helmet (toward +X, the way the astronaut faces). */
function paintVisor(m: THREE.Mesh) {
  const g = m.geometry
  g.computeBoundingBox()
  const c = g.boundingBox!.getCenter(new THREE.Vector3())
  const size = g.boundingBox!.getSize(new THREE.Vector3())
  const pos = g.attributes.position
  const v = new Float32Array(pos.count)
  const d = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    d.set((pos.getX(i) - c.x) / size.x, (pos.getY(i) - c.y) / size.y, (pos.getZ(i) - c.z) / size.z).normalize()
    v[i] = THREE.MathUtils.smoothstep(d.x, 0.3, 0.5) * (1 - THREE.MathUtils.smoothstep(d.y, 0.4, 0.62)) * THREE.MathUtils.smoothstep(d.y, -0.55, -0.35)
  }
  g.setAttribute('aVisor', new THREE.BufferAttribute(v, 1))
}

// Rigging rebuilds the model's hierarchy in place, so a hot update must not re-rig a live rover (it drew
// the dish twice): changes to this module reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => import.meta.hot?.invalidate())

useGLTF.preload(ROVER_URL)
useGLTF.preload(ROVER_SHADOW_URL)

const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

/**
 * Marker lights (model space; the group is scaled to metres): white at the front corners of the front
 * cross-beam (part 86), red at the back of the rear frame (part 22), blinking. Small and unlit, so they read
 * as lamps against the white body; visible from the start, so their shader compiles behind the loader.
 */
const LIGHTS = {
  front: [
    [0.374, 0.128, -0.064],
    [0.374, 0.128, 0.064],
  ],
  rear: [
    [-0.371, 0.15, -0.066],
    [-0.371, 0.15, 0.066],
  ],
} as const
function RoverLights() {
  const geo = useMemo(() => new THREE.SphereGeometry(0.0055, 10, 8), [])
  const white = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.6, 3), toneMapped: false }), [])
  const red = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.08), toneMapped: false }), [])
  useFrame(({ clock }) => {
    // Rear: a short blink every 1.4 s, as on a working vehicle.
    const on = clock.elapsedTime % 1.4 < 0.18 ? 1 : 0.08
    red.color.setRGB(3 * on, 0.15 * on, 0.08 * on)
  })
  return (
    <group name="rover-lights">
      {LIGHTS.front.map((p, i) => (
        <mesh key={'f' + i} geometry={geo} material={white} position={p as unknown as [number, number, number]} />
      ))}
      {LIGHTS.rear.map((p, i) => (
        <mesh key={'r' + i} geometry={geo} material={red} position={p as unknown as [number, number, number]} />
      ))}
    </group>
  )
}
