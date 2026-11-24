import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder } from '../kit'
import { at, bx, cy, hallShell, offDoor, polar } from './c14-weapons'

/**
 * 15 · SHIELD GENERATOR CHAMBER (Military District). A tall drum of rock buttresses and gold-foiled hull,
 * two tiers of maintenance gantry round its walls and a crane bridge across the top. In the middle, on a
 * machinery pedestal, the emitter — a dark sphere banded in gold — and round it four huge field rings of white
 * hull and gold, lamp nodes set in them, each turning slowly on its own axis inside a faint shimmering shell:
 * the field that has hidden the hollow from every telescope. Power channels run in the floor from the walls
 * to the pedestal, pulses sliding along them under glass.
 * Moment: when you're near, now and then the rings brake to a stop together, their lamps go out and the shell
 * fails — three seconds of stillness — then everything spins up again.
 */
export const c15: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 2
  const H = 22
  const DOOR = 0.5
  hallShell(k, { R, H, n: 12, door: DOOR, apex: k.h - 1, lamp: mat.cyan, gold: true, lintel: 10 })
  const C = 14.5 // the emitter's height

  // ── The gantries: two tiers of catwalk round the wall, brackets, rails, ladders ──
  for (const gy of [8, 15]) {
    const N = 30
    const a0 = Math.PI / 2 + DOOR + 0.12,
      a1 = Math.PI / 2 + Math.PI * 2 - DOOR - 0.12
    const rr = R - 2.6
    for (let i = 0; i < N; i++) {
      const a = a0 + ((i + 0.5) / N) * (a1 - a0)
      const seg = 2 * rr * Math.sin((a1 - a0) / N / 2) + 0.05
      k.add(polar(at(bx(seg, 0.18, 2.6), 0, gy, 0), a, rr), mat.dark)
      k.add(polar(at(bx(seg, 0.06, 0.06), 0, gy + 1.15, -1.25), a, rr), mat.worn)
      k.add(polar(at(bx(seg, 0.3, 0.1), 0, gy + 0.2, -1.3), a, rr), mat.hull)
      if (i % 3 === 0) {
        k.add(polar(at(bx(0.08, 1.15, 0.08), 0, gy + 0.6, -1.25), a, rr), mat.worn)
        k.add(polar(at(bx(0.22, 2.6, 0.22), 0, gy - 1.2, 0.5, 0, 0.75), a, rr), mat.worn)
      }
    }
    // a lamp under each tier's deck now and then
    for (let i = 0; i < 6; i++) {
      const a = a0 + ((i + 0.5) / 6) * (a1 - a0)
      k.add(polar(at(bx(0.5, 0.08, 0.3), 0, gy - 0.14, -0.6), a, rr), mat.cyan)
    }
  }
  // ladders from the floor to the gantries, at the back
  for (const a of [-Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4]) {
    for (const s of [-1, 1]) k.add(polar(at(bx(0.1, 15.5, 0.1), s * 0.45, 7.75, 0), a, R - 1.4), mat.worn)
    for (let y = 0.4; y < 15.5; y += 0.45) k.add(polar(at(bx(0.9, 0.06, 0.06), 0, y, 0), a, R - 1.4), mat.worn)
  }
  // the crane bridge across the top (a truss), over the rings
  {
    const by = 26.5,
      span = 2 * (R - 0.5)
    for (const s of [-1, 1]) {
      k.add(at(bx(span, 0.45, 0.45), 0, by, s * 1.2), mat.hull)
      k.add(at(bx(span, 0.45, 0.45), 0, by - 1.8, s * 1.2), mat.hull)
      for (let i = 0; i < 16; i++) {
        const x = -span / 2 + (i + 0.5) * (span / 16)
        k.add(at(bx(0.16, 2.5, 0.16), x, by - 0.9, s * 1.2, 0, 0, i % 2 ? 0.6 : -0.6), mat.dark)
      }
    }
    k.add(at(bx(span, 0.12, 2.4), 0, by - 1.95, 0), mat.dark)
    k.add(at(bx(1.4, 0.3, 0.6), 0, by - 2.2, 0), mat.dark)
    k.add(at(bx(0.9, 0.08, 0.4), 0, by - 2.38, 0), mat.cyan)
  }

  // ── The pedestal, the column, the emitter's spindles ──
  k.add(at(cy(4.6, 5.6, 1.2, 48), 0, 0.6, 0), mat.stone, { solid: true })
  k.add(at(cy(2.4, 3.1, 6.2, 24), 0, 4.3, 0), mat.dark, { solid: true })
  for (const y of [2.2, 4.4, 6.6]) k.add(at(cy(2.75, 2.75, 0.5, 24), 0, y, 0), mat.gold)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    k.add(polar(at(bx(1.6, 2.6, 1.0), 0, 2.5, 0), a, 3.4), mat.hull, { solid: true })
    k.add(polar(at(bx(0.18, 0.18, 0.05), 0.4, 3.3, -0.52), a, 3.4), i % 2 ? mat.green : mat.cyan)
    k.add(polar(at(bx(0.3, 1.0, 0.06), -0.3, 2.3, -0.52), a, 3.4), mat.dark)
  }
  k.add(at(cy(0.9, 1.5, C - 7.4 - 1.6, 16), 0, 7.4 + (C - 9) / 2, 0), mat.dark)
  k.add(at(cy(0.6, 0.9, k.h - 1 - (C + 1.8), 12), 0, (k.h - 1 + C + 1.8) / 2, 0), mat.dark)
  k.add(at(new THREE.SphereGeometry(1.8, 32, 20), 0, C, 0), mat.dark)
  k.add(at(new THREE.TorusGeometry(1.82, 0.16, 8, 48), 0, C, 0, 0, Math.PI / 2), mat.gold)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.add(at(bx(0.16, 0.16, 0.16), Math.cos(a) * 1.75, C + 0.6, Math.sin(a) * 1.75), mat.white)
  }

  // ── The power channels in the floor (flush plates, glass over gold conduit, pulses inside) ──
  const CH = 8
  const chA: number[] = []
  for (let i = 0; i < CH; i++) chA.push((i / CH) * Math.PI * 2 + Math.PI / CH)
  const r0 = 5.8,
    r1 = R - 1.2
  for (const a of chA) {
    const len = r1 - r0
    const mid = (r0 + r1) / 2
    const g = (x: number, y: number, w: number, h: number) => at(bx(w, h, len), x, y, 0, Math.PI / 2 - a)
    const place = (geo: THREE.BufferGeometry) => geo.translate(Math.cos(a) * mid, 0, Math.sin(a) * mid)
    k.add(place(g(0, 0.06, 1.5, 0.12)), mat.dark, { floor: true })
    for (const s of [-1, 1]) k.add(place(g(s * 0.35, 0.13, 0.22, 0.04)), mat.gold)
    for (let d = r0 + 1.5; d < r1; d += 3) k.add(at(bx(0.28, 0.05, 0.28), Math.cos(a) * d, 0.14, Math.sin(a) * d, -a), mat.cyanDim)
  }
  const pulses = k.moving(new THREE.Group())
  const pulseM: THREE.Mesh[] = []
  for (let i = 0; i < CH * 2; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.9), mat.cyan)
    m.rotation.y = Math.PI / 2 - chA[i % CH]
    pulses.add(m)
    pulseM.push(m)
  }

  // ── The field rings ──
  type Ring = { pivot: THREE.Group; spin: THREE.Group; rate: number; nodes: THREE.Mesh[] }
  const rings: Ring[] = []
  const radii = [4.2, 6.2, 8.2, 10.2]
  radii.forEach((rr, i) => {
    const pivot = k.moving(new THREE.Group())
    pivot.position.set(0, C, 0)
    pivot.rotation.set(0.35 * i, i * 1.1, 0.2 * (i % 2))
    const spin = new THREE.Group()
    pivot.add(spin)
    const tb = 0.42 + i * 0.06
    spin.add(new THREE.Mesh(new THREE.TorusGeometry(rr, tb, 10, 160), mat.hull))
    const band = new THREE.Mesh(new THREE.TorusGeometry(rr - tb * 0.9, tb * 0.35, 6, 160), mat.gold)
    spin.add(band)
    for (const s of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.TorusGeometry(rr + tb * 0.2, tb * 0.28, 6, 160), mat.dark)
      lip.position.z = s * tb * 0.75
      spin.add(lip)
    }
    const nodes: THREE.Mesh[] = []
    const NN = 8 + i * 4
    for (let j = 0; j < NN; j++) {
      const a = (j / NN) * Math.PI * 2
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, tb * 2.4), mat.dark)
      housing.position.set(Math.cos(a) * (rr + tb * 0.9), Math.sin(a) * (rr + tb * 0.9), 0)
      housing.rotation.z = a
      spin.add(housing)
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, tb * 2.45), mat.cyan)
      lamp.position.copy(housing.position).multiplyScalar((rr + tb * 1.25) / (rr + tb * 0.9))
      lamp.rotation.z = a
      spin.add(lamp)
      nodes.push(lamp)
    }
    // the bearing pins on its axis
    for (const s of [-1, 1]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.4, 10), mat.gold)
      pin.position.set(0, s * (rr + 0.4), 0)
      pivot.add(pin)
    }
    rings.push({ pivot, spin, rate: (0.16 - i * 0.025) * (i % 2 ? -1 : 1), nodes })
  })

  // ── The shell: a faint shimmer (hexagonal cells, slow ripples, a fresnel rim) ──
  const shellMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uA: { value: 1 } },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uT; uniform float uA; varying vec3 vP; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
