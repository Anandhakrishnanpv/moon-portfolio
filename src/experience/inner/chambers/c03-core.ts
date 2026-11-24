import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE_GLSL } from '../../../shaders/common'
import { hollowHooks } from '../hooks'
import type { ChamberBuilder, Kit } from '../kit'

/* ════════════════════════════════════════════════════════════════════════════════════════════════════════
 * Batch D's shared hardware (c03, c04, c11, c20 — the Deep): transforms, a bin that merges a moving part's
 * geometry per material, the lamp shader, and the hall they stand in (rock piers clad in hull plate,
 * panelled walls, a vault open to the hollow's sun, a portal at +z).
 * ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
type G = THREE.BufferGeometry
export const TAU = Math.PI * 2
export const DOOR_A = Math.PI / 2 // the door's bearing (+z)
export const offDoor = (a: number) => Math.abs(Math.atan2(Math.sin(a - DOOR_A), Math.cos(a - DOOR_A)))

/** Transforms in place: rotate about x, then z, then y; then translate. */
export function tf<T extends G>(g: T, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): T {
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  if (ry) g.rotateY(ry)
  g.translate(x, y, z)
  return g
}
/** Sets a part on a ring: local +z points outward (away from the centre), local +x along the ring. */
export function onRing<T extends G>(g: T, a: number, r: number, y = 0): T {
  g.rotateY(Math.PI / 2 - a)
  g.translate(Math.cos(a) * r, y, Math.sin(a) * r)
  return g
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
export const cyl = (rt: number, rb: number, h: number, s = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open)
/** A horizontal ring of tube at height y. */
export function hoop(r: number, tube: number, y: number, seg = 64, rad = 6, arcA = TAU) {
  const g = new THREE.TorusGeometry(r, tube, rad, seg, arcA)
  g.rotateX(Math.PI / 2)
  g.translate(0, y, 0)
  return g
}
const UP = new THREE.Vector3(0, 1, 0)
/** A box (w × d section) from point a to point b. */
export function beam(a: THREE.Vector3Like, b: THREE.Vector3Like, w: number, d = w, round = false) {
  const A = new THREE.Vector3(a.x, a.y, a.z),
    B = new THREE.Vector3(b.x, b.y, b.z)
  const dir = B.clone().sub(A)
  const len = dir.length()
  const g = round ? cyl(w, w, len, 8) : box(w, len, d)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()))
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)
  return g
}
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** A pipe along points. */
export const pipe = (pts: THREE.Vector3[], r: number, seg = 24, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad)

function flat(g: G) {
  const n = g.index ? g.toNonIndexed() : g
  for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') n.deleteAttribute(a)
  if (!n.getAttribute('normal')) n.computeVertexNormals()
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2))
  if (n !== g) g.dispose()
  return n
}
/** Geometry for one moving part, merged per material into a group. */
export class Bin {
  m = new Map<THREE.Material, G[]>()
  add(g: G, mat: THREE.Material) {
    const l = this.m.get(mat) ?? []
    l.push(g)
    this.m.set(mat, l)
    return this
  }
  into<T extends THREE.Object3D>(o: T): T {
    for (const [mat, list] of this.m) {
      const merged = mergeGeometries(list.map(flat))
      for (const g of list) g.dispose()
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, mat)
      const basic = (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial || (mat as THREE.ShaderMaterial).isShaderMaterial
      mesh.castShadow = !basic && !mat.transparent
      mesh.receiveShadow = !basic
      o.add(mesh)
    }
    this.m.clear()
    return o
  }
}

export const VERT = /* glsl */ `varying vec2 vUv; varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){ vUv = uv; vP = position; vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
p = instanceMatrix * p;
#endif
vec4 mv = modelViewMatrix * p; vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`
/** A lamp whose brightness is a uniform (for fixtures that dim, flicker or die). */
export function lampMat(k: Kit, r: number, g: number, b: number, i = 1) {
  return k.own(
    new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(r, g, b) }, uI: { value: i } },
      vertexShader: VERT,
      fragmentShader: `uniform vec3 uC; uniform float uI; void main(){ gl_FragColor = vec4(uC * uI, 1.0); }`,
      toneMapped: false,
    }),
  )
}

