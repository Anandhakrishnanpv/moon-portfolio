import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder } from '../kit'
import { arc, box, cyl, fixture, hall, offDoor, onRing, part, pipe, rbox, screenMat, TAU, tf } from './c05-lifesupport'

type G = THREE.BufferGeometry

/**
 * 8 · MAIN SCIENCE LABORATORY (Science district, D). Clean, and still running. At the centre the analyser:
 * a gimballed instrument held in the air over its emitter, turning, in a ring of instrument pylons that aim
 * their lenses at it. Round the walls, experiment bays (bench, apparatus, readouts) behind hull partitions;
 * at the back the archive — a curved rack of sealed pods with a retrieval arm working along it; benches in
 * the open; observation windows of frosted glass, lit from behind.
 * Moment: when you come near, a tall shape passes behind the frosted glass of one window.
 */
export const c08: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  const H = hall(k, { R, wallH: 10, bays: 12, doorHalf: 0.3, crown: k.h - 1, crownR: 5 })
  const scr = screenMat(k, [0.6, 0.75, 0.85])

  // ── the analyser: emitter, the pylons' ring, the instrument in the air ──
  k.add(tf(cyl(4.6, 5.0, 0.3, 56), 0, 0.15, 0), mat.dark, { floor: true })
  k.add(arc(4.75, 0.06, 0, TAU, 0.31, 96), mat.metal)
  k.add(tf(cyl(1.6, 2.0, 1.3, 28), 0, 0.95, 0), mat.dark, { solid: true })
  k.add(tf(cyl(1.75, 1.75, 0.3, 28), 0, 1.7, 0), mat.hull)
  k.add(tf(cyl(1.1, 1.3, 0.25, 28), 0, 1.95, 0), mat.gold)
  k.add(tf(cyl(0.7, 0.7, 0.04, 24), 0, 2.09, 0), mat.cyan)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16
    if (offDoor(a) < 0.5) continue
    const at = (g: G) => onRing(g, a, 6.6, 0)
    k.add(at(tf(rbox(1.4, 0.6, 1.4, 0.1), 0, 0.3, 0)), mat.dark, { solid: true })
    k.add(at(tf(rbox(0.75, 7.4, 0.75, 0.12), 0, 4.0, 0)), mat.hull, { solid: true })
    k.add(at(tf(rbox(0.82, 1.4, 0.82, 0.06), 0, 2.6, 0)), mat.gold)
    // the instrument head, canted at the analyser
    k.add(at(tf(rbox(1.0, 1.0, 1.9, 0.12), 0, 7.9, -0.5, 0, 0.18)), mat.dark)
    k.add(at(tf(cyl(0.32, 0.4, 0.4, 16), 0, 7.7, -1.55, 0, Math.PI / 2 + 0.18)), mat.metal)
    k.add(at(tf(cyl(0.22, 0.22, 0.05, 16), 0, 7.66, -1.78, 0, Math.PI / 2 + 0.18)), mat.white)
    k.add(at(tf(box(0.5, 0.25, 0.04), 0, 1.6, -0.4)), scr)
  }
  const an = k.moving(new THREE.Group())
  an.position.set(0, 6.6, 0)
  const core = part(new THREE.IcosahedronGeometry(1.0, 1), mat.dark)
  an.add(core)
  an.add(part(new THREE.SphereGeometry(0.34, 16, 12), mat.white, 0, 0, 0))
  const gimbals: THREE.Object3D[] = []
  const radii = [1.7, 2.3, 2.9]
  for (const [i, rr] of radii.entries()) {
    const gm = new THREE.Group()
    gm.add(part(new THREE.TorusGeometry(rr, 0.13 + i * 0.03, 8, 64), i === 1 ? mat.gold : mat.hull))
    // bearings and lens pods on each ring
    for (let j = 0; j < 4; j++) {
      const b = (j / 4) * TAU
      const pod = part(rbox(0.36, 0.36, 0.5, 0.08), mat.dark, Math.cos(b) * rr, Math.sin(b) * rr, 0)
      gm.add(pod)
      if (j % 2 === 0) gm.add(part(new THREE.SphereGeometry(0.08, 8, 6), mat.white, Math.cos(b) * (rr - 0.2), Math.sin(b) * (rr - 0.2), 0))
    }
    an.add(gm)
    gimbals.push(gm)
  }

  // ── experiment bays round the wall ──
  const backA = -Math.PI / 2
  const windows: number[] = []
  for (const [i, p] of H.panels.entries()) {
    const back = Math.abs(Math.atan2(Math.sin(p.a - backA), Math.cos(p.a - backA))) < 0.75
    if (back) continue // the archive
    if (i === 1 || i === H.panels.length - 2 || i === 3) {
      windows.push(p.a)
      continue
    }
    const rr = R - 0.4
    const at = (g: G) => onRing(g, p.a, rr, 0)
    // partitions at both sides
    for (const s of [-1, 1]) k.add(at(tf(rbox(0.3, 4.6, 5.2, 0.08), (s * p.w) / 2 - s * 0.3, 2.3, -2.6)), mat.hull, { solid: true })
    for (const s of [-1, 1]) k.add(at(tf(box(0.34, 0.5, 5.25), (s * p.w) / 2 - s * 0.3, 4.4, -2.6)), mat.dark)
    // bench along the wall
    k.add(at(tf(rbox(p.w - 1.2, 0.12, 1.6, 0.04), 0, 1.05, -1.2)), mat.hull)
    k.add(at(tf(box(p.w - 1.4, 0.95, 1.3), 0, 0.5, -1.1)), mat.dark, { solid: true })
    // the experiment: a glass bell over an apparatus, a gold-wrapped vessel, a readout
    const ex = -p.w * 0.22
    k.add(at(tf(cyl(0.55, 0.65, 0.3, 20), ex, 1.26, -1.25)), mat.metal)
    k.add(at(tf(cyl(0.48, 0.48, 1.1, 24, true), ex, 1.95, -1.25)), mat.glass)
    k.add(at(tf(new THREE.SphereGeometry(0.48, 20, 8, 0, TAU, 0, Math.PI / 2), ex, 2.5, -1.25)), mat.glass)
    k.add(at(tf(new THREE.OctahedronGeometry(0.18), ex, 1.9, -1.25)), mat.white)
    k.add(at(tf(cyl(0.35, 0.35, 1.0, 16), p.w * 0.25, 1.6, -1.0)), mat.gold)
    k.add(at(tf(cyl(0.38, 0.38, 0.12, 16), p.w * 0.25, 2.12, -1.0)), mat.dark)
    k.add(at(tf(rbox(0.8, 0.5, 0.6, 0.06), 0.4, 1.36, -1.4)), mat.dark)
    k.add(at(tf(box(0.12, 0.12, 0.04), 0.2, 1.4, -1.71)), mat.green)
    k.add(at(tf(rbox(2.4, 1.5, 0.15, 0.04), 0, 3.0, -0.12)), mat.dark)
    k.add(at(tf(box(2.2, 1.3, 0.04), 0, 3.0, -0.21)), scr)
    fixture(k, 1.6, 0.12, mat.cyan, (g) => at(tf(g, 0, 4.2, -0.6, 0, 0.9)))
  }
  // a centrifuge turning in one of the bays (its own moving part)
  const cf = k.moving(new THREE.Group())
  {
    const p = H.panels[2]
    const pos = new THREE.Vector3(Math.cos(p.a) * (R - 1.65), 1.3, Math.sin(p.a) * (R - 1.65))
    const tang = new THREE.Vector3(-Math.sin(p.a), 0, Math.cos(p.a))
    cf.position.copy(pos).addScaledVector(tang, -p.w * 0.22 - 0.3)
    for (let j = 0; j < 4; j++) {
      const arm = part(box(0.7, 0.06, 0.08), mat.metal)
      arm.rotation.y = (j / 4) * Math.PI
      cf.add(arm)
    }
    cf.scale.setScalar(0.6)
  }

  // ── the observation windows: frosted, backlit; one has something behind it ──
  const winMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uS: { value: -1 }, uT: k.uT },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uS; uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main(){
  vec2 p = vUv;
  float frost = vnoise2(p * vec2(60.0, 40.0)) * 0.6 + vnoise2(p * 9.0) * 0.4;
  vec3 c = vec3(0.62, 0.68, 0.72) * (0.42 + 0.22 * frost) * (0.75 + 0.35 * p.y);
  // the shape behind: tall, thin, soft through the frost
  vec2 q = vec2((p.x - uS) * 2.6, p.y);
  float body = smoothstep(0.16, 0.06, abs(q.x) - 0.06 * smoothstep(0.3, 0.65, q.y)) * smoothstep(0.0, 0.05, q.y) * smoothstep(0.86, 0.8, q.y);
  float head = smoothstep(0.1, 0.05, length(vec2(q.x * 1.2, q.y - 0.86)));
  float sh = max(body, head) * (0.75 + 0.25 * frost);
  c *= 1.0 - 0.8 * sh;
  float mull = smoothstep(0.012, 0.0, abs(fract(p.x * 3.0) - 0.5) - 0.49);
  c *= 1.0 - mull * 0.8;
  gl_FragColor = vec4(c, 1.0);
}`,
      toneMapped: false,
    }),
  )
  const winPlain = k.own(winMat.clone())
  winPlain.uniforms.uT = k.uT
  for (const [i, a] of windows.entries()) {
    const at = (g: G) => onRing(g, a, R - 0.3, 0)
    k.add(at(tf(rbox(7.6, 6.2, 0.5, 0.12), 0, 4.6, -0.1)), mat.dark)
    k.add(at(tf(box(7.0, 5.6, 0.05), 0, 4.6, -0.38)), i === 0 ? winMat : winPlain)
    for (const y of [1.55, 7.65]) k.add(at(tf(rbox(7.9, 0.35, 0.8, 0.06), 0, y, -0.3)), mat.metal)
    k.add(at(tf(rbox(6.5, 0.9, 1.0, 0.08), 0, 0.45, -1.0)), mat.hull, { solid: true })
  }

  // ── the archive: a curved rack of sealed pods, and the arm that tends it ──
  const AR = R - 2.2
  const a0 = backA - 0.62,
    a1 = backA + 0.62
  k.add(arc(AR + 0.9, 0.2, a0, a1, 0.4, 32), mat.dark)
  k.add(arc(AR + 0.9, 0.2, a0, a1, 10.2, 32), mat.metal)
  k.add(arc(AR - 0.9, 0.12, a0, a1, 10.2, 32), mat.metal) // the arm's rail
  for (let c = 0; c <= 8; c++) {
    const a = a0 + (c / 8) * (a1 - a0)
    k.add(onRing(tf(rbox(0.3, 10.2, 1.9, 0.05), 0, 5.1, 0), a, AR), mat.metal, { solid: true })
  }
  for (let row = 0; row < 7; row++)
    for (let c = 0; c < 16; c++) {
      const a = a0 + ((c + 0.5) / 16) * (a1 - a0)
      const y = 1.0 + row * 1.32
      k.add(onRing(tf(cyl(0.5, 0.5, 1.7, 6), 0, y, 0, 0, Math.PI / 2), a, AR), mat.hull)
      k.add(onRing(tf(cyl(0.36, 0.36, 0.06, 6), 0, y, -0.86, 0, Math.PI / 2), a, AR), mat.dark)
      k.add(onRing(tf(box(0.1, 0.1, 0.04), 0.22, y - 0.25, -0.9), a, AR), k.rnd() < 0.12 ? mat.amber : k.rnd() < 0.5 ? mat.cyan : mat.cyanDim)
    }
  const armG = k.moving(new THREE.Group()) // pivots about the chamber's axis, so it travels along the rack
  const carriage = new THREE.Group()
  carriage.position.set(0, 0, AR - 1.1)
  armG.add(carriage)
  carriage.add(part(rbox(1.2, 0.8, 1.0, 0.1), mat.dark, 0, 9.8, 0))
  const mast = part(box(0.22, 9.2, 0.22), mat.metal, 0, 5.0, 0)
  carriage.add(mast)
  const grip = new THREE.Group()
  grip.add(part(rbox(0.9, 0.6, 1.2, 0.08), mat.hull, 0, 0, 0.3))
  grip.add(part(box(0.2, 0.1, 0.06), mat.amber, 0, 0.2, -0.3))
  carriage.add(grip)

  // ── open benches either side of the way in ──
  for (const s of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const x = s * 11.5,
        z = 2 + j * 5.5 - 4
      k.add(tf(rbox(1.8, 0.14, 4.4, 0.05), x, 1.05, z), mat.hull)
      k.add(tf(box(1.5, 0.98, 4.0), x, 0.49, z), mat.dark, { solid: true })
      k.add(tf(rbox(0.22, 1.6, 3.6, 0.05), x + s * 0.7, 1.9, z), mat.dark)
      k.add(tf(box(0.04, 1.3, 3.3), x + s * 0.57, 1.95, z), scr)
      k.add(tf(cyl(0.25, 0.25, 0.6, 12), x - s * 0.2, 1.42, z - 1.2), mat.gold)
      k.add(tf(rbox(0.6, 0.4, 0.8, 0.05), x - s * 0.2, 1.32, z + 1.0), mat.metal)
      k.add(tf(cyl(0.05, 0.05, 5.0, 5), x, 9.6, z), mat.dark)
      fixture(k, 2.6, 0.12, mat.cyan, (g) => tf(g, x, 7.0, z, Math.PI / 2, Math.PI / 2))
    }
  }
  // cable trays from the pylons' ring out across the floor (low, under covers)
  for (const a of [0.2, Math.PI - 0.2, -0.9, -Math.PI + 0.9]) {
    k.add(pipe([[Math.cos(a) * 7.4, 0.1, Math.sin(a) * 7.4], [Math.cos(a) * 13, 0.1, Math.sin(a) * 13], [Math.cos(a) * (R - 1.2), 0.1, Math.sin(a) * (R - 1.2)]], 0.09, 8), mat.dark)
  }

  // ── running; and the shape behind the glass ──
  let pass = -1,
    nextPass = 6
  k.onUpdate((t, dt, near) => {
    an.position.y = 6.6 + Math.sin(t * 0.7) * 0.18
    core.rotation.set(t * 0.21, t * 0.33, 0)
    gimbals[0].rotation.set(t * 0.5, 0, t * 0.2)
    gimbals[1].rotation.set(Math.PI / 2, t * 0.37, 0)
    gimbals[2].rotation.set(t * -0.23, t * 0.15, Math.PI / 3)
    cf.rotation.y = t * 9
    // the archive arm: travels, stops, reaches
    const u = Math.sin(t * 0.09)
    armG.rotation.y = -(backA + u * 0.55) + Math.PI / 2
    grip.position.y = 1.0 + 1.32 * Math.round(3 + 3 * Math.sin(t * 0.21))
    grip.position.z = -0.4 + 0.3 * Math.max(0, Math.sin(t * 1.1))
    // the window
    nextPass -= dt
    if (near && pass < 0 && nextPass < 0) {
      pass = 0
      nextPass = 40 + Math.random() * 30
    }
    if (pass >= 0) {
      pass += dt / 5.5
      winMat.uniforms.uS.value = -0.2 + pass * 1.4
      if (pass > 1) {
        pass = -1
        winMat.uniforms.uS.value = -1
      }
    }
  })
}
