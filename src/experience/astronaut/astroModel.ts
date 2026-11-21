import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BONES, JOINTS, type JointName } from './astroRig'

/**
 * The astronaut, rigged: the owner's spacewalker model (public/models/astronaut/*.glb, built by
 * scripts/astronaut-build.mjs) has no skeleton and floats diagonally, limbs spread. Here it is skinned to a
 * skeleton fitted inside it (astroRig.ts): every vertex is weighted to its nearest bones — only those of
 * its own body part (an arm's vertices to that arm's bones, the helmet to the neck…), blended by inverse
 * distance so joints bend smoothly, without seams — then the skeleton is posed standing (each bone turned
 * from its direction in the floating pose to a relaxed standing one) and scaled to 1.85 m.
 *
 * Joints are animated as rotations about the standing pose, in the figure's own axes (x its left, y up,
 * z forward): `Δ` per joint, composed down the chain (a hip's swing carries the knee). Each instance has
 * its own skeleton; the geometry is shared.
 */

export const HEIGHT = 1.85 // m, boots to the top of the helmet

// ── Body parts (part numbers in the model) and what they may bend with ──
type Seg = `${JointName}>${JointName}`
const ARM_R: Seg[] = ['chest>shoulderR', 'shoulderR>elbowR', 'elbowR>wristR', 'wristR>handR']
const ARM_L: Seg[] = ['chest>shoulderL', 'shoulderL>elbowL', 'elbowL>wristL', 'wristL>handL']
const LEG_R: Seg[] = ['pelvis>hipR', 'hipR>kneeR', 'kneeR>ankleR', 'ankleR>toeR']
const LEG_L: Seg[] = ['pelvis>hipL', 'hipL>kneeL', 'kneeL>ankleL', 'ankleL>toeL']
const TORSO: Seg[] = ['pelvis>chest', 'chest>neck', 'chest>shoulderR', 'chest>shoulderL']
const GROUPS: [number[], Seg[]][] = [
  [[5, 32, 31, 46, 22], ['neck>head']],
  [[2, 11, 13, 45, 47, 35, 60], ['chest>neck']],
  [[9, 51, 4, 30, 49, 23], ARM_R],
  [[3, 57, 8, 17, 19, 39, 14, 28, 65, 25], ARM_L],
  [[38, 1, 20, 16], LEG_R],
  [[42, 6, 15, 43, 10, 66], LEG_L],
  [[0], ['pelvis>chest', 'pelvis>hipL', 'hipL>kneeL', 'pelvis>hipR', 'hipR>kneeR']],
]
const ALLOWED = new Map<number, Seg[]>()
for (const [parts, segs] of GROUPS) for (const p of parts) ALLOWED.set(p, segs)
const allowedFor = (part: number) => ALLOWED.get(part) ?? TORSO

// ── Finishes: the EMU suit's ──
export type AstroFinish = 'fabric' | 'shell' | 'visor' | 'glove' | 'boot' | 'pack' | 'detail' | 'hose' | 'patch'
const FINISH = new Map<number, AstroFinish>()
const put = (f: AstroFinish, list: number[]) => list.forEach((n) => FINISH.set(n, f))
put('visor', [32])
put('shell', [5, 31, 46, 22, 24])
put('glove', [30, 49, 14, 28, 65])
put('boot', [20, 16, 43, 10, 66])
put('pack', [2, 11, 13, 60, 45, 47, 35])
put('hose', [23, 25])
put('patch', [57, 51])
put('detail', [18, 21, 33, 36, 37, 40, 44, 52, 53, 54, 55, 56, 58, 59, 61, 62, 63, 64, 26, 29, 34, 12, 27, 41, 48, 50, 17, 8])
const finishOf = (n: number): AstroFinish => FINISH.get(n) ?? 'fabric'

export const JOINT_NAMES = Object.keys(JOINTS) as JointName[]
const PARENT: Partial<Record<JointName, JointName>> = {}
for (const [a, b] of BONES) PARENT[b] = a

// ── The standing pose: each bone's direction, in the figure's frame (x its left, y up, z forward) ──
const DIR: Partial<Record<JointName, [number, number, number]>> = {
  pelvis: [0, 1, 0], // pelvis → chest
  chest: [0, 1, 0.06],
  neck: [0, 1, 0.12],
  shoulderR: [-0.3, -1, 0.06],
  elbowR: [-0.14, -1, 0.3],
  wristR: [-0.1, -1, 0.25],
  shoulderL: [0.3, -1, 0.06],
  elbowL: [0.14, -1, 0.3],
  wristL: [0.1, -1, 0.25],
  hipR: [-0.06, -1, 0.02],
  kneeR: [-0.02, -1, -0.05],
  ankleR: [0, -0.3, 1],
  hipL: [0.06, -1, 0.02],
  kneeL: [0.02, -1, -0.05],
  ankleL: [0, -0.3, 1],
}
// The pelvis→hip and chest→shoulder spans: sideways.
const SPAN: Partial<Record<JointName, [number, number, number]>> = {
  hipR: [-1, -0.2, 0],
  hipL: [1, -0.2, 0],
  shoulderR: [-1, 0.12, 0],
  shoulderL: [1, 0.12, 0],
}