export type ShellOpts = {
  R: number // the wall's ring
  bays: number
  doorHalf: number // rad
  pierH: number
  wallH: number // the stone wall's top
  vault: 'dome' | 'nave'
  apex: number // the vault's crown
  oculus?: number // dome: the open crown's radius
  lamps?: THREE.Material
  /** bays left open below (for a tunnel mouth or a recess the caller builds) */
  openBays?: number[]
}
/** The hall: piers, walls, buttresses, a portal at +z and the vault. Returns the piers' and bays' bearings. */
export function shell(k: Kit, o: ShellOpts) {
  const { mat } = k
  const lamp = o.lamps ?? mat.cyan
  const step = (TAU - 2 * o.doorHalf) / o.bays
  const piers: number[] = []
  for (let j = 0; j <= o.bays; j++) piers.push(DOOR_A + o.doorHalf + j * step)
  for (const a of piers) {
    // the pier: a rock foot, a hull-clad shaft, gold collars, a lamp
    k.add(onRing(tf(box(3.6, 3.2, 4.6), 0, 1.6, 0.9), a, o.R), mat.stone, { solid: true })
    k.add(onRing(tf(box(2.4, o.pierH, 3.0), 0, o.pierH / 2, 0.8), a, o.R), mat.stone, { solid: true })
    k.add(onRing(tf(box(1.6, o.pierH - 4.5, 0.45), 0, 3.2 + (o.pierH - 4.5) / 2, -0.9), a, o.R), mat.hull)
    for (const y of [3.4, o.pierH * 0.55, o.pierH - 1.2]) k.add(onRing(tf(box(2.7, 0.6, 3.3), 0, y, 0.8), a, o.R), mat.gold)
    k.add(onRing(tf(box(0.5, 0.32, 0.3), 0, 7.2, -1.25), a, o.R), lamp)
    k.add(onRing(tf(box(0.9, 0.5, 0.5), 0, 7.65, -1.15), a, o.R), mat.dark)
    // a buttress outside, down to the plinth's rim
    const g = beam(v3(0, 0.2, 3.6), v3(0, o.pierH * 0.62, 1.2), 1.8, 1.4)
    k.add(onRing(g, a, o.R), mat.worn)
  }
  // ── the bays: hull plate below, a dark machinery band, the stone wall above ──
  const span = (a0: number, a1: number, y0: number, y1: number, m: THREE.Material, depth: number, inset: number, solid = false) => {
    const mid = (a0 + a1) / 2
    const w = 2 * o.R * Math.sin((a1 - a0) / 2) - 2.2
    k.add(onRing(tf(box(w, y1 - y0, depth), 0, (y0 + y1) / 2, inset), mid, o.R), m, { solid })
    return w
  }
  const bays: number[] = []
  for (let j = 0; j < o.bays; j++) {
    const a0 = piers[j],
      a1 = piers[j + 1],
      mid = (a0 + a1) / 2
    bays.push(mid)
    if (o.openBays?.includes(j)) {
      span(a0, a1, 12.6, o.wallH, mat.stone, 1.2, 0.9)
      continue
    }
    const w = span(a0, a1, 0, 7.5, mat.hull, 0.7, 0.4, true)
    span(a0, a1, 7.5, 8.6, mat.dark, 1.2, 0.3)
    span(a0, a1, 8.6, o.wallH, mat.stone, 1.2, 0.9)
    // ribs and greebles on the plate
    const n = Math.max(2, Math.round(w / 2.6))
    for (let i = 1; i < n; i++) {
      const x = -w / 2 + (i * w) / n
      k.add(onRing(tf(box(0.22, 6.6, 0.3), x, 3.6, -0.05), mid, o.R), mat.worn)
    }
    k.add(onRing(tf(box(w * 0.35, 1.2, 0.35), -w * 0.18, 1.2, -0.1), mid, o.R), mat.dark)
    k.add(onRing(tf(box(0.4, 0.25, 0.2), w * 0.3, 8.05, -0.4), mid, o.R), lamp)
  }
  // ── the portal over the door ──
  const dw = 2 * o.R * Math.sin(o.doorHalf)
  k.add(onRing(tf(box(dw + 1.5, 3.4, 3.2), 0, 11.6, 0.6), DOOR_A, o.R), mat.hull)
  k.add(onRing(tf(box(dw + 2.2, 0.7, 3.6), 0, 9.7, 0.6), DOOR_A, o.R), mat.gold)
  k.add(onRing(tf(box(dw, o.wallH - 13.3, 1.2), 0, (o.wallH + 13.3) / 2, 0.9), DOOR_A, o.R), mat.stone)
  for (const s of [-1, 1]) k.add(onRing(tf(box(0.6, 0.3, 0.3), s * (dw / 2 - 1.2), 9.25, -1.0), DOOR_A, o.R), mat.amber)
  // ── the vault ──
  if (o.vault === 'dome') {
    const oc = o.oculus ?? 6
    const at = (u: number) => {
      const s = Math.sin((u * Math.PI) / 2),
        c = Math.cos((u * Math.PI) / 2)
      return [oc + (o.R - oc) * c, o.pierH + (o.apex - o.pierH) * s] as const
    }
    for (const a of piers) {
      const pts: THREE.Vector3[] = []
      for (let s = 0; s <= 14; s++) {
        const [r, y] = at(s / 14)
        pts.push(v3(Math.cos(a) * (r - 0.2), y, Math.sin(a) * (r - 0.2)))
      }
      k.add(pipe(pts, 0.55, 28, 5), mat.metal)
    }
    for (const u of [0.35, 0.7]) {
      const [r, y] = at(u)
      k.add(hoop(r, 0.28, y, 96, 5), mat.worn)
    }
    k.add(hoop(oc, 0.7, o.apex, 64, 8), mat.hull)
    k.add(hoop(oc + 0.9, 0.3, o.apex - 0.4, 64, 6), mat.gold)
  } else {
    // pointed transverse arches between mirrored piers; a ridge rib along the crown
    for (const a of piers) {
      const x = Math.cos(a) * (o.R - 0.4),
        z = Math.sin(a) * (o.R - 0.4)
      if (x < 5) continue
      const pts: THREE.Vector3[] = []
      for (let s = 0; s <= 20; s++) {
        const u = s / 10 - 1
        pts.push(v3(x * u, o.pierH + (o.apex - o.pierH) * Math.pow(1 - Math.abs(u), 0.55), z))
      }
      k.add(pipe(pts, 0.6, 40, 5), mat.metal)
    }
    k.add(beam(v3(0, o.apex, -o.R + 1), v3(0, o.apex, o.R - 3), 0.9, 1.2), mat.worn)
  }
  return { piers, bays }
}

