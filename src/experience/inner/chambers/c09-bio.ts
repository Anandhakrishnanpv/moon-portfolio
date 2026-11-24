import * as THREE from 'three'
import type { ChamberBuilder, Kit } from '../kit'
import { arc, box, camWatch, cyl, fixture, fluidMat, hall, offDoor, onRing, part, pipe, rbox, rock, screenMat, TAU, tf } from './c05-lifesupport'

type G = THREE.BufferGeometry

/** A curled organic form (an embryo-like body): a lathed bulb-and-taper, bent and lumped. */
function form(seed: number, L: number, curl: number) {
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const u = i / 16
    const r = (0.08 + 0.42 * Math.sin(Math.PI * Math.pow(u, 0.7)) + 0.18 * Math.exp(-Math.pow((u - 0.82) / 0.1, 2))) * L * 0.36
    prof.push(new THREE.Vector2(Math.max(0.01, r), u * L))
  }
  const g = new THREE.LatheGeometry(prof, 18)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const Rc = L / curl
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const f = 1 + 0.12 * Math.sin(x * 5 + seed) * Math.sin(y * 4 + seed * 2) + 0.08 * Math.sin(z * 7 + y * 3)
    x *= f
    z *= f
    const th = y / Rc
    const yy = (Rc - z) * Math.sin(th)
    z = Rc - (Rc - z) * Math.cos(th)
    y = yy
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  g.translate(0, -L * 0.35, -Rc * 0.4)
  return g
}

/** Creeping growth: a lumpy tube along a wandering path. */
function vine(k: Kit, pts: [number, number, number][], r: number) {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)))
  k.add(new THREE.TubeGeometry(curve, Math.max(8, pts.length * 6), r, 6), k.mat.organic)
}

/**
 * 9 · BIOLOGICAL RESEARCH LABORATORY (Biological district, L). Growth tanks: a ring of glass columns in dim
 * green fluid, each holding a curled form; three of them cracked and half drained, the forms slumped. The great
 * tank at the centre. Pale growth has crept out over the hardware — up the piers, along the floor, round the
 * tanks' feet. Genetic racks of sample vials along the walls; containment cells at the back, one occupied.
 * Moment: when you come near, the form in the great tank turns, slowly, to face you — and holds there.
 */