const V = (a: [number, number, number]) => new THREE.Vector3(...a)

/** The source pose's body frame → the figure's (x left, y up, z forward). */
function bodyRotation() {
  const up = V(JOINTS.neck).sub(V(JOINTS.pelvis)).normalize()
  const left = V(JOINTS.hipL).sub(V(JOINTS.hipR)).add(V(JOINTS.shoulderL).sub(V(JOINTS.shoulderR))).normalize()
  left.addScaledVector(up, -left.dot(up)).normalize()
  const fwd = new THREE.Vector3().crossVectors(left, up) // (x × y = z)
  const src = new THREE.Matrix4().makeBasis(left, up, fwd)
  return new THREE.Quaternion().setFromRotationMatrix(src).invert()
}

/** Each joint's rotation (model space) taking the floating pose to standing. */
function standingRotations() {
  const R = bodyRotation()
  const out = {} as Record<JointName, THREE.Quaternion>
  // The direction each joint's bone points in the source: toward its child (the first one, or the span).
  const child: Partial<Record<JointName, JointName>> = {}
  for (const [a, b] of BONES) if (!child[a] && !(a === 'chest' && b !== 'neck') && !(a === 'pelvis' && b !== 'chest')) child[a] = b
  for (const j of JOINT_NAMES) {
    const c = child[j]
    const want = DIR[j]
    if (!c || !want) {
      out[j] = PARENT[j] ? out[PARENT[j]!]?.clone() ?? R.clone() : R.clone()
      continue
    }
    const d = V(JOINTS[c]).sub(V(JOINTS[j])).normalize().applyQuaternion(R)
    out[j] = new THREE.Quaternion().setFromUnitVectors(d, V(want).normalize()).multiply(R)
  }
  // Spans (pelvis→hips, chest→shoulders): their own bones don't exist — they ride the parent — so the hip and
  // shoulder joints' positions are set by turning the parent; their directions are kept for the record.
  void SPAN
  return out
}

// ── Skin weights: by distance to the bones a vertex may bend with ──
function segDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const ab = b.clone().sub(a)
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq()), 0, 1)
  return p.distanceTo(a.clone().addScaledVector(ab, t))
}
const JI = Object.fromEntries(JOINT_NAMES.map((j, i) => [j, i])) as Record<JointName, number>
const DUST: Partial<Record<JointName, number>> = { ankleR: 1, ankleL: 1, kneeR: 0.75, kneeL: 0.75, hipR: 0.3, hipL: 0.3, pelvis: 0.12 }

function skin(g: THREE.BufferGeometry, part: number) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const segs = allowedFor(part).map((s) => {
    const [a, b] = s.split('>') as [JointName, JointName]
    return { bone: JI[a], dust: DUST[a] ?? 0.04, a: V(JOINTS[a]), b: V(JOINTS[b]) }
  })
  const n = pos.count
  const idx = new Uint16Array(n * 4)
  const wt = new Float32Array(n * 4)
  const dust = new Float32Array(n)
  const p = new THREE.Vector3()
  const best: { i: number; w: number; d: number }[] = []
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(pos, v)
    best.length = 0
    for (const s of segs) {
      const d = segDist(p, s.a, s.b)
      best.push({ i: s.bone, w: 1 / (Math.pow(d + 0.004, 4) + 1e-12), d: s.dust })
    }
    best.sort((x, y) => y.w - x.w)
    const k = Math.min(3, best.length)
    let sum = 0
    for (let j = 0; j < k; j++) sum += best[j].w
    let du = 0
    for (let j = 0; j < 4; j++) {
      if (j < k) {
        idx[v * 4 + j] = best[j].i
        wt[v * 4 + j] = best[j].w / sum
        du += best[j].d * (best[j].w / sum)
      }
    }
    dust[v] = du
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  g.setAttribute('aDust', new THREE.Float32BufferAttribute(dust, 1))
}

export interface AstroGeometry {
  parts: { f: AstroFinish; g: THREE.BufferGeometry }[]
  rest: Record<JointName, THREE.Quaternion>
}

