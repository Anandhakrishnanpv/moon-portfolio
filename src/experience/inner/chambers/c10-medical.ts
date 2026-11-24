import * as THREE from 'three'
import type { ChamberBuilder, Kit } from '../kit'
import { arc, box, camWatch, cyl, fixture, hall, offDoor, onRing, part, pipe, rbox, screenMat, TAU, tf } from './c05-lifesupport'

type G = THREE.BufferGeometry

/** A regeneration pod lying along local z (head toward −z), sized by s (1 = theirs: 3.4 m long). */
function pod(k: Kit, s: number, at: (g: G) => G, inner: THREE.Material, lamp: THREE.Material) {
  const { mat } = k
  const L = 3.4 * s,
    r = 0.78 * s
  const tilt = (g: G) => at(tf(g, 0, 0, 0, 0, -0.12))
  k.add(at(tf(rbox(1.9 * s, 0.9, L * 0.86, 0.14), 0, 0.45, 0)), mat.hull, { solid: true })
  k.add(at(tf(rbox(2.0 * s, 0.25, L * 0.9, 0.06), 0, 0.12, 0)), mat.dark)
  // the shell: lower half hull, upper half glass, along z
  const lower = new THREE.CylinderGeometry(r, r, L, 20, 1, false, Math.PI / 2, Math.PI)
  lower.rotateX(Math.PI / 2)
  k.add(tilt(tf(lower, 0, 0.9 + r, 0)), mat.hull)
  const upper = new THREE.CylinderGeometry(r * 0.98, r * 0.98, L - 0.1, 20, 1, true, -Math.PI / 2, Math.PI)
  upper.rotateX(Math.PI / 2)
  k.add(tilt(tf(upper, 0, 0.9 + r, 0)), mat.glass)
  // end caps (dark machinery) and the lining
  for (const e of [-1, 1]) k.add(tilt(tf(cyl(r * 1.04, r * 1.04, 0.3, 20), 0, 0.9 + r, (e * L) / 2, 0, Math.PI / 2)), mat.dark)
  const lin = new THREE.CylinderGeometry(r * 0.9, r * 0.9, L - 0.4, 16, 1, true, Math.PI / 2, Math.PI)
  lin.rotateX(Math.PI / 2)
  k.add(tilt(tf(lin, 0, 0.95 + r, 0)), inner)
  k.add(tilt(tf(rbox(r * 1.2, 0.14, L - 0.6, 0.05), 0, 0.9 + r * 0.45, 0)), mat.dark)
  k.add(tilt(tf(box(0.4 * s, 0.14, 0.05), 0, 0.9 + r * 1.3, -L / 2 - 0.16)), lamp)
  k.add(tilt(tf(rbox(0.5 * s, 0.4, 0.3, 0.05), r * 0.9, 0.9 + r * 0.3, -L / 2 - 0.1)), mat.gold)
}

/**
 * 10 · MEDICAL BAY (Science district, D). Regeneration pods three and a half metres long — sized for them — in
 * radial rows round the bay, glass-lidded, a lamp at each head. At the centre a diagnostic table under a
 * travelling scan ring; surgical arms hang from a ring truss under the crown, moving slowly. Toward the door,
 * one pod made for someone much smaller: a human, with a warm light on inside it. By the door, the emergency
 * station: equipment toppled, a lid on the floor, a beacon still turning.
 * Moment: when you come near, the nearest surgical arm stops and turns its lamp on you.
 */
