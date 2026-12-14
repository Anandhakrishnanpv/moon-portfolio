import * as THREE from 'three'
import { ANISO } from '../../app/gpu'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * The party's dancers (collect/AlienParty.tsx): a lifelike alien in a belly-dance costume, an original design.
 *
 * The alien: 2.2 m, slender, a large domed cranium narrowing to a small chin; big glossy black almond eyes tilted
 * up at the outer corners (each with a catchlight), nostril slits, a thin mouth; a long neck; long arms and hands of
 * three long fingers and a thumb; a soft round belly. Skin: a mottled grey-green with pores (procedural, as colour
 * and bump), a soft sheen and a faint clear coat, tinted per dancer.
 *
 * The costume: a sequined top with a beaded fringe; a low hip belt with a point at the front and two rows of gold
 * coins; a sheer chiffon skirt to the ankles that flows and swings with the hips (a vertex wave, `setCloth`); a coin
 * collar, stacked bangles, anklets, and a coin headpiece with a jewel on the forehead and coin chains at the temples.
 *
 * A rigid rig (groups for hips, chest, head, shoulders, elbows, legs, as the dance needs); each group's parts are
 * merged per material at the end, about thirty draw calls a dancer.
 */
export interface Alien {
  root: THREE.Group
  dancer: THREE.Group
  hips: THREE.Group
  belly: THREE.Mesh
  belt: THREE.Group
  chest: THREE.Group
  head: THREE.Group
  eyes: THREE.Group
  sl: THREE.Group
  sr: THREE.Group
  el: THREE.Group
  er: THREE.Group
  /** the headpiece's coin chains (swing about z) */
  al: THREE.Group
  ar: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  skirt: THREE.MeshPhysicalMaterial
}

const SKIN_TONES = ['#9fb3a4', '#a7b6c4', '#b3a9c2', '#8fb5ae', '#b4bd9a']
// costume [fabric, sheer, metal]
const COSTUMES: [string, string, string][] = [
  ['#0f8f8a', '#38d1c4', '#e4ac4c'],
  ['#b0175c', '#ff5fa2', '#e4ac4c'],
  ['#5a2aa8', '#a37bff', '#d9dde4'],
  ['#b3121f', '#ff5a4a', '#e4ac4c'],
  ['#127a3e', '#4fe08a', '#e4ac4c'],
]

// ── textures (made once) ──
let tex: { skin: THREE.CanvasTexture; skinBump: THREE.CanvasTexture; sequin: THREE.CanvasTexture } | null = null
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x),
    yi = Math.floor(y)
  const xf = x - xi,
    yf = y - yi
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi),
    b = hash(xi + 1, yi),
    c = hash(xi, yi + 1),
    d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function textures() {
  if (tex) return tex
  const S = 512
  const make = () => {
    const c = document.createElement('canvas')
    c.width = c.height = S
    return c
  }
  // skin: mottling, darker freckles, faint veins (grey: the material's colour tints it)
  const cs = make(),
    cb = make()
  const gs = cs.getContext('2d')!,
    gb = cb.getContext('2d')!
  const img = gs.createImageData(S, S),
    bump = gb.createImageData(S, S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      // (tileable enough at this scale: the noise wraps by sampling a torus)
      const nx = x / S,
        ny = y / S
      const f = (k: number) => vnoise(nx * k, ny * k) * 0.5 + vnoise(nx * k * 2.1 + 7, ny * k * 2.1) * 0.3 + vnoise(nx * k * 4.3, ny * k * 4.3 + 3) * 0.2
      const mott = f(6)
      const fine = vnoise(nx * 180, ny * 180)
      const freck = vnoise(nx * 70 + 11, ny * 70) > 0.86 ? 0.045 : 0
      const vein = Math.abs(Math.sin((nx * 9 + f(3) * 2.2) * Math.PI)) < 0.035 ? 0.07 : 0
      const v = 0.84 + (mott - 0.5) * 0.16 - freck - vein * 0.6 + (fine - 0.5) * 0.03
      const i = (y * S + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v * 255))
      img.data[i + 3] = 255
      const bv = 128 + (fine - 0.5) * 50 + (mott - 0.5) * 30 - vein * 250
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = Math.max(0, Math.min(255, bv))
      bump.data[i + 3] = 255
    }
  gs.putImageData(img, 0, 0)
  gb.putImageData(bump, 0, 0)
  // sequins: rows of little discs, each catching the light a little differently
  const cq = document.createElement('canvas')
  cq.width = cq.height = 256
  const gq = cq.getContext('2d')!
  gq.fillStyle = '#5a5a5a'
  gq.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 10)
    for (let x = (y / 10) % 2 ? 5 : 0; x < 262; x += 10) {
      const l = 150 + hash(x, y) * 105
      gq.fillStyle = `rgb(${l},${l},${l})`
      gq.beginPath()
      gq.arc(x, y, 4.6, 0, Math.PI * 2)
      gq.fill()
      gq.fillStyle = 'rgba(255,255,255,0.8)'
      gq.beginPath()
      gq.arc(x - 1.5, y - 1.5, 1.2, 0, Math.PI * 2)
      gq.fill()
    }
  const wrap = (c: HTMLCanvasElement, srgb: boolean, rep: number) => {
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rep, rep)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = ANISO
    return t
  }
  tex = { skin: wrap(cs, true, 1), skinBump: wrap(cb, false, 1), sequin: wrap(cq, true, 3) }
  return tex
}

