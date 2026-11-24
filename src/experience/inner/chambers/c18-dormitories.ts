import * as THREE from 'three'
import type { ChamberBuilder } from '../kit'
import { at, bx, cy, hallShell, polar } from './c14-weapons'

/**
 * 18 · CREW DORMITORIES (Residential District). The only warm place in the hollow. Four tiers of sleeping
 * alcoves climb the drum's curved wall on balconies, each with a pod long enough for a 2.7 m sleeper and a
 * small amber window; lockers and storage on the ground floor. In the middle, under three hanging lamps, the
 * dining hall's long stone table, laid for a meal that was never eaten: plates, vessels, covered dishes — one
 * chair toppled, two vessels spilled. To the side, a lounge round a strange game: three stacked glass boards,
 * the pieces left mid-play, one piece hanging in the air above them, turning. A slow fan turns in the oculus.
 * Moment: when you're near, now and then a dark alcove's lamp in the top tier switches on — then off.
 */
export const c18: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 2
  const H = 19
  const DOOR = 0.45
  hallShell(k, { R, H, n: 14, door: DOOR, apex: k.h - 1, lamp: mat.amber, gold: false, lintel: 10 })

  // ── The alcove tiers ──
  const TIERS = [3.6, 7.2, 10.8, 14.4]
  const RI = R - 5.0, // the balconies' inner edge
    RW = R - 0.8 // the alcoves' back
  const RM = (RI + RW) / 2
  const DEP = RW - RI
  const da = 3.9 / RM
  const a0 = Math.PI / 2 + DOOR + 0.2
  const NA = Math.floor((Math.PI * 2 - 2 * (DOOR + 0.2)) / da)
  const span = NA * da
  const start = a0 + (Math.PI * 2 - 2 * (DOOR + 0.2) - span) / 2
  const pod = new THREE.CapsuleGeometry(0.72, 2.1, 4, 10)
  pod.rotateZ(Math.PI / 2)
  let horrorLamp: THREE.Mesh | null = null
  for (let t = 0; t < TIERS.length; t++) {
    const y = TIERS[t]
    for (let i = 0; i < NA; i++) {
      const a = start + (i + 0.5) * da
      const w = 2 * RM * Math.sin(da / 2)
      // the balcony slab under it, its rail
      k.add(polar(at(bx(w + 0.05, 0.35, DEP + 0.4), 0, y - 0.18, 0), a, RM), mat.worn)
      k.add(polar(at(bx(w + 0.05, 0.08, 0.08), 0, y + 1.25, -DEP / 2 - 0.1), a, RM), mat.dark)
      k.add(polar(at(bx(w + 0.05, 0.3, 0.12), 0, y + 0.12, -DEP / 2 - 0.15), a, RM), mat.hull)
      k.add(polar(at(bx(0.08, 1.25, 0.08), -w / 2, y + 0.62, -DEP / 2 - 0.1), a, RM), mat.dark)
      // the fin between alcoves (with a soffit over the alcove)
      k.add(polar(at(bx(0.35, 3.2, DEP - 1.2), -w / 2, y + 1.6, 0.6), a, RM), mat.hull)
      k.add(polar(at(bx(w, 0.25, DEP - 1.2), 0, y + 3.1, 0.6), a, RM), mat.hull)
      // the bed and its pod (lid tinted glass over a hull shell)
      k.add(polar(at(bx(3.1, 0.6, 1.8), 0, y + 0.3, 0.7), a, RM), mat.dark)
      k.add(polar(at(pod.clone().scale(1, 0.7, 1), 0, y + 0.95, 0.7), a, RM), mat.hull)
      k.add(polar(at(bx(2.2, 0.1, 0.9), 0, y + 1.45, 0.55), a, RM), mat.dark)
      // its window: lit (someone's), or dark
      const lit = k.rnd() < 0.38
      const win = polar(at(bx(1.0, 0.6, 0.06), 0.6, y + 2.3, DEP / 2 - 0.35), a, RM)
      if (t === 3 && i === Math.floor(NA * 0.55) && !horrorLamp) {
        horrorLamp = k.moving(new THREE.Mesh(win, mat.amberDim))
      } else k.add(win, lit ? mat.amber : mat.amberDim)
      k.add(polar(at(bx(1.2, 0.8, 0.05), 0.6, y + 2.3, DEP / 2 - 0.3), a, RM), mat.dark)
    }
    // ladders up the tiers, three places round
    for (const f of [0.15, 0.5, 0.85]) {
      const a = start + Math.round(f * NA) * da
      for (const s of [-1, 1]) k.add(polar(at(bx(0.08, 3.6, 0.08), s * 0.35, y - 1.8, -DEP / 2 - 0.35), a, RM), mat.worn)
      for (let r = 0.3; r < 3.6; r += 0.4) k.add(polar(at(bx(0.75, 0.06, 0.06), 0, y - 3.6 + r, -DEP / 2 - 0.35), a, RM), mat.worn)
    }
  }
  // the balconies' columns down to the floor
  for (let i = 0; i <= NA; i += 2) {
    const a = start + i * da
    k.add(polar(at(bx(0.45, TIERS[3], 0.45), 0, TIERS[3] / 2, 0), a, RI + 0.25), mat.dark, { solid: true })
  }
  // ── The ground floor: lockers on the wall, storage stacks ──
  for (let i = 0; i < NA; i++) {
    const a = start + (i + 0.5) * da
    if (i % 4 === 3) continue
    k.add(polar(at(bx(3.4, 2.9, 0.9), 0, 1.45, DEP / 2 - 0.6), a, RM), mat.hull, { solid: true })
    k.add(polar(at(bx(0.05, 2.7, 0.92), 0, 1.45, DEP / 2 - 0.6), a, RM), mat.dark)
    for (const x of [-0.25, 0.25]) k.add(polar(at(bx(0.06, 0.5, 0.1), x, 1.6, DEP / 2 - 1.08), a, RM), mat.gold)
  }
  // storage: crates stacked on the left, a cart
  for (const [x, z, w, h, d, gold] of [
    [-11, 4, 2, 1.6, 2, 0],
    [-11, 4, 1.6, 1.2, 1.6, 1],
    [-13, 1, 2.2, 1.8, 1.6, 0],
    [-10.4, 7, 1.4, 1.1, 1.4, 1],
    [-12.6, 6.4, 1.8, 2.2, 1.8, 0],
  ] as [number, number, number, number, number, number][]) {
    const stacked = gold && x === -11 ? 1.6 : 0
    k.add(at(bx(w, h, d), x, stacked + h / 2, z, 0.2 * (x + z)), gold ? mat.gold : mat.hull, { solid: true })
  }

  // ── The dining hall: the long table laid for a meal ──
  const TZ = -6.5,
    TL = 17,
    TH = 1.5
  k.add(at(bx(TL, 0.22, 2.4), 0, TH, TZ), mat.stone, { solid: true })
  k.add(at(bx(TL - 0.6, 0.12, 2.0), 0, TH - 0.15, TZ), mat.dark)
  for (const x of [-7, -2.3, 2.3, 7]) k.add(at(cy(0.28, 0.45, TH - 0.1, 10), x, (TH - 0.1) / 2, TZ), mat.dark, { solid: true })
  const NS = 8
  for (const s of [-1, 1])
    for (let i = 0; i < NS; i++) {
      const x = -TL / 2 + 1.1 + (i * (TL - 2.2)) / (NS - 1)
      const toppled = s > 0 && i === 5
      // the chair: seat at 1.05 m, a tall back
      const parts: [THREE.BufferGeometry, THREE.Material][] = [
        [at(bx(1.0, 0.14, 1.0), 0, 1.05, 0), mat.worn],
        [at(bx(1.0, 2.2, 0.14), 0, 2.15, 0.48, 0, -0.08), mat.hull],
        [at(bx(1.0, 0.25, 0.16), 0, 3.15, 0.55), mat.gold],
        [at(cy(0.12, 0.2, 1.0, 8), 0, 0.5, 0), mat.dark],
        [at(cy(0.5, 0.5, 0.08, 12), 0, 0.04, 0), mat.dark],
      ]
      const m = new THREE.Matrix4()
      if (toppled) {
        m.compose(new THREE.Vector3(x + 0.6, 0.55, TZ + s * 3.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.1, 0.5, 0)), new THREE.Vector3(1, 1, 1))
      } else m.compose(new THREE.Vector3(x, 0, TZ + s * 1.9), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s > 0 ? 0 : Math.PI, 0)), new THREE.Vector3(1, 1, 1))
      for (const [g, mm] of parts) k.add(g.applyMatrix4(m), mm, mm === mat.hull ? { solid: true } : undefined)
      // the place: a plate, a vessel, a utensil
      const pz = TZ + s * 0.7
      k.add(at(cy(0.32, 0.26, 0.05, 16), x, TH + 0.14, pz), mat.hull)
      if (s < 0 && (i === 2 || i === 3)) {
        // spilled: on its side, the drink a dark stain across the stone
        k.add(at(cy(0.11, 0.08, 0.38, 10), x + 0.35, TH + 0.22, pz + 0.25 * s, 0.6, 0, Math.PI / 2), mat.gold)
        const st = new THREE.CircleGeometry(0.45, 16)
        st.rotateX(-Math.PI / 2)
        st.scale(1.6, 1, 0.8)
        k.add(at(st, x + 0.85, TH + 0.115, pz + 0.1 * s), mat.dark)
      } else k.add(at(cy(0.11, 0.08, 0.38, 10), x + 0.45, TH + 0.3, pz + 0.2 * s), mat.gold)
      k.add(at(bx(0.05, 0.02, 0.5), x - 0.42, TH + 0.12, pz), mat.metal)
    }
  // a vessel on the floor, rolled off the end
  k.add(at(cy(0.11, 0.08, 0.38, 10), TL / 2 + 0.6, 0.12, TZ + 1.4, 1.1, 0, Math.PI / 2), mat.gold)
  // the covered dishes down the middle
  for (const x of [-5.5, -1.8, 1.8, 5.5]) {
    k.add(at(cy(0.6, 0.55, 0.06, 20), x, TH + 0.14, TZ), mat.metal)
    k.add(at(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), x, TH + 0.17, TZ), mat.hull)
    k.add(at(cy(0.06, 0.06, 0.12, 8), x, TH + 0.72, TZ), mat.gold)
  }
  // the hanging lamps over it
  for (const x of [-5.5, 0, 5.5]) {
    k.add(at(bx(0.06, k.h - 1 - 6.2, 0.06), x, (k.h - 1 + 6.2) / 2, TZ), mat.dark)
    k.add(at(cy(0.25, 1.1, 0.6, 16), x, 6.0, TZ), mat.dark)
    k.add(at(cy(0.95, 0.95, 0.04, 16), x, 5.68, TZ), mat.amber)
  }

  // ── The lounge and the game ──
  const GX = 9,
    GZ = 4
  k.add(at(cy(1.1, 1.4, 1.2, 6), GX, 0.6, GZ), mat.stone, { solid: true })
  for (let l = 0; l < 3; l++) {
    const y = 1.35 + l * 0.55
    k.add(at(cy(1.5 - l * 0.25, 1.5 - l * 0.25, 0.05, 6), GX, y, GZ), mat.glass)
    if (l > 0) for (let s = 0; s < 3; s++) k.add(at(cy(0.04, 0.04, 0.55, 6), GX + Math.cos((s * Math.PI * 2) / 3) * (1.3 - l * 0.25), y - 0.27, GZ + Math.sin((s * Math.PI * 2) / 3) * (1.3 - l * 0.25)), mat.gold)
    // pieces, left mid-play
    for (let p = 0; p < 7 - l * 2; p++) {
      const ang = k.rnd() * Math.PI * 2,
        rr = k.rnd() * (1.1 - l * 0.25)
      const piece = p % 2 ? new THREE.ConeGeometry(0.08, 0.26, 6) : new THREE.CylinderGeometry(0.06, 0.09, 0.2, 6)
      k.add(at(piece, GX + Math.cos(ang) * rr, y + 0.14, GZ + Math.sin(ang) * rr), p % 2 ? mat.hull : mat.dark)
    }
  }
  const floating = k.moving(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat.gold))
  floating.position.set(GX, 3.2, GZ)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4
    k.add(at(bx(1.9, 0.55, 0.8), GX + Math.cos(a) * 3.0, 0.28, GZ + Math.sin(a) * 3.0, Math.PI / 2 - a), mat.worn, { solid: true })
    k.add(at(bx(1.9, 0.8, 0.2), GX + Math.cos(a) * 3.4, 0.8, GZ + Math.sin(a) * 3.4, Math.PI / 2 - a), mat.hull)
  }
  // a rug of dark plate under the lounge
  k.add(at(cy(4.2, 4.2, 0.03, 6), GX, 0.1, GZ), mat.dark)

  // ── The fan in the oculus ──
  const fan = k.moving(new THREE.Group())
  fan.position.set(0, k.h - 2.4, 0)
  fan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.6, 16), mat.dark))
  for (let i = 0; i < 4; i++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.08, 0.9), mat.worn)
    v.position.set(Math.cos((i * Math.PI) / 2) * 2.8, 0, Math.sin((i * Math.PI) / 2) * 2.8)
    v.rotation.set(0, (-i * Math.PI) / 2, 0.25)
    fan.add(v)
  }

  let next = 12,
    on = 0
  k.onUpdate((t, dt, near) => {
    fan.rotation.y = t * 0.18
    floating.rotation.y = t * 0.7
    floating.position.y = 3.2 + Math.sin(t * 0.5) * 0.06
    next -= dt
    if (near && next < 0) {
      on = 2.6
      next = 28 + Math.random() * 35
    }
    const was = on > 0
    on = Math.max(0, on - dt)
    if (horrorLamp && (was || on > 0)) horrorLamp.material = on > 0 ? mat.amber : mat.amberDim
  })
}