float hexd(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0, 1.732))), p.x); }
void main(){
  vec3 d = normalize(vP);
  vec2 uv = vec2(atan(d.z, d.x) * 6.0, asin(d.y) * 6.0);
  vec2 r = vec2(1.0, 1.732);
  vec2 h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  float edge = smoothstep(0.43, 0.5, hexd(g));
  float rip = 0.5 + 0.5 * sin(d.y * 9.0 - uT * 0.9 + vnoise3(d * 3.0 + uT * 0.05) * 5.0);
  float rim = pow(1.0 - abs(dot(vN, vV)), 3.0);
  float f = (edge * 0.05 + rim * 0.12) * (0.55 + 0.45 * rip) * uA;
  gl_FragColor = vec4(vec3(0.6, 0.8, 1.0) * f, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  )
  const shell = k.moving(new THREE.Mesh(new THREE.SphereGeometry(11.6, 64, 40), shellMat))
  shell.position.set(0, C, 0)

  // a warning lamp each side of the door (inside) — and nothing on the floor in the door's lane
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 + s * (DOOR + 0.25)
    if (offDoor(a) < DOOR) continue
    k.add(polar(at(bx(0.8, 2.6, 0.8), 0, 1.3, 0), a, R - 1.5), mat.dark, { solid: true })
    k.add(polar(at(bx(0.5, 0.3, 0.1), 0, 2.2, -0.42), a, R - 1.5), mat.amber)
  }

  let speed = 1,
    next = 16,
    stall = 0,
    phase = 0
  let dark = false
  k.onUpdate((t, dt, near) => {
    next -= dt
    if (near && next < 0) {
      stall = 4.5
      next = 35 + Math.random() * 30
    }
    stall = Math.max(0, stall - dt)
    const want = stall > 0 ? 0 : 1
    speed += (want - speed) * Math.min(1, dt * (stall > 0 ? 1.6 : 0.35))
    phase += dt * speed
    for (const r of rings) r.spin.rotation.x = phase * r.rate * 2
    rings[0].pivot.rotation.y = 0 + phase * 0.05
    rings[2].pivot.rotation.y = 2.2 - phase * 0.035
    const off = stall > 0 && stall < 3.6
    if (off !== dark) {
      dark = off
      for (const r of rings) for (const n of r.nodes) n.material = off ? mat.cyanDim : mat.cyan
    }
    shellMat.uniforms.uA.value = off ? (Math.random() < 0.08 ? 0.5 : 0) : Math.min(1, shellMat.uniforms.uA.value + dt * 0.5)
    // the pulses, sliding outward → inward along the channels
    pulseM.forEach((m, i) => {
      const a = chA[i % CH]
      const u = ((t * 0.12 * speed + (i >= CH ? 0.5 : 0) + i * 0.13) % 1 + 1) % 1
      const d = r1 - 0.6 - u * (r1 - r0 - 1.2)
      m.position.set(Math.cos(a) * d, 0.15, Math.sin(a) * d)
      m.visible = !off
    })
  })
}
