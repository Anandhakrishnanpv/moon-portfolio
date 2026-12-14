import * as THREE from 'three'
import { ANISO } from '../../app/gpu'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * KESTREL — the owner's starship, from the space_xp project (src/space3d/starship.js), brought to the
 * moon as the traffic overhead (world/Life.tsx): a long cream fuselage with a red wedge nose and a black
 * bubble canopy in a red frame, a dorsal hatch with twin intakes, twin turbine nacelles with blue fans and
 * ribbed red coolers, swept red wings with vent grilles, intake pods and white up-turned winglets, a big
 * ribbed red engine ring round a cream nozzle burning white-blue, belly lift thrusters, skids folded away.
 *
 * About 19 m long and 17 m across, in metres here. Model space: +Y is the nose, +Z up (canopy side).
 * Static parts are merged per material (a dozen draw calls); the fans, nozzle glow, lift pads, lights and
 * exhaust stay separate and animate in update().
 */
const RED = '#D3262E',
  RED_D = '#A81C24',
  CREAM = '#E9E4D6',
  BLACK = '#0B0D12',
  GOLD = '#E8B547'

const rbox = (w: number, l: number, h: number, r = 0.18) => new RoundedBoxGeometry(w, l, h, 3, Math.min(r, w / 2.2, l / 2.2, h / 2.2))

/** A top-view outline (x, y) extruded to a thickness in z, centred. */
function slab(points: [number, number][], depth: number, bevel = 0.06) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 })
  g.translate(0, 0, -depth / 2)
  return g
}
/** A side-view profile (y = along, z = up) extruded across x by `width`, centred. */
function profile(points: [number, number][], width: number, bevel = 0.12) {
  const g = slab(points, width, bevel)
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1))
  return g
}

