import * as THREE from 'three'
import type { ChamberBuilder, Kit } from '../kit'
import { beam, box, cable, consoleAt, cyl, deck, onRing, ring, rockMass, screenMat, shell, TAU } from './c01-command'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** A parabolic dish (white shell, worn rim, gold feed horn on struts, dark backing truss), axis +y. */
function dish(k: Kit, R: number, f: number) {
  const { mat } = k
  const g = new THREE.Group()
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 12; i++) {
    const r = (R * i) / 12
    prof.push(new THREE.Vector2(r, (r * r) / (4 * f)))
  }
  for (let i = 12; i >= 0; i--) {
    const r = (R * i) / 12
    prof.push(new THREE.Vector2(Math.max(0.001, r), (r * r) / (4 * f) - 0.12 - 0.1 * (1 - i / 12)))
  }
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 40), mat.hull))
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09, 6, 64), mat.worn)
  rim.rotation.x = Math.PI / 2
  rim.position.y = (R * R) / (4 * f)
  g.add(rim)
  const fy = f
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * R, 0.22 * R, 0.35 * R, 12), mat.gold)
  horn.position.y = fy
  g.add(horn)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4
    const p = V(Math.cos(a) * R * 0.92, (R * R * 0.85) / (4 * f), Math.sin(a) * R * 0.92)
    g.add(new THREE.Mesh(beam(p, V(0, fy - 0.15 * R, 0), 0.025 * R + 0.02, 4), mat.worn))
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * R, 0.3 * R, 0.4 * R, 10), mat.dark)
  hub.position.y = -0.3 * R
  g.add(hub)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    g.add(new THREE.Mesh(beam(V(0, -0.35 * R, 0), V(Math.cos(a) * R * 0.8, (R * R * 0.64) / (4 * f) - 0.25, Math.sin(a) * R * 0.8), 0.03 * R, 4), mat.dark))
  }
  return g
}

/**
 * 6 · COMMUNICATION CONTROL CENTRE (Signals District). A signal spire of white hull plating and gold foil rises
 * from a rock foundation through the vault's open crown, hung with dishes and phased arrays aimed up and out —
 * the surface's comms hub at the scale of the people who built this. Signal processors ring the floor. Every
 * few seconds a pulse climbs the spire, lamp ring by lamp ring: the signal still going out.
 * Moment: when you are near, one of the dishes slowly comes round and down until it is pointing at you.
 */
