import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * The stations' landmarks, built in code (original designs, at true scale, metres, feet at y = 0, +z the front):
 * a communications satellite on a lattice mast (About), a deep-space probe (Skills), a station habitat module
 * (Projects), a spaceplane on its gear (Experience), an observatory dome and its telescope (Education) and a
 * deep-space antenna (Contact). Each is hundreds of parts merged into one mesh per finish — a handful of draw
 * calls — in the comic edition's palette. Placed by experience/stations/Stations.tsx.
 */
export type LandmarkKind = 'satellite' | 'probe' | 'habitat' | 'spaceplane' | 'observatory' | 'antenna'

const std = (color: number, roughness: number, metalness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
const MATS = {
  white: std(0xece6d8, 0.5, 0.05),
  ink: std(0x1a1d2b, 0.45, 0.35),
  gold: std(0xc99a3e, 0.32, 1),
  steel: std(0x9aa3ad, 0.3, 0.9),
  solar: std(0x1d2b62, 0.28, 0.45, { emissive: new THREE.Color(0x0b1440), emissiveIntensity: 0.4 }),
  coral: std(0xff5b4a, 0.48, 0.08),
  yellow: std(0xffc93a, 0.45, 0.1),
  glass: std(0x0b1a24, 0.08, 0.4, { emissive: new THREE.Color(0x2fd8c4), emissiveIntensity: 0.6 }),
  // (dishes and domes are open shells: seen from behind too)
  shell: std(0xece6d8, 0.5, 0.05, { side: THREE.DoubleSide }),
}
type K = keyof typeof MATS
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)

class Kit {
  parts: Partial<Record<K, THREE.BufferGeometry[]>> = {}
  private o = new THREE.Object3D()
  put(geo: THREE.BufferGeometry, k: K, x: number, y: number, z: number, q?: THREE.Quaternion | THREE.Euler, s?: [number, number, number]) {
    const o = this.o
    o.position.set(x, y, z)
    if (q instanceof THREE.Quaternion) o.quaternion.copy(q)
    else if (q) o.quaternion.setFromEuler(q)
    else o.quaternion.identity()
    o.scale.set(...(s ?? [1, 1, 1]))
    o.updateMatrix()
    ;(this.parts[k] ??= []).push((geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(o.matrix))
  }
  rod(a: THREE.Vector3, b: THREE.Vector3, r: number, k: K, seg = 8) {
    const m = a.clone().add(b).multiplyScalar(0.5)
    this.put(new THREE.CylinderGeometry(r, r, a.distanceTo(b), seg), k, m.x, m.y, m.z, new THREE.Quaternion().setFromUnitVectors(Y, b.clone().sub(a).normalize()))
  }
  box(w: number, h: number, d: number, k: K, x: number, y: number, z: number, q?: THREE.Quaternion | THREE.Euler) {
    this.put(new THREE.BoxGeometry(w, h, d), k, x, y, z, q)
  }
  /** a lattice tower: four legs and cross-bracing, from y0 to y1, half-width w at the foot, wt at the top */
  lattice(y0: number, y1: number, w: number, wt: number, k: K, bays: number, r = 0.06) {
    const at = (i: number, y: number) => {
      const t = (y - y0) / (y1 - y0)
      const ww = w + (wt - w) * t
      return new THREE.Vector3(i < 2 ? -ww : ww, y, i % 2 ? -ww : ww)
    }
    for (let i = 0; i < 4; i++) this.rod(at(i, y0), at(i, y1), r * 1.6, k, 6)
    for (let b = 0; b < bays; b++) {
      const ya = y0 + ((y1 - y0) * b) / bays,
        yb = y0 + ((y1 - y0) * (b + 1)) / bays
      for (const [i, j] of [
        [0, 1],
        [1, 3],
        [3, 2],
        [2, 0],
      ]) {
        this.rod(at(i, ya), at(j, yb), r, k, 5)
        this.rod(at(i, yb), at(j, yb), r, k, 5)
      }
    }
  }
  /** a dish: a paraboloid of radius r and depth d, facing `dir` from `c`, with a rim and a feed on struts */
  dish(c: THREE.Vector3, dir: THREE.Vector3, r: number, d: number, k: K = 'shell') {
    const prof: THREE.Vector2[] = []
    for (let i = 0; i <= 16; i++) {
      const x = (i / 16) * r
      prof.push(new THREE.Vector2(Math.max(0.01, x), (x * x * d) / (r * r)))
    }
    const geo = new THREE.LatheGeometry(prof, 48)
    const q = new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize())
    this.put(geo, k, c.x, c.y, c.z, q)
    this.put(new THREE.TorusGeometry(r, r * 0.025, 6, 64), 'ink', ...c.clone().addScaledVector(dir, d).toArray(), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)))
    const feed = c.clone().addScaledVector(dir, r * 0.75)
    this.put(new THREE.CylinderGeometry(r * 0.06, r * 0.09, r * 0.22, 16), 'ink', feed.x, feed.y, feed.z, q)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q).multiplyScalar(r * 0.92)
      this.rod(c.clone().addScaledVector(dir, d).add(side), feed, r * 0.012, 'steel', 5)
    }
  }
  /** a solar wing: a dark panel of cells in a frame, centred at c, w × h, facing `n` */
  wing(c: THREE.Vector3, w: number, h: number, q: THREE.Quaternion) {
    this.put(new THREE.BoxGeometry(w, h, 0.05), 'solar', c.x, c.y, c.z, q)
    const cols = Math.max(2, Math.round(w / 1.2)),
      rows = Math.max(2, Math.round(h / 1.2))
    for (let i = 0; i <= cols; i++) {
      const p = new THREE.Vector3(-w / 2 + (i * w) / cols, 0, 0.03).applyQuaternion(q).add(c)
      this.put(new THREE.BoxGeometry(0.04, h, 0.03), 'steel', p.x, p.y, p.z, q)
    }
    for (let j = 0; j <= rows; j++) {
      const p = new THREE.Vector3(0, -h / 2 + (j * h) / rows, 0.03).applyQuaternion(q).add(c)
      this.put(new THREE.BoxGeometry(w, 0.04, 0.03), 'steel', p.x, p.y, p.z, q)
    }
  }
  build() {
    const g = new THREE.Group()
    for (const k of Object.keys(this.parts) as K[]) {
      const list = this.parts[k]!
      const m = new THREE.Mesh(mergeGeometries(list), MATS[k])
      m.castShadow = k !== 'glass'
      m.receiveShadow = true
      g.add(m)
    }
    return g
  }
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const yaw = (a: number) => new THREE.Quaternion().setFromAxisAngle(Y, a)