/** The model's meshes → skinned geometry, one per finish, and the standing pose. */
export function buildAstroGeometry(scene: THREE.Object3D): AstroGeometry {
  const byFinish = new Map<AstroFinish, THREE.BufferGeometry[]>()
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const part = Number((m.name || m.parent?.name || '').replace(/\D+/g, ''))
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (g.index) g.setIndex(g.index) // (kept)
    skin(g, part)
    const f = finishOf(part)
    const list = byFinish.get(f) ?? []
    list.push(g)
    byFinish.set(f, list)
  })
  const parts = [...byFinish].map(([f, list]) => {
    const g = mergeGeometries(list)!
    list.forEach((x) => x.dispose())
    g.computeBoundingSphere()
    return { f, g }
  })
  return { parts, rest: standingRotations() }
}

/** A delta rotation per joint, in the figure's axes; composed down the chain. */
export type AstroPose = Partial<Record<JointName, THREE.Euler>>

export interface AstroInstance {
  /** Scaled to HEIGHT, boots on y = 0, facing +z. */
  group: THREE.Group
  meshes: THREE.SkinnedMesh[]
  skeleton: THREE.Skeleton
  /** Pose the skeleton: standing, with these joint rotations on top. */
  pose: (d: AstroPose) => void
  /** Where a joint is now (model space of `group`'s parent… the figure's group), for attaching things. */
  joint: (j: JointName, out: THREE.Vector3) => THREE.Vector3
}

const qd = new THREE.Quaternion()
const qa = new THREE.Quaternion()
const ID = new THREE.Euler()

export function createAstronaut(geo: AstroGeometry, mats: Record<AstroFinish, THREE.Material>, castShadow = true): AstroInstance {
  // Bones at the joints (source pose, unrotated), parented as the skeleton.
  const bones = {} as Record<JointName, THREE.Bone>
  for (const j of JOINT_NAMES) {
    bones[j] = new THREE.Bone()
    bones[j].name = j
  }
  for (const j of JOINT_NAMES) {
    const p = PARENT[j]
    if (p) {
      bones[p].add(bones[j])
      bones[j].position.copy(V(JOINTS[j]).sub(V(JOINTS[p])))
    } else bones[j].position.copy(V(JOINTS[j]))
  }
  const list = JOINT_NAMES.map((j) => bones[j])
  const rig = new THREE.Group() // (source units)
  rig.add(bones.pelvis)
  rig.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(list)
  const meshes = geo.parts.map(({ f, g }) => {
    const m = new THREE.SkinnedMesh(g, mats[f])
    m.bind(skeleton)
    m.castShadow = castShadow
    m.receiveShadow = true
    m.frustumCulled = false
    rig.add(m)
    return m
  })

  // Posing: world (rig) rotation Q_j = Δ_j · Rest_j, Δ composed down the chain; local = Q_parent⁻¹ · Q_j.
  const Q = {} as Record<JointName, THREE.Quaternion>
  const D = {} as Record<JointName, THREE.Quaternion>
  for (const j of JOINT_NAMES) {
    Q[j] = new THREE.Quaternion()
    D[j] = new THREE.Quaternion()
  }
  const pose = (d: AstroPose) => {
    for (const j of JOINT_NAMES) {
      const p = PARENT[j]
      qd.setFromEuler(d[j] ?? ID)
      D[j].copy(p ? D[p] : qa.identity()).multiply(qd)
      Q[j].copy(D[j]).multiply(geo.rest[j])
      if (p) bones[j].quaternion.copy(qa.copy(Q[p]).invert().multiply(Q[j]))
      else bones[j].quaternion.copy(Q[j])
    }
  }
  pose({})
  // Scale and stand it: boots on the ground, the pelvis over the origin.
  rig.updateMatrixWorld(true)
  const box = new THREE.Box3()
  const tmp = new THREE.Vector3()
  for (const m of meshes) {
    const pos = m.geometry.attributes.position
    for (let i = 0; i < pos.count; i += 7) {
      m.getVertexPosition(i, tmp)
      box.expandByPoint(tmp.applyMatrix4(m.matrixWorld))
    }
  }
  const s = HEIGHT / (box.max.y - box.min.y)
  const pelvisW = bones.pelvis.getWorldPosition(new THREE.Vector3())
  rig.scale.setScalar(s)
  rig.position.set(-pelvisW.x * s, -box.min.y * s, -pelvisW.z * s)
  const group = new THREE.Group()
  group.add(rig)
  return {
    group,
    meshes,
    skeleton,
    pose,
    joint: (j, out) => bones[j].getWorldPosition(out),
  }
}