export const c06: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1.5 // 16.5
  shell(k, { R, n: 10, doorHalf: 0.42, wallH: 11, topY: k.h - 4, oculusR: 7.5, cover: 0.32, gateH: 9, seed: 61 })
  deck(k, 6.5, R - 1)

  // ── The foundation and the spire ──
  k.add(rockMass(11, 2.2, 11, 2, 0.75, 0.12).translate(0, -0.3, 0), mat.stone, { solid: true })
  k.add(cyl(4.2, 4.6, 0.8, 48, 0, 2.2, 0), mat.worn, { solid: true })
  k.add(cyl(3.3, 3.6, 4.0, 40, 0, 4.5, 0), mat.hull, { solid: true })
  k.add(cyl(3.65, 3.65, 1.2, 40, 0, 3.4, 0, true), mat.gold)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2
    // buttress fins to the foundation
    const fin = box(0.5, 4.5, 2.4, 0, 2.25, 0)
    fin.translate(0, 0, 0)
    k.add(onRing(fin, a, 4.3, 2.4), mat.hull, { solid: true })
    k.add(onRing(box(0.25, 0.25, 0.2, 0, 4.8, -1.25), a, 4.3, 2.4), mat.amberDim)
  }
  const TOP = k.h + 2
  const segs = 11
  const lampRings: number[] = []
  for (let i = 0; i < segs; i++) {
    const y0 = 6.5 + ((TOP - 6.5) * i) / segs,
      y1 = 6.5 + ((TOP - 6.5) * (i + 1)) / segs
    const r0 = 2.4 * (1 - (0.72 * i) / segs),
      r1 = 2.4 * (1 - (0.72 * (i + 1)) / segs)
    k.add(cyl(r1, r0, y1 - y0 - 0.25, 24, 0, (y0 + y1) / 2 - 0.12, 0), i % 3 === 1 ? mat.gold : mat.hull)
    k.add(cyl(r0 + 0.35, r0 + 0.35, 0.35, 24, 0, y0, 0), mat.worn)
    lampRings.push(y0 + 0.45)
    // longerons (vertical ribs)
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * TAU
      k.add(beam(V(Math.cos(a) * (r0 + 0.12), y0, Math.sin(a) * (r0 + 0.12)), V(Math.cos(a) * (r1 + 0.12), y1, Math.sin(a) * (r1 + 0.12)), 0.08, 4), mat.worn)
    }
  }
  // the mast at the top, and its beacon
  k.add(cyl(0.12, 0.3, 5, 8, 0, TOP + 2.5, 0), mat.worn)
  k.add(cyl(0.3, 0.3, 0.3, 10, 0, TOP + 5.1, 0), mat.white)
  // pulse lamps: small fixtures in a ring under each flange, lit by the pulse (a shader on their height)
  const pulseMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uFront: { value: -10 } },
      vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uFront; varying float vY; void main(){ float p = exp(-pow((vY - uFront) / 1.6, 2.0)); gl_FragColor = vec4(vec3(1.25, 1.35, 1.5) * (0.12 + 1.6 * p), 1.0); }`,
      toneMapped: false,
    }),
  )
  {
    const gs: THREE.BufferGeometry[] = []
    lampRings.forEach((y, i) => {
      const rr = 2.4 * (1 - (0.72 * i) / segs) + 0.4
      const n = 10
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU + i * 0.3
        gs.push(box(0.28, 0.12, 0.2, Math.cos(a) * rr, y - 0.75, Math.sin(a) * rr).rotateY(0))
      }
    })
    for (const g of gs) k.add(g, pulseMat)
  }

  // ── Phased arrays: three tilted panels of gold tiles on the spire ──
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5
    const y = 15.5
    const rr = 2.4 * (1 - (0.72 * (y - 6.5)) / (TOP - 6.5)) + 1.4
    const panel = new THREE.Group()
    const back = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.4, 0.3), mat.dark)
    panel.add(back)
    const tiles: THREE.BufferGeometry[] = []
    for (let x = 0; x < 6; x++) for (let yy = 0; yy < 8; yy++) tiles.push(box(0.56, 0.56, 0.08, -1.75 + x * 0.7, -2.45 + yy * 0.7, 0.18))
    for (const t of tiles) panel.add(new THREE.Mesh(t, mat.gold))
    panel.add(new THREE.Mesh(box(4.4, 0.2, 0.4, 0, 2.8, 0), mat.hull))
    panel.add(new THREE.Mesh(box(4.4, 0.2, 0.4, 0, -2.8, 0), mat.hull))
    panel.rotation.x = -0.55
    panel.position.set(0, 0, 0.6)
    const holder = new THREE.Group()
    holder.add(panel)
    holder.add(new THREE.Mesh(box(0.4, 0.4, 1.4, 0, 0, -0.2), mat.worn))
    holder.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr)
    holder.rotation.y = Math.PI / 2 - a
    holder.updateMatrixWorld(true)
    holder.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) k.add(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material as THREE.Material)
    })
  }

  // ── The dishes ──
  // big fixed dishes on cantilever arms, aimed up and out
  const fixedDish = (a: number, y: number, R2: number, el: number) => {
    const arm = 2.4 * (1 - (0.72 * (y - 6.5)) / (TOP - 6.5))
    const out = arm + R2 * 0.75 + 0.6
    const p0 = V(Math.cos(a) * arm, y, Math.sin(a) * arm),
      p1 = V(Math.cos(a) * out, y - 0.3, Math.sin(a) * out)
    k.add(beam(p0, p1, 0.32, 6), mat.hull)
    k.add(beam(V(Math.cos(a) * arm, y - 2.5, Math.sin(a) * arm), p1, 0.18, 6), mat.worn)
    const d = dish(k, R2, R2 * 0.55)
    d.rotation.set(0, 0, 0)
    const hold = new THREE.Group()
    hold.add(d)
    d.rotation.x = el
    hold.rotation.y = Math.PI / 2 - a
    hold.position.copy(p1).add(V(0, 0.6, 0))
    hold.updateMatrixWorld(true)
    hold.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) k.add(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material as THREE.Material)
    })
  }
  fixedDish(0.3, 19.5, 4.2, 0.55) // (the one aimed at Earth)
  fixedDish(2.6, 12.5, 3.2, 0.7)
  fixedDish(4.4, 23.5, 2.4, 0.45)
  for (let i = 0; i < 4; i++) fixedDish((i / 4) * TAU + 1.1, 27.5, 1.0, 0.35)

  // the dish on the floor: an az-el mount by the spire, aimed up — until you are near
  const ME = V(-7.2, 0, -3.5)
  k.add(cyl(2.2, 2.6, 1.0, 32, ME.x, 0.5, ME.z), mat.stone, { solid: true })
  k.add(cyl(1.4, 1.7, 1.8, 24, ME.x, 1.9, ME.z), mat.hull, { solid: true })
  const az = k.moving(new THREE.Group())
  az.position.set(ME.x, 2.8, ME.z)
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.6, 1.2), mat.worn)
  yoke.position.y = 0.3
  az.add(yoke)
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 0.9), mat.hull)
    arm.position.set(s * 3.3, 1.8, 0)
    az.add(arm)
  }
  const el = new THREE.Group()
  el.position.y = 3.1
  az.add(el)
  const fd = dish(k, 3.0, 1.7)
  fd.position.y = 0.4
  el.add(fd)
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 6.8, 12), mat.gold)
  axle.rotation.z = Math.PI / 2
  el.add(axle)

  // ── Signal processors round the floor, cable runs to the spire ──
  const scr = screenMat(k, [0.9, 1.15, 1.3], 4)
  for (let i = 0; i < 12; i++) {
    const phi = 0.78 + (i / 11) * (TAU - 1.56)
    const a = Math.PI / 2 + phi
    if (Math.abs(Math.atan2(Math.sin(a - Math.atan2(ME.z, ME.x)), Math.cos(a - Math.atan2(ME.z, ME.x)))) < 0.35) continue
    const rr = R - 2.6
    k.add(onRing(box(2.0, 3.6, 1.4, 0, 1.8, 0), a, rr), mat.dark, { solid: true })
    k.add(onRing(box(2.1, 0.2, 1.5, 0, 3.7, 0), a, rr), mat.hull)
    k.add(onRing(box(1.6, 0.9, 0.05, 0, 2.5, -0.72), a, rr), mat.worn)
    for (let j = 0; j < 4; j++) k.add(onRing(box(0.09, 0.09, 0.05, -0.6 + j * 0.4, 3.25, -0.73), a, rr), j === 0 ? mat.amber : mat.green)
    if (i % 3 === 0) consoleAt(k, a, rr - 2.0, 0, scr, 1.6)
    const p = V(Math.cos(a) * (rr - 0.5), 3.6, Math.sin(a) * (rr - 0.5))
    if (i % 2 === 0) k.add(cable(p, V(Math.cos(a) * 3.4, 8, Math.sin(a) * 3.4), 2.5, 0.1), mat.dark)
  }
  k.add(ring(6.3, 0.15, 0.1, 96, 4), mat.worn)

  // ── Motion and the moment ──
  let pulseT = 0,
    azA = 0.4,
    elA = -0.15
  k.onUpdate((t, dt, near) => {
    pulseT += dt
    const period = 6.5
    const ph = pulseT % period
    pulseMat.uniforms.uFront.value = ph < 3.2 ? 5 + (ph / 3.2) * (TOP - 1) : -20
    // the floor dish: idling — a slow scan up at the vault; near, it turns to face the door and comes down
    // (pointing at +z, low: at the rover on the aisle)
    const wantAz = near ? Math.atan2(-ME.x, 10 - ME.z) : 0.4 + Math.sin(t * 0.05) * 0.6
    const wantEl = near ? 1.78 : -0.15 + Math.sin(t * 0.07) * 0.08
    const rate = near ? 0.18 : 0.4
    azA += (wantAz - azA) * Math.min(1, dt * rate)
    elA += (wantEl - elA) * Math.min(1, dt * rate)
    az.rotation.y = azA
    el.rotation.x = elA
  })
}