// ── shapes ──
type V2 = [number, number]
/** A turned shape from (radius, height) pairs. */
const lathe = (pts: V2[], segs = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs)
/** A limb hanging down from its joint: length L, radius r0 at the top to r1 at the bottom, rounded ends. */
function limb(L: number, r0: number, r1: number, segs = 18) {
  // (a rounded cap at the joint, from the top down)
  const p: V2[] = [[0.0001, r0 * 0.6]]
  for (let k = 1; k <= 4; k++) {
    const a = (k / 4) * (Math.PI / 2)
    p.push([r0 * Math.sin(a), r0 * 0.6 * Math.cos(a)])
  }
  const n = 8
  for (let k = 1; k < n; k++) {
    const f = k / n
    // (a little muscle swell in the upper third)
    const r = r0 + (r1 - r0) * f + Math.sin(f * Math.PI) * r0 * 0.12
    p.push([r, -L * f])
  }
  for (let k = 0; k <= 4; k++) {
    const a = (k / 4) * (Math.PI / 2)
    p.push([r1 * Math.cos(a), -L - r1 * Math.sin(a) * 0.6])
  }
  p.push([0, -L - r1 * 0.6 - 0.0001])
  // lathe wants increasing order along the profile: flip so it runs bottom to top
  return lathe(p.reverse(), segs)
}
const sphere = (r: number, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h)

/** Parts collected per group, merged per material when the alien is finished. */
class Builder {
  parts = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>()
  add(parent: THREE.Object3D, mat: THREE.Material, g: THREE.BufferGeometry, p: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1, r: [number, number, number] = [0, 0, 0]) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    )
    const geo = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m)
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
    let byMat = this.parts.get(parent)
    if (!byMat) this.parts.set(parent, (byMat = new Map()))
    const list = byMat.get(mat) ?? []
    list.push(geo)
    byMat.set(mat, list)
  }
  finish() {
    for (const [parent, byMat] of this.parts)
      for (const [mat, geos] of byMat) {
        const merged = mergeGeometries(geos)
        const mesh = new THREE.Mesh(merged, mat)
        mesh.frustumCulled = false
        parent.add(mesh)
      }
    this.parts.clear()
  }
}
const grp = (p: [number, number, number] = [0, 0, 0]) => {
  const g = new THREE.Group()
  g.position.set(...p)
  return g
}

/** A coin (faces z), for fringes and chains. */
const COIN = (() => {
  const g = new THREE.CylinderGeometry(0.022, 0.022, 0.004, 14)
  g.rotateX(Math.PI / 2)
  return g
})()

