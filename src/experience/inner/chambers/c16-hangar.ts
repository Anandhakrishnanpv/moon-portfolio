import * as THREE from 'three'
import type { ChamberBuilder, Kit } from '../kit'
import { at, bx, cy, hallShell, taper, tube, V } from './c14-weapons'

type Part = [THREE.BufferGeometry, THREE.Material]

/** An ellipsoid (a sphere scaled), at (x, y, z). */
const ell = (sx: number, sy: number, sz: number, x: number, y: number, z: number, seg = 24) => {
  const g = new THREE.SphereGeometry(1, seg, Math.max(8, seg / 2))
  g.scale(sx, sy, sz)
  return g.translate(x, y, z)
}

/**
 * The fleet's craft, four original designs. Built round the origin, nose toward +x, belly at about y = −0.9.
 *  0 · the lifting body: a flattened hull, an off-centre canopy, one canted fin, gold belly, twin engines
 *  1 · the wedge: an asymmetric arrowhead (one wing longer), a raised dark spine, gold leading panels
 *  2 · the lifter: a long fuselage with a gold-foiled cargo drum, two side pods at different heights
 *  3 · the ring scout: a slim needle and a gold ring nacelle set off its axis
 */
export function craft(k: Kit, type: number): { parts: Part[]; canopy: THREE.BufferGeometry } {
  const { mat } = k
  const P: Part[] = []
  let canopy: THREE.BufferGeometry
  if (type === 0) {
    P.push([ell(3.6, 0.62, 1.7, 0, 0, 0), mat.hull])
    P.push([ell(3.2, 0.38, 1.5, -0.1, -0.28, 0), mat.gold])
    canopy = ell(1.2, 0.36, 0.62, 1.5, 0.38, 0.25)
    P.push([at(taper(bx(1.4, 1.5, 0.14), 0.4), -2.4, 0.9, 0.55, 0, 0, -0.45), mat.hull])
    for (const s of [-1, 1]) {
      P.push([at(cy(0.34, 0.42, 1.2, 14), -3.4, -0.05, s * 0.62, 0, 0, Math.PI / 2), mat.dark])
      P.push([at(bx(0.5, 0.12, 0.6), 0.4, -0.05, s * 1.75), mat.dark])
    }
  } else if (type === 1) {
    const sh = new THREE.Shape()
    sh.moveTo(3.8, 0)
    sh.lineTo(-1.2, 2.9)
    sh.lineTo(-2.6, 2.7)
    sh.lineTo(-2.0, 0.8)
    sh.lineTo(-3.0, 0.6)
    sh.lineTo(-3.0, -0.6)
    sh.lineTo(-2.2, -0.8)
    sh.lineTo(-2.4, -2.1)
    sh.lineTo(-1.4, -2.2)
    sh.closePath()
    const body = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.16, bevelSegments: 2 })
    body.rotateX(Math.PI / 2)
    body.translate(0, 0.2, 0)
    P.push([body, mat.hull])
    P.push([at(taper(bx(4.6, 0.55, 0.9), 0.6, true), -0.2, 0.55, 0), mat.dark])
    canopy = at(taper(bx(1.4, 0.32, 0.7), 0.5, true), 1.6, 0.6, 0)
    P.push([at(bx(1.8, 0.06, 0.5), 1.0, 0.22, 1.3, -0.52), mat.gold])
    P.push([at(bx(1.4, 0.06, 0.5), 1.1, 0.22, -1.0, 0.45), mat.gold])
    for (const z of [-0.35, 0.35]) P.push([at(cy(0.28, 0.32, 0.9, 12), -3.3, 0.2, z, 0, 0, Math.PI / 2), mat.dark])
  } else if (type === 2) {
    P.push([at(cy(0.95, 0.95, 5.6, 20), 0, 0, 0, 0, 0, Math.PI / 2), mat.hull])
    P.push([ell(1.6, 0.95, 0.95, 2.8, 0, 0, 20), mat.hull])
    P.push([at(cy(1.0, 1.0, 2.4, 20), -0.5, 0, 0, 0, 0, Math.PI / 2), mat.gold])
    P.push([at(cy(0.7, 0.95, 0.8, 16), -3.2, 0, 0, 0, 0, Math.PI / 2), mat.dark])
    canopy = ell(0.8, 0.32, 0.55, 3.2, 0.62, 0)
    for (const [s, y] of [
      [-1, -0.3],
      [1, 0.25],
    ]) {
      P.push([at(cy(0.45, 0.45, 3.6, 14), -0.8, y, s * 1.9, 0, 0, Math.PI / 2), mat.hull])
      P.push([at(cy(0.3, 0.4, 0.5, 12), -2.8, y, s * 1.9, 0, 0, Math.PI / 2), mat.dark])
      P.push([at(bx(1.2, 0.16, 1.2), -0.6, y * 0.5, s * 1.25), mat.dark])
    }
  } else {
    P.push([ell(2.9, 0.42, 0.55, 0.3, 0, 0), mat.hull])
    P.push([ell(1.5, 0.3, 0.35, -1.0, -0.25, 0), mat.dark])
    canopy = ell(0.9, 0.24, 0.32, 1.5, 0.3, 0)
    const ring = new THREE.TorusGeometry(1.25, 0.2, 8, 40)
    ring.rotateY(Math.PI / 2)
    P.push([at(ring, -1.4, 0.15, 0.35), mat.gold])
    P.push([at(bx(0.12, 0.12, 1.1), -1.4, 0.1, 0.2), mat.dark])
    P.push([at(taper(bx(0.9, 1.0, 0.1), 0.35), -2.3, 0.6, -0.15, 0, 0, -0.5), mat.hull])
  }
  return { parts: P, canopy }
}

