import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ChamberBuilder } from '../kit'
import { arc, box, cyl, fixture, hall, offDoor, onRing, part, pipe, rbox, rock, screenMat, TAU, tf } from './c05-lifesupport'

type G = THREE.BufferGeometry

/** A polyhedron's edges as struts (one merged geometry). */
function struts(poly: G, r: number) {
  const e = new THREE.EdgesGeometry(poly, 1)
  const p = e.getAttribute('position') as THREE.BufferAttribute
  const parts: G[] = []
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < p.count; i += 2) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    const L = a.distanceTo(b)
    const c = new THREE.CylinderGeometry(r, r, L, 6, 1, true)
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()))
    c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    parts.push(c.toNonIndexed())
    c.dispose()
  }
  // nodes at the vertices
  const seen = new Set<string>()
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i)
    const key = a.toArray().map((v) => v.toFixed(3)).join()
    if (seen.has(key)) continue
    seen.add(key)
    parts.push(new THREE.IcosahedronGeometry(r * 2.2, 0).translate(a.x, a.y, a.z))
  }
  e.dispose()
  poly.dispose()
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
    g.deleteAttribute('uv')
    return g
  }))!
}

/** A jagged arc between two points (a thin glowing filament). */
function bolt(a: THREE.Vector3, b: THREE.Vector3, seed: number) {
  const pts: THREE.Vector3[] = []
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5
  for (let i = 0; i <= 10; i++) {
    const u = i / 10
    const p = a.clone().lerp(b, u)
    const amp = Math.sin(u * Math.PI) * 0.35
    p.x += rnd() * amp
    p.y += rnd() * amp
    p.z += rnd() * amp
    pts.push(p)
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 30, 0.025, 4)
}

/**
 * 19 · ALIEN TECHNOLOGY RESEARCH LAB (Science district, D; restricted). Their own technology, studied as if it
 * were someone else's. Amber beacons turn at the door and round the walls. At the centre, held in a heavy
 * containment frame of posts, clamp rings and emitters: the artefact — nested polyhedra, each turning on its own
 * axes, round a small hard light. Round it, on plinths, the machines they built to study it (and copied from
 * it): each with a sensor head that scans. Spark gaps at the back throw thin arcs between their electrodes.
 * Moment: when you come near, the artefact stops — and every machine in the room turns its head to it.
 */