/** Livery decals: the racing number and chevrons, painted on a transparent canvas. */
function decal(kind: 'number' | 'chevrons') {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  if (kind === 'number') {
    g.fillStyle = RED
    g.fillRect(0, 18, 256, 92)
    g.fillStyle = CREAM
    g.fillRect(10, 26, 6, 76)
    g.fillStyle = '#1b1b1f'
    g.font = `700 84px 'Geist Variable', 'Arial Black', sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('8', 150, 68)
    g.fillStyle = GOLD
    g.fillRect(222, 26, 14, 76)
  } else {
    g.fillStyle = RED
    for (let i = 0; i < 2; i++) {
      g.beginPath()
      const x = 70 + i * 52
      g.moveTo(x, 18)
      g.lineTo(x + 30, 18)
      g.lineTo(x + 2, 64)
      g.lineTo(x + 30, 110)
      g.lineTo(x, 110)
      g.lineTo(x - 28, 64)
      g.closePath()
      g.fill()
    }
    g.fillRect(186, 34, 10, 60)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = ANISO
  return t
}

// ── Exhaust: an additive shader cone, wide and faint in vacuum ──
const EXHAUST_VS = /* glsl */ `
varying vec2 vUv; varying float vFace;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`
const EXHAUST_FS = /* glsl */ `
uniform float uT, uK; uniform vec3 uCore, uEdge;
varying vec2 vUv; varying float vFace;
void main() {
  float y = vUv.y;
  float flick = 0.85 + 0.15 * sin(uT * 61.0 + y * 9.0) * sin(uT * 37.0);
  float a = pow(y, 0.9) * flick * uK * pow(vFace, 1.2);
  vec3 col = mix(uEdge, uCore, pow(y, 3.0));
  gl_FragColor = vec4(col * a, 1.0);
}`
function plume(core: string, edge: string, radius: number) {
  const geo = new THREE.CylinderGeometry(radius, radius * 0.3, 1, 28, 1, true)
  geo.translate(0, -0.5, 0)
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 0 }, uCore: { value: new THREE.Color(core) }, uEdge: { value: new THREE.Color(edge) } },
    vertexShader: EXHAUST_VS,
    fragmentShader: EXHAUST_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const m = new THREE.Mesh(geo, mat)
  m.frustumCulled = false
  return m
}

/** Bake every static part into one mesh per material (dynamic parts are flagged and stay separate). */
function mergeStatic(model: THREE.Group) {
  model.updateMatrixWorld(true)
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const o of [...model.children]) {
    const m = o as THREE.Mesh
    if (!m.isMesh || o.userData.dynamic) continue
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    g.applyMatrix4(o.matrix)
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k)
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    const mat = m.material as THREE.Material
    if (!byMat.has(mat)) byMat.set(mat, [])
    byMat.get(mat)!.push(g)
    model.remove(o)
  }
  for (const [m, list] of byMat) {
    const mesh = new THREE.Mesh(mergeGeometries(list), m)
    mesh.castShadow = false
    model.add(mesh)
  }
}

export interface Kestrel {
  group: THREE.Group
  /** throttle 0…1 of the main engine; t seconds. */
  update: (dt: number, t: number, throttle: number) => void
}

export function createKestrel(): Kestrel {
  const root = new THREE.Group()
  const model = new THREE.Group()
  root.add(model)
  const mat = {
    red: new THREE.MeshPhongMaterial({ color: RED, shininess: 70, specular: 0x553333 }),
    redD: new THREE.MeshPhongMaterial({ color: RED_D, shininess: 50, specular: 0x442222 }),
    cream: new THREE.MeshPhongMaterial({ color: CREAM, shininess: 55, specular: 0x444444 }),
    black: new THREE.MeshPhongMaterial({ color: BLACK, shininess: 160, specular: 0xcfdfff }),
    canopy: new THREE.MeshPhongMaterial({ color: '#06080d', shininess: 220, specular: 0xffffff, emissive: '#04070d' }),
    gold: new THREE.MeshPhongMaterial({ color: GOLD, shininess: 90, specular: 0x886622 }),
    metal: new THREE.MeshPhongMaterial({ color: '#8E939C', shininess: 90, specular: 0x999999 }),
    fan: new THREE.MeshBasicMaterial({ color: '#4C7DFF', toneMapped: false }),
    nozzle: new THREE.MeshBasicMaterial({ color: '#FFF3DE', toneMapped: false }),
  }
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(x, y, z)
    model.add(mesh)
    return mesh
  }

  // ── Fuselage ──
  add(
    profile(
      [
        [3.0, -0.72],
        [9.3, -0.62],
        [9.6, -0.3],
        [9.2, 0.05],
        [3.0, 0.58],
      ],
      2.2,
    ),
    mat.red,
  )
  const inset = add(rbox(1.5, 2.6, 0.12, 0.05), mat.redD, 0, 7.3, 0.27)
  inset.rotation.x = -0.068
  for (const z of [-0.12, -0.38]) add(rbox(0.1, 0.42, 0.14, 0.05), mat.gold, 1.19, 5.1, z)
  add(rbox(2.5, 5.6, 1.55, 0.32), mat.cream, 0, 0.6, -0.05)
  const deck = add(rbox(2.3, 3.4, 0.34, 0.12), mat.cream, 0, 4.4, 0.5)
  deck.rotation.x = -0.05
  for (const s of [1, -1]) {
    add(rbox(0.06, 7.6, 0.13, 0.03), mat.red, s * 1.25, 2.4, 0.18)
    add(rbox(0.06, 5.2, 0.08, 0.03), mat.red, s * 1.25, 1.2, -0.12)
  }
  const canopy = add(new THREE.SphereGeometry(1, 32, 20), mat.canopy, 0, 1.75, 0.78)
  canopy.scale.set(0.82, 1.95, 0.72)
  const rim = add(new THREE.TorusGeometry(1, 0.075, 8, 40), mat.red, 0, 1.75, 0.82)
  rim.scale.set(0.86, 2.0, 1)
  add(rbox(1.75, 1.1, 0.95, 0.35), mat.red, 0, -0.5, 0.75)
  add(rbox(3.0, 4.4, 2.0, 0.34), mat.red, 0, -4.1, 0.15)
  add(rbox(1.95, 3.3, 0.5, 0.18), mat.cream, 0, -3.9, 1.25)
  for (const s of [1, -1]) {
    add(new THREE.CylinderGeometry(0.36, 0.36, 1.5, 20), mat.black, s * 0.46, -3.4, 1.72)
    add(new THREE.TorusGeometry(0.36, 0.07, 8, 20).rotateX(Math.PI / 2), mat.gold, s * 0.46, -2.66, 1.72)
    add(rbox(0.55, 1.7, 0.45, 0.12), mat.cream, s * 1.75, -4.3, 1.05)
    add(rbox(0.45, 0.5, 0.35, 0.1), mat.cream, s * 1.75, -3.2, 1.05)
  }
  const numMat = new THREE.MeshPhongMaterial({ map: decal('number'), transparent: true, shininess: 60 })
  const chevMat = new THREE.MeshPhongMaterial({ map: decal('chevrons'), transparent: true, shininess: 60 })
  for (const s of [1, -1]) {
    const n = add(new THREE.PlaneGeometry(1.0, 0.5), numMat, s * 0.885, -0.5, 0.8)
    n.rotation.set(Math.PI / 2, (s * Math.PI) / 2, 0)
    const c = add(new THREE.PlaneGeometry(1.1, 0.55), chevMat, s * 1.265, -1.1, 0.25)
    c.rotation.set(Math.PI / 2, (s * Math.PI) / 2, 0)
  }

  // ── Main engine ──
  add(new THREE.CylinderGeometry(1.6, 1.5, 2.6, 36), mat.red, 0, -7.4, 0.25)
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(1.6, 0.09, 8, 36).rotateX(Math.PI / 2), mat.redD, 0, -6.4 - i * 0.48, 0.25)
  add(new THREE.CylinderGeometry(1.38, 1.45, 0.6, 36), mat.cream, 0, -8.9, 0.25)
  const glowDisc = add(new THREE.CircleGeometry(1.1, 36).rotateX(Math.PI / 2), mat.nozzle, 0, -9.21, 0.25)
  glowDisc.userData.dynamic = true
  const flame = new THREE.Group()
  flame.position.set(0, -9.25, 0.25)
  const core = plume('#F4FBFF', '#5AB8FF', 1.15 * 0.75)
  const soft = plume('#5AB8FF', '#2A6BFF', 1.15 * 1.25)
  flame.add(soft, core)
  flame.userData.dynamic = true
  model.add(flame)

  // ── Nacelles ──
  const fans: THREE.Mesh[] = []
  const blades: THREE.Mesh[] = []
  for (const s of [1, -1]) {
    add(rbox(1.3, 1.6, 1.0, 0.3), mat.cream, s * 1.75, -2.5, -0.05)
    add(new THREE.CylinderGeometry(0.82, 0.92, 1.9, 28), mat.cream, s * 2.45, -2.3, -0.1)
    add(new THREE.TorusGeometry(0.8, 0.13, 10, 28).rotateX(Math.PI / 2), mat.black, s * 2.45, -1.36, -0.1)
    const fan = add(new THREE.CircleGeometry(0.68, 28).rotateX(-Math.PI / 2), mat.fan, s * 2.45, -1.31, -0.1)
    fans.push(fan)
    const b = add(
      mergeGeometries(Array.from({ length: 7 }, (_, i) => new THREE.BoxGeometry(0.1, 0.04, 1.2).rotateY((i / 7) * Math.PI))),
      mat.black,
      s * 2.45,
      -1.29,
      -0.1,
    )
    blades.push(b)
    add(new THREE.CylinderGeometry(0.48, 0.48, 2.3, 20), mat.red, s * 2.3, -4.6, 0.55)
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.5, 0.06, 6, 20).rotateX(Math.PI / 2), mat.redD, s * 2.3, -3.8 - i * 0.38, 0.55)
  }

  // ── Wings ──
  const WING: [number, number][] = [
    [0, 0],
    [6.6, -1.5],
    [6.9, -3.1],
    [0, -3.9],
  ]
  const wingGeo = { 1: slab(WING, 0.36, 0.08), [-1]: slab(WING.map(([x, y]) => [-x, y] as [number, number]).reverse(), 0.36, 0.08) } as Record<
    number,
    THREE.BufferGeometry
  >
  for (const s of [1, -1]) {
    add(wingGeo[s], mat.red, s * 1.4, -2.75, -0.22)
    for (let i = 0; i < 5; i++) add(rbox(0.13, 1.7, 0.1, 0.04), mat.cream, s * (2.9 + i * 0.3), -4.55 - i * 0.07, 0.0)
    add(rbox(0.85, 1.5, 0.62, 0.2), mat.red, s * 5.2, -4.1, -0.62)
    add(rbox(0.5, 0.06, 0.18, 0.03), mat.black, s * 5.2, -3.35, -0.62)
    add(rbox(1.6, 0.9, 0.38, 0.1), mat.cream, s * 7.2, -5.75, -0.22)
    const winglet = new THREE.Mesh(
      profile(
        [
          [-1.0, 0],
          [0.9, 0],
          [0.5, 1.8],
          [-0.2, 1.95],
        ],
        0.2,
        0.05,
      ),
      mat.cream,
    )
    winglet.position.set(s * 8.25, -5.2, -0.1)
    winglet.rotation.y = s * 0.22
    model.add(winglet)
    add(rbox(0.26, 0.5, 0.12, 0.04), mat.gold, s * 8.45, -5.0, 1.55)
  }

  // ── Belly lift thrusters (idling), lights ──
  const lift: THREE.Mesh[] = []
  for (const [x, y] of [
    [0.8, 5.0],
    [-0.8, 5.0],
    [1.5, -4.6],
    [-1.5, -4.6],
  ]) {
    const pad = add(
      new THREE.CircleGeometry(0.42, 18).rotateX(Math.PI),
      new THREE.MeshBasicMaterial({ color: '#8FE8FF', transparent: true, opacity: 0.2, toneMapped: false }),
      x,
      y,
      y > 0 ? -0.74 : -0.87,
    )
    lift.push(pad)
  }
  const strobe = add(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4), toneMapped: false }), 0, -6.2, 1.9)
  for (const [x, c] of [
    [8.55, new THREE.Color(4, 0.5, 0.5)],
    [-8.55, new THREE.Color(0.4, 4, 1.2)],
  ] as [number, THREE.Color][])
    add(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), x, -5.6, 1.7).userData.dynamic = true

  for (const o of [...fans, ...blades, ...lift, strobe]) o.userData.dynamic = true
  mergeStatic(model)

  let spin = 0
  return {
    group: root,
    update(dt, t, throttle) {
      const k = THREE.MathUtils.clamp(throttle, 0, 1)
      for (const e of [core, soft]) (e.material as THREE.ShaderMaterial).uniforms.uT.value = t
      ;(core.material as THREE.ShaderMaterial).uniforms.uK.value = k * 0.75
      ;(soft.material as THREE.ShaderMaterial).uniforms.uK.value = k * 0.05
      // In vacuum the exhaust opens into a wide, faint bell.
      core.scale.set(1.6, 9 * (0.25 + 0.75 * k), 1.6)
      soft.scale.set(2.2, 11 * (0.3 + 0.9 * k), 2.2)
      const hot = Math.min(1, k * 1.4)
      ;(glowDisc.material as THREE.MeshBasicMaterial).color.setRGB(0.3 + 1.1 * hot, 0.3 + 1.05 * hot, 0.32 + 1.2 * hot)
      spin += dt * (4 + 40 * k)
      blades[0].rotation.y = spin
      blades[1].rotation.y = -spin
      for (const f of fans) (f.material as THREE.MeshBasicMaterial).color.setRGB(0.3 + 0.6 * k, 0.49 + 0.6 * k, 1.6)
      const flick = 0.85 + 0.15 * Math.sin(t * 40)
      for (const p of lift) (p.material as THREE.MeshBasicMaterial).opacity = 0.25 * flick
      strobe.scale.setScalar(Math.sin(t * 6.3) > 0.85 ? 1 : 1e-6) // (shrunk, not hidden: precompiled)
    },
  }
}
