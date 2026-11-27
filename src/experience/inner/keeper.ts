import * as THREE from 'three'
import { NOISE_GLSL } from '../../shaders/common'
import type { BodyMesh } from './matronBody'
import { KEEPER_BONES, KEEPER_EYES } from './keeperBody'

/**
 * A Keeper, rigged (keeperBody.ts): two skins of the same body (near and far detail) on one 32-bone skeleton, its
 * caste's harness and tool, moved by rule as the Matron is (matron.ts): feet planted where they fall and the body
 * carried over them; hips and shoulders counter-turning, the tail balancing; breath, blinks of attention; and the work
 * of its hands — striking, reaching, tapping, tending, scooping, carrying, eating, talking, praying.
 */
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion
const BONES = KEEPER_BONES
const N = BONES.length
const REST = BONES.map((b) => new V3(...b.p))
const PAR = BONES.map((b) => b.parent)
const I = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<string, number>
const STRIDE = 1.45 // m a full cycle
const STANCE = 0.62

export type Task = 'none' | 'strike' | 'reach' | 'console' | 'tend' | 'scoop' | 'eat' | 'talk' | 'pray' | 'rest' | 'sort'
export type Tool = 'pick' | 'crate' | 'canister' | 'slate' | 'none'
export type KeeperPose = {
  dist: number
  speed: number
  /** what its hands are doing, and how far into it (0…1 blends from standing) */
  task: Task
  work: number
  /** 0…1: carrying a crate before it */
  carry: number
  /** where its head turns (rad, its own frame) and how much it attends (0 idle looking about, 1 fixed) */
  yaw: number
  pitch: number
  attn: number
  /** its own beat: no two the same */
  seed: number
}
export const CASTES = {
  miner: { cloth: 0x7a5c33, skin: [0.15, 0.135, 0.115], tool: 'pick' },
  hauler: { cloth: 0x6b3426, skin: [0.14, 0.13, 0.12], tool: 'crate' },
  harvester: { cloth: 0x2c524f, skin: [0.12, 0.135, 0.125], tool: 'canister' },
  engineer: { cloth: 0x34415e, skin: [0.125, 0.13, 0.14], tool: 'slate' },
  tender: { cloth: 0x8c8374, skin: [0.17, 0.155, 0.14], tool: 'none' },
  watcher: { cloth: 0x4c4058, skin: [0.13, 0.125, 0.14], tool: 'slate' },
  cook: { cloth: 0x53512f, skin: [0.15, 0.14, 0.115], tool: 'none' },
} as const
export type Caste = keyof typeof CASTES

