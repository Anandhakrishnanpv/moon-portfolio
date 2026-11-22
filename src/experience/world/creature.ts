import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE_GLSL } from '../../shaders/common'
import { ALIEN_GLOW } from './cinema'

/**
 * The watcher — what the myths say watches Earth from the Moon. Gaunt and too tall (~2.7 m), hunched, the
 * long neck carrying its head forward and low; a swept-back skull with two great black eyes and no mouth;
 * ribs under the skin; legs that bend the wrong way; arms past its knees ending in four long fingers,
 * curled. Wet, dark skin with faint veins of the alien light under it.
 *
 * It moves little, and wrongly: it breathes slowly; its head turns in small sudden jerks and holds, tilts
 * as if to see you better; its fingers curl and uncurl. Built from parts (the head, arms and fingers are
 * their own groups) so it can be animated; `uFade` dissolves it.
 */
/** One creature's uniforms: dissolve (1 whole … 0 gone), time, and its eyes' glow. */
export type CreatureU = { uFade: { value: number }; uT: { value: number }; uEye: { value: number } }

function skinMaterial(creatureU: CreatureU) {
  const m = new THREE.MeshStandardMaterial({ color: 0x232b26, roughness: 0.28, metalness: 0.05 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = creatureU.uFade
    sh.uniforms.uT = creatureU.uT
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCP = (modelMatrix * vec4(position, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCP; uniform float uFade; uniform float uT;\n' + NOISE_GLSL)
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nfloat dn = vnoise3(vCP * 9.0 + vec3(0.0, uT * 0.4, 0.0));\nif (dn > uFade) discard;',
      )
      .replace(
        '#include <color_fragment>',
        // Mottled, darker in the creases; a sickly sheen.
        '#include <color_fragment>\ndiffuseColor.rgb *= 0.7 + 0.55 * vnoise3(vCP * 14.0);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
// Veins of light under the skin, pulsing slowly; a wet rim where the skin turns away; the dissolving edge burning.
float vn = vnoise3(vCP * 6.0 + vec3(uT * 0.05));
float vein = smoothstep(0.47, 0.5, vn) * smoothstep(0.53, 0.5, vn);
float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
vec3 ag = vec3(${ALIEN_GLOW.r.toFixed(2)}, ${ALIEN_GLOW.g.toFixed(2)}, ${ALIEN_GLOW.b.toFixed(2)});
totalEmissiveRadiance += ag * (vein * (0.05 + 0.04 * sin(uT * 1.3)) + rim * 0.09 + smoothstep(uFade - 0.06, uFade, dn) * step(uFade, 0.99) * 1.4);`,
      )
  }
  m.customProgramCacheKey = () => 'watcher-skin'
  return m
}
function eyeMaterial(creatureU: CreatureU) {
  // Black glass, a faint glow deep in it (brighter in the dark, uEye).
  const m = new THREE.MeshStandardMaterial({ color: 0x020302, roughness: 0.04, metalness: 0.6, emissive: ALIEN_GLOW.clone().multiplyScalar(0.7) })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uEye = creatureU.uEye
    sh.uniforms.uFade = creatureU.uFade
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uEye; uniform float uFade;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uEye * uFade;')
  }
  m.customProgramCacheKey = () => 'watcher-eye'
  return m
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** A tapered limb from a to b (and a knuckle at a), as a non-indexed geometry. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())
  const c = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 14, 6)
  c.applyMatrix4(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, V(1, 1, 1)))
  const k = new THREE.SphereGeometry(r0 * 1.2, 14, 10)
  k.translate(a.x, a.y, a.z)
  const out = [c, k].map((g) => {
    g.deleteAttribute('uv')
    const n = g.toNonIndexed()
    g.dispose()
    return n
  })
  return out
}
const merge = (list: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(list)!
  for (const x of list) x.dispose()
  return g
}
function ellipsoid(r: number, s: [number, number, number], p: [number, number, number], rot: [number, number, number] = [0, 0, 0], seg = 32) {
  const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7))
  g.deleteAttribute('uv')
  g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...s)))
  const n = g.toNonIndexed()
  g.dispose()
  return n
}

export type Watcher = {
  u: CreatureU
  root: THREE.Group
  head: THREE.Group
  arms: THREE.Group[]
  fingers: THREE.Group[]
  torso: THREE.Mesh
  materials: THREE.Material[]
  dispose: () => void
  /** Per frame: `look` (world point) to turn toward, how intent (0…1). */
  update: (t: number, dt: number, look: THREE.Vector3 | null, intent: number) => void
}

export function createWatcher(): Watcher {
  const u: CreatureU = { uFade: { value: 1 }, uT: { value: 0 }, uEye: { value: 0 } }
  const skin = skinMaterial(u)
  const eye = eyeMaterial(u)
  const geos: THREE.BufferGeometry[] = []
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material = skin) => {
    geos.push(g)
    const x = new THREE.Mesh(g, m)
    x.castShadow = true
    return x
  }
  const root = new THREE.Group()

  // Legs: digitigrade — thigh forward, shin back, a long foot raised on its toes.
  const legs: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const hip = V(s * 0.11, 1.22, -0.02),
      knee = V(s * 0.14, 0.82, 0.16),
      ankle = V(s * 0.13, 0.3, -0.12),
      toe = V(s * 0.13, 0.03, 0.12)
    legs.push(...limb(hip, knee, 0.07, 0.05), ...limb(knee, ankle, 0.05, 0.035), ...limb(ankle, toe, 0.035, 0.02))
    for (const d of [-1, 0, 1]) legs.push(...limb(toe, V(s * 0.13 + d * 0.05, 0.02, 0.26), 0.018, 0.008))
  }
  legs.push(ellipsoid(0.13, [1.1, 0.7, 0.8], [0, 1.24, -0.02]))
  root.add(mesh(merge(legs)))

  // Torso: hunched forward — a narrow waist, a ribcage under the skin, a ridge of spine on the back.
  const torsoParts: THREE.BufferGeometry[] = []
  const spine = new THREE.CatmullRomCurve3([V(0, 1.24, -0.04), V(0, 1.55, -0.06), V(0, 1.85, 0.02), V(0, 2.05, 0.16)])
  for (let i = 0; i <= 16; i++) {
    const u = i / 16
    const p = spine.getPoint(u)
    const rib = u > 0.35 && u < 0.85
    const w = 0.085 + 0.08 * Math.sin(Math.PI * Math.min(1, u * 1.2)) + (rib ? 0.015 : 0)
    torsoParts.push(ellipsoid(1, [w, 0.07, w * 0.72], [p.x, p.y, p.z], [0.25 * u, 0, 0], 20))
    if (rib && i % 2 === 0) {
      const t = new THREE.TorusGeometry(w * 0.98, 0.009, 6, 28, Math.PI * 1.4)
      t.deleteAttribute('uv')
      t.applyMatrix4(
        new THREE.Matrix4().compose(
          V(p.x, p.y, p.z + 0.01),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.25 * u, 0, -Math.PI * 0.2)),
          V(1, 0.72, 1),
        ),
      )
      torsoParts.push(t.toNonIndexed())
      t.dispose()
    }
    if (i % 2 === 1) torsoParts.push(ellipsoid(0.018, [1, 1, 1.4], [p.x, p.y, p.z - w * 0.7], [0, 0, 0], 10)) // (the spine's knuckles)
  }
  const torso = mesh(merge(torsoParts))
  root.add(torso)

  // Neck and head: the neck reaching forward, the head hanging from it.
  const head = new THREE.Group()
  head.position.set(0, 2.24, 0.42)
  root.add(mesh(merge([...limb(V(0, 2.02, 0.16), V(0, 2.2, 0.36), 0.05, 0.04)])))
  head.add(
    mesh(
      merge([
        ellipsoid(0.2, [0.95, 1.05, 1.75], [0, 0.1, -0.12], [-0.55, 0, 0], 40), // (the cranium, swept back)
        ellipsoid(0.11, [0.85, 1.25, 0.95], [0, -0.06, 0.1], [0.25, 0, 0], 28), // (the narrow face)
        ellipsoid(0.05, [0.8, 1.2, 1], [0, -0.2, 0.12], [0.3, 0, 0], 16), // (the chin)
      ]),
    ),
  )
  for (const s of [-1, 1]) head.add(mesh(ellipsoid(0.072, [1.35, 0.62, 0.55], [s * 0.085, 0.0, 0.17], [0.15, s * 0.45, s * -0.5], 24), eye))
  root.add(head)

  // Arms: from the shoulders down past the knees; four long fingers, curled (each its own group).
  const arms: THREE.Group[] = []
  const fingers: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const arm = new THREE.Group()
    arm.position.set(s * 0.17, 2.0, 0.13)
    const parts = [...limb(V(0, 0, 0), V(s * 0.06, -0.58, 0.02), 0.045, 0.034), ...limb(V(s * 0.06, -0.58, 0.02), V(s * 0.09, -1.18, 0.12), 0.034, 0.024)]
    parts.push(ellipsoid(0.045, [0.8, 1.3, 0.5], [s * 0.09, -1.22, 0.13]))
    arm.add(mesh(merge(parts)))
    for (let f = 0; f < 4; f++) {
      const fg = new THREE.Group()
      fg.position.set(s * (0.07 + f * 0.016), -1.26, 0.1 + (f - 1.5) * 0.03)
      fg.rotation.x = -0.25
      // Three joints, curling more toward the tip.
      const a = V(0, 0, 0),
        b = V(0, -0.14, 0.02),
        c = V(0, -0.26, 0.07),
        d = V(0, -0.34, 0.14)
      fg.add(mesh(merge([...limb(a, b, 0.011, 0.009), ...limb(b, c, 0.009, 0.007), ...limb(c, d, 0.007, 0.003)])))
      arm.add(fg)
      fingers.push(fg)
    }
    root.add(arm)
    arms.push(arm)
  }

  // Motion: a breath, the head's jerks and holds, the fingers.
  const st = { next: 0, yaw: 0, pitch: 0, roll: 0, tYaw: 0, tPitch: 0, tRoll: 0 }
  const tmp = new THREE.Vector3(),
    inv = new THREE.Quaternion()
  const update = (t: number, dt: number, look: THREE.Vector3 | null, intent: number) => {
    u.uT.value = t
    torso.scale.set(1 + 0.025 * Math.sin(t * 1.1), 1, 1 + 0.035 * Math.sin(t * 1.1))
    st.next -= dt
    if (st.next <= 0) {
      // A new pose for the head, taken suddenly: toward what it watches, never quite still.
      st.next = 0.5 + Math.random() * (2.4 - 1.6 * intent)
      let yaw = (Math.random() - 0.5) * 0.9,
        pitch = (Math.random() - 0.5) * 0.4
      if (look) {
        tmp.copy(look).sub(head.getWorldPosition(new THREE.Vector3()))
        tmp.applyQuaternion(inv.copy(root.getWorldQuaternion(new THREE.Quaternion())).invert())
        yaw = THREE.MathUtils.lerp(yaw, THREE.MathUtils.clamp(Math.atan2(tmp.x, tmp.z), -1.2, 1.2), 0.4 + 0.6 * intent)
        pitch = THREE.MathUtils.lerp(pitch, THREE.MathUtils.clamp(-Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -0.5, 0.6), 0.5 + 0.5 * intent)
      }
      st.tYaw = yaw
      st.tPitch = pitch
      st.tRoll = Math.random() < 0.35 + 0.4 * intent ? (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.25) : 0
    }
    const k = 1 - Math.exp(-dt * 22) // (snapped, not eased: the wrongness is in the speed)
    st.yaw += (st.tYaw - st.yaw) * k
    st.pitch += (st.tPitch - st.pitch) * k
    st.roll += (st.tRoll - st.roll) * (1 - Math.exp(-dt * 6))
    head.rotation.set(st.pitch, st.yaw, st.roll, 'YXZ')
    arms.forEach((a, i) => {
      a.rotation.x = 0.05 * Math.sin(t * 0.7 + i) - 0.12 * intent
      a.rotation.z = (i ? -1 : 1) * (0.04 + 0.02 * Math.sin(t * 0.5 + i))
    })
    fingers.forEach((f, i) => (f.rotation.x = -0.25 - 0.35 * (0.5 + 0.5 * Math.sin(t * (0.6 + (i % 4) * 0.13) + i * 1.7))))
    // (no sway on the root: its orientation is set by whoever places it — writing one Euler angle over
    // an arbitrary orientation laid it flat on the ground)
    torso.rotation.z = 0.012 * Math.sin(t * 0.37)
  }
  return {
    u,
    root,
    head,
    arms,
    fingers,
    torso,
    materials: [skin, eye],
    update,
    dispose: () => {
      for (const g of geos) g.dispose()
      skin.dispose()
      eye.dispose()
    },
  }
}