export function makeAlien(i: number): Alien {
  const T = textures()
  const [fabricC, sheerC, metalC] = COSTUMES[i % COSTUMES.length]
  const skinC = SKIN_TONES[i % SKIN_TONES.length]
  // materials (per dancer: the tints differ; the shader programs are shared)
  const skin = new THREE.MeshPhysicalMaterial({
    color: skinC,
    map: T.skin,
    bumpMap: T.skinBump,
    bumpScale: 0.6,
    roughness: 0.52,
    sheen: 0.6,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(skinC).lerp(new THREE.Color('#ffffff'), 0.5),
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    emissive: new THREE.Color(skinC).multiplyScalar(0.1),
  })
  const skinDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(skinC).multiplyScalar(0.35), roughness: 0.7 })
  const eye = new THREE.MeshPhysicalMaterial({ color: '#05060a', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, metalness: 0.1, emissive: '#0b1a22', emissiveIntensity: 0.6 })
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const metal = new THREE.MeshStandardMaterial({ color: metalC, metalness: 0.9, roughness: 0.28, emissive: new THREE.Color(metalC).multiplyScalar(0.12) })
  const sequin = new THREE.MeshStandardMaterial({ color: fabricC, map: T.sequin, metalness: 0.75, roughness: 0.32, emissive: new THREE.Color(fabricC).multiplyScalar(0.15) })
  const jewel = new THREE.MeshStandardMaterial({ color: sheerC, emissive: sheerC, emissiveIntensity: 0.9, roughness: 0.15 })
  const skirt = new THREE.MeshPhysicalMaterial({
    color: sheerC,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.6,
    sheen: 1,
    sheenColor: new THREE.Color(sheerC).lerp(new THREE.Color('#ffffff'), 0.4),
    sheenRoughness: 0.3,
    emissive: new THREE.Color(sheerC).multiplyScalar(0.12),
  })
  flowingCloth(skirt)

  const B = new Builder()
  const root = grp()
  const dancer = grp()
  root.add(dancer)

  // ── legs (from the hip joints) ──
  const leg = (side: 1 | -1) => {
    const g = grp([0.1 * side, 0.98, 0])
    B.add(g, skin, limb(0.47, 0.075, 0.05), [0, 0, 0])
    B.add(g, skin, sphere(0.052), [0, -0.47, 0])
    B.add(g, skin, limb(0.44, 0.05, 0.034), [0, -0.47, 0])
    // the foot: long, three-toed
    B.add(g, skin, sphere(1), [0, -0.94, 0.05], [0.045, 0.03, 0.11])
    for (const tx of [-0.025, 0, 0.025]) B.add(g, skin, sphere(1), [tx, -0.95, 0.15], [0.014, 0.012, 0.035])
    // anklet: a band and a few coins
    B.add(g, metal, new THREE.TorusGeometry(0.042, 0.006, 6, 24), [0, -0.88, 0], 1, [Math.PI / 2, 0, 0])
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      B.add(g, metal, COIN, [Math.sin(a) * 0.046, -0.9, Math.cos(a) * 0.046], 0.6, [0, a, 0])
    }
    dancer.add(g)
    return g
  }
  const legL = leg(-1)
  const legR = leg(1)

  // ── hips: pelvis, belly, the belt, the skirt ──
  const hips = grp([0, 0.95, 0])
  dancer.add(hips)
  B.add(hips, skin, lathe([[0.0001, -0.06], [0.1, -0.05], [0.16, 0.02], [0.175, 0.1], [0.16, 0.2], [0.13, 0.3], [0.115, 0.42], [0.0001, 0.48]]), [0, 0, 0], [1, 1, 0.78])
  const belly = new THREE.Mesh(sphere(1, 28, 20), skin)
  belly.position.set(0, 0.17, 0.035)
  belly.scale.set(0.155, 0.15, 0.13)
  belly.userData.base = belly.scale.clone()
  belly.userData.z = belly.position.z
  hips.add(belly)
  B.add(hips, skinDark, sphere(0.011), [0, 0.18, 0.163]) // (the navel)
  const belt = grp([0, 0.07, 0])
  hips.add(belt)
  // the belt: a sequined band, lower at the front to a point
  {
    const band = new THREE.CylinderGeometry(0.185, 0.19, 0.07, 40, 4, true)
    const p = band.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k),
        z = p.getZ(k)
      const front = Math.max(0, z / 0.19) ** 3
      p.setY(k, p.getY(k) - front * 0.07)
      p.setX(k, x * 1)
      p.setZ(k, z * 0.8)
    }
    band.computeVertexNormals()
    B.add(belt, sequin, band)
    B.add(belt, metal, new THREE.TorusGeometry(0.188, 0.006, 6, 48), [0, 0.035, 0], [1, 1, 0.8], [Math.PI / 2, 0, 0])
    // two rows of coins, longer at the front
    for (let row = 0; row < 2; row++)
      for (let k = 0; k < 30; k++) {
        const a = ((k + row * 0.5) / 30) * Math.PI * 2
        const x = Math.sin(a) * 0.195,
          z = Math.cos(a) * 0.195 * 0.8
        const front = Math.max(0, Math.cos(a)) ** 3
        const y = -0.045 - row * 0.032 - front * 0.07
        B.add(belt, metal, COIN, [x, y, z], 1, [0, a, 0])
        B.add(belt, metal, new THREE.CylinderGeometry(0.0025, 0.0025, 0.03, 4), [x, y + 0.02, z])
      }
    // a jewel at the point
    B.add(belt, jewel, sphere(0.02), [0, -0.075, 0.16])
  }
  // the skirt: sheer chiffon from the belt to the ankles
  {
    const g = new THREE.CylinderGeometry(0.19, 0.43, 0.92, 96, 16, true)
    g.translate(0, -0.46 - 0.02, 0)
    // folds: deeper towards the hem, and a little gathering just under the belt
    {
      const p = g.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k),
          y = p.getY(k),
          z = p.getZ(k)
        const down = Math.min(1, Math.max(0, -(y + 0.02) / 0.92))
        const a = Math.atan2(z, x)
        const fold = (Math.sin(a * 14) * 0.6 + Math.sin(a * 23 + 1.3) * 0.4) * (0.006 + 0.03 * down)
        const bell = 1 + 0.18 * Math.sin(down * Math.PI) // (a gentle bell, not a cone)
        const rr = Math.hypot(x, z)
        const k2 = (rr * bell + fold) / Math.max(1e-6, rr)
        p.setXYZ(k, x * k2, y, z * k2 * 0.85)
      }
      g.computeVertexNormals()
    }
    const m = new THREE.Mesh(g, skirt)
    m.frustumCulled = false
    m.renderOrder = 2
    hips.add(m)
    // a sequined hem
    B.add(hips, sequin, new THREE.TorusGeometry(0.43, 0.008, 6, 64), [0, -0.94, 0], [1, 1, 0.85], [Math.PI / 2, 0, 0])
  }

  // ── chest: torso, the sequined top, collar, shoulders, neck, head ──
  const chest = grp([0, 0.43, 0])
  hips.add(chest)
  B.add(chest, skin, lathe([[0.0001, -0.06], [0.12, -0.05], [0.13, 0.04], [0.155, 0.14], [0.172, 0.22], [0.178, 0.27], [0.12, 0.315], [0.05, 0.33], [0.0001, 0.335]]), [0, 0, 0], [1, 1, 0.7])
  // the top: two cups, a band, a beaded fringe
  for (const side of [-1, 1]) B.add(chest, sequin, sphere(1, 20, 14), [0.06 * side, 0.165, 0.088], [0.064, 0.052, 0.032], [0, 0.35 * side, 0])
  B.add(chest, sequin, new THREE.TorusGeometry(0.135, 0.014, 6, 40), [0, 0.12, 0], [1, 1, 0.72], [Math.PI / 2, 0, 0])
  for (let k = 0; k < 22; k++) {
    const a = -1.3 + (k / 21) * 2.6
    const x = Math.sin(a) * 0.137,
      z = Math.cos(a) * 0.137 * 0.72
    const len = 0.04 + (1 - Math.abs(a) / 1.3) * 0.03
    B.add(chest, metal, new THREE.CylinderGeometry(0.003, 0.003, len, 4), [x, 0.11 - len / 2, z])
    B.add(chest, metal, sphere(0.007, 8, 6), [x, 0.11 - len, z])
  }
  // collar
  B.add(chest, metal, new THREE.TorusGeometry(0.09, 0.008, 6, 36), [0, 0.3, 0.01], [1, 1, 0.8], [Math.PI / 2 - 0.25, 0, 0])
  for (let k = 0; k < 9; k++) {
    const a = -0.9 + (k / 8) * 1.8
    B.add(chest, metal, COIN, [Math.sin(a) * 0.095, 0.27 - Math.cos(a) * 0.012, Math.cos(a) * 0.08], 0.8, [0, a, 0])
  }
  // the base of the neck, sloping into the shoulders
  B.add(chest, skin, lathe([[0.0001, 0.22], [0.15, 0.24], [0.12, 0.285], [0.075, 0.32], [0.05, 0.36], [0.044, 0.39], [0.0001, 0.4]]), [0, 0, -0.01], [1, 1, 0.66])

  // arms: shoulder → elbow → hand
  const arm = (side: 1 | -1) => {
    const shoulder = grp([0.17 * side, 0.26, 0])
    B.add(shoulder, skin, sphere(0.048), [0, 0, 0])
    B.add(shoulder, skin, limb(0.31, 0.042, 0.03), [0, 0, 0])
    const elbow = grp([0, -0.31, 0])
    shoulder.add(elbow)
    B.add(elbow, skin, sphere(0.031), [0, 0, 0])
    B.add(elbow, skin, limb(0.29, 0.031, 0.022), [0, 0, 0])
    // bangles
    for (const y of [-0.235, -0.25, -0.265]) B.add(elbow, metal, new THREE.TorusGeometry(0.03, 0.005, 6, 20), [0, y, 0], 1, [Math.PI / 2, 0, 0])
    // the hand: a slim palm, three long fingers spread a little, a thumb
    B.add(elbow, skin, sphere(1), [0, -0.33, 0], [0.032, 0.05, 0.014])
    for (const [k, a] of [
      [-1, -0.18],
      [0, 0],
      [1, 0.18],
    ]) {
      const f = limb(0.13, 0.009, 0.006, 8)
      B.add(elbow, skin, f, [k * 0.016, -0.37, 0], 1, [0, 0, a * side])
    }
    B.add(elbow, skin, limb(0.07, 0.009, 0.006, 8), [0.026 * side, -0.33, 0.008], 1, [0.3, 0, 0.7 * side])
    chest.add(shoulder)
    return { shoulder, elbow }
  }
  const L = arm(-1)
  const R = arm(1)

  // the head: a large cranium narrowing to a small chin
  const head = grp([0, 0.42, 0])
  chest.add(head)
  // the neck, rising behind the chin into the underside of the cranium
  B.add(head, skin, lathe([[0.0001, -0.08], [0.043, -0.075], [0.036, 0.0], [0.04, 0.1], [0.06, 0.16], [0.0001, 0.19]]), [0, 0, -0.045])
  B.add(
    head,
    skin,
    lathe(
      [
        [0.0001, -0.005],
        [0.035, 0.0],
        [0.06, 0.02],
        [0.08, 0.06],
        [0.1, 0.11],
        [0.13, 0.18],
        [0.165, 0.26],
        [0.185, 0.33],
        [0.19, 0.39],
        [0.18, 0.45],
        [0.15, 0.5],
        [0.1, 0.535],
        [0.0001, 0.55],
      ],
      36,
    ),
    [0, 0, 0],
    [1, 1, 0.92],
  )
  // the eyes: big, black, glossy, almond-shaped, tilted
  const eyes = grp([0, 0.2, 0])
  head.add(eyes)
  for (const side of [-1, 1]) {
    B.add(eyes, eye, sphere(1, 28, 18), [0.068 * side, 0, 0.112], [0.062, 0.034, 0.04], [0, 0.35 * side, 0.42 * side])
    B.add(eyes, glint, sphere(0.007, 8, 6), [0.075 * side + 0.012, 0.013, 0.148])
    // a lid crease above each
    B.add(eyes, skinDark, new THREE.TorusGeometry(0.06, 0.003, 4, 20, Math.PI * 0.8), [0.068 * side, 0.004, 0.115], [1, 0.6, 1], [0, 0.35 * side, 0.42 * side + Math.PI * 0.1])
  }
  // nostrils and mouth
  for (const side of [-1, 1]) B.add(head, skinDark, sphere(1, 8, 6), [0.011 * side, 0.1, 0.098], [0.004, 0.009, 0.004])
  B.add(head, skinDark, new THREE.TorusGeometry(0.026, 0.0035, 4, 20, Math.PI), [0, 0.062, 0.078], [1, 0.5, 1], [0.2, 0, Math.PI])
  // the headpiece: a coin band, a jewel on the forehead, chains at the temples
  B.add(head, metal, new THREE.TorusGeometry(0.188, 0.007, 6, 48), [0, 0.36, -0.01], [1, 1, 0.92], [Math.PI / 2 + 0.2, 0, 0])
  for (let k = 0; k < 13; k++) {
    const a = -1 + (k / 12) * 2
    B.add(head, metal, COIN, [Math.sin(a) * 0.19, 0.345 - Math.cos(a) * 0.02, Math.cos(a) * 0.168 + 0.005], 0.75, [-0.2, a, 0])
  }
  B.add(head, jewel, sphere(0.018), [0, 0.38, 0.175])
  const chain = (side: 1 | -1) => {
    const g = grp([0.18 * side, 0.32, 0.03])
    for (let k = 0; k < 5; k++) B.add(g, metal, COIN, [0, -0.02 - k * 0.028, 0], 0.8, [0, (Math.PI / 2) * side, 0])
    B.add(g, metal, new THREE.CylinderGeometry(0.002, 0.002, 0.14, 4), [0, -0.07, 0])
    head.add(g)
    return g
  }
  const al = chain(-1)
  const ar = chain(1)

  B.finish()
  root.traverse((o) => {
    o.frustumCulled = false
  })
  return { root, dancer, hips, belly, belt, chest, head, eyes, sl: L.shoulder, sr: R.shoulder, el: L.elbow, er: R.elbow, al, ar, legL, legR, skirt }
}