/** About — a communications satellite on a lattice mast: gold-foil bus, two long solar wings, a dish, antennas. */
function satellite() {
  const k = new Kit()
  k.lattice(0, 9, 1.4, 0.5, 'steel', 5)
  k.box(3.4, 0.3, 3.4, 'ink', 0, 0.15, 0) // (the footing)
  const b = 11 // the bus's centre
  k.box(2.4, 2.6, 2.4, 'gold', 0, b, 0)
  k.box(2.5, 0.12, 2.5, 'ink', 0, b + 1.32, 0)
  k.box(2.5, 0.12, 2.5, 'ink', 0, b - 1.32, 0)
  for (const s of [-1, 1]) {
    k.rod(v(s * 1.2, b, 0), v(s * 2.2, b, 0), 0.08, 'steel')
    for (let i = 0; i < 3; i++) k.wing(v(s * (3.5 + i * 2.6), b, 0), 2.4, 3.2, yaw(Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(Z, 0)))
    k.rod(v(s * 2.2, b, 0), v(s * 9.6, b, 0), 0.05, 'steel')
  }
  k.dish(v(0, b + 1.3, 1.1), v(0, 0.55, 1).normalize(), 1.6, 0.45)
  k.dish(v(0, b + 1.4, -0.9), v(0, 1, -0.4).normalize(), 0.7, 0.2)
  k.rod(v(0.8, b + 1.3, -0.6), v(0.8, b + 3.6, -0.6), 0.04, 'steel')
  k.rod(v(-0.8, b + 1.3, 0.6), v(-0.8, b + 3, 0.6), 0.04, 'steel')
  for (const [x, z] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ])
    k.put(new THREE.ConeGeometry(0.14, 0.3, 10), 'ink', x * 1.25, b - 1.3, z * 1.25, new THREE.Euler(Math.PI, 0, 0))
  k.box(0.6, 0.12, 0.08, 'coral', 0, b + 0.6, 1.22)
  return k.build()
}