/** One skin material per caste: its shader is the same for all (one program). */
function skinMaterial(c: Caste, uT: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.02 })
  const tone = new THREE.Color(...CASTES[c].skin)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT
    sh.uniforms.uTone = { value: tone }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLook; varying vec4 vLook; varying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = aLook; vBind = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vLook; varying vec3 vBind; uniform float uT; uniform vec3 uTone;\n${NOISE_GLSL}\nfloat kH(vec3 p){ return vnoise3(p * vec3(70.0, 46.0, 70.0)) * 0.55 + vnoise3(p * 190.0) * 0.3 + vnoise3(p * 420.0) * 0.15; }`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float bone = smoothstep(0.4, 0.85, vLook.x), hol = vLook.y, frill = vLook.z, tail = vLook.w;
float mot = vnoise3(vBind * 5.0) * 0.35 + vnoise3(vBind * 19.0) * 0.4 + vnoise3(vBind * 57.0) * 0.25;
vec3 c = uTone * (0.45 + 1.1 * mot * mot);
c = mix(c, c * vec3(1.25, 1.05, 0.8), smoothstep(0.45, 0.75, vnoise3(vBind * 9.0 + 11.0)) * 0.6); // warmer patches
// darker along the back and the tail's bands; paler underneath (countershading)
float back = smoothstep(0.02, -0.12, vBind.z - 0.04 * (vBind.y - 1.3));
c *= mix(1.0, 0.62, back);
c *= 1.0 - tail * 0.35 * smoothstep(0.35, 0.65, sin(vBind.z * 26.0) * 0.5 + 0.5);
c = mix(c, vec3(0.3, 0.27, 0.23), bone * 0.8); // bone and nail
c = mix(c, vec3(0.32, 0.13, 0.11), frill * 0.6); // the frills: blood close under the skin
float spots = smoothstep(0.72, 0.8, vnoise3(vBind * vec3(28.0, 18.0, 28.0))) * back;
c *= 1.0 - spots * 0.45;
diffuseColor.rgb = c * (0.35 + 0.65 * smoothstep(0.0, 0.8, hol));`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.66, 0.38, smoothstep(0.4, 0.75, vnoise3(vBind * 14.0 + 3.0))), 0.55, bone);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float h0 = kH(vBind);
  vec3 vx = dFdx(-vViewPosition), vy = dFdy(-vViewPosition);
  vec3 r1 = cross(vy, normal), r2 = cross(normal, vx);
  float det = dot(vx, r1);
  vec3 sg = sign(det) * (dFdx(h0) * r1 + dFdy(h0) * r2);
  normal = normalize(abs(det) * normal - sg * 0.0035);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // (light through thin skin at the edges: the frills, the fingers)
  float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
  // the nest's own glow round them (its light is baked into the rock; this is what it gives back)
  totalEmissiveRadiance += diffuseColor.rgb * (0.16 + 0.1 * max(normal.y, 0.0));
  totalEmissiveRadiance += vec3(0.05, 0.025, 0.02) * rim * (0.3 + frill) * hol;
}`,
      )
  }
  m.customProgramCacheKey = () => 'keeper-skin-1'
  return m
}

const shared = new Map<string, THREE.Material | THREE.BufferGeometry>()
function once<T extends THREE.Material | THREE.BufferGeometry>(k: string, make: () => T): T {
  if (!shared.has(k)) shared.set(k, make())
  return shared.get(k) as T
}
/** The bodies' geometry, made once and shared by every Keeper. */
let geos: [THREE.BufferGeometry, THREE.BufferGeometry] | null = null
function bodyGeo(m: BodyMesh) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 4, true))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(m.si, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(m.sw, 4, true))
  g.setAttribute('aLook', new THREE.BufferAttribute(m.look, 4, true))
  g.setIndex(new THREE.BufferAttribute(m.idx, 1))
  g.boundingSphere = new THREE.Sphere(new V3(0, 1, -0.3), 1.6)
  return g
}
const skins = new Map<Caste, THREE.Material>()
export const keeperTime = { value: 0 }

export function createKeeper(body: [BodyMesh, BodyMesh], caste: Caste) {
  geos ??= [bodyGeo(body[0]), bodyGeo(body[1])]
  if (!skins.has(caste)) skins.set(caste, skinMaterial(caste, keeperTime))
  const skin = skins.get(caste)!
  const bones = BONES.map((b, i) => {
    const o = new THREE.Bone()
    o.name = b.name
    o.position.copy(REST[i])
    if (PAR[i] >= 0) o.position.sub(REST[PAR[i]])
    return o
  })
  bones.forEach((b, i) => PAR[i] >= 0 && bones[PAR[i]].add(b))
  const near = new THREE.SkinnedMesh(geos[0], skin)
  const far = new THREE.SkinnedMesh(geos[1], skin)
  // (the skeleton hangs from the root, not from either skin: whichever is hidden, it keeps moving)
  const root = new THREE.Group()
  root.add(bones[0], near, far)
  root.updateMatrixWorld(true)
  const skel = new THREE.Skeleton(bones)
  near.bind(skel)
  far.bind(skel, near.bindMatrix)
  for (const m of [near, far]) {
    m.castShadow = m.receiveShadow = false
    m.frustumCulled = false
  }

  // ── what it wears and carries ──
  const cloth = once('cloth-' + caste, () => new THREE.MeshStandardMaterial({ color: CASTES[caste].cloth, roughness: 0.92, metalness: 0 }))
  const leather = once('leather', () => new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.7, metalness: 0.05 }))
  const metal = once('kmetal', () => new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.42, metalness: 0.75 }))
  const eyeM = once('keye', () => new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.04, metalness: 0.1, emissive: 0x020305 }))
  const at = (bone: string, o: THREE.Object3D, p: [number, number, number]) => {
    const i = I[bone]
    o.position.set(p[0] - REST[i].x, p[1] - REST[i].y, p[2] - REST[i].z)
    bones[i].add(o)
    return o
  }
  const eyeG = once('keyeG', () => new THREE.SphereGeometry(0.023, 18, 12).scale(1.15, 0.68, 0.75))
  for (const e of KEEPER_EYES) {
    const m = new THREE.Mesh(eyeG, eyeM)
    m.rotation.set(0, e[0] > 0 ? 0.35 : -0.35, e[0] > 0 ? 0.3 : -0.3)
    at('head', m, [e[0], e[1], e[2] - 0.006])
  }
  // a belt with pouches, and straps over the shoulders crossed on the chest
  at('hips', new THREE.Mesh(once('belt', () => new THREE.TorusGeometry(0.128, 0.02, 8, 32).rotateX(Math.PI / 2).scale(1, 1, 0.86)), leather), [0, 1.1, -0.005])
  for (const [x, z] of [[0.1, 0.07], [-0.125, 0.02], [0.03, -0.11]]) {
    const pouch = at('hips', new THREE.Mesh(once('pouch', () => new THREE.BoxGeometry(0.07, 0.085, 0.045)), cloth), [x, 1.05, z])
    pouch.lookAt(pouch.position.clone().add(new V3(x, 0, z)))
  }
  // a tabard of the caste's cloth, hung from a collar
  const tab = once('tabard', () => new THREE.BoxGeometry(0.19, 0.3, 0.012).translate(0, -0.15, 0))
  at('chest', new THREE.Mesh(tab, cloth), [0, 1.63, 0.165]).rotation.x = -0.1
  at('chest', new THREE.Mesh(once('collar', () => new THREE.TorusGeometry(0.105, 0.022, 8, 28).rotateX(Math.PI / 2 - 0.25).scale(1.25, 1, 1)), cloth), [0, 1.72, 0.03])
  at('chest', new THREE.Mesh(once('plate', () => new THREE.CylinderGeometry(0.03, 0.03, 0.01, 18).rotateX(Math.PI / 2)), metal), [0, 1.55, 0.185])
  // its tool
  const tool = new THREE.Group()
  const kind = CASTES[caste].tool as Tool
  if (kind === 'pick') {
    tool.add(new THREE.Mesh(once('handle', () => new THREE.CylinderGeometry(0.013, 0.016, 0.62, 8).translate(0, 0.16, 0)), leather))
    tool.add(new THREE.Mesh(once('pickhead', () => new THREE.ConeGeometry(0.022, 0.32, 6).rotateZ(Math.PI / 2).translate(0.04, 0.45, 0)), metal))
    tool.rotation.set(Math.PI / 2, 0, 0)
    at('handR', tool, [-0.3, 0.98, 0.08])
  } else if (kind === 'canister') {
    tool.add(new THREE.Mesh(once('can', () => new THREE.CylinderGeometry(0.06, 0.06, 0.2, 14)), metal))
    at('hips', tool, [-0.15, 0.98, -0.07])
  } else if (kind === 'slate') {
    const slate = new THREE.Mesh(once('slate', () => new THREE.BoxGeometry(0.13, 0.008, 0.19)), metal)
    const face = new THREE.Mesh(
      once('slateface', () => new THREE.PlaneGeometry(0.11, 0.16).rotateX(-Math.PI / 2).translate(0, 0.005, 0)),
      once('slatelight', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.3, 0.32) })),
    )
    tool.add(slate, face)
    tool.rotation.set(0.2, 0, 0)
    at('handL', tool, [0.29, 0.97, 0.11])
  }
  // a crate (haulers carry one when they have something to carry)
  const crate = new THREE.Group()
  crate.add(new THREE.Mesh(once('crate', () => new THREE.BoxGeometry(0.4, 0.28, 0.3)), metal))
  crate.add(new THREE.Mesh(once('crateband', () => new THREE.BoxGeometry(0.41, 0.06, 0.31)), cloth))
  crate.visible = false
  root.add(crate)

  // ── Movement (as matron.ts) ──
  const R = BONES.map(() => new Q4())
  const P = BONES.map((_, i) => REST[i].clone())
  const inv = new Q4(),
    e = new THREE.Euler(),
    a = new V3(),
    b = new V3(),
    c = new V3(),
    q = new Q4(),
    end = new V3()
  const turn = (i: number, x: number, y: number, z: number, from = PAR[i]) => {
    R[i].setFromEuler(e.set(x, y, z, 'YXZ'))
    if (from >= 0) R[i].premultiply(R[from])
  }
  const place = (i: number) => {
    const p = PAR[i]
    P[i].copy(REST[i]).sub(REST[p]).applyQuaternion(R[p]).add(P[p])
  }
  const restDir = new V3(),
    dir = new V3()
  const aim = (i: number, j: number, d: THREE.Vector3) => {
    const base = PAR[i] >= 0 ? R[PAR[i]] : q.identity()
    restDir.copy(REST[j]).sub(REST[i]).normalize().applyQuaternion(base)
    dir.copy(d).normalize()
    R[i].setFromUnitVectors(restDir, dir).multiply(base)
  }
  const ik = (i: number, j: number, k: number, target: THREE.Vector3, pole: THREE.Vector3) => {
    const l1 = REST[j].distanceTo(REST[i]),
      l2 = REST[k].distanceTo(REST[j])
    place(i)
    a.copy(target).sub(P[i])
    const d = Math.min(l1 + l2 - 0.003, Math.max(Math.abs(l1 - l2) + 0.01, a.length()))
    a.normalize()
    b.copy(pole).addScaledVector(a, -pole.dot(a)).normalize()
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const y = Math.sqrt(Math.max(0, l1 * l1 - x * x))
    c.copy(P[i]).addScaledVector(a, x).addScaledVector(b, y)
    end.copy(P[i]).addScaledVector(a, d)
    aim(i, j, dir.copy(c).sub(P[i]))
    place(j)
    aim(j, k, a.copy(end).sub(P[j]))
    place(k)
  }
  const st = { yaw: 0, pitch: 0, tw: 0, tyaw: 0, tpitch: 0, jaw: 0, tailX: 0, tailV: 0, work: 0, carry: 0, task: 'none' as Task, from: 'none' as Task }
  const foot = [new V3(), new V3()]
  const tv = new V3(),
    pole = new V3(),
    hand = [new V3(), new V3()]
  const steps = { last: [0, 0] }
  let onStep: ((side: number) => void) | null = null
  const sm = (x: number) => x * x * (3 - 2 * x)
  const saw = (x: number) => x - Math.floor(x)

  function update(t: number, dt: number, p: KeeperPose) {
    const go = Math.min(1, p.speed / 0.9)
    const ph = (p.dist / STRIDE) * Math.PI * 2
    const T = t + p.seed * 17.3
    const breath = Math.sin(T * 1.7)
    // the work: eased in and out, from one task to the next through standing
    if (p.task !== st.task) {
      if (st.work < 0.05) st.task = p.task
      else st.work = Math.max(0, st.work - dt * 2.2)
    } else st.work += (p.work - st.work) * (1 - Math.exp(-dt * 3))
    st.carry += (p.carry - st.carry) * (1 - Math.exp(-dt * 5))
    const w = st.work * (1 - go)
    const task = st.task
    // how low it goes for the work
    const low = task === 'scoop' ? 0.36 : task === 'tend' ? 0.28 : task === 'eat' || task === 'rest' ? 0.42 : task === 'strike' ? 0.06 : 0
    const sit = (task === 'eat' || task === 'rest' ? w : 0) * 1
    const lean = (task === 'console' ? 0.12 : task === 'reach' || task === 'sort' ? 0.08 : task === 'strike' ? 0.18 : task === 'tend' ? 0.5 : task === 'scoop' ? 0.65 : task === 'pray' ? -0.06 : task === 'rest' ? 0.3 : 0) * w
    // ── trunk ──
    const bob = Math.cos(ph * 2) * 0.03 * go
    const sway = Math.sin(T * 0.37) * 0.012 * (1 - go)
    P[I.hips].set(Math.sin(ph) * 0.035 * go + sway, REST[0].y - 0.035 * go + bob - low * w - 0.02 * st.carry, -0.06 * sit - 0.04 * low * w)
    turn(I.hips, 0.06 * go + lean * 0.5 - 0.05 * st.carry + 0.35 * sit, -Math.sin(ph) * 0.15 * go, Math.sin(ph) * 0.05 * go + sway * 2, -1)
    // the strike's twist and drive through the trunk
    const cyc = task === 'strike' ? saw(T / 1.35) : 0
    const blow = task === 'strike' ? (cyc < 0.55 ? -sm(cyc / 0.55) : cyc < 0.68 ? -1 + 2 * sm((cyc - 0.55) / 0.13) : 1 - sm((cyc - 0.68) / 0.32)) * w : 0
    const order: [string, number, number, number][] = [
      ['spine1', 0.04 + lean * 0.4 - 0.04 * st.carry + 0.12 * blow * 0.5, Math.sin(ph) * 0.08 * go - 0.15 * blow, 0],
      ['spine2', 0.05 + lean * 0.5 + 0.015 * breath + 0.1 * blow * 0.5, Math.sin(ph) * 0.1 * go - 0.12 * blow, 0.015 * Math.sin(T * 0.6)],
      ['chest', 0.06 + lean * 0.4 + 0.02 * breath - 0.06 * st.carry, Math.sin(ph) * 0.12 * go - 0.08 * blow, 0],
    ]
    for (const [n, x, y, z] of order) {
      place(I[n])
      turn(I[n], x, y, z)
    }
    // ── head: looks about in small turns, or attends ──
    st.tw -= dt
    if (st.tw < 0) {
      st.tw = 0.4 + Math.random() * 2.6 * (1 - p.attn * 0.8)
      const k = 0.7 * (1 - p.attn)
      st.tyaw = p.yaw + (Math.random() - 0.5) * k
      st.tpitch = p.pitch + (Math.random() - 0.5) * k * 0.5
    }
    const sn = 1 - Math.exp(-dt * (p.attn > 0.5 ? 9 : 6))
    st.yaw += (THREE.MathUtils.clamp(st.tyaw, -1.3, 1.3) - st.yaw) * sn
    st.pitch += (THREE.MathUtils.clamp(st.tpitch, -0.7, 0.7) - st.pitch) * sn
    place(I.neck)
    turn(I.neck, st.pitch * 0.4 - lean * 0.45 + (task === 'pray' ? 0.35 * w : 0), st.yaw * 0.4, 0)
    place(I.head)
    turn(I.head, st.pitch * 0.6 - lean * 0.2, st.yaw * 0.6, Math.sin(T * 0.31) * 0.05 * (1 - p.attn))
    // the jaw: chewing, talking, breathing
    const jaw = task === 'eat' ? 0.12 * Math.max(0, Math.sin(T * 6.5)) * w : task === 'talk' ? 0.1 * Math.max(0, Math.sin(T * 9) * Math.sin(T * 2.3)) * w : 0.02 + 0.015 * breath
    st.jaw += (jaw - st.jaw) * (1 - Math.exp(-dt * 20))
    place(I.jaw)
    turn(I.jaw, st.jaw, 0, 0)
    // ── tail: a moment behind the hips, held up when it runs ──
    st.tailV += (-40 * st.tailX - 5 * st.tailV + Math.sin(ph) * 6 * go) * dt
    st.tailX += st.tailV * dt
    const tailUp = -0.12 * go + 0.3 * sit + 0.5 * low * w
    let tp = I.hips
    for (const [k, n] of ['tail1', 'tail2', 'tail3', 'tail4'].entries()) {
      place(I[n])
      turn(I[n], tailUp * (k === 0 ? 1 : 0.3) + 0.03 * Math.sin(T * 0.8 - k), st.tailX * (0.2 + k * 0.15) + 0.12 * Math.sin(T * 0.5 - k * 0.7) * (1 - go), 0, tp)
      tp = I[n]
    }
    // ── legs ──
    for (const s of [0, 1]) {
      const S = s ? -1 : 1
      const L = s ? 'R' : 'L'
      const u = (((ph / (Math.PI * 2) + s * 0.5) % 1) + 1) % 1
      let z: number,
        lift = 0,
        roll = 0
      const reach = (STANCE * STRIDE) / 2
      if (u < STANCE) {
        const k = u / STANCE
        z = reach - 2 * reach * k
        roll = sm(THREE.MathUtils.clamp((k - 0.6) / 0.4, 0, 1)) * 0.6
        if (steps.last[s] > STANCE && go > 0.15) onStep?.(s)
      } else {
        const k = (u - STANCE) / (1 - STANCE)
        z = -reach + 2 * reach * sm(k)
        lift = Math.sin(Math.PI * k) * 0.14
        roll = 0.6 * (1 - k) - 0.15 * Math.sin(Math.PI * k)
      }
      steps.last[s] = u
      // standing: weight shifting from foot to foot; low: feet wider, one ahead
      const stand = (1 - go) * (s ? 1 : -1) * 0.02 * Math.sin(T * 0.37)
      foot[s].set(S * (0.13 + 0.05 * low * w), 0.04 + lift * go, 0.03 + z * go + stand + (low * w * (s ? 0.12 : -0.05)) + 0.12 * sit)
      const th = roll * go
      const oy = 0.2,
        oz = -0.14
      tv.copy(foot[s])
      tv.y += oy * Math.cos(th) - oz * Math.sin(th)
      tv.z += oz * Math.cos(th) + oy * Math.sin(th)
      pole.set(S * 0.15, 0.1, 1)
      ik(I['thigh' + L], I['shin' + L], I['meta' + L], tv, pole)
      aim(I['meta' + L], I['toe' + L], a.copy(foot[s]).sub(P[I['meta' + L]]))
      place(I['toe' + L])
      R[I['toe' + L]].setFromEuler(e.set(th * 0.3 - lift * go * 0.6, 0, 0))
    }
    // ── arms: hanging and swinging; the work; a crate ──
    const hy = P[I.hips].y - REST[0].y // (the hands go down with the body)
    for (const s of [0, 1]) {
      const S = s ? -1 : 1
      const sw = Math.sin(ph + (s ? 0 : Math.PI))
      const H = hand[s]
      H.set(S * (0.3 + 0.01 * Math.sin(T * 0.7 + s)), 1.0 + hy + 0.01 * breath, 0.04 + sw * 0.2 * go)
      if (w > 0.001) {
        const k = T * 1.0
        if (task === 'strike') {
          // right: the pick, up over the shoulder and down into the rock; left: braced on it
          if (s) b.set(-0.18, 1.55 + hy - 0.42 * blow, 0.32 + 0.22 * Math.max(0, blow) - 0.1 * Math.min(0, blow))
          else b.set(0.2, 1.38 + hy, 0.5)
        } else if (task === 'reach' || task === 'sort') {
          // one hand up to the shelf, back to the bag; then the other
          const u = saw(k / 2.6 + s * 0.5)
          const up = u < 0.5 ? sm(u / 0.5) : 1 - sm((u - 0.5) / 0.5)
          b.set(S * (0.18 + 0.1 * up), 1.05 + hy + (task === 'sort' ? 0.25 : 0.55) * up, 0.18 + 0.36 * up)
        } else if (task === 'console') {
          b.set(S * 0.16, 1.2 + hy + 0.015 * Math.sin(k * 3 + s), 0.42 + 0.02 * Math.sin(k * 1.3 + s * 2))
        } else if (task === 'tend') {
          const u = k * 0.7 + s * Math.PI
          b.set(S * 0.12 + 0.08 * Math.cos(u), 0.62 + hy + 0.04 * Math.sin(u * 2), 0.5 + 0.08 * Math.sin(u))
        } else if (task === 'scoop') {
          const u = saw(k / 3.2)
          const dip = u < 0.35 ? sm(u / 0.35) : u < 0.55 ? 1 : 1 - sm((u - 0.55) / 0.45)
          b.set(S * 0.08, 0.95 + hy - 0.75 * dip, 0.35 + 0.3 * dip)
        } else if (task === 'eat') {
          const u = saw(k / 4 + 0.3)
          const up = s ? (u < 0.3 ? sm(u / 0.3) : u < 0.55 ? 1 : 1 - sm((u - 0.55) / 0.45)) : 0
          b.set(S * 0.14 - S * 0.1 * up, 0.95 + hy + 0.85 * up, 0.3 + 0.05 * up)
        } else if (task === 'talk') {
          const g = Math.max(0, Math.sin(k * 1.3 + s * 2.1)) * (0.5 + 0.5 * Math.sin(k * 0.4 + s))
          b.set(S * (0.22 + 0.12 * g), 1.12 + hy + 0.18 * g, 0.22 + 0.2 * g)
        } else if (task === 'pray') {
          const up = 0.5 + 0.5 * Math.sin(k * 0.45)
          b.set(S * (0.24 + 0.16 * up), 1.25 + hy + 0.7 * up, 0.25 + 0.05 * up)
        } else if (task === 'rest') {
          b.set(S * 0.17, 0.82 + hy + 0.3, 0.33)
        } else b.copy(H)
        H.lerp(b, w)
      }
      if (st.carry > 0.01) {
        b.set(S * 0.2, 1.2 + hy, 0.34)
        H.lerp(b, st.carry)
      }
      place(I['clav' + (s ? 'R' : 'L')])
      turn(I['clav' + (s ? 'R' : 'L')], 0, 0, S * (0.03 * breath + 0.05 * Math.max(0, H.y - 1.4)))
      pole.set(S * 0.6, 0.1, -0.9)
      const L = s ? 'R' : 'L'
      ik(I['arm' + L], I['fore' + L], I['hand' + L], H, pole)
      const flick = task === 'console' ? 0.25 * Math.max(0, Math.sin(T * 7 + s * 1.7)) * w : 0
      R[I['hand' + L]].copy(R[I['fore' + L]]).multiply(q.setFromEuler(e.set(-0.15 - 0.6 * st.carry - (task === 'console' ? 0.5 : 0) * w + flick, 0, S * 0.1)))
      ;['f0', 'f1', 'th'].forEach((f, k) => {
        place(I[f + L])
        const grip = (s && task === 'strike') || st.carry > 0.5 || (s === 0 && CASTES[caste].tool === 'slate') ? 0.9 : 0
        const curl = 0.15 + 0.15 * Math.sin(T * (0.9 + k * 0.3) + s) + grip + (task === 'console' ? 0.4 * Math.max(0, Math.sin(T * 9 + k * 2 + s)) * w : 0)
        turn(I[f + L], Math.min(1.2, curl), 0, S * (k - 1) * 0.08)
      })
    }
    // the crate rides in the hands
    crate.visible = st.carry > 0.4
    if (crate.visible) crate.position.set(0, 1.12 + hy, 0.37)
    // into the skeleton
    for (let i = 0; i < N; i++) {
      const p0 = PAR[i]
      if (p0 < 0) {
        bones[i].position.copy(P[i])
        bones[i].quaternion.copy(R[i])
      } else bones[i].quaternion.copy(inv.copy(R[p0]).invert().multiply(R[i]))
    }
  }
  return {
    root,
    near,
    far,
    tool,
    caste,
    update,
    /** near (true) or far detail */
    detail(close: boolean) {
      near.visible = close
      far.visible = !close
    },
    set onStep(f: ((side: number) => void) | null) {
      onStep = f
    },
    headAt: (out: THREE.Vector3) => bones[I.head].getWorldPosition(out),
  }
}
export type Keeper = ReturnType<typeof createKeeper>