/** The skirt's flow: ripples that run round and down the hem, and a swing that follows the hips. */
function flowingCloth(m: THREE.MeshPhysicalMaterial) {
  m.userData.u = { uTime: { value: 0 }, uSwing: { value: 0 }, uLift: { value: 0 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSwing; uniform float uLift;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float down = clamp(-(position.y + 0.02) / 0.92, 0.0, 1.0);
        float ang = atan(position.z, position.x);
        float w = down * down;
        vec2 dir = normalize(position.xz + 1e-5);
        float ripple = sin(ang * 5.0 + uTime * 3.2) * 0.035 + sin(ang * 9.0 - uTime * 4.7) * 0.015;
        transformed.xz += dir * (ripple * w + uLift * w * 0.35);
        transformed.x += uSwing * w * 0.22;
        transformed.y += uLift * w * 0.25;`,
      )
  }
  m.customProgramCacheKey = () => 'party-skirt'
}

/** Per frame: the skirt follows the hips (`swing`: their sideways speed) and flares on spins and jumps (`lift`). */
export function setCloth(a: Alien, t: number, swing: number, lift: number) {
  const u = a.skirt.userData.u
  u.uTime.value = t
  u.uSwing.value += (swing - u.uSwing.value) * 0.15
  u.uLift.value += (lift - u.uLift.value) * 0.1
}
