import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder } from '../kit'
import { beam, box, consoleAt, cyl, deck, onRing, ring, rockMass, screenMat, shell, TAU } from './c01-command'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/**
 * 13 · INTELLIGENCE ANALYSIS ROOM (Signals District). What they made of us. A tall curved display fills the back
 * of the room — a slow waterfall of glyphs, our languages, wars and cities sorted into patterns we can't read.
 * Below it the sorting machines pass cartridges along a curved track under picker gantries; archive drums turn
 * on rock cradles either side; two sealed vault doors stand in the side walls under amber lamps.
 * Moment: when you are near, for a breath, the glyphs on the wall arrange themselves into a person.
 */
export const c13: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1.5 // 14.5
  const { angles } = shell(k, { R, n: 10, doorHalf: 0.45, wallH: 11, topY: k.h - 1, oculusR: 3.5, cover: 0.48, gateH: 8.5, seed: 131 })
  deck(k, 0, R - 1)

  // ── The display wall ──
  const DR = 11.2,
    DH = 1.0 // half-angle
  const Y0 = 4.4,
    Y1 = 15.2
  const dispMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uFig: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; uniform float uFig; varying vec2 vUv;
${NOISE_GLSL}
float sdCapsule(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
void main(){
  vec2 grid = vec2(150.0, 64.0);
  vec2 c = floor(vUv * grid);
  vec2 f = fract(vUv * grid);
  float speed = 0.6 + 2.2 * hash12(vec2(c.x, 7.0));
  float head = fract(uT * speed / grid.y * 6.0 + hash12(vec2(c.x, 3.0)));
  float y = 1.0 - vUv.y;
  float trail = fract(head - y); // 0 at the head, rising behind it
  float stream = exp(-trail * 7.0) * step(0.35, hash12(vec2(c.x, 11.0)));
  // a glyph: 3x5 bits, changing now and then
  vec2 sub = floor(f * vec2(3.0, 5.0));
  float g = step(0.45, hash13(vec3(c, floor(uT * 0.7 + hash12(c) * 9.0)) + vec3(sub * 0.37, 0.0)));
  float inside = step(0.12, f.x) * step(f.x, 0.88) * step(0.1, f.y) * step(f.y, 0.9);
  float glyph = g * inside;
  // blocks of sorted pattern: a faint grid of panels
  float panel = step(0.97, fract(vUv.x * 9.0)) + step(0.975, fract(vUv.y * 4.0));
  float bright = glyph * (0.08 + 0.9 * stream);
  // the figure
  vec2 p = vec2((vUv.x - 0.5) * 1.75, vUv.y - 0.06);
  float d = min(length(p - vec2(0.0, 0.74)) - 0.06, sdCapsule(p, vec2(0.0, 0.62), vec2(0.0, 0.33), 0.075));
  d = min(d, sdCapsule(p, vec2(-0.03, 0.34), vec2(-0.07, 0.03), 0.035));
  d = min(d, sdCapsule(p, vec2(0.03, 0.34), vec2(0.07, 0.03), 0.035));
  d = min(d, sdCapsule(p, vec2(-0.08, 0.6), vec2(-0.13, 0.36), 0.03));
  d = min(d, sdCapsule(p, vec2(0.08, 0.6), vec2(0.13, 0.36), 0.03));
  float fig = step(d, 0.0);
  bright = mix(bright, glyph * (fig * 1.3 + 0.015), uFig);
  vec3 col = mix(vec3(0.95, 0.85, 0.62), vec3(0.75, 0.9, 1.0), step(0.85, hash12(vec2(c.x, 5.0))));
  gl_FragColor = vec4(col * bright * 0.9 + vec3(0.01, 0.011, 0.012) + vec3(0.03) * panel * (1.0 - uFig), 1.0);
}`,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  )
  {
    const scr = new THREE.CylinderGeometry(DR, DR, Y1 - Y0, 72, 1, true, Math.PI - DH, 2 * DH)
    // (the cylinder's u runs the other way from inside: flip so the figure reads the right way round)
    const uv = scr.getAttribute('uv') as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
    scr.translate(0, (Y0 + Y1) / 2, 0)
    k.add(scr, dispMat)
    const back = new THREE.CylinderGeometry(DR + 0.35, DR + 0.35, Y1 - Y0 + 1.2, 48, 1, true, Math.PI - DH - 0.03, 2 * DH + 0.06)
    back.translate(0, (Y0 + Y1) / 2, 0)
    k.add(back, mat.dark)
    // bezels top and bottom, posts at the ends and between panels
    for (const y of [Y0 - 0.3, Y1 + 0.3]) {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 30; i++) {
        const a = -Math.PI / 2 - DH - 0.03 + ((2 * DH + 0.06) * i) / 30
        pts.push(V(Math.cos(a) * (DR - 0.1), y, Math.sin(a) * (DR - 0.1)))
      }
      k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.35, 4), mat.hull)
    }
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI / 2 - DH + (2 * DH * i) / 6
      const end = i === 0 || i === 6
      k.add(onRing(box(end ? 0.6 : 0.14, Y1 - Y0 + (end ? 1.4 : 0), end ? 0.8 : 0.2, 0, (Y0 + Y1) / 2, -0.08), a, DR), end ? mat.hull : mat.dark)
      // stays back to the wall
      k.add(beam(V(Math.cos(a) * (DR + 0.4), Y1, Math.sin(a) * (DR + 0.4)), V(Math.cos(a) * (R - 0.2), Y1 + 2.5, Math.sin(a) * (R - 0.2)), 0.14, 4), mat.worn)
      k.add(beam(V(Math.cos(a) * (DR + 0.4), Y0, Math.sin(a) * (DR + 0.4)), V(Math.cos(a) * (R - 0.2), Y0 - 2.5, Math.sin(a) * (R - 0.2)), 0.14, 4), mat.worn)
    }
  }

  // ── The sorting machines: a curved track under the display, cartridges, picker gantries ──
  const TR = 9.2,
    TH = 1.25,
    TA = 0.95
  {
    const N = 14
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 - TA + (2 * TA * (i + 0.5)) / N
      const w = 2 * TR * Math.sin(TA / N) + 0.05
      k.add(onRing(box(w, TH, 1.6, 0, TH / 2, 0), a, TR), mat.dark, { solid: true })
      k.add(onRing(box(w, 0.1, 1.8, 0, TH + 0.05, 0), a, TR), mat.hull)
      k.add(onRing(box(w, 0.14, 0.12, 0, TH + 0.15, -0.55), a, TR), mat.worn)
      k.add(onRing(box(w, 0.14, 0.12, 0, TH + 0.15, 0.55), a, TR), mat.worn)
      k.add(onRing(box(0.12, 0.12, 0.06, 0, 0.8, -0.82), a, TR), i % 4 === 0 ? mat.amber : mat.greenDim)
    }
  }
  const carts: THREE.Mesh[] = []
  {
    const cg = new THREE.BoxGeometry(0.7, 0.32, 0.9)
    for (let i = 0; i < 18; i++) {
      const m = k.moving(new THREE.Mesh(cg, i % 5 === 0 ? mat.gold : mat.hull))
      carts.push(m)
    }
  }
  const pickers: THREE.Group[] = []
  for (const phi of [-0.55, 0, 0.55]) {
    const a = -Math.PI / 2 + phi
    for (const s of [-1, 1]) k.add(onRing(box(0.4, 4.2, 0.4, 0, 2.1 + TH, s * 1.1), a, TR), mat.hull)
    k.add(onRing(box(0.6, 0.5, 2.8, 0, 4.4 + TH, 0), a, TR), mat.worn)
    k.add(onRing(box(0.14, 0.14, 0.1, 0.32, 4.4 + TH, 0.8), a, TR), mat.amber)
    const p = k.moving(new THREE.Group())
    p.position.set(Math.cos(a) * TR, 0, Math.sin(a) * TR)
    p.rotation.y = Math.PI / 2 - a
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), mat.metal)
    rod.position.y = 1.1
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 1.1), mat.dark)
    const g = new THREE.Group()
    g.add(rod, head)
    p.add(g)
    pickers.push(g)
  }
  // analysts' consoles before the track
  const scr = screenMat(k, [1.15, 1.0, 0.75], 9)
  for (const phi of [-0.75, -0.28, 0.28, 0.75]) consoleAt(k, -Math.PI / 2 + phi, 6.6, 0, scr, 1.7)

  // ── The archive drums on their cradles ──
  const drums: THREE.Group[] = []
  {
    const slots: THREE.BufferGeometry[] = []
    for (let b = 0; b < 4; b++)
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU
        const g = box(0.12, 0.7, 0.32, 0, 0, 0)
        g.rotateY(0)
        g.translate(0, -1.65 + b * 1.1, 2.2)
        g.rotateY(a)
        slots.push(g)
      }
    const slotG = mergeGeometries(slots)!
    const bands: THREE.BufferGeometry[] = []
    for (let b = 0; b < 5; b++) bands.push(cyl(2.28, 2.28, 0.14, 40, 0, -2.2 + b * 1.1, 0))
    const bandG = mergeGeometries(bands)!
    for (const s of [-1, 1]) {
      const x = s * 8.6,
        z = 1.2
      const cy = 3.0
      for (const dz of [-3.2, 3.2]) {
        k.add(rockMass(2.4, cy - 0.6, 1.2, 40 + s + dz, 0.85, 0.1).translate(x, 0, z + dz), mat.stone, { solid: true })
        k.add(box(1.4, 1.2, 0.8, x, cy - 0.4, z + dz), mat.hull, { solid: true })
        k.add(cyl(0.5, 0.5, 0.9, 16).rotateX(Math.PI / 2).translate(x, cy, z + dz), mat.gold)
      }
      k.add(box(2.6, 0.12, 6.6, x, 0.08, z), mat.worn)
      const d = k.moving(new THREE.Group())
      d.position.set(x, cy, z)
      d.rotation.x = Math.PI / 2
      const spin = new THREE.Group()
      d.add(spin)
      spin.add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 4.8, 40), mat.hull))
      spin.add(new THREE.Mesh(bandG, mat.gold))
      spin.add(new THREE.Mesh(slotG, mat.dark))
      for (const e of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.3, 24), mat.worn)
        cap.position.y = e * 2.5
        spin.add(cap)
      }
      k.solidGroup(d)
      drums.push(spin)
      // its reader head on an arm, a lamp
      k.add(beam(V(x - s * 2.6, 0, z), V(x - s * 2.6, 5.8, z), 0.18, 6), mat.worn)
      k.add(box(0.6, 0.5, 1.6, x - s * 2.35, 5.4, z), mat.dark)
      k.add(box(0.12, 0.12, 0.1, x - s * 2.35, 5.4, z + 0.85), mat.amber)
    }
  }

  // ── The sealed vault doors, in the bays nearest ±x ──
  const nearest = (want: number) => {
    let best = 0,
      bd = 9
    for (let i = 0; i < angles.length - 1; i++) {
      const mid = (angles[i] + angles[i + 1]) / 2
      const d = Math.abs(Math.atan2(Math.sin(mid - want), Math.cos(mid - want)))
      if (d < bd) {
        bd = d
        best = mid
      }
    }
    return best
  }
  for (const want of [0, Math.PI]) {
    const a = nearest(want)
    const rr = R - 0.2
    const disc = cyl(3.0, 3.0, 0.8, 48).rotateX(Math.PI / 2).translate(0, 3.6, -0.3)
    k.add(onRing(disc, a, rr), mat.worn, { solid: true })
    const face = cyl(2.4, 2.4, 0.2, 48).rotateX(Math.PI / 2).translate(0, 3.6, -0.75)
    k.add(onRing(face, a, rr), mat.hull)
    k.add(onRing(new THREE.TorusGeometry(3.25, 0.42, 8, 48).translate(0, 3.6, -0.3), a, rr), mat.metal)
    k.add(onRing(rockMass(8.2, 1.0, 1.6, 77 + want, 0.9, 0.12).translate(0, 0, -0.4), a, rr), mat.stone, { solid: true })
    for (let i = 0; i < 12; i++) {
      const b = (i / 12) * TAU
      const bolt = box(0.5, 0.9, 0.5, Math.cos(b) * 3.0, 3.6 + Math.sin(b) * 3.0, -0.6)
      k.add(onRing(bolt.rotateZ(0), a, rr), mat.dark)
    }
    // the locking wheel (spokes) and the amber lamps above
    for (let i = 0; i < 4; i++) {
      const sp = box(3.6, 0.22, 0.2, 0, 0, 0)
      sp.rotateZ((i / 4) * Math.PI)
      sp.translate(0, 3.6, -0.95)
      k.add(onRing(sp, a, rr), mat.gold)
    }
    for (const dx of [-2.6, 0, 2.6]) {
      k.add(onRing(box(0.9, 0.42, 0.6, dx, 7.6, -0.4), a, rr), mat.dark)
      k.add(onRing(box(0.7, 0.06, 0.45, dx, 7.37, -0.45), a, rr), mat.amber)
    }
    k.add(onRing(box(0.5, 0.12, 0.1, 0, 3.6, -1.05), a, rr), mat.amberDim)
  }
  k.add(ring(5.0, 0.07, 0.1, 96, 3), mat.dark)

  // ── Motion and the moment ──
  let wait = 9,
    figT = 0
  k.onUpdate((t, dt, near) => {
    carts.forEach((m, i) => {
      const u = ((t * 0.035 + i / carts.length) % 1) * 2 * TA - TA
      const a = -Math.PI / 2 + u
      m.position.set(Math.cos(a) * TR, TH + 0.42, Math.sin(a) * TR)
      m.rotation.y = Math.PI / 2 - a
    })
    pickers.forEach((p, i) => {
      const c = Math.max(0, Math.sin(t * 0.9 + i * 2.1))
      p.position.y = TH + 3.1 - c * 1.8
    })
    drums.forEach((d, i) => (d.rotation.y = t * (i ? 0.09 : -0.07)))
    wait -= dt
    if (near && wait < 0 && figT <= 0) {
      figT = 1.1
      wait = 40 + Math.random() * 35
    }
    if (figT > 0) figT -= dt
    dispMat.uniforms.uFig.value = figT > 0 ? (figT > 0.95 || (figT > 0.5 && figT < 0.56) ? 0.5 : 1) : 0
  })
}