/**
 * 16 · MAIN AIRCRAFT HANGAR (Hangar District). The fleet, racked to the ceiling: a vast drum of rock and gold
 * foil with two four-tier racks of dark steel down its sides, each bay holding a craft on its cradles — four
 * original designs, white hull, dark and gold — noses toward the centre aisle. A carrier hangs on the back
 * wall. Two bridge cranes travel the racks' tops, their trolleys and hooks moving slowly; cargo carts stand by
 * the bays, a landing pad marks the aisle. On the maintenance deck at the back of the aisle, the power relay:
 * a column of dark machinery lit amber, coils of gold, a beacon turning, and a lever console before it.
 * Moment: when you're near, the canopy of one craft high in the racks lights up from inside — then goes dark.
 */
export const c16: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 2
  const H = 28
  hallShell(k, { R, H, n: 13, door: 0.4, apex: k.h - 1, lamp: mat.amber, gold: true, lintel: 12 })

  // ── The racks: both sides, 3 bays × 4 tiers ──
  const XI = 9,
    XO = 15
  const ZB = [-12.5, -5.5, 1.5, 8.5] // bay boundaries
  const LV = [0, 7.5, 15, 22.5]
  const TOP = 27.5
  let horror: { p: THREE.Vector3; ry: number; type: number } | null = null
  for (const s of [-1, 1]) {
    for (const x of [XI, XO])
      for (const z of ZB) {
        k.add(at(bx(0.7, TOP, 0.7), s * x, TOP / 2, z), mat.dark, { solid: true })
        k.add(at(bx(0.9, 0.5, 0.9), s * x, 0.25, z), mat.worn)
      }
    for (const y of LV.slice(1).concat([TOP])) {
      for (const x of [XI, XO]) k.add(at(bx(0.5, 0.8, ZB[3] - ZB[0]), s * x, y - 0.4, (ZB[0] + ZB[3]) / 2), mat.worn)
      for (const z of ZB) k.add(at(bx(XO - XI, 0.6, 0.45), (s * (XI + XO)) / 2, y - 0.3, z), mat.dark)
      // lamps under the tier, over each bay's aisle edge
      for (let b = 0; b < 3; b++) k.add(at(bx(0.6, 0.1, 1.6), s * (XI + 0.6), y - 0.86, (ZB[b] + ZB[b + 1]) / 2), mat.amber)
    }
    // diagonal bracing on the outer face
    for (let b = 0; b < 3; b++)
      for (let l = 0; l < 4; l++) {
        const y0 = LV[l],
          y1 = l < 3 ? LV[l + 1] : TOP
        const dz = ZB[b + 1] - ZB[b],
          dy = y1 - y0
        const len = Math.hypot(dz, dy)
        k.add(at(bx(0.18, len, 0.18), s * (XO + 0.2), (y0 + y1) / 2, (ZB[b] + ZB[b + 1]) / 2, 0, Math.atan2(dz, dy) * (b % 2 ? 1 : -1)), mat.worn)
      }
    // the craft on their cradles
    for (let b = 0; b < 3; b++)
      for (let l = 0; l < 4; l++) {
        const zc = (ZB[b] + ZB[b + 1]) / 2
        const xc = s * (XI + XO) / 2 + s * 0.3
        const yb = LV[l] + (l === 0 ? 0.08 : 0.05)
        // the cradle: two saddles on a deck of grating
        if (l > 0) k.add(at(bx(XO - XI, 0.12, ZB[b + 1] - ZB[b] - 0.6), (s * (XI + XO)) / 2, yb, zc), mat.dark)
        for (const dx of [-1.6, 1.6]) {
          k.add(at(bx(0.5, 0.9, 2.6), xc + dx, yb + 0.45, zc), mat.dark, l === 0 ? { solid: true } : undefined)
          k.add(at(bx(0.55, 0.12, 2.0), xc + dx, yb + 0.96, zc), mat.gold)
        }
        const type = (b + l * 2 + (s > 0 ? 1 : 0)) % 4
        const ry = s < 0 ? 0 : Math.PI
        const p = V(xc, yb + 1.95, zc)
        if (s < 0 && b === 1 && l === 3) horror = { p, ry, type }
        const { parts, canopy } = craft(k, type)
        const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1))
        for (const [g, mm] of parts) k.add(g.applyMatrix4(m), mm, l === 0 ? { solid: true } : undefined)
        k.add(canopy.applyMatrix4(m), mat.dark)
        // nav lights at the bay's front
        k.add(at(bx(0.15, 0.15, 0.15), s * (XI - 0.1), yb + 0.3, zc - 1.8), mat.green)
      }
  }
  // the carrier on the back wall, high over the relay, in its arms
  {
    const p = V(0, 17, -R + 4.2)
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)), new THREE.Vector3(2.4, 2.2, 2.0))
    const { parts, canopy } = craft(k, 0)
    for (const [g, mm] of parts) k.add(g.applyMatrix4(m), mm)
    k.add(canopy.applyMatrix4(m), mat.dark)
    for (const x of [-5, 5]) {
      k.add(at(bx(0.9, 0.9, 4.5), x, 14.6, -R + 2.2), mat.dark)
      k.add(at(bx(0.7, 6, 0.7), x, 11.8, -R + 0.6), mat.worn)
      k.add(at(bx(1.2, 0.2, 1.6), x, 15.15, -R + 4.2), mat.gold)
    }
  }

  // ── The aisle: the landing pad, its lamps ──
  const PZ = 3
  k.add(at(cy(6.5, 6.6, 0.06, 64), 0, 0.11, PZ), mat.dark, { floor: true })
  for (const rr of [6.0, 3.0]) {
    const t = new THREE.TorusGeometry(rr, 0.12, 4, 96)
    t.rotateX(Math.PI / 2)
    t.scale(1, 0.25, 1)
    k.add(at(t, 0, 0.15, PZ), mat.gold)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    k.add(at(bx(0.3, 0.06, 0.3), Math.cos(a) * 6.3, 0.16, PZ + Math.sin(a) * 6.3, -a), mat.amber)
  }
  for (const z of [-2.5, 0, 2.5]) k.add(at(bx(0.35, 0.03, 1.6), 0, 0.15, PZ + z), mat.hull)

  // ── Cargo carts by the bays ──
  const cart = (x: number, z: number, ry: number, solid: boolean, into?: THREE.Group) => {
    const parts: Part[] = [
      [at(bx(2.0, 0.5, 3.6), 0, 0.75, 0), mat.dark],
      [at(bx(2.1, 0.1, 3.7), 0, 1.03, 0), mat.worn],
      [at(bx(1.6, 1.1, 1.4), 0, 1.6, -0.8), mat.hull],
      [at(bx(1.62, 0.3, 1.42), 0, 1.6, -0.8), mat.gold],
      [at(bx(1.4, 0.8, 1.2), 0.1, 1.45, 0.9), mat.hull],
      [at(bx(0.2, 0.2, 0.08), 0.5, 0.8, 1.82), mat.amber],
    ]
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([at(cy(0.36, 0.36, 0.3, 14), sx * 1.05, 0.36, sz * 1.25, 0, 0, Math.PI / 2), mat.dark])
    const m = new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(1, 1, 1))
    for (const [g, mm] of parts) {
      if (into) {
        into.add(new THREE.Mesh(g, mm))
      } else k.add(g.applyMatrix4(m), mm, solid ? { solid: true } : undefined)
    }
  }
  cart(-7.3, -9, 0.05, true)
  cart(7.4, 6, -0.1, true)
  cart(7.2, -3, 3.1, true)
  const mover = k.moving(new THREE.Group())
  cart(0, 0, 0, false, mover)
  mover.position.set(-7.2, 0, 0)
  // its guide rail in the floor
  for (const s of [-1, 1]) k.add(at(bx(0.12, 0.04, 22), -7.2 + s * 0.8, 0.1, -1.5), mat.worn)

  // ── The maintenance deck and the power relay at (0, 0, −10) ──
  const RZ = -10
  k.add(at(bx(14, 0.08, 9), 0, 0.12, RZ - 0.5), mat.dark, { floor: true })
  for (const x of [-7, 7]) {
    k.add(at(bx(0.12, 1.1, 9), x, 0.7, RZ - 0.5), mat.worn)
    for (const z of [-4.5, 0, 4]) k.add(at(bx(0.15, 1.2, 0.15), x, 0.75, RZ + z - 0.5), mat.worn)
    k.add(at(bx(0.4, 3.2, 0.4), x, 1.6, RZ + 4), mat.dark, { solid: true })
    k.add(at(bx(0.6, 0.25, 0.3), x, 3.3, RZ + 4), mat.amber)
  }
  // hazard chevrons on the deck (worn gold)
  for (let i = -3; i <= 3; i++) k.add(at(bx(0.6, 0.02, 1.4), i * 1.6, 0.17, RZ + 3.6, 0.6), mat.gold)
  // the column
  k.add(at(cy(2.0, 2.4, 0.8, 24), 0, 0.55, RZ), mat.stone, { solid: true })
  k.add(at(cy(0.85, 1.05, 6.4, 16), 0, 4.1, RZ), mat.dark, { solid: true })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const x = Math.cos(a) * 1.15,
      z = RZ + Math.sin(a) * 1.15
    k.add(at(bx(0.9, 2.8, 0.7), x, 2.4, z, Math.PI / 2 - a), mat.hull)
    k.add(at(bx(0.5, 1.4, 0.05), Math.cos(a) * 1.52, 2.5, RZ + Math.sin(a) * 1.52, Math.PI / 2 - a), mat.amber)
  }
  for (let i = 0; i < 5; i++) {
    const t = new THREE.TorusGeometry(1.15, 0.16, 8, 32)
    t.rotateX(Math.PI / 2)
    k.add(at(t, 0, 4.6 + i * 0.42, RZ), mat.gold)
  }
  k.add(at(cy(1.4, 1.0, 0.6, 16), 0, 7.6, RZ), mat.hull)
  k.add(at(cy(0.5, 0.5, 0.08, 16), 0, 7.94, RZ), mat.amber)
  // conduits from the column to the back wall
  for (const x of [-0.6, 0.6]) k.add(tube([V(x, 1.0, RZ - 0.8), V(x, 0.3, RZ - 3), V(x * 2, 0.3, -R + 2), V(x * 2, 3, -R + 0.6)], 0.22, 16, 6), mat.dark)
  // the lever console before it
  k.add(at(bx(3.0, 1.5, 1.2), 0, 0.75 + 0.12, RZ + 2.6), mat.dark, { solid: true })
  k.add(at(bx(3.2, 0.16, 1.6), 0, 1.62 + 0.12, RZ + 2.5, 0, 0.3), mat.hull)
  for (const x of [-1.1, -0.7, 0.7, 1.1]) k.add(at(bx(0.18, 0.06, 0.18), x, 1.86, RZ + 2.6), x < 0 ? mat.amber : mat.amberDim)
  const lever = k.moving(new THREE.Group())
  lever.position.set(0, 1.85, RZ + 2.4)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.3, 10), mat.worn)
  arm.position.y = 0.65
  lever.add(arm)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), mat.amber)
  knob.position.y = 1.35
  lever.add(knob)
  const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12), mat.dark)
  pivotCap.rotation.z = Math.PI / 2
  lever.add(pivotCap)
  lever.rotation.x = -0.6 // thrown back: off
  // the relay's beacon, turning
  const beacon = k.moving(new THREE.Group())
  beacon.position.set(0, 8.25, RZ)
  beacon.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 12), mat.amber))
  const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.56, 12, 1, true, 0, Math.PI * 1.25), mat.dark)
  beacon.add(shutter)

  // ── The bridge cranes on the racks' tops ──
  const cranes: { g: THREE.Group; trolley: THREE.Group; hook: THREE.Group; cable: THREE.Mesh; ph: number }[] = []
  for (const s of [-1, 1]) k.add(at(bx(0.9, 0.9, ZB[3] - ZB[0] + 2), s * XO, TOP + 0.45, (ZB[0] + ZB[3]) / 2), mat.hull)
  for (let i = 0; i < 2; i++) {
    const g = k.moving(new THREE.Group())
    g.position.y = TOP + 1
    const gird = new THREE.Mesh(new THREE.BoxGeometry(2 * XO + 1.5, 1.2, 0.9), mat.hull)
    gird.position.y = 0.6
    g.add(gird)
    for (const zz of [-0.7, 0.7]) {
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(2 * XO, 0.2, 0.2), mat.dark)
      r2.position.set(0, 1.3, zz)
      g.add(r2)
    }
    for (const sx of [-1, 1]) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 3.0), mat.dark)
      truck.position.set(sx * XO, 0.3, 0)
      g.add(truck)
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.3), mat.amber)
      lamp.position.set(sx * XO, -0.25, 1.2)
      g.add(lamp)
    }
    const trolley = new THREE.Group()
    g.add(trolley)
    const tb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.0), mat.dark)
    tb.position.y = -0.4
    trolley.add(tb)
    const tg = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 2.1), mat.gold)
    tg.position.y = -0.2
    trolley.add(tg)
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), mat.dark)
    trolley.add(cable)
    const hook = new THREE.Group()
    trolley.add(hook)
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.6), mat.worn)
    hook.add(block)
    const hk = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.09, 6, 16, Math.PI * 1.4), mat.dark)
    hk.position.y = -0.85
    hook.add(hk)
    cranes.push({ g, trolley, hook, cable, ph: i * 2.6 })
  }

  // the craft whose canopy lights (the moment)
  const canopyLit = k.moving(new THREE.Group())
  let litMesh: THREE.Mesh | null = null
  if (horror) {
    const h = horror as { p: THREE.Vector3; ry: number; type: number }
    const { canopy } = craft(k, h.type)
    canopy.scale(1.03, 1.06, 1.03)
    litMesh = new THREE.Mesh(canopy, mat.cyanDim)
    canopyLit.add(litMesh)
    canopyLit.position.copy(h.p)
    canopyLit.rotation.y = h.ry
  }

  let next = 18,
    lit = 0
  k.onUpdate((t, dt, near) => {
    shutter.rotation.y = t * 2.4
    cranes.forEach((c, i) => {
      c.g.position.z = (ZB[0] + ZB[3]) / 2 + Math.sin(t * 0.045 + c.ph) * 8.5 + (i ? 2 : -2)
      c.trolley.position.x = Math.sin(t * 0.07 + c.ph * 1.7) * (XO - 3)
      const drop = 6 + 4 * (0.5 + 0.5 * Math.sin(t * 0.06 + c.ph))
      c.hook.position.y = -drop
      c.cable.scale.y = drop - 0.9
      c.cable.position.y = -(drop - 0.9) / 2 - 0.4
    })
    mover.position.z = -1.5 + Math.sin(t * 0.08) * 8
    next -= dt
    if (near && next < 0) {
      lit = 3.2
      next = 30 + Math.random() * 30
    }
    if (litMesh) {
      const was = lit > 0
      lit = Math.max(0, lit - dt)
      const on = lit > 0 && !(lit > 2.9 && lit < 3.0) && !(lit < 0.4 && Math.random() < 0.4)
      if (on || was) litMesh.material = on ? mat.white : mat.cyanDim
    }
  })
}
