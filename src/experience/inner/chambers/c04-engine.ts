import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder } from '../kit'
import { beam, Bin, box, cyl, hoop, lampMat, onRing, shell, tf, TAU, v3, VERT } from './c03-core'

/**
 * 4 · MAIN ENGINE ROOM — THE ENGINE CATHEDRAL (Energy District, the Deep). A nave of three engine nacelles
 * the size of buildings, lying with their bells toward the door: ribbed white hulls in gold foil, carried on
 * pylons, fed from a transmission gallery on the back wall; pointed arches overhead; dark tunnel mouths in
 * the side walls (the freight tunnels from the Industrial District end here). The throats glow, slowly, like
 * coals. They are warm.
 * Moment (near): one throat draws in its light — and breathes out.
 */
export const c04: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  const ARCH_BAYS = [2, 4, 9, 11]
  const { bays } = shell(k, { R, bays: 14, doorHalf: 0.36, pierH: 24, wallH: 23, vault: 'nave', apex: 37, openBays: ARCH_BAYS })

  // ── The floor: a nave of plates down the middle, worn plate under the engines ──
  k.add(tf(box(9, 0.06, 2 * R - 4), 0, 0.03, 0), mat.worn)
  for (let z = -R + 3; z < R - 2; z += 3) k.add(tf(box(9.2, 0.08, 0.12), 0, 0.05, z), mat.dark)
  for (const s of [-1, 1]) for (let z = -16; z < 18; z += 4) k.add(tf(box(0.3, 0.1, 0.3), s * 4.9, 0.06, z), mat.amberDim)

  // ── The nacelles ──
  type Eng = { x: number; y: number; z0: number; L: number; R: number }
  const engines: Eng[] = [
    { x: 0, y: 17, z0: -17, L: 25, R: 5.4 },
    { x: -11, y: 8.6, z0: -13.5, L: 18.5, R: 3.7 },
    { x: 11, y: 8.6, z0: -13.5, L: 18.5, R: 3.7 },
  ]
  const throats: THREE.ShaderMaterial[] = []
  const fans: THREE.Object3D[] = []
  for (const e of engines) {
    const { L } = e
    const Rr = e.R
    // the hull's profile (radius, along the axis from the intake): lip, body, waist, bell
    const prof: [number, number][] = [
      [0.72, 0],
      [0.9, 0.012],
      [1, 0.06],
      [1, 0.52],
      [0.9, 0.6],
      [0.62, 0.7],
      [0.66, 0.76],
      [0.82, 0.88],
      [0.96, 1],
    ]
    const outer = new THREE.LatheGeometry(
      prof.map(([r, u]) => new THREE.Vector2(r * Rr, u * L)),
      48,
    )
    const toEng = <T extends THREE.BufferGeometry>(g: T) => {
      g.rotateX(Math.PI / 2) // (+y → +z: the bell toward the door)
      g.translate(e.x, e.y, e.z0)
      return g
    }
    k.add(toEng(outer), mat.hull)
    // the bell's inside, sooted, and the throat's glow on it
    const inner: THREE.Vector2[] = [
      [0.93, 1],
      [0.8, 0.885],
      [0.62, 0.765],
      [0.5, 0.72],
      [0.0, 0.715],
    ].map(([r, u]) => new THREE.Vector2(r * Rr, u * L))
    // (both windings: seen from inside the bell and from its lip)
    k.add(toEng(new THREE.LatheGeometry(inner, 48)), mat.dark)
    k.add(toEng(new THREE.LatheGeometry(inner.slice().reverse(), 48)), mat.dark)
    const throat = k.own(
      new THREE.ShaderMaterial({
        uniforms: { uT: k.uT, uI: { value: 0.6 }, u0: { value: 0.715 * L }, u1: { value: L } },
        vertexShader: VERT,
        fragmentShader: `uniform float uT; uniform float uI; uniform float u0; uniform float u1; varying vec3 vP;
${NOISE_GLSL}
void main(){
  float u = clamp((vP.y - u0) / (u1 - u0), 0.0, 1.0);
  float a = atan(vP.z, vP.x);
  float n = vnoise3(vec3(cos(a) * 2.0, vP.y * 0.6 - uT * 0.15, sin(a) * 2.0));
  float heat = pow(1.0 - u, 2.6) * (0.55 + 0.6 * n);
  vec3 c = mix(vec3(0.9, 0.22, 0.04), vec3(2.2, 1.3, 0.55), heat) * heat * uI;
  gl_FragColor = vec4(c, 1.0);
}`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    )
    throats.push(throat)
    const glowG = new THREE.LatheGeometry(
      inner
        .slice()
        .reverse()
        .map((v) => new THREE.Vector2(Math.max(0, v.x - 0.08), v.y)),
      48,
    )
    const glow = new THREE.Mesh(glowG, throat)
    glow.rotation.x = Math.PI / 2
    glow.position.set(e.x, e.y, e.z0)
    k.moving(glow)
    // ribs round the body, longitudinal stringers, gold foil round the waist, the intake's lip
    for (const u of [0.08, 0.17, 0.26, 0.35, 0.44, 0.52]) {
      const g = hoop(Rr + 0.12, 0.2, 0, 64, 5)
      k.add(toEng(tf(g, 0, u * L, 0)), mat.metal)
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const g = box(0.35, 0.47 * L, 0.3)
      g.translate(Math.cos(a) * (Rr + 0.1), 0.06 * L + 0.235 * L, Math.sin(a) * (Rr + 0.1))
      k.add(toEng(g), i % 4 ? mat.worn : mat.dark)
    }
    {
      const g = new THREE.LatheGeometry(
        [
          [0.9, 0.59],
          [0.66, 0.69],
          [0.69, 0.75],
        ].map(([r, u]) => new THREE.Vector2(r * Rr + 0.08, u * L)),
        48,
      )
      k.add(toEng(g), mat.gold)
    }
    const lip = hoop(0.8 * Rr, 0.35, 0, 48, 8)
    k.add(toEng(tf(lip, 0, 0.01 * L, 0)), mat.metal)
    const exit = hoop(0.96 * Rr, 0.18, 0, 64, 6)
    k.add(toEng(tf(exit, 0, L, 0)), mat.worn)
    // actuators on the bell
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4
      const p0 = v3(Math.cos(a) * Rr * 0.98, 0.5 * L, Math.sin(a) * Rr * 0.98)
      const p1 = v3(Math.cos(a) * Rr * 0.86, 0.86 * L, Math.sin(a) * Rr * 0.86)
      k.add(toEng(beam(p0, p1, 0.22, 0.22, true)), mat.metal)
    }
    // the intake: a dark disc and a fan, still turning
    k.add(toEng(tf(cyl(0.72 * Rr, 0.72 * Rr, 0.3, 48), 0, 0.03 * L, 0)), mat.dark)
    const fb = new Bin()
    fb.add(cyl(0.18 * Rr, 0.18 * Rr, 0.6, 16), mat.metal)
    for (let i = 0; i < 18; i++) {
      const g = box(0.06 * Rr * 2, 0.05, 0.62 * Rr)
      g.rotateZ(0.5)
      g.translate(0, 0, 0.31 * Rr + 0.1)
      g.rotateY((i / 18) * TAU)
      fb.add(g, mat.worn)
    }
    const fan = fb.into(new THREE.Group())
    fan.rotation.x = Math.PI / 2
    fan.position.set(e.x, e.y, e.z0 - 0.1)
    fans.push(k.moving(fan))
    // pylons
    const big = e.x === 0
    for (const zz of big ? [-14.5, -3.5] : [-10, -1]) {
      if (big) {
        for (const s of [-1, 1]) {
          k.add(beam(v3(s * 5.6, 0, zz), v3(s * 2.2, e.y - Rr * 0.9, zz), 1.3, 1.6), mat.hull, { solid: true })
          k.add(tf(box(2.4, 1.2, 2.6), s * 5.6, 0.6, zz), mat.stone, { solid: true })
          k.add(beam(v3(s * 5.0, 1.6, zz), v3(s * 2.6, e.y - Rr * 1.05, zz), 0.25, 0.25), mat.gold)
        }
        k.add(tf(box(6.6, 1.0, 2.2), 0, e.y - Rr - 0.1, zz), mat.worn)
      } else {
        k.add(tf(box(2.2, e.y - Rr + 0.3, 2.6), e.x, (e.y - Rr + 0.3) / 2, zz), mat.hull, { solid: true })
        k.add(tf(box(3.4, 1.2, 3.6), e.x, 0.6, zz), mat.stone, { solid: true })
        k.add(tf(box(2.6, 0.5, 3.0), e.x, e.y - Rr - 0.05, zz), mat.gold)
        k.add(tf(box(0.6, 0.25, 0.2), e.x, 2.4, zz + 1.35), mat.amber)
      }
    }
  }
  // ── The transmission gallery: the back wall's drive housings, shafts up into the vault, a truss linking the
  // three, cable bundles ──
  {
    const zb = -19
    k.add(tf(box(22, 6, 2.4), 0, 3, zb), mat.dark, { solid: true })
    k.add(tf(box(22.6, 0.6, 2.8), 0, 6.2, zb), mat.gold)
    for (const x of [-11, 0, 11]) {
      const sx = x === 0 ? 7 : x
      k.add(tf(cyl(2.4, 2.4, 2.6, 32), x * 0.9, x === 0 ? 17 : 12, zb + 0.3, 0, Math.PI / 2), mat.worn)
      k.add(tf(cyl(1.0, 1.0, 30, 16), sx * 0.8, 21, zb - 0.4), mat.metal)
      for (let y = 8; y < 34; y += 5) k.add(tf(cyl(1.35, 1.35, 0.5, 16), sx * 0.8, y, zb - 0.4), mat.gold)
    }
    for (const y of [12.5, 26]) {
      k.add(beam(v3(-11, y, zb + 1.4), v3(11, y, zb + 1.4), 0.6), mat.worn)
      k.add(beam(v3(-11, y + 2.4, zb + 1.4), v3(11, y + 2.4, zb + 1.4), 0.4), mat.worn)
      for (let x = -11; x < 11; x += 2.75) k.add(beam(v3(x, y, zb + 1.4), v3(x + 2.75, y + 2.4, zb + 1.4), 0.18, 0.18, true), mat.metal)
    }
    for (let i = 0; i < 6; i++) {
      const x = -10 + i * 0.9
      k.add(beam(v3(x, 6.5, zb + 1.3), v3(x, 18, zb + 1.3), 0.16, 0.16, true), i % 2 ? mat.dark : mat.gold)
      k.add(beam(v3(-x, 6.5, zb + 1.3), v3(-x, 18, zb + 1.3), 0.16, 0.16, true), i % 2 ? mat.dark : mat.gold)
    }
    for (let i = 0; i < 7; i++) k.add(tf(box(0.6, 0.35, 0.2), -9 + i * 3, 4.6, zb + 1.25), i % 3 ? mat.amberDim : mat.red)
  }
  // ── Tunnel mouths in the side walls: arches of rock round the dark ──
  const voidMat = k.own(
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; void main(){ float d = smoothstep(0.0, 0.5, vUv.y) ; gl_FragColor = vec4(vec3(0.004, 0.004, 0.005) + vec3(0.05, 0.008, 0.006) * (1.0 - d) * 0.6, 1.0); }`,
    }),
  )
  for (const j of ARCH_BAYS) {
    const a = bays[j]
    const W = 6,
      H = 9
    const back = new THREE.PlaneGeometry(W + 0.4, H + 3.4)
    back.translate(0, (H + 3.4) / 2, 0)
    back.rotateY(Math.PI)
    k.add(onRing(back, a, R + 2.2), voidMat)
    // the tunnel's cheeks (solid: the way is barred by the dark, not open), its sill
    for (const s of [-1, 1]) k.add(onRing(tf(box(0.6, H + 3.4, 2.6), (s * (W + 0.8)) / 2, (H + 3.4) / 2, 1.0), a, R), mat.stone, { solid: true })
    k.add(onRing(tf(box(W, 1.0, 0.6), 0, 0.5, 0.2), a, R), mat.worn, { solid: true })
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 16; i++) {
      const u = i / 8 - 1
      pts.push(v3(u * (W / 2 + 0.5), H + 3.2 * Math.pow(1 - Math.abs(u), 0.6), -0.4))
    }
    const head = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.7, 6)
    k.add(onRing(head, a, R), mat.stone)
    k.add(onRing(tf(box(0.4, 0.25, 0.2), 0, H + 4.3, -1.1), a, R), mat.red)
    // rails into the dark
    for (const s of [-1, 1]) k.add(onRing(tf(box(0.2, 0.15, 3), s * 1.6, 1.05, 1.2), a, R), mat.metal)
  }
  // a gantry crane along the vault, parked over the big engine
  {
    const b = new Bin()
    b.add(box(16, 1.2, 1.4), mat.gold)
    b.add(tf(box(2.4, 1.6, 2.4), 0, -1.2, 0), mat.dark)
    b.add(tf(box(0.1, 6, 0.1), 0.6, -5, 0), mat.worn)
    b.add(tf(box(0.1, 6, 0.1), -0.6, -5, 0), mat.worn)
    b.add(tf(box(1.6, 0.8, 1.0), 0, -8.2, 0), mat.dark)
    b.add(tf(box(0.5, 0.2, 0.2), 0, -0.25, 0.75), mat.amber)
    const crane = k.moving(b.into(new THREE.Group()))
    crane.position.set(0, 31.5, -6)
    for (const s of [-1, 1]) k.add(tf(box(1.0, 1.0, 34), s * 8.4, 32.7, -2), mat.worn)
    k.onUpdate((t) => {
      crane.position.z = -6 + Math.sin(t * 0.03) * 6
    })
  }
  // ── Pulse and breath ──
  const hum = lampMat(k, 1.9, 1.1, 0.45, 0.4)
  for (const e of engines) k.add(tf(box(0.7, 0.3, 0.2), e.x, e.y - e.R - 0.35, e.z0 + e.L * 0.4), hum)
  let breath = -1,
    nextBreath = 8,
    which = 1
  k.onUpdate((t, dt, near) => {
    fans.forEach((f, i) => (f.rotation.y = t * (0.12 + i * 0.03)))
    nextBreath -= dt
    if (near && nextBreath < 0 && breath < 0) {
      breath = 0
      which = Math.random() < 0.5 ? 1 : 2
      nextBreath = 45 + Math.random() * 40
    }
    if (breath >= 0) {
      breath += dt / 5.5
      if (breath > 1) breath = -1
    }
    throats.forEach((m, i) => {
      let v = 0.55 + 0.3 * Math.sin(t * 0.35 + i * 2.1) + 0.08 * Math.sin(t * 1.7 + i)
      if (i === which && breath >= 0) {
        // in (the glow drawn down to nothing), then out (a flare far past its rest)
        const b = breath
        v *= b < 0.45 ? 1 - THREE.MathUtils.smoothstep(b, 0, 0.45) * 0.9 : 0.1 + 3.4 * Math.sin(((b - 0.45) / 0.55) * Math.PI) * (1 - (b - 0.45) * 0.6)
      }
      m.uniforms.uI.value = v
    })
    hum.uniforms.uI.value = 0.3 + 0.15 * Math.sin(t * 0.35)
  })
}