/** Skills — a deep-space probe: a big high-gain dish over a ten-sided bus, a magnetometer boom, RTG booms. */
function probe() {
  const k = new Kit()
  k.lattice(0, 3.2, 1.6, 1.1, 'steel', 2, 0.07)
  k.box(4, 0.3, 4, 'ink', 0, 0.15, 0)
  const b = 4.4
  k.put(new THREE.CylinderGeometry(1.4, 1.4, 1.2, 10), 'gold', 0, b, 0)
  k.put(new THREE.CylinderGeometry(1.45, 1.45, 0.1, 10), 'ink', 0, b + 0.62, 0)
  k.put(new THREE.CylinderGeometry(0.7, 0.9, 0.8, 16), 'white', 0, b - 1, 0)
  k.dish(v(0, b + 0.8, 0), v(0, 1, 0), 3.6, 0.9)
  // the magnetometer boom, a long lattice
  for (let i = 0; i < 12; i++) k.box(0.08, 0.08, 1, 'steel', 0, b, 1.6 + i * 1, yaw(0))
  k.rod(v(0, b, 1.4), v(0, b, 13.5), 0.035, 'steel', 5)
  k.put(new THREE.SphereGeometry(0.22, 12, 8), 'ink', 0, b, 13.6)
  // two RTG booms with their finned cylinders
  for (const a of [2.2, 4.1]) {
    const dir = v(Math.cos(a), 0, Math.sin(a))
    k.rod(v(0, b, 0).addScaledVector(dir, 1.3), v(0, b, 0).addScaledVector(dir, 5), 0.06, 'steel')
    for (let i = 0; i < 3; i++) {
      const p = v(0, b, 0).addScaledVector(dir, 3.2 + i * 0.7)
      const q = new THREE.Quaternion().setFromUnitVectors(Y, dir)
      k.put(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 12), 'ink', p.x, p.y, p.z, q)
      for (let f = 0; f < 6; f++) {
        const fa = (f / 6) * Math.PI * 2
        k.put(new THREE.BoxGeometry(0.04, 0.58, 0.32), 'steel', p.x, p.y, p.z, q.clone().multiply(yaw(fa)).multiply(new THREE.Quaternion().setFromAxisAngle(Z, 0)))
      }
    }
  }
  k.box(0.9, 0.5, 0.5, 'coral', 1.3, b - 0.2, 0.6, yaw(0.5))
  return k.build()
}

/** Projects — a station habitat module on a cradle: ribbed cylinder, docking ports, windows, a solar array, radiators. */
function habitat() {
  const k = new Kit()
  const R = 2.2,
    L = 11,
    y = R + 1.4
  const along = new THREE.Quaternion().setFromUnitVectors(Y, v(1, 0, 0))
  // the cradle
  for (const x of [-3.6, 3.6]) {
    k.box(0.6, y - 0.6, 4.8, 'ink', x, (y - 0.6) / 2, 0)
    k.box(0.8, 0.3, 5.4, 'steel', x, 0.15, 0)
  }
  k.put(new THREE.CylinderGeometry(R, R, L, 40), 'white', 0, y, 0, along)
  for (let i = 0; i <= 6; i++) k.put(new THREE.TorusGeometry(R + 0.02, 0.07, 6, 48), 'ink', -L / 2 + (i * L) / 6, y, 0, yaw(Math.PI / 2))
  // end cones and docking ports
  for (const s of [-1, 1]) {
    const q = new THREE.Quaternion().setFromUnitVectors(Y, v(s, 0, 0))
    k.put(new THREE.CylinderGeometry(1.1, R, 1.2, 40), 'white', s * (L / 2 + 0.6), y, 0, q)
    k.put(new THREE.CylinderGeometry(0.9, 0.9, 0.8, 32), 'steel', s * (L / 2 + 1.6), y, 0, q)
    k.put(new THREE.TorusGeometry(0.95, 0.12, 8, 32), 'coral', s * (L / 2 + 2.0), y, 0, yaw(Math.PI / 2))
  }
  // a row of windows down each side
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const x = -3.6 + i * 1.8
      k.put(new THREE.CircleGeometry(0.32, 20), 'glass', x, y + 0.6, s * (R + 0.01), yaw(s > 0 ? 0 : Math.PI))
      k.put(new THREE.TorusGeometry(0.35, 0.05, 6, 20), 'steel', x, y + 0.6, s * (R + 0.02), yaw(s > 0 ? 0 : Math.PI))
    }
  // handrails, a yellow band, a mast with a solar array and radiators on the roof
  for (const s of [-1, 1]) k.rod(v(-4.6, y + 1.5, s * (R - 0.4)), v(4.6, y + 1.5, s * (R - 0.4)), 0.05, 'yellow', 6)
  k.put(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.5, 40), 'yellow', 3.2, y, 0, along)
  k.lattice(y + R - 0.2, y + R + 3.2, 0.3, 0.2, 'steel', 3, 0.04)
  for (const s of [-1, 1]) k.wing(v(s * 3.4, y + R + 3.2, 0), 5.6, 2, new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), -Math.PI / 2))
  for (const x of [-3, 0, 3]) k.box(1.6, 0.08, 1.2, 'white', x, y + R + 0.9, 0)
  return k.build()
}