export const c09: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  const H = hall(k, { R, wallH: 9, bays: 11, doorHalf: 0.3, crown: k.h - 1, crownR: 4.5, lamp: mat.green })
  const scr = screenMat(k, [0.5, 0.8, 0.55])
  const fluid = fluidMat(k, [0.16, 0.34, 0.2], 0.66, 0.18)

  // ── the ring of growth tanks ──
  const TR = 12
  const tankAs: number[] = []
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + TAU / 24
    if (offDoor(a) < 0.5) continue
    tankAs.push(a)
  }
  const cracked = new Set([1, 4, 8])
  const forms: THREE.Mesh[] = []
  for (const [i, a] of tankAs.entries()) {
    const x = Math.cos(a) * TR,
      z = Math.sin(a) * TR
    const at = (g: G) => tf(g, x, 0, z)
    const brk = cracked.has(i)
    k.add(at(tf(cyl(1.75, 1.95, 1.0, 28), 0, 0.5, 0)), mat.dark, { solid: true })
    k.add(at(tf(cyl(1.6, 1.6, 0.35, 28), 0, 1.15, 0)), mat.hull)
    k.add(at(tf(cyl(1.55, 1.7, 0.9, 28), 0, 8.2, 0)), mat.hull)
    k.add(at(tf(cyl(0.8, 1.0, 0.6, 20), 0, 8.9, 0)), mat.gold)
    k.add(at(tf(cyl(0.1, 0.1, 1.2, 6), 0, 9.6, 0)), mat.dark)
    for (let j = 0; j < 4; j++) {
      const b = (j / 4) * TAU + 0.4
      k.add(at(tf(cyl(0.08, 0.08, 6.6, 6), Math.cos(b) * 1.5, 4.6, Math.sin(b) * 1.5)), mat.metal)
    }
    // glass: whole, or split open with the fluid gone down
    const crackA = Math.atan2(-z, -x) // (the break faces the room's centre-ish)
    const glass = brk ? new THREE.CylinderGeometry(1.42, 1.42, 6.6, 32, 1, true, Math.PI / 2 - crackA + 0.7, TAU - 1.4) : cyl(1.42, 1.42, 6.6, 32, true)
    k.add(at(tf(glass, 0, 4.6, 0)), mat.glass, { solid: true })
    const lvl = brk ? 1.2 + k.rnd() * 0.8 : 6.2
    k.add(at(tf(cyl(1.36, 1.36, lvl, 28), 0, 1.33 + lvl / 2, 0)), fluid)
    // the form
    const f = form(i * 1.7 + 3, brk ? 2.2 : 2.6, brk ? 2.6 : 1.9)
    if (brk) {
      f.rotateZ(1.2)
      f.translate(0, 1.6, 0)
    } else f.translate(0, 4.4, 0)
    f.rotateY(k.rnd() * TAU)
    k.add(at(f), mat.organic)
    // the umbilical from the cap
    if (!brk) k.add(at(pipe([[0, 7.8, 0], [0.2, 6.8, 0.1], [0, 5.9, 0.3]], 0.06, 8)), mat.dark)
    // cracked: shards on the floor, fluid spilt (dark), growth spreading out of it
    if (brk) {
      const sx = x + Math.cos(crackA) * 2.4,
        sz = z + Math.sin(crackA) * 2.4
      k.add(tf(cyl(2.4, 2.6, 0.02, 20), sx, 0.075, sz), mat.dark)
      for (let j = 0; j < 7; j++) {
        const sh = new THREE.TetrahedronGeometry(0.25 + k.rnd() * 0.3)
        sh.scale(1, 0.15, 1.4)
        k.add(tf(sh, sx + (k.rnd() - 0.5) * 3, 0.1, sz + (k.rnd() - 0.5) * 3, k.rnd() * 6), mat.glass)
      }
      for (let j = 0; j < 3; j++) {
        const b = crackA + (k.rnd() - 0.5) * 1.2
        vine(k, [
          [x + Math.cos(b) * 1.4, 1.3, z + Math.sin(b) * 1.4],
          [x + Math.cos(b) * 2.0, 0.6, z + Math.sin(b) * 2.0],
          [x + Math.cos(b) * 3.2, 0.12, z + Math.sin(b) * 3.2],
          [x + Math.cos(b + 0.4) * 4.6, 0.1, z + Math.sin(b + 0.4) * 4.6],
        ], 0.12 + k.rnd() * 0.08)
      }
    }
    // readout on the base
    const ca = Math.atan2(-z, -x)
    k.add(onRing(tf(box(0.9, 0.5, 0.04), 0, 0.6, 0), ca, 1.97).translate(x, 0, z), brk ? mat.amberDim : scr)
  }

  // ── the great tank at the centre ──
  k.add(tf(cyl(3.6, 4.0, 0.8, 40), 0, 0.4, 0), mat.dark, { solid: true })
  k.add(tf(cyl(3.2, 3.3, 0.6, 40), 0, 1.1, 0), mat.hull)
  k.add(tf(cyl(3.25, 3.25, 0.18, 40), 0, 1.45, 0), mat.gold)
  k.add(tf(cyl(2.6, 2.6, 10, 48, true), 0, 6.4, 0), mat.glass)
  k.add(tf(cyl(2.52, 2.52, 9.6, 40), 0, 6.3, 0), fluid)
  for (let j = 0; j < 8; j++) {
    const b = (j / 8) * TAU
    k.add(tf(rbox(0.3, 10.4, 0.3, 0.06), Math.cos(b) * 2.75, 6.4, Math.sin(b) * 2.75), mat.metal)
  }
  for (const y of [4.2, 8.6]) k.add(arc(2.72, 0.12, 0, TAU, y, 64), mat.metal)
  k.add(tf(cyl(3.1, 2.7, 1.3, 40), 0, 12.0, 0), mat.hull)
  k.add(tf(cyl(1.6, 2.2, 1.0, 28), 0, 13.1, 0), mat.dark)
  for (let j = 0; j < 4; j++) {
    const b = (j / 4) * TAU + 0.6
    k.add(pipe([[Math.cos(b) * 1.5, 13.5, Math.sin(b) * 1.5], [Math.cos(b) * 3.2, 16.5, Math.sin(b) * 3.2], [Math.cos(b) * 4.4, k.h - 1.3, Math.sin(b) * 4.4]], 0.22, 12), mat.worn)
  }
  k.add(tf(rbox(2.4, 1.2, 0.25, 0.05), 0, 1.4, 3.8, 0, -0.4), mat.dark)
  k.add(tf(box(2.2, 1.0, 0.04), 0, 1.45, 3.93, 0, -0.4), scr)
  const great = k.moving(new THREE.Group())
  great.position.set(0, 6.3, 0)
  const gf = part(form(11, 4.6, 1.6), mat.organic)
  great.add(gf)
  gf.position.z = 0.3
  forms.push(gf)
  // the cord that holds it
  great.add(part(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6), mat.dark, 0, 3.6, 0))
  const cam = camWatch(gf, great)

  // ── growth creeping over the hardware: up the piers, along the floor ──
  for (let i = 1; i < H.piers.length - 1; i++) {
    if (k.rnd() < 0.35) continue
    const a = H.piers[i] + (k.rnd() - 0.5) * 0.04
    const pts: [number, number, number][] = []
    let rr = R - 3.5 - k.rnd() * 3
    for (let s = 0; s < 7; s++) {
      const y = s < 3 ? 0.12 : (s - 2) * (1.2 + k.rnd() * 0.9)
      rr = s < 3 ? rr + 1.0 : R - 1.0
      const b = a + (k.rnd() - 0.5) * 0.03
      pts.push([Math.cos(b) * rr, y, Math.sin(b) * rr])
    }
    vine(k, pts, 0.14 + k.rnd() * 0.1)
    vine(k, pts.map(([x, y, z], j) => [x * 1.01 + (j ? 0.3 : 0), y * 0.8, z * 1.01] as [number, number, number]), 0.08)
    k.add(onRing(tf(rock(1.6, 0.35, 1.2, i * 9.1), 0, 0.1, -1.2), a, R - 0.4), mat.organic)
  }
  // mats of it round the great tank's foot
  for (let j = 0; j < 9; j++) {
    const b = (j / 9) * TAU + 0.3
    if (offDoor(b) < 0.35) continue
    k.add(tf(rock(1.3, 0.3, 0.8, j * 4.3), Math.cos(b) * 4.0, 0.15, Math.sin(b) * 4.0, -b), mat.organic)
    vine(k, [[Math.cos(b) * 3.4, 1.2, Math.sin(b) * 3.4], [Math.cos(b) * 3.9, 0.4, Math.sin(b) * 3.9], [Math.cos(b + 0.1) * 6, 0.1, Math.sin(b + 0.1) * 6], [Math.cos(b + 0.25) * 8.5, 0.1, Math.sin(b + 0.25) * 8.5]], 0.09)
  }

  // ── genetic racks along the wall; containment cells at the back ──
  const backA = -Math.PI / 2
  const vial = cyl(0.07, 0.07, 0.32, 6)
  for (const [i, p] of H.panels.entries()) {
    const da = Math.abs(Math.atan2(Math.sin(p.a - backA), Math.cos(p.a - backA)))
    if (da < 0.7) continue // cells
    if (offDoor(p.a) < 0.7) continue
    if (i % 2 === 0) {
      // a rack: frame, shelves, rows of vials, a lamp head
      const at = (g: G) => onRing(g, p.a, R - 1.2, 0)
      const w = p.w - 1.6
      k.add(at(tf(rbox(w, 6.4, 1.4, 0.1), 0, 3.2, 0.2)), mat.hull, { solid: true })
      k.add(at(tf(box(w - 0.4, 5.6, 0.2), 0, 3.3, -0.4)), mat.dark)
      for (let row = 0; row < 6; row++) {
        const y = 1.0 + row * 0.92
        k.add(at(tf(box(w - 0.3, 0.06, 0.6), 0, y, -0.7)), mat.metal)
        const n = Math.floor((w - 0.8) / 0.22)
        for (let c = 0; c < n; c++) {
          const xx = -w / 2 + 0.5 + c * 0.22
          k.add(at(tf(vial.clone(), xx, y + 0.2, -0.7)), mat.glass)
          if ((c * 7 + row * 3 + i) % 5 === 0) k.add(at(tf(box(0.1, 0.05, 0.1), xx, y + 0.39, -0.7)), mat.green)
          else k.add(at(tf(box(0.1, 0.05, 0.1), xx, y + 0.39, -0.7)), mat.greenDim)
        }
      }
      k.add(at(tf(box(1.4, 0.8, 0.04), w / 2 - 1.0, 6.0, -0.52)), scr)
    } else {
      // a sampling bench under a hood
      const at = (g: G) => onRing(g, p.a, R - 1.0, 0)
      k.add(at(tf(box(p.w - 2, 0.95, 1.5), 0, 0.48, -0.4)), mat.dark, { solid: true })
      k.add(at(tf(rbox(p.w - 1.8, 0.12, 1.7, 0.04), 0, 1.0, -0.4)), mat.hull)
      k.add(at(tf(rbox(p.w - 1.8, 1.0, 1.4, 0.1), 0, 3.6, -0.3)), mat.hull)
      k.add(at(tf(box(p.w - 2.2, 2.0, 0.05), 0, 2.2, -1.0, 0, -0.15)), mat.glass)
      fixture(k, p.w - 2.6, 0.1, mat.cyan, (g) => at(tf(g, 0, 3.08, -0.4, 0, Math.PI / 2)))
      for (let j = 0; j < 4; j++) k.add(at(tf(cyl(0.12, 0.14, 0.4, 10), -1 + j * 0.6, 1.26, -0.5)), j === 2 ? mat.organic : mat.glass)
    }
  }
  // the cells: three bays with glass fronts; one is occupied, pressed to the glass
  for (const [j, d] of [-0.42, 0, 0.42].entries()) {
    const a = backA + d
    const at = (g: G) => onRing(g, a, R - 3.0, 0)
    for (const s of [-1, 1]) k.add(at(tf(rbox(0.6, 6.2, 4.2, 0.1), s * 2.5, 3.1, 0.6)), mat.hull, { solid: true })
    k.add(at(tf(rbox(5.6, 1.0, 4.4, 0.12), 0, 6.7, 0.6)), mat.hull)
    k.add(at(tf(box(4.4, 5.4, 3.6), 0, 2.8, 1.0)), mat.dark)
    k.add(at(tf(box(4.5, 5.5, 0.08), 0, 2.9, -1.45)), mat.glass, { solid: true })
    k.add(at(tf(rbox(5.0, 0.4, 0.6, 0.06), 0, 0.2, -1.5)), mat.dark, { solid: true })
    fixture(k, 1.0, 0.18, j === 1 ? mat.amber : mat.cyan, (g) => at(tf(g, 0, 6.3, -1.55, 0, 0.2)))
    k.add(at(tf(box(0.7, 0.4, 0.04), 1.6, 1.4, -1.52)), j === 1 ? mat.amberDim : scr)
    if (j === 1) {
      k.add(at(tf(rock(1.6, 2.0, 1.0, 21), -0.4, 1.9, -0.6)), mat.organic)
      const f = form(31, 2.4, 1.2)
      f.rotateX(-0.4)
      k.add(at(tf(f, 0.6, 2.2, -0.9)), mat.organic)
    }
  }
  // dim green lamps hung over the tank ring
  for (const a of tankAs) {
    const x = Math.cos(a) * TR,
      z = Math.sin(a) * TR
    k.add(tf(cyl(0.04, 0.04, 2.4, 5), x, 12.6, z), mat.dark)
    k.add(tf(cyl(0.4, 0.55, 0.4, 12), x, 11.3, z), mat.dark)
    k.add(tf(cyl(0.45, 0.45, 0.04, 12), x, 11.08, z), mat.greenDim)
  }
  k.add(arc(TR, 0.16, 0, TAU, 13.8, 96), mat.metal)

  // ── suspended, drifting; and the turn ──
  let look = 0,
    nextLook = 6,
    yaw = 0
  const v = new THREE.Vector3()
  k.onUpdate((t, dt, near) => {
    great.position.y = 6.3 + Math.sin(t * 0.25) * 0.15
    nextLook -= dt
    if (near && look <= 0 && nextLook < 0) {
      look = 9
      nextLook = 45 + Math.random() * 30
    }
    let target = Math.sin(t * 0.05) * 0.6 // drift
    if (look > 0) {
      look -= dt
      v.copy(cam())
      target = Math.atan2(v.x, v.z)
    }
    let d = target - yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    yaw += d * Math.min(1, dt * (look > 0 ? 0.6 : 0.2))
    great.rotation.y = yaw
    gf.rotation.x = Math.sin(t * 0.3) * 0.04
  })
}