export const c19: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  const H = hall(k, { R, wallH: 9, bays: 10, doorHalf: 0.38, crown: k.h - 1, crownR: 4, lamp: mat.amber })
  const scr = screenMat(k, [0.85, 0.65, 0.35])

  // ── the containment frame ──
  k.add(tf(cyl(4.4, 4.9, 0.6, 48), 0, 0.3, 0), mat.stone, { solid: true })
  k.add(tf(cyl(3.6, 3.8, 0.35, 48), 0, 0.78, 0), mat.dark)
  k.add(arc(4.55, 0.09, 0, TAU, 0.62, 96), mat.amber)
  const FY = 12.2
  for (let j = 0; j < 4; j++) {
    const b = (j / 4) * TAU + Math.PI / 4
    const x = Math.cos(b) * 3.7,
      z = Math.sin(b) * 3.7
    k.add(tf(rbox(1.0, FY, 1.0, 0.15), x, FY / 2 + 0.6, z), mat.hull, { solid: true })
    k.add(tf(rbox(1.12, 1.6, 1.12, 0.08), x, 3.0, z), mat.gold)
    k.add(tf(rbox(1.12, 1.6, 1.12, 0.08), x, 9.4, z), mat.gold)
    // emitters aimed in at the artefact
    for (const y of [4.6, 7.6]) {
      const em = (g: G) => onRing(g, b, 3.0, y)
      k.add(em(tf(cyl(0.3, 0.45, 1.1, 12), 0, 0, 0, 0, Math.PI / 2)), mat.dark)
      k.add(em(tf(cyl(0.14, 0.14, 0.05, 10), 0, 0, -0.58, 0, Math.PI / 2)), mat.white)
    }
  }
  for (const y of [2.0, FY + 0.4]) k.add(arc(3.7, 0.38, 0, TAU, y, 64), mat.worn)
  k.add(arc(3.7, 0.18, 0, TAU, 6.1, 64), mat.dark)
  k.add(tf(cyl(2.2, 2.6, 1.2, 32), 0, FY + 1.2, 0), mat.dark)
  k.add(tf(cyl(1.2, 1.2, 0.05, 24), 0, FY + 0.58, 0), mat.cyanDim)
  for (let j = 0; j < 4; j++) {
    const b = (j / 4) * TAU
    k.add(pipe([[Math.cos(b) * 2, FY + 1.6, Math.sin(b) * 2], [Math.cos(b) * 3.2, FY + 3.6, Math.sin(b) * 3.2], [Math.cos(b) * 3.8, k.h - 1.2, Math.sin(b) * 3.8]], 0.2, 10), mat.gold)
  }
  // ── the artefact ──
  const art = k.moving(new THREE.Group())
  art.position.set(0, 6.1, 0)
  const outer = part(struts(new THREE.DodecahedronGeometry(2.2), 0.07), mat.dark)
  const mid = part(struts(new THREE.IcosahedronGeometry(1.45), 0.06), mat.gold)
  const inner = part(new THREE.OctahedronGeometry(0.8, 0), mat.worn)
  ;(inner.geometry as G).computeVertexNormals()
  const core = part(new THREE.IcosahedronGeometry(0.26, 1), mat.white)
  art.add(outer, mid, inner, core)
  const coreLight = new THREE.PointLight(0xfff0dd, 25, 9, 2)
  art.add(coreLight)

  // ── the machines on their plinths, each with a head ──
  type Mach = { head: THREE.Group; ph: number; x: number; z: number }
  const machs: Mach[] = []
  const MR = 10.8
  const mAs: number[] = []
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16
    if (offDoor(a) < 0.55) continue
    mAs.push(a)
  }
  for (const [i, a] of mAs.entries()) {
    const x = Math.cos(a) * MR,
      z = Math.sin(a) * MR
    const at = (g: G) => onRing(g, a, MR, 0)
    k.add(at(tf(rbox(3.2, 0.9, 3.2, 0.12), 0, 0.45, 0)), mat.stone, { solid: true })
    k.add(at(tf(rbox(3.4, 0.14, 3.4, 0.05), 0, 0.93, 0)), mat.dark)
    k.add(at(tf(box(1.2, 0.3, 0.04), 0, 0.55, -1.62)), scr)
    let top = 1.0
    switch (i % 6) {
      case 0: // a stack of discs on a spindle
        for (let j = 0; j < 6; j++) k.add(at(tf(cyl(1.2 - j * 0.12, 1.2 - j * 0.12, 0.22, 28), 0, 1.3 + j * 0.45, 0)), j % 2 ? mat.gold : mat.dark)
        k.add(at(tf(cyl(0.12, 0.12, 3.4, 8), 0, 2.7, 0)), mat.metal)
        top = 4.4
        break
      case 1: // an ovoid hull, gold-wrapped at the waist
        k.add(at(tf(new THREE.SphereGeometry(1.1, 24, 16).scale(1, 1.6, 1), 0, 2.8, 0)), mat.hull, { solid: true })
        k.add(at(tf(cyl(1.13, 1.13, 0.5, 24), 0, 2.8, 0)), mat.gold)
        top = 4.6
        break
      case 2: // a frame with coils hung in it
        for (const s of [-1, 1]) k.add(at(tf(rbox(0.25, 4.0, 0.25, 0.05), s * 1.1, 3.0, 0)), mat.metal)
        k.add(at(tf(rbox(2.6, 0.3, 0.4, 0.05), 0, 5.0, 0)), mat.metal)
        for (let j = 0; j < 4; j++) k.add(at(tf(new THREE.TorusGeometry(0.55, 0.12, 8, 24), 0, 1.7 + j * 0.75, 0, 0, Math.PI / 2)), mat.gold)
        top = 5.2
        break
      case 3: // a crystal in clamps
        k.add(at(tf(new THREE.OctahedronGeometry(0.9, 0).scale(0.6, 1.5, 0.6), 0, 2.6, 0)), mat.crystal)
        for (let j = 0; j < 3; j++) k.add(at(tf(rbox(0.2, 2.6, 0.2, 0.05), Math.cos(j * 2.1) * 0.9, 2.2, Math.sin(j * 2.1) * 0.9)), mat.dark)
        top = 3.6
        break
      case 4: // a ribbed prototype engine
        k.add(at(tf(cyl(0.9, 1.2, 2.6, 24), 0, 2.3, 0)), mat.dark, { solid: true })
        for (let j = 0; j < 5; j++) k.add(at(tf(cyl(1.25 - j * 0.05, 1.25 - j * 0.05, 0.1, 24), 0, 1.3 + j * 0.5, 0)), mat.metal)
        top = 3.6
        break
      default: // a tripod with a slab of stone carved by the thing
        for (let j = 0; j < 3; j++) {
          const b = j * 2.1
          k.add(at(pipe([[Math.cos(b) * 1.3, 1.0, Math.sin(b) * 1.3], [Math.cos(b) * 0.3, 3.6, Math.sin(b) * 0.3]], 0.09, 2)), mat.metal)
        }
        k.add(at(tf(rock(0.7, 0.9, 0.5, 7), 0, 2.2, 0)), mat.stone)
        top = 3.8
    }
    // the sensor head (moves): a yoke, a housing, a lens
    const head = k.moving(new THREE.Group())
    head.position.set(x, top, z)
    head.add(part(cyl(0.2, 0.3, 0.4, 10), mat.dark, 0, 0.2, 0))
    head.add(part(rbox(0.7, 0.5, 0.9, 0.08), mat.hull, 0, 0.6, 0))
    head.add(part(cyl(0.16, 0.2, 0.3, 12).rotateX(Math.PI / 2), mat.dark, 0, 0.6, 0.55))
    head.add(part(cyl(0.11, 0.11, 0.02, 10).rotateX(Math.PI / 2), mat.amber, 0, 0.6, 0.71))
    machs.push({ head, ph: i * 1.3, x, z })
  }

  // ── spark gaps at the back: electrode pairs with arcs ──
  const bolts: THREE.Mesh[][] = []
  for (const d of [-0.3, 0.3]) {
    const a = -Math.PI / 2 + d
    const pts: THREE.Vector3[] = []
    for (const s of [-1, 1]) {
      const tx = -Math.sin(a) * s * 1.1,
        tz = Math.cos(a) * s * 1.1
      const x = Math.cos(a) * (R - 2.8) + tx,
        z = Math.sin(a) * (R - 2.8) + tz
      k.add(tf(cyl(0.5, 0.6, 0.6, 16), x, 0.3, z), mat.dark, { solid: true })
      for (let j = 0; j < 7; j++) k.add(tf(cyl(0.42, 0.42, 0.12, 16), x, 0.85 + j * 0.32, z), mat.hull)
      k.add(tf(cyl(0.12, 0.12, 2.4, 8), x, 1.9, z), mat.dark)
      k.add(tf(new THREE.SphereGeometry(0.32, 16, 12), x, 3.4, z), mat.metal)
      pts.push(new THREE.Vector3(x, 3.4, z))
    }
    const set: THREE.Mesh[] = []
    for (let j = 0; j < 3; j++) {
      const m = part(bolt(pts[0], pts[1], 1 + j * 977 + Math.round(d * 100)), mat.white)
      m.visible = false
      k.moving(m)
      set.push(m)
    }
    bolts.push(set)
  }

  // ── amber beacons round the walls; warning lamps; the lab's wall consoles ──
  const shutters: THREE.Object3D[] = []
  const beaconAt = [H.piers[0], H.piers[H.piers.length - 1], H.piers[3], H.piers[7]]
  for (const a of beaconAt) {
    const pos = new THREE.Vector3(Math.cos(a) * (R - 1.4), H.ribTop - 0.4, Math.sin(a) * (R - 1.4))
    k.add(tf(cyl(0.3, 0.35, 0.3, 12), pos.x, pos.y - 0.2, pos.z), mat.dark)
    k.add(tf(new THREE.SphereGeometry(0.3, 14, 7, 0, TAU, 0, Math.PI / 2), pos.x, pos.y - 0.05, pos.z), mat.glass)
    const g = k.moving(new THREE.Group())
    g.position.copy(pos)
    g.add(part(new THREE.SphereGeometry(0.12, 8, 6), mat.amber, 0, 0.1, 0))
    g.add(part(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12, 1, true, 0, Math.PI * 1.2), mat.dark, 0, 0.1, 0))
    shutters.push(g)
  }
  for (const [i, p] of H.panels.entries()) {
    if (Math.abs(Math.atan2(Math.sin(p.a + Math.PI / 2), Math.cos(p.a + Math.PI / 2))) < 0.5) continue
    const at = (g: G) => onRing(g, p.a, R - 0.6, 0)
    if (i % 2) {
      k.add(at(tf(rbox(p.w - 2.2, 1.0, 1.2, 0.08), 0, 0.5, -0.4)), mat.dark, { solid: true })
      k.add(at(tf(rbox(p.w - 2.2, 1.6, 0.2, 0.05), 0, 2.0, 0.1, 0, -0.1)), mat.dark)
      k.add(at(tf(box(p.w - 2.6, 1.3, 0.04), 0, 2.0, -0.02, 0, -0.1)), scr)
    } else {
      // sealed specimen lockers, stencilled with amber lamps
      for (let j = 0; j < 3; j++) {
        k.add(at(tf(rbox(1.5, 3.6, 1.0, 0.1), (j - 1) * 1.7, 1.8, -0.2)), mat.hull, { solid: true })
        k.add(at(tf(box(0.3, 0.1, 0.04), (j - 1) * 1.7, 3.2, -0.72)), mat.amber)
      }
    }
    fixture(k, 0.5, 0.25, mat.amberDim, (g) => at(tf(g, 0, 6.2, -0.1, Math.PI)))
  }

  // ── turning, scanning, sparking; and the stillness ──
  let still = 0,
    nextStill = 7,
    spin = 0,
    sparkT = 0
  const curYaw = machs.map(() => 0)
  k.onUpdate((t, dt, near) => {
    nextStill -= dt
    if (near && still <= 0 && nextStill < 0) {
      still = 7
      nextStill = 45 + Math.random() * 30
    }
    if (still > 0) still -= dt
    else spin += dt
    outer.rotation.set(spin * 0.13, spin * 0.21, 0)
    mid.rotation.set(-spin * 0.31, 0, spin * 0.17)
    inner.rotation.set(0, -spin * 0.5, spin * 0.37)
    core.scale.setScalar(1 + 0.08 * Math.sin(t * 5.3))
    coreLight.intensity = still > 0 ? 40 : 22 + 4 * Math.sin(t * 3.1)
    for (const [i, m] of machs.entries()) {
      const toArt = Math.atan2(-m.x, -m.z)
      const scanYaw = toArt + Math.sin(t * 0.3 + m.ph) * 1.4
      const target = still > 0 ? toArt : scanYaw
      const d = Math.atan2(Math.sin(target - curYaw[i]), Math.cos(target - curYaw[i]))
      curYaw[i] += d * Math.min(1, dt * (still > 0 ? 3 : 1.5))
      m.head.rotation.y = curYaw[i]
    }
    for (const s of shutters) s.rotation.y = t * 2.6
    // arcs: brief, random, small
    sparkT -= dt
    for (const set of bolts) for (const b of set) b.visible = false
    if (sparkT < 0) {
      if (sparkT < -0.12) sparkT = 0.3 + Math.random() * 1.4
      else for (const set of bolts) if (Math.random() < 0.6) set[Math.floor(Math.random() * 3)].visible = true
    }
  })
}