/** Experience — a small spaceplane on its landing gear: lifting body, delta wings, twin fins, cockpit, engines. */
function spaceplane() {
  const k = new Kit()
  const y = 1.8
  // fuselage: a lathe from nose to tail, along +z
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const r = 1.35 * Math.sqrt(Math.min(1, t * 3.2)) * (1 - 0.25 * t)
    prof.push(new THREE.Vector2(Math.max(0.05, r), t * 12))
  }
  const fus = new THREE.LatheGeometry(prof, 32)
  k.put(fus, 'white', 0, y, 7, new THREE.Quaternion().setFromUnitVectors(Y, v(0, 0, -1)), [1, 0.62, 1])
  // the belly: dark heat tiles
  k.put(new THREE.BoxGeometry(2.2, 0.15, 10.5), 'ink', 0, y - 0.72, 1.6)
  // delta wings with coral tips and elevons
  const wingS = new THREE.Shape()
  wingS.moveTo(0, 0)
  wingS.lineTo(5.6, 4.2)
  wingS.lineTo(5.6, 6.4)
  wingS.lineTo(0, 7.2)
  wingS.closePath()
  const wg = new THREE.ExtrudeGeometry(wingS, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 })
  for (const s of [-1, 1]) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(Y, 0))
    k.put(wg, 'white', s * 0.9, y - 0.45, 4.6, q, [s, 1, 1])
    k.box(0.3, 0.22, 2.2, 'coral', s * 6.4, y - 0.36, -0.7)
    k.box(2.4, 0.08, 0.5, 'ink', s * 3.8, y - 0.36, -2.4)
    // twin fins
    const fin = new THREE.Shape()
    fin.moveTo(0, 0)
    fin.lineTo(2.2, 0)
    fin.lineTo(1.2, 2.6)
    fin.lineTo(0.4, 2.6)
    fin.closePath()
    k.put(new THREE.ExtrudeGeometry(fin, { depth: 0.12, bevelEnabled: false }), 'white', s * 1.6, y + 0.1, -4.4, yaw(-Math.PI / 2))
    k.box(0.14, 0.9, 1.0, 'coral', s * 1.64, y + 2.2, -3.6)
  }
  // cockpit glass, engines, nose tip
  k.put(new THREE.SphereGeometry(0.9, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 'glass', 0, y + 0.45, 4.6, undefined, [0.9, 0.55, 1.6])
  for (const x of [-0.55, 0.55]) {
    k.put(new THREE.CylinderGeometry(0.42, 0.55, 0.9, 20, 1, true), 'ink', x, y, -5.3, new THREE.Quaternion().setFromUnitVectors(Y, v(0, 0, -1)))
    k.put(new THREE.CylinderGeometry(0.48, 0.48, 0.25, 20), 'gold', x, y, -4.8, new THREE.Quaternion().setFromUnitVectors(Y, v(0, 0, -1)))
  }
  k.put(new THREE.SphereGeometry(0.22, 12, 8), 'ink', 0, y, 7.05)
  // landing gear: struts and wheels
  for (const [x, z] of [
    [0, 5.4],
    [-1.6, -1.6],
    [1.6, -1.6],
  ]) {
    k.rod(v(x, y - 0.6, z), v(x, 0.4, z), 0.09, 'steel')
    k.put(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 16), 'ink', x, 0.4, z, new THREE.Euler(0, 0, Math.PI / 2))
  }
  k.box(0.8, 0.08, 0.3, 'yellow', 0, y + 0.55, 2.6)
  return k.build()
}