/* ════════════════════════════════════════════════════════════════════════════════════════════════════════
 * 3 · CENTRAL POWER CORE (Energy District, the Deep). The energy of the whole world: a column of contained
 * light in a white-and-gold cage, inside three counter-rotating rings; maintenance decks and catwalks round
 * it; conduits across the floor to the walls. Stalled: dim, slow, flickering. The gate's hook wakes it.
 * Moment (near): a shadow rises through the column, as if something were climbing it.
 * ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
export const c03: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  const red = lampMat(k, 1.9, 0.22, 0.18, 1)
  const work = lampMat(k, 1.3, 1.35, 1.4, 0.35) // the hall's working lamps: dim until the core wakes
  shell(k, { R, bays: 14, doorHalf: 0.36, pierH: 24, wallH: 22, vault: 'dome', apex: 36, oculus: 7.5, lamps: work })

  // ── The floor: plates round the core, a grating inside the balustrade ──
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * TAU + 0.01
    const g = new THREE.RingGeometry(10.6, R - 0.8, 6, 1, a0, TAU / 24 - 0.02)
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0.04, 0)
    k.add(g, i % 2 ? mat.metal : mat.worn)
  }
  {
    const g = new THREE.RingGeometry(7.4, 9.6, 72, 1)
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0.04, 0)
    k.add(g, mat.dark)
  }
  // ── The balustrade at r = 10: a solid hull curb, posts, a rail, lamps ──
  const BR = 10
  for (let i = 0; i < 40; i++) {
    const a = ((i + 0.5) / 40) * TAU
    const w = 2 * BR * Math.sin(TAU / 80) + 0.05
    k.add(onRing(tf(box(w, 0.75, 0.45), 0, 0.375, 0), a, BR), mat.hull, { solid: true })
    k.add(onRing(tf(box(0.14, 0.55, 0.14), w / 2, 1.0, 0), a, BR), mat.metal)
    if (i % 5 === 0) k.add(onRing(tf(box(0.3, 0.12, 0.3), 0, 0.82, -0.1), a, BR), mat.amber)
  }
  k.add(hoop(BR, 0.08, 1.3, 120, 6), mat.metal)
  k.add(hoop(BR, 0.06, 0.78, 120, 4), mat.gold)

  // ── The conduits: out across the floor to the walls (clear of the way in) ──
  for (const da of [0.95, 1.75, 2.6]) {
    for (const s of [-1, 1]) {
      const a = DOOR_A + s * da
      const c = Math.cos(a),
        sn = Math.sin(a)
      const r0 = 7.2,
        r1 = R - 1.6
      k.add(beam(v3(c * r0, 0.62, sn * r0), v3(c * r1, 0.62, sn * r1), 0.58, 0.58, true), mat.gold, { solid: true })
      for (let r = r0 + 1.5; r < r1; r += 2.6) k.add(onRing(tf(box(1.7, 0.5, 0.5), 0, 0.25, 0), a, r), mat.dark)
      for (let r = r0 + 0.4; r < r1; r += 5.2) k.add(beam(v3(c * r, 0.62, sn * r), v3(c * (r + 0.35), 0.62, sn * (r + 0.35)), 0.68, 0.68, true), mat.metal)
      // up the wall to the band
      k.add(pipe([v3(c * r1, 0.62, sn * r1), v3(c * (r1 + 0.9), 1.4, sn * (r1 + 0.9)), v3(c * (r1 + 1.0), 7.5, sn * (r1 + 1.0))], 0.5, 12, 8), mat.gold)
    }
  }

  // ── The core: pedestal, gold-wrapped drum, the containment glass, the cage, the cap ──
  k.add(tf(cyl(7, 7.4, 1.3, 64), 0, 0.65, 0), mat.stone, { solid: true })
  k.add(tf(cyl(5.4, 5.8, 2.2, 48), 0, 2.4, 0), mat.dark, { solid: true })
  for (let i = 0; i < 24; i++) k.add(onRing(tf(box(0.25, 2.0, 1.2), 0, 2.4, -0.2), (i / 24) * TAU, 5.8), mat.worn)
  k.add(tf(cyl(4.3, 4.5, 2.8, 48), 0, 4.9, 0), mat.gold)
  k.add(tf(cyl(4.6, 4.6, 0.4, 48), 0, 6.4, 0), mat.hull)
  const TOP = 33
  k.add(tf(cyl(5.2, 4.4, 2.6, 48), 0, TOP + 1.3, 0), mat.hull)
  k.add(tf(cyl(4.4, 4.4, 1.2, 48), 0, TOP + 3.2, 0), mat.gold)
  k.add(tf(cyl(3.2, 3.6, 1.2, 32), 0, TOP - 0.4, 0), mat.dark)
  // the cap's struts to the oculus
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3
    k.add(beam(v3(Math.cos(a) * 4.6, TOP + 2.2, Math.sin(a) * 4.6), v3(Math.cos(a) * 7.4, 36, Math.sin(a) * 7.4), 0.45), mat.metal)
  }
  k.add(tf(cyl(3.05, 3.05, TOP - 6.6, 48, true), 0, (TOP + 6.6) / 2, 0), mat.glass)
  // the cage: twelve struts, hoops every four metres, diagonal braces
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    k.add(onRing(tf(box(0.32, TOP - 6.6, 0.55), 0, (TOP + 6.6) / 2, 0), a, 3.45), i % 3 ? mat.hull : mat.gold)
    if (i % 3 === 0) k.add(onRing(tf(box(0.28, 0.18, 0.12), 0, 9 + i, 0.33), a, 3.45), red)
  }
  for (let y = 8.6; y < TOP - 1; y += 4) {
    k.add(hoop(3.45, 0.16, y, 48, 5), mat.metal)
    for (let i = 0; i < 12; i += 2) {
      const a0 = (i / 12) * TAU,
        a1 = ((i + 1) / 12) * TAU
      k.add(beam(v3(Math.cos(a0) * 3.55, y, Math.sin(a0) * 3.55), v3(Math.cos(a1) * 3.55, y + 4, Math.sin(a1) * 3.55), 0.08, 0.08, true), mat.gold)
    }
  }
  // ── The maintenance decks round the cage, and the catwalks out to the walls ──
  for (const y of [13.6, 22.6]) {
    const g = new THREE.RingGeometry(3.8, 6.0, 48, 1)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y, 0)
    k.add(g, mat.metal)
    k.add(hoop(4.9, 1.1, y - 0.15, 48, 4), mat.dark)
    k.add(hoop(6.0, 0.06, y + 1.1, 64, 4), mat.metal)
    for (let i = 0; i < 16; i++) k.add(onRing(tf(box(0.08, 1.1, 0.08), 0, y + 0.55, 0), (i / 16) * TAU, 6.0), mat.metal)
    for (let i = 0; i < 4; i++) k.add(onRing(tf(box(0.3, 0.2, 0.2), 0, y + 0.3, 0), (i / 4) * TAU + 0.4, 5.9), work)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4
    const y = 13.6,
      r0 = 6,
      r1 = R - 1.4
    const c = Math.cos(a),
      s = Math.sin(a)
    const len = r1 - r0
    k.add(onRing(tf(box(1.8, 0.25, len), 0, y - 0.12, 0), a, (r0 + r1) / 2), mat.metal)
    k.add(onRing(tf(box(0.25, 0.7, len), 0, y - 0.55, 0), a, (r0 + r1) / 2), mat.dark)
    for (const sx of [-0.9, 0.9]) k.add(onRing(tf(box(0.06, 0.06, len), sx, y + 1.05, 0), a, (r0 + r1) / 2), mat.metal)
    for (let r = r0 + 1; r < r1; r += 2.4) for (const sx of [-0.9, 0.9]) k.add(onRing(tf(box(0.06, 1.05, 0.06), sx, y + 0.52, 0), a, r), mat.metal)
    // hung from the vault by rods
    for (const r of [r0 + len * 0.35, r0 + len * 0.75]) k.add(beam(v3(c * r, y, s * r), v3(c * r, 30, s * r), 0.05, 0.05, true), mat.worn)
  }

  // ── The energy: a column of plasma in the glass (it is the light); a shadow that climbs it ──
  const plasma = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uP: { value: 0 }, uF: { value: 1 }, uShade: { value: -10 } },
      vertexShader: VERT,
      fragmentShader: `uniform float uT; uniform float uP; uniform float uF; uniform float uShade; varying vec3 vP; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
void main(){
  float a = atan(vP.z, vP.x);
  float flow = vnoise3(vec3(cos(a) * 1.5, vP.y * 0.35 - uT * (0.4 + 2.6 * uP), sin(a) * 1.5)) * 0.6 + vnoise3(vec3(cos(a) * 4.0, vP.y * 1.3 - uT * (1.0 + 5.0 * uP), sin(a) * 4.0)) * 0.4;
  float core = pow(abs(dot(vN, vV)), 1.4);
  float lvl = mix(0.22, 1.0, uP) * uF;
  vec3 c = mix(vec3(0.75, 0.82, 0.95), vec3(1.0, 0.96, 0.88), uP) * (0.35 + 1.4 * flow) * (0.35 + core) * lvl * 1.6;
  // the shadow: a long dark shape, climbing
  float sh = smoothstep(2.2, 0.0, abs(vP.y - uShade)) * smoothstep(0.2, 0.95, cos(a - 0.7));
  c *= 1.0 - 0.92 * sh;
  gl_FragColor = vec4(c, 1.0);
}`,
      toneMapped: false,
    }),
  )
  const col = k.moving(new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, TOP - 6.6, 40, 24, true), plasma))
  col.position.y = (TOP + 6.6) / 2
  const halo = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uF: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: `uniform float uP; uniform float uF; varying vec3 vN; varying vec3 vV;
void main(){ float f = pow(abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(0.8, 0.86, 1.0) * f * mix(0.05, 0.4, uP) * uF, 1.0); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  const glow = k.moving(new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, TOP - 6.6, 40, 1, true), halo))
  glow.position.y = col.position.y

  // ── The rings: three, counter-rotating, white plate with gold housings and their lamps ──
  const ringLamp = lampMat(k, 1.3, 1.35, 1.45, 0.3)
  const rings: THREE.Group[] = []
  ;[
    [7.0, 10.5],
    [9.0, 18.5],
    [11.2, 27],
  ].forEach(([rr, y], ri) => {
    const b = new Bin()
    const n = 56
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      const w = 2 * rr * Math.sin(Math.PI / n) + 0.06
      b.add(onRing(tf(box(w, 1.1, 1.5), 0, 0, 0), a, rr), mat.hull)
      if (i % 7 === 0) {
        b.add(onRing(tf(box(2.4, 1.6, 2.0), 0, 0, 0.1), a, rr), mat.gold)
        b.add(onRing(tf(box(0.9, 0.25, 0.2), 0, 0, -1.05), a, rr), ringLamp)
      }
    }
    b.add(hoop(rr - 0.78, 0.12, 0.35, 96, 4), mat.dark)
    b.add(hoop(rr - 0.78, 0.12, -0.35, 96, 4), mat.dark)
    b.add(hoop(rr + 0.78, 0.1, 0, 96, 4), mat.worn)
    const g = b.into(new THREE.Group())
    g.position.y = y
    g.rotation.x = 0.04 * (ri - 1)
    rings.push(k.moving(g))
  })

  // ── Wake and stall ──
  let p = 0
  let target = 0
  hollowHooks.coreAwake = (k01, dt) => {
    target = k01
    p += (target - p) * (1 - Math.exp(-dt * 0.35))
  }
  let ang = [0, 0, 0],
    flick = 1,
    shade = -10,
    nextShade = 12
  k.onUpdate((t, dt, near) => {
    const spd = 0.03 + 0.42 * p
    ang = ang.map((a, i) => a + dt * spd * (i % 2 ? -1 : 1) * (1 - i * 0.18))
    rings.forEach((g, i) => {
      g.rotation.y = ang[i]
      g.position.y = [10.5, 18.5, 27][i] + Math.sin(t * 0.3 + i * 2) * (0.25 * (1 - p))
    })
    // a stalled core stutters: dips, and now and then nearly goes out
    const stut = Math.sin(t * 13.1) * Math.sin(t * 7.3) > 0.55 ? 0.45 : 1
    const drop = Math.sin(t * 0.37) > 0.93 ? 0.15 : 1
    flick += (Math.min(stut, drop) - flick) * Math.min(1, dt * 12)
    const f = THREE.MathUtils.lerp(flick, 1, p)
    plasma.uniforms.uP.value = p
    plasma.uniforms.uF.value = f
    halo.uniforms.uP.value = p
    halo.uniforms.uF.value = f
    ringLamp.uniforms.uI.value = (0.25 + 0.9 * p) * f
    work.uniforms.uI.value = 0.3 + 0.75 * p
    red.uniforms.uI.value = (1 - p) * (0.55 + 0.45 * Math.sin(t * 2.0))
    // the shadow, now and then, when you're there
    nextShade -= dt
    if (near && nextShade < 0 && shade < -5) {
      shade = 7
      nextShade = 40 + Math.random() * 40
    }
    if (shade > -5) {
      shade += dt * 2.2
      if (shade > TOP + 3) shade = -10
    }
    plasma.uniforms.uShade.value = shade - col.position.y
  })
}