export const c10: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  hall(k, { R, wallH: 8, bays: 9, doorHalf: 0.42, crown: k.h - 1, crownR: 3.5, pier: 1.5 })
  const scr = screenMat(k, [0.55, 0.78, 0.82])

  // ── the pods, radial ──
  const emerg = (a: number) => a > 2.0 && a < 2.75
  const humanA = 0.85
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.12
    const an = Math.atan2(Math.sin(a), Math.cos(a))
    if (offDoor(an) < 0.62 || emerg(an) || Math.abs(an - humanA) < 0.25) continue
    // head at the wall (local −z is toward the centre after onRing, so head outward)
    pod(k, 1, (g) => onRing(g.rotateY(Math.PI), an, 9.6, 0), mat.cyanDim, mat.cyan)
    k.add(onRing(tf(rbox(0.9, 2.6, 0.5, 0.08), 0, 1.3, 0), an, 12.0), mat.hull, { solid: true })
    k.add(onRing(tf(box(0.7, 0.9, 0.04), 0, 1.9, -0.27), an, 12.0), scr)
    k.add(onRing(pipe([[0, 2.5, 0], [0, 3.4, 0.4], [0, 3.6, 1.6]], 0.07, 8), an, 12.0), mat.dark)
  }
  // the human pod: small, on its own stand, a warm light inside
  {
    const at = (g: G) => onRing(g.rotateY(Math.PI), humanA, 9.2, 0.5)
    k.add(onRing(tf(cyl(1.6, 1.8, 0.5, 28), 0, 0.25, 0), humanA, 9.2), mat.dark, { solid: true })
    pod(k, 0.58, at, mat.amberDim, mat.amber)
    const lt = k.moving(new THREE.PointLight(0xffb070, 14, 5.5, 2))
    lt.position.set(Math.cos(humanA) * 9.2, 1.9, Math.sin(humanA) * 9.2)
    k.add(onRing(tf(box(0.3, 0.06, 0.8), 0, 1.75, 0), humanA, 9.2), mat.amber)
  }

  // ── the diagnostic table and its scan ring ──
  k.add(tf(rbox(1.8, 0.9, 4.2, 0.12), 0, 0.45, -1.0), mat.dark, { solid: true })
  k.add(tf(rbox(1.5, 0.22, 3.9, 0.08), 0, 1.0, -1.0), mat.hull)
  k.add(tf(rbox(1.2, 0.08, 3.4, 0.04), 0, 1.15, -1.0), mat.dark)
  for (const s of [-1, 1]) k.add(tf(box(0.3, 0.1, 5.6), s * 2.35, 0.12, -1.0), mat.metal)
  const scan = k.moving(new THREE.Group())
  scan.position.set(0, 0, -1.0)
  scan.add(part(new THREE.TorusGeometry(2.1, 0.36, 12, 48), mat.hull, 0, 1.9, 0))
  scan.add(part(new THREE.TorusGeometry(1.74, 0.06, 6, 48), mat.dark, 0, 1.9, 0))
  for (const s of [-1, 1]) {
    scan.add(part(rbox(0.6, 0.5, 0.9, 0.08), mat.dark, s * 2.35, 0.25, 0))
    scan.add(part(box(0.24, 0.6, 0.5), mat.metal, s * 2.35, 0.7, 0))
  }
  for (let j = 0; j < 10; j++) {
    const b = (j / 10) * Math.PI
    scan.add(part(new THREE.SphereGeometry(0.06, 6, 4), mat.white, Math.cos(b) * 1.72, 1.9 + Math.sin(b) * 1.72, 0))
  }
  k.add(tf(rbox(2.2, 1.4, 0.2, 0.05), 3.0, 1.6, 1.4, -0.6), mat.dark)
  k.add(tf(box(2.0, 1.2, 0.04), 3.06, 1.6, 1.5, -0.6), scr)
  k.add(tf(cyl(0.12, 0.2, 1.0, 8), 3.0, 0.5, 1.3), mat.metal)

  // ── surgical arms from a ring truss under the crown ──
  const TY = k.h - 6.5
  k.add(arc(4.2, 0.25, 0, TAU, TY, 64), mat.metal)
  k.add(arc(4.2, 0.12, 0, TAU, TY + 0.8, 64), mat.dark)
  for (let j = 0; j < 6; j++) {
    const b = (j / 6) * TAU
    k.add(pipe([[Math.cos(b) * 4.2, TY, Math.sin(b) * 4.2], [Math.cos(b) * 3.4, k.h - 1, Math.sin(b) * 3.4]], 0.09, 2), mat.dark)
  }
  type Arm = { base: THREE.Group; j1: THREE.Group; j2: THREE.Group; head: THREE.Group; ph: number }
  const arms: Arm[] = []
  for (let j = 0; j < 3; j++) {
    const b = (j / 3) * TAU + Math.PI / 2
    const base = k.moving(new THREE.Group())
    base.position.set(Math.cos(b) * 4.2, TY - 0.3, Math.sin(b) * 4.2)
    base.add(part(cyl(0.45, 0.55, 0.6, 16), mat.dark))
    const j1 = new THREE.Group()
    j1.position.y = -0.4
    base.add(j1)
    j1.add(part(new THREE.SphereGeometry(0.36, 14, 10), mat.dark))
    j1.add(part(rbox(0.42, 3.0, 0.42, 0.1), mat.hull, 0, -1.6, 0))
    j1.add(part(rbox(0.46, 0.6, 0.46, 0.06), mat.gold, 0, -0.9, 0))
    const j2 = new THREE.Group()
    j2.position.y = -3.2
    j1.add(j2)
    j2.add(part(new THREE.SphereGeometry(0.3, 12, 8), mat.dark))
    j2.add(part(rbox(0.34, 2.3, 0.34, 0.08), mat.hull, 0, -1.2, 0))
    const head = new THREE.Group()
    head.position.y = -2.45
    j2.add(head)
    head.add(part(cyl(0.3, 0.45, 0.5, 14), mat.dark))
    head.add(part(cyl(0.3, 0.3, 0.04, 14), mat.white, 0, -0.27, 0))
    for (let q = 0; q < 3; q++) {
      const tool = part(cyl(0.03, 0.01, 0.6, 5), mat.metal, Math.cos(q * 2.1) * 0.25, -0.5, Math.sin(q * 2.1) * 0.25)
      head.add(tool)
    }
    arms.push({ base, j1, j2, head, ph: j * 2.1 })
  }
  const cam = camWatch(arms[0].head.children[1], arms[0].base)

  // ── the emergency station: toppled ──
  {
    const a = 2.38
    const cx = Math.cos(a) * 9.5,
      cz = Math.sin(a) * 9.5
    // a trolley on its side
    k.add(tf(rbox(1.0, 1.6, 0.9, 0.06), cx + 0.6, 0.45, cz - 0.4, 0.4, 0, Math.PI / 2), mat.hull, { solid: true })
    for (const s of [-1, 1]) k.add(tf(cyl(0.12, 0.12, 0.08, 10), cx + 1.3, 0.12 + (s + 1) * 0.35, cz - 0.4 + s * 0.3, 0.4, Math.PI / 2), mat.dark)
    // a fallen diagnostic cart and its screen face down
    k.add(tf(rbox(0.8, 2.2, 0.8, 0.08), cx - 1.2, 0.4, cz + 1.0, 1.1, Math.PI / 2 - 0.1), mat.dark, { solid: true })
    k.add(tf(rbox(1.2, 0.08, 0.8, 0.04), cx - 2.6, 0.08, cz + 1.4, 0.7), mat.dark)
    // a pod lid on the floor
    const lid = new THREE.CylinderGeometry(0.76, 0.76, 3.2, 20, 1, true, -Math.PI / 2, Math.PI)
    lid.rotateX(Math.PI / 2)
    k.add(tf(lid, cx - 0.5, 0.05, cz - 2.2, 0.5, 0, Math.PI - 0.25), mat.glass)
    // trays, instruments, a canister rolled away
    for (let j = 0; j < 6; j++) k.add(tf(rbox(0.5, 0.04, 0.35, 0.02), cx + (k.rnd() - 0.5) * 3.5, 0.08, cz + (k.rnd() - 0.5) * 3.5, k.rnd() * 3), mat.metal)
    k.add(tf(cyl(0.22, 0.22, 0.9, 12), cx + 2.2, 0.26, cz + 1.4, 1.2, 0, Math.PI / 2), mat.gold)
    // the station itself, still standing: cabinet and the beacon
    const at = (g: G) => onRing(g, a, R - 1.0, 0)
    k.add(at(tf(rbox(3.0, 2.4, 1.0, 0.1), 0, 1.2, 0)), mat.hull, { solid: true })
    k.add(at(tf(box(2.4, 0.9, 0.04), 0, 1.6, -0.52)), mat.amberDim)
    k.add(at(tf(cyl(0.22, 0.26, 0.2, 12), 0, 2.5, 0)), mat.dark)
    k.add(at(tf(new THREE.SphereGeometry(0.22, 12, 6, 0, TAU, 0, Math.PI / 2), 0, 2.6, 0)), mat.glass)
  }
  const beacon = k.moving(new THREE.Group())
  {
    const a = 2.38
    beacon.position.set(Math.cos(a) * (R - 1.0), 2.66, Math.sin(a) * (R - 1.0))
    beacon.add(part(new THREE.SphereGeometry(0.1, 8, 6), mat.amber))
    const shutter = new THREE.CylinderGeometry(0.17, 0.17, 0.22, 12, 1, true, 0, Math.PI)
    beacon.add(part(shutter, mat.dark))
  }

  // lamps on the walls between the pods
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.35
    if (offDoor(a) < 0.6) continue
    fixture(k, 1.4, 0.14, mat.cyan, (g) => onRing(tf(g, 0, 5.6, 0, Math.PI, 0.6), a, R - 0.6))
  }

  // ── slow motion; and the arm that looks ──
  let look = 0,
    nextLook = 7
  const v = new THREE.Vector3()
  k.onUpdate((t, dt, near) => {
    scan.position.z = -1.0 + Math.sin(t * 0.35) * 1.3
    beacon.rotation.y = t * 3.2
    nextLook -= dt
    if (near && look <= 0 && nextLook < 0) {
      look = 6
      nextLook = 40 + Math.random() * 30
    }
    if (look > 0) look -= dt
    for (const [i, a] of arms.entries()) {
      const tt = t * 0.22 + a.ph
      let yaw = Math.sin(tt * 0.7) * 1.2,
        p1 = 0.35 + 0.15 * Math.sin(tt),
        p2 = -0.6 + 0.25 * Math.sin(tt * 1.3 + 1)
      if (i === 0 && look > 0) {
        // the arm turns toward you and raises its lamp
        v.copy(cam()).sub(a.base.position)
        yaw = Math.atan2(v.x, v.z) + Math.PI
        p1 = 0.55
        p2 = -0.2
      }
      const ease = i === 0 && look > 0 ? 0.04 : 0.02
      const dy = Math.atan2(Math.sin(yaw - a.base.rotation.y), Math.cos(yaw - a.base.rotation.y))
      a.base.rotation.y += dy * ease
      a.j1.rotation.x += (p1 - a.j1.rotation.x) * ease
      a.j2.rotation.x += (p2 - a.j2.rotation.x) * ease
      a.head.rotation.x = (i === 0 && look > 0 ? 1.3 : 0.3) - a.j1.rotation.x - a.j2.rotation.x
    }
  })
}