/** Education — an observatory: a drum with a ribbed dome, its slit open, a telescope inside, steps and a sign. */
function observatory() {
  const k = new Kit()
  const R = 4.2,
    H = 3.4
  k.put(new THREE.CylinderGeometry(R + 0.6, R + 0.8, 0.5, 48), 'ink', 0, 0.25, 0)
  k.put(new THREE.CylinderGeometry(R, R, H, 48), 'white', 0, 0.5 + H / 2, 0)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    k.box(0.1, H, 0.12, 'ink', Math.cos(a) * (R + 0.02), 0.5 + H / 2, Math.sin(a) * (R + 0.02), yaw(-a))
  }
  k.put(new THREE.TorusGeometry(R + 0.05, 0.12, 8, 64), 'coral', 0, 0.5 + H, 0, new THREE.Euler(Math.PI / 2, 0, 0))
  // the dome, open along a slit facing +z, its ribs
  const dome = new THREE.SphereGeometry(R, 48, 24, 0.22, Math.PI * 2 - 0.44, 0, Math.PI / 2)
  k.put(dome, 'shell', 0, 0.5 + H, 0, yaw(Math.PI / 2))
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.3) continue
    k.put(new THREE.TorusGeometry(R + 0.02, 0.06, 6, 32, Math.PI / 2), 'steel', 0, 0.5 + H, 0, new THREE.Euler(0, a, Math.PI / 2))
  }
  // the telescope: a tube on a fork, pointing up through the slit
  const tq = new THREE.Quaternion().setFromUnitVectors(Y, v(0, 1, 0.75).normalize())
  const tc = v(0, 0.5 + H + 1.4, 0.4)
  k.put(new THREE.CylinderGeometry(0.75, 0.75, 5.2, 24), 'ink', tc.x, tc.y, tc.z, tq)
  k.put(new THREE.CylinderGeometry(0.8, 0.8, 0.4, 24), 'gold', ...tc.clone().addScaledVector(v(0, 1, 0.75).normalize(), 2.5).toArray(), tq)
  k.put(new THREE.CircleGeometry(0.7, 24), 'glass', ...tc.clone().addScaledVector(v(0, 1, 0.75).normalize(), 2.71).toArray(), tq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), -Math.PI / 2)))
  // the door, steps and a yellow sign band
  k.box(1.6, 2.4, 0.2, 'ink', 0, 1.7, -R - 0.02)
  for (let i = 0; i < 3; i++) k.box(2.2, 0.18, 0.5, 'steel', 0, 0.09 + i * 0.18, -R - 0.6 - (2 - i) * 0.45)
  k.box(3, 0.5, 0.1, 'yellow', 0, 3.3, -R - 0.06)
  return k.build()
}

/** Contact — a deep-space antenna: a great dish on an alidade, a counterweight, a feed cone, a control hut. */
function antenna() {
  const k = new Kit()
  k.put(new THREE.CylinderGeometry(4, 4.4, 0.6, 32), 'ink', 0, 0.3, 0)
  // the alidade: two A-frames
  for (const x of [-2.2, 2.2]) {
    k.rod(v(x, 0.6, -2.6), v(x, 7.5, 0), 0.25, 'white', 10)
    k.rod(v(x, 0.6, 2.6), v(x, 7.5, 0), 0.25, 'white', 10)
    k.rod(v(x, 3, -1.7), v(x, 3, 1.7), 0.14, 'steel')
  }
  k.rod(v(-2.4, 7.5, 0), v(2.4, 7.5, 0), 0.32, 'steel', 12)
  // the dish, tipped back to the sky, on its back structure
  const dir = v(0, 0.75, 0.66).normalize()
  const c = v(0, 7.6, 0).addScaledVector(dir, 0.6)
  k.dish(c, dir, 6.2, 1.7)
  k.put(new THREE.CylinderGeometry(1.4, 2.2, 1.2, 24), 'white', ...v(0, 7.6, 0).addScaledVector(dir, -0.2).toArray(), new THREE.Quaternion().setFromUnitVectors(Y, dir))
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const side = v(Math.cos(a), 0, Math.sin(a)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir)).multiplyScalar(5.8)
    k.rod(v(0, 7.6, 0), c.clone().add(side).addScaledVector(dir, 1.4), 0.07, 'steel', 5)
  }
  k.box(2.2, 1.4, 1.2, 'ink', 0, 7.2, -1.6) // (the counterweight)
  // a small control hut with a door and a coral stripe
  k.box(3, 2.4, 2.4, 'white', 5.6, 1.2, 2.4)
  k.box(0.8, 1.6, 0.06, 'ink', 4.6, 0.8, 3.62)
  k.box(3.02, 0.3, 2.42, 'coral', 5.6, 2.1, 2.4)
  k.rod(v(6.6, 2.4, 2), v(6.6, 4.4, 2), 0.04, 'steel')
  return k.build()
}

export const LANDMARK_MODELS: Record<LandmarkKind, () => THREE.Group> = { satellite, probe, habitat, spaceplane, observatory, antenna }
