import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE_GLSL } from '../../shaders/common'
import { BONES, boneIx, type MatronMesh } from './matronBody'

/**
 * The Matron, rigged: her skin over a 42-bone skeleton, moved by rule rather than by recording. Her feet are planted
 * where they fall and her body is carried over them (no sliding, at any speed); hips and shoulders counter-turn; she
 * breathes, her head snaps to what it hears; arms reach as she runs; she roars, and she takes hold.
 */
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion
const N = BONES.length
const REST = BONES.map((b) => new V3(...b.p))
const PAR = BONES.map((b) => b.parent)
const I = Object.fromEntries(BONES.map((b, i) => [b.name, i])) as Record<string, number>
const STRIDE = 2.3 // m a full cycle
const STANCE = 0.6

export type Pose = {
  /** m travelled (drives the legs), m/s now */
  dist: number
  speed: number
  /** 0…1: crouched into a run; arms out; roaring; holding; leaning down over something */
  hunt: number
  roar: number
  grab: number
  lean: number
  /** where her head turns (rad, in her own frame) */
  yaw: number
  pitch: number
}
/** `brood`: one of her young: pale, without the sac's glow. */
export function createMatron(m: MatronMesh, brood = false) {
  const uT = { value: 0 },
    uWet = { value: 1 }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 4, true))
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(m.si, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(m.sw, 4, true))
  geo.setAttribute('aLook', new THREE.BufferAttribute(m.look, 4, true))
  geo.setIndex(new THREE.BufferAttribute(m.idx, 1))
  const skin = new THREE.MeshStandardMaterial({ color: brood ? 0x6b6258 : 0x2c2d2e, roughness: 0.4, metalness: 0.04 })
  skin.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLook; varying vec4 vLook; varying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = aLook; vBind = position;\ntransformed += normal * aLook.z * 0.012 * sin(uT * 2.1 + position.y * 9.0 + position.x * 7.0);')
      .replace('void main() {', 'uniform float uT;\nvoid main() {')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vLook; varying vec3 vBind; uniform float uT;\n${NOISE_GLSL}\nfloat mH(vec3 p){ return vnoise3(p * vec3(38.0, 24.0, 38.0)) * 0.55 + vnoise3(p * 95.0) * 0.3 + vnoise3(p * 210.0) * 0.15; }`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float bone = smoothstep(0.35, 0.8, vLook.x), hol = vLook.y, sac = vLook.z, maw = vLook.w;
float mot = vnoise3(vBind * 3.0) * 0.3 + vnoise3(vBind * 13.0) * 0.35 + vnoise3(vBind * 41.0) * 0.35;
diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, ${brood ? 'vec3(0.34, 0.3, 0.27)' : 'vec3(0.16, 0.152, 0.145)'}, mot * mot);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.05, 0.045), smoothstep(0.62, 0.95, vnoise3(vBind * 6.0 + 4.0)) * 0.3); // raw places
float vn = abs(vnoise3(vBind * vec3(11.0, 6.0, 11.0) + 2.0) - 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.05), smoothstep(0.05, 0.0, vn) * 0.65 * (1.0 - bone)); // dark veins
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.262, 0.21) * (0.5 + 0.6 * vnoise3(vBind * vec3(60.0, 9.0, 60.0))), bone);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.1, 0.06, 0.05), vec3(0.2, 0.15, 0.12), vnoise3(vBind * 7.0)), sac * 0.9);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.012, 0.012), maw);
diffuseColor.rgb *= 0.28 + 0.72 * smoothstep(0.0, 0.8, hol);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.62, 0.27, smoothstep(0.35, 0.75, vnoise3(vBind * 9.0 + 7.0))), 0.7, bone); roughnessFactor = mix(roughnessFactor, 0.14, max(sac, maw));')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float e = 0.0016;
  float h0 = mH(vBind);
  vec3 gr = vec3(mH(vBind + vec3(e, 0.0, 0.0)) - h0, mH(vBind + vec3(0.0, e, 0.0)) - h0, mH(vBind + vec3(0.0, 0.0, e)) - h0) / e;
  vec3 dpx = dFdx(vBind), dpy = dFdy(vBind), vx = dFdx(-vViewPosition), vy = dFdy(-vViewPosition);
  vec3 r1 = cross(vy, normal), r2 = cross(normal, vx);
  float det = dot(vx, r1);
  vec3 sg = sign(det) * (dot(gr, dpx) * r1 + dot(gr, dpy) * r2);
  normal = normalize(abs(det) * normal - sg * 0.0075 * (1.0 - 0.5 * sac));
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
  totalEmissiveRadiance += vec3(0.035, 0.04, 0.05) * rim * hol;
  float g = vnoise3(vBind * 10.0 + vec3(0.0, uT * 0.12, 0.0));
  totalEmissiveRadiance += vec3(0.42, 0.15, 0.04) * sac * (0.006 + 0.16 * pow(g, 4.0)) * (0.7 + 0.3 * sin(uT * 2.1));
  totalEmissiveRadiance += vec3(0.2, 0.01, 0.008) * maw * 0.1;
}`,
      )
  }
  skin.customProgramCacheKey = () => 'matron-skin-2' + brood
  const bones = BONES.map((b, i) => {
    const o = new THREE.Bone()
    o.name = b.name
    o.position.copy(REST[i])
    if (PAR[i] >= 0) o.position.sub(REST[PAR[i]])
    return o
  })
  bones.forEach((b, i) => PAR[i] >= 0 && bones[PAR[i]].add(b))
  const mesh = new THREE.SkinnedMesh(geo, skin)
  mesh.add(bones[0])
  mesh.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const root = new THREE.Group()
  root.add(mesh)
  // teeth: rows along the inside of each petal, long at the front
  const tooth = new THREE.MeshStandardMaterial({ color: 0x8d8672, roughness: 0.22 })
  const geos: THREE.BufferGeometry[] = [geo]
  const mats: THREE.Material[] = [skin, tooth]
  for (const [n, sx, sy] of [['pUL', 1, 1], ['pUR', -1, 1], ['pLL', 1, -1], ['pLR', -1, -1]] as [string, number, number][]) {
    const list: THREE.BufferGeometry[] = []
    for (let r = -1; r <= 1; r++)
      for (let i = 0; i < 8; i++) {
        const u = i / 7
        const z = -0.06 + u * 0.33
        // (the petal's middle and girth at z: matronBody.ts)
        const k = Math.max(0, (z - 0.1) / 0.21)
        const cx = sx * (0.005 - 0.06 * k),
          cy = -sy * (0.02 + 0.035 * k)
        const rad = z < 0.1 ? 0.086 : 0.07 - 0.05 * k
        const an = Math.atan2(-sy, -sx) + r * 0.62
        const n = new THREE.Vector3(Math.cos(an), Math.sin(an), 0)
        const len = (r ? 0.04 : 0.062) + 0.035 * Math.sin(u * 2.6) + (i % 3 === 1 ? 0.022 : 0)
        const c = new THREE.ConeGeometry(0.0095, len, 8, 3).translate(0, len * 0.36, 0)
        c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.clone().add(new THREE.Vector3(0, 0, -0.35)).normalize()))
        c.translate(cx + n.x * rad * 0.82, cy + n.y * rad * 0.82, z)
        list.push(c)
      }
    const g = mergeGeometries(list)!
    list.forEach((x) => x.dispose())
    geos.push(g)
    bones[I[n]].add(new THREE.Mesh(g, tooth))
  }
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14).scale(1, 1, 0.7), new THREE.MeshStandardMaterial({ color: 0x1a0203, roughness: 0.15, emissive: 0x100101 }))
  throat.position.set(0, -0.06, 0.2)
  bones[I.head].add(throat)
  geos.push(throat.geometry)
  mats.push(throat.material as THREE.Material)
  // strands of spit between the petals
  const spit = new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.05, transparent: true, opacity: 0.4, depthWrite: false })
  const sg = new THREE.CylinderGeometry(0.0025, 0.0045, 1, 5).translate(0, -0.5, 0)
  geos.push(sg)
  mats.push(spit)
  const strands = [0, 1, 2, 3, 4].map((i) => {
    const s = new THREE.Mesh(sg, spit)
    s.position.set((i - 2) * 0.03, -0.04, 0.14 + (i % 2) * 0.05)
    bones[I[i % 2 ? 'pUL' : 'pUR']].add(s)
    return s
  })

  // ── Movement ──
  const R = BONES.map(() => new Q4()) // each bone's turn, in her own frame
  const P = BONES.map((_, i) => REST[i].clone())
  const inv = new Q4(),
    e = new THREE.Euler(),
    a = new V3(),
    b = new V3(),
    c = new V3(),
    q = new Q4()
  const turn = (i: number, x: number, y: number, z: number, from = PAR[i]) => {
    R[i].setFromEuler(e.set(x, y, z, 'YXZ'))
    if (from >= 0) R[i].premultiply(R[from])
  }
  const place = (i: number) => {
    const p = PAR[i]
    P[i].copy(REST[i]).sub(REST[p]).applyQuaternion(R[p]).add(P[p])
  }
  /** A limb of two from `i` through `j` to `k`'s place: bends toward `pole`. */
  const ik = (i: number, j: number, k: number, target: THREE.Vector3, pole: THREE.Vector3) => {
    const l1 = REST[j].distanceTo(REST[i]),
      l2 = REST[k].distanceTo(REST[j])
    place(i)
    a.copy(target).sub(P[i])
    const d = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.01, a.length()))
    a.normalize()
    b.copy(pole).addScaledVector(a, -pole.dot(a)).normalize()
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const y = Math.sqrt(Math.max(0, l1 * l1 - x * x))
    const mid = c.copy(P[i]).addScaledVector(a, x).addScaledVector(b, y)
    const end = new V3().copy(P[i]).addScaledVector(a, d)
    aim(i, j, new V3().copy(mid).sub(P[i]))
    place(j)
    aim(j, k, end.sub(P[j]))
    place(k)
  }
  const restDir = new V3(),
    dir = new V3()
  /** Turns bone i so its child j points along d, carrying its parent's twist. */
  const aim = (i: number, j: number, d: THREE.Vector3) => {
    const base = PAR[i] >= 0 ? R[PAR[i]] : q.identity()
    restDir.copy(REST[j]).sub(REST[i]).normalize().applyQuaternion(base)
    dir.copy(d).normalize()
    R[i].setFromUnitVectors(restDir, dir).multiply(base)
  }
  const st = { yaw: 0, pitch: 0, roll: 0, tw: 0, tyaw: 0, tpitch: 0, troll: 0, sacX: 0, sacV: 0, mouth: 0, jig: [0, 0, 0, 0] }
  const foot = [new V3(), new V3()]
  const tv = new V3(),
    pole = new V3()
  const steps = { last: [0, 0] }
  /** Fires with 0 or 1 (which foot) as a foot comes down. */
  let onStep: ((side: number) => void) | null = null
  function update(t: number, dt: number, p: Pose) {
    uT.value = t
    const go = Math.min(1, p.speed / 1.1)
    const ph = (p.dist / STRIDE) * Math.PI * 2
    const run = p.hunt
    const breath = Math.sin(t * (1.5 + run * 1.6))
    const snarl = Math.max(p.roar, 0)
    // ── trunk ──
    const bob = Math.cos(ph * 2) * 0.055 * go
    P[I.hips].set(Math.sin(ph) * 0.07 * go, REST[0].y - 0.1 * run - 0.08 * go + bob - 0.06 * p.lean, 0.06 * run - 0.05 * snarl)
    turn(I.hips, 0.1 + 0.14 * run * go + 0.12 * p.lean - 0.06 * snarl, -Math.sin(ph) * 0.17 * go, Math.sin(ph) * 0.06 * go, -1)
    const order: [string, number, number, number][] = [
      ['spine1', 0.08 + 0.06 * run + 0.2 * p.lean - 0.1 * snarl, Math.sin(ph) * 0.09 * go, -Math.sin(ph) * 0.04 * go],
      ['spine2', 0.12 + 0.05 * run + 0.28 * p.lean - 0.08 * snarl + 0.018 * breath, Math.sin(ph) * 0.12 * go, -Math.sin(ph) * 0.04 * go + 0.02 * Math.sin(t * 0.7)],
      ['chest', 0.14 + 0.04 * run + 0.26 * p.lean - 0.1 * snarl + 0.03 * breath, Math.sin(ph) * 0.16 * go, 0.03 * Math.sin(t * 0.53)],
    ]
    for (const [n, x, y, z] of order) {
      place(I[n])
      turn(I[n], x, y, z)
    }
    // ── head: listens in snaps, then fixes on you ──
    st.tw -= dt
    if (st.tw < 0) {
      st.tw = 0.12 + Math.random() * (run > 0.5 ? 0.35 : 1.5)
      const k = run > 0.5 ? 0.14 : 0.5
      st.tyaw = p.yaw + (Math.random() - 0.5) * k
      st.tpitch = p.pitch + (Math.random() - 0.5) * k * 0.7
      st.troll = (Math.random() - 0.5) * (run > 0.5 ? 0.5 : 0.9)
    }
    const sn = 1 - Math.exp(-dt * 16)
    st.yaw += (THREE.MathUtils.clamp(st.tyaw, -1.25, 1.25) - st.yaw) * sn
    st.pitch += (THREE.MathUtils.clamp(st.tpitch, -0.7, 0.8) - st.pitch) * sn
    st.roll += (st.troll - st.roll) * sn * 0.6
    const shake = snarl * 0.06
    place(I.neck)
    turn(I.neck, st.pitch * 0.4 - 0.1 - 0.1 * run + 0.12 * snarl - 0.2 * p.lean, st.yaw * 0.45, 0)
    place(I.head)
    turn(I.head, st.pitch * 0.6 + 0.02 - 0.06 * run + 0.16 * snarl + shake * Math.sin(t * 43), st.yaw * 0.55 + shake * Math.sin(t * 37), st.roll * 0.5 + shake * Math.sin(t * 51))
    // the maw: it works as she breathes; open wide to roar, or over you
    const open = Math.max(0.06 + 0.05 * breath + 0.12 * run + 0.12 * Math.max(0, Math.sin(t * 2.7) * Math.sin(t * 1.1)), snarl, p.lean * 0.55 + 0.2 * p.grab)
    st.mouth += (open - st.mouth) * (1 - Math.exp(-dt * 14))
    for (const [n, sx, sy] of [['pUL', 1, 1], ['pUR', -1, 1], ['pLL', 1, -1], ['pLR', -1, -1]] as [string, number, number][]) {
      place(I[n])
      const w = st.mouth * (1 + 0.12 * Math.sin(t * 5 + sx * 2 + sy))
      turn(I[n], -sy * w * 0.7, sx * w * 0.72, 0)
    }
    strands.forEach((s, i) => s.scale.set(1, 0.05 + st.mouth * (0.14 + 0.05 * (i % 3)) + 0.02 * Math.sin(t * 3 + i), 1))
    // ── legs ──
    for (const s of [0, 1]) {
      const S = s ? -1 : 1
      const L = s ? 'R' : 'L'
      const u = (((ph / (Math.PI * 2) + s * 0.5) % 1) + 1) % 1
      let z: number, lift = 0, roll = 0
      const reach = (STANCE * STRIDE) / 2
      if (u < STANCE) {
        const k = u / STANCE
        z = reach - 2 * reach * k
        roll = THREE.MathUtils.smoothstep(k, 0.6, 1) * 0.75
        if (steps.last[s] > STANCE && go > 0.15) onStep?.(s)
      } else {
        const k = (u - STANCE) / (1 - STANCE)
        const es = k * k * (3 - 2 * k)
        z = -reach + 2 * reach * es
        lift = Math.sin(Math.PI * k) * (0.26 + 0.12 * run)
        roll = 0.75 * (1 - k) - 0.2 * Math.sin(Math.PI * k)
      }
      steps.last[s] = u
      foot[s].set(S * (0.3 - 0.05 * go), 0.1 + lift * go, 0.06 + z * go)
      // ankle over the toe, the heel rising as she pushes off
      const th = roll * go
      const oy = 0.46,
        oz = -0.26
      tv.copy(foot[s])
      tv.y += oy * Math.cos(th) - oz * Math.sin(th)
      tv.z += oz * Math.cos(th) + oy * Math.sin(th)
      pole.set(S * 0.25, 0.1, 1)
      ik(I['thigh' + L], I['shin' + L], I['meta' + L], tv, pole)
      aim(I['meta' + L], I['toe' + L], a.copy(foot[s]).sub(P[I['meta' + L]]))
      place(I['toe' + L])
      R[I['toe' + L]].setFromEuler(e.set(Math.max(0, th * 0.4) - lift * go * 0.7, 0, 0))
    }
    // ── arms ──
    for (const s of [0, 1]) {
      const S = s ? -1 : 1
      const L = s ? 'R' : 'L'
      place(I['clav' + L])
      turn(I['clav' + L], 0, -S * 0.1 * run, S * (0.05 * breath - 0.16 * snarl - 0.06 * run))
      const sw = Math.sin(ph + (s ? 0 : Math.PI))
      // hanging, swinging, low
      tv.set(S * (0.8 + 0.05 * Math.sin(t * 0.8 + s)), 1.22 + 0.04 * breath, 0.42 + sw * 0.38 * go)
      // running: reaching, clawing the air
      b.set(S * 0.62, 1.95 + sw * 0.22, 1.22 + sw * 0.42)
      tv.lerp(b, run * (0.35 + 0.65 * go))
      // roaring: flung wide
      b.set(S * 1.35, 2.25 + 0.08 * Math.sin(t * 19 + s), 0.75)
      tv.lerp(b, snarl)
      // holding: both hands in front; leaning down over you
      b.set(S * 0.2, 1.75 + 0.04 * Math.sin(t * 2), 1.2)
      tv.lerp(b, p.grab)
      b.set(S * 0.46, 1.1, 1.0)
      tv.lerp(b, p.lean * (1 - p.grab))
      pole.set(S * 0.75, 0.15, -0.9)
      ik(I['arm' + L], I['fore' + L], I['hand' + L], tv, pole)
      R[I['hand' + L]].copy(R[I['fore' + L]]).multiply(q.setFromEuler(e.set(-0.55 * run - 0.7 * snarl - 0.5 * p.grab - 0.2, 0, S * 0.12)))
      ;['f0', 'f1', 'f2', 'th'].forEach((f, k) => {
        place(I[f + L])
        const curl = 0.1 + 0.3 * (0.5 + 0.5 * Math.sin(t * (1.1 + k * 0.23) + k * 1.9 + s)) * (1 - run * 0.6) - 0.35 * snarl + 0.75 * p.grab
        turn(I[f + L], curl, 0, S * (k - 1) * 0.12 * (snarl + 0.3))
      })
      // the small ones, kneading
      place(I['sarm' + L])
      turn(I['sarm' + L], -0.15 * snarl + 0.1 * Math.sin(t * 1.7 + s * 2), S * 0.15 * Math.sin(t * 1.3), 0)
      place(I['sfore' + L])
      turn(I['sfore' + L], 0.25 * Math.sin(t * 2.1 + s * 1.4) - 0.5 * p.lean, 0, 0)
      place(I['shand' + L])
      turn(I['shand' + L], 0.4 * Math.sin(t * 3.1 + s * 2.2), 0, 0)
    }
    // ── the sac: heavy, a moment behind ──
    st.sacV += (-60 * st.sacX - 6 * st.sacV + (Math.sin(ph * 2) * 9 + Math.sin(ph) * 4) * go) * dt
    st.sacX += st.sacV * dt
    place(I.sac)
    turn(I.sac, st.sacX * 0.5 + 0.05 * breath, Math.sin(ph) * 0.08 * go, 0)
    place(I.sac2)
    turn(I.sac2, st.sacX * 1.1 + 0.06 * Math.sin(t * 1.9), Math.sin(ph - 0.5) * 0.13 * go, 0)
    // into the skeleton
    for (let i = 0; i < N; i++) {
      const p0 = PAR[i]
      if (p0 < 0) {
        bones[i].position.copy(P[i])
        bones[i].quaternion.copy(R[i])
      } else bones[i].quaternion.copy(inv.copy(R[p0]).invert().multiply(R[i]))
    }
  }
  const headAt = (out: THREE.Vector3) => bones[I.head].getWorldPosition(out)
  return {
    root,
    mesh,
    update,
    headAt,
    bone: (n: string) => bones[boneIx(n)],
    set onStep(f: ((side: number) => void) | null) {
      onStep = f
    },
    uWet,
    dispose() {
      geos.forEach((g) => g.dispose())
      mats.forEach((x) => x.dispose())
    },
  }
}
export type Matron = ReturnType<typeof createMatron>
