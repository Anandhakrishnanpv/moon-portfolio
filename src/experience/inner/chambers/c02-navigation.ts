import * as THREE from 'three'
import type { ChamberBuilder } from '../kit'
import { beam, box, consoleAt, cyl, deck, lampFixture, onRing, ring, rockMass, screenMat, shell, TAU } from './c01-command'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/**
 * 2 · NAVIGATION CONTROL ROOM (Command District). Under a ribbed vault, a great armillary star map: thousands
 * of stars held in a gimballed cage of gold and white rings, the rings turning on yoke pylons of hull plating
 * founded in rock. A course is plotted across it, pulsing amber, from the sun at its heart to a star no human
 * catalogue lists. Survey carriages run on a rail round the back, plotting consoles ring the floor.
 * Moment: when you are near, the whole map stops dead — and the course swings round to end at the door.
 */
export const c02: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1.5 // 16.5
  shell(k, { R, n: 10, doorHalf: 0.42, wallH: 12, topY: k.h - 1, oculusR: 4.5, cover: 0.38, gateH: 9, seed: 23 })
  deck(k, 0, R - 1)

  const CY = 11.5 // the sphere's centre height
  const RS = 8.2 // the outer ring
  // ── The plinth drum and the yoke pylons ──
  k.add(cyl(3.4, 4.0, 1.2, 40, 0, 0.6, 0), mat.stone, { solid: true })
  k.add(cyl(2.6, 3.0, 1.4, 40, 0, 1.9, 0), mat.hull, { solid: true })
  k.add(ring(3.05, 0.12, 1.25, 64, 4), mat.gold)
  k.add(cyl(0.9, 1.4, 2.6, 24, 0, 3.9, 0), mat.worn)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    k.add(box(0.3, 0.06, 0.3, Math.cos(a) * 3.1, 1.25, Math.sin(a) * 3.1), mat.amberDim)
  }
  for (const s of [-1, 1]) {
    const x = s * (RS + 1.4)
    k.add(rockMass(3.2, 2.2, 4.0, 5 + s, 0.8).translate(x, 0, 0), mat.stone, { solid: true })
    // the pylon: two raked hull legs and a bearing housing
    for (const z of [-1.1, 1.1]) {
      k.add(beam(V(x + s * 0.6, 2.0, z * 1.4), V(x, CY - 0.6, z * 0.5), 0.45, 8), mat.hull, { solid: true })
    }
    k.add(box(1.6, 1.4, 1.8, x, CY, 0), mat.hull, { solid: true })
    k.add(cyl(0.7, 0.7, 1.0, 20, 0, 0, 0).rotateZ(Math.PI / 2).translate(x - s * 0.9, CY, 0), mat.gold)
    k.add(box(0.2, 0.06, 0.2, x, CY + 0.75, 0.6), mat.amber)
    // the remains of a cut-away (the old instrument trench)
    k.add(rockMass(1.2, 0.8, 1.4, 9 + s, 0.6).translate(x + s * 2.5, 0, 3.2), mat.stone)
  }

  // ── The gimballed cage ──
  const outer = k.moving(new THREE.Group())
  outer.position.set(0, CY, 0)
  const ticks = (rr: number, n: number, m: THREE.Material, parent: THREE.Object3D, rot: (g: THREE.BufferGeometry) => void) => {
    const gs: THREE.BufferGeometry[] = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      const big = i % 6 === 0
      const g = box(big ? 0.12 : 0.06, big ? 0.7 : 0.35, 0.12, 0, rr, 0)
      g.rotateZ(a)
      gs.push(g)
    }
    const merged = mergeAll(gs)
    rot(merged)
    parent.add(new THREE.Mesh(merged, m))
  }
  // outer ring (gold), its axis on x
  const mkRing = (rr: number, tube: number, m: THREE.Material) => new THREE.Mesh(new THREE.TorusGeometry(rr, tube, 8, 128), m)
  {
    const r1 = mkRing(RS, 0.32, mat.gold)
    r1.rotation.y = Math.PI / 2
    outer.add(r1)
    const r1b = mkRing(RS - 0.45, 0.1, mat.hull)
    r1b.rotation.y = Math.PI / 2
    outer.add(r1b)
    ticks(RS - 0.2, 72, mat.hull, outer, (g) => g.rotateY(Math.PI / 2))
    for (const s of [-1, 1]) {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 16), mat.worn)
      hub.rotation.z = Math.PI / 2
      hub.position.x = s * (RS + 0.3)
      outer.add(hub)
    }
  }
  const mid = new THREE.Group()
  outer.add(mid)
  {
    const r2 = mkRing(RS - 1.0, 0.24, mat.hull)
    mid.add(r2)
    ticks(RS - 1.2, 48, mat.gold, mid, () => {})
    for (const s of [-1, 1]) {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12), mat.gold)
      hub.position.y = s * (RS - 0.9)
      mid.add(hub)
    }
  }
  const inner = new THREE.Group()
  mid.add(inner)
  {
    const r3 = mkRing(RS - 1.9, 0.2, mat.gold)
    r3.rotation.x = Math.PI / 2
    inner.add(r3)
    // the ecliptic band: a broad white band with gold graduations
    const band = new THREE.Mesh(new THREE.CylinderGeometry(RS - 2.4, RS - 2.4, 0.55, 128, 1, true), mat.hull)
    band.rotation.x = 0.41
    inner.add(band)
    const bandB = new THREE.Mesh(new THREE.CylinderGeometry(RS - 2.45, RS - 2.45, 0.56, 128, 1, true), mat.worn)
    bandB.rotation.x = 0.41
    inner.add(bandB)
    ticks(RS - 2.36, 96, mat.gold, inner, (g) => {
      g.rotateX(Math.PI / 2)
      g.rotateX(0.41)
    })
  }

  // ── The stars: points in the cage, turning on their own ──
  const stars = k.moving(new THREE.Group())
  stars.position.set(0, CY, 0)
  {
    const N = 6000
    const pos = new Float32Array(N * 3),
      size = new Float32Array(N),
      col = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      let x: number, y: number, z: number
      if (i < N * 0.6) {
        // the galactic disc
        const rr = Math.pow(k.rnd(), 0.6) * 5.8,
          a = k.rnd() * TAU + rr * 0.6
        x = Math.cos(a) * rr
        z = Math.sin(a) * rr
        y = (k.rnd() - 0.5) * 0.7 * (1 - rr / 7)
        const t = 0.3
        const yy = y * Math.cos(t) - z * Math.sin(t)
        z = y * Math.sin(t) + z * Math.cos(t)
        y = yy
      } else {
        const u = k.rnd() * 2 - 1,
          a = k.rnd() * TAU,
          rr = 5.6 * Math.cbrt(k.rnd())
        x = Math.sqrt(1 - u * u) * Math.cos(a) * rr
        y = u * rr
        z = Math.sqrt(1 - u * u) * Math.sin(a) * rr
      }
      pos.set([x, y, z], i * 3)
      size[i] = 0.04 + Math.pow(k.rnd(), 6) * 0.16
      const w = k.rnd()
      col.set(w < 0.15 ? [1.6, 1.25, 0.8] : w < 0.3 ? [0.9, 1.05, 1.5] : [1.3, 1.3, 1.3], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
    const m = k.own(
      new THREE.ShaderMaterial({
        uniforms: { uT: k.uT },
        vertexShader: `attribute float aSize; attribute vec3 aCol; uniform float uT; varying vec3 vC;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float tw = 0.75 + 0.25 * sin(uT * 2.0 + position.x * 13.0 + position.z * 7.0);
vC = aCol * tw; gl_PointSize = clamp(aSize * 900.0 / -mv.z, 1.0, 10.0); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d); gl_FragColor = vec4(vC * a, 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    )
    stars.add(new THREE.Points(g, m))
    // the sun at the heart
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), mat.white)
    stars.add(sun)
  }
  // the plotted course: from the sun out to a star no one has catalogued
  const course = new THREE.Group()
  stars.add(course)
  const TARGET = V(4.4, 2.6, -2.8)
  const courseMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv;
void main(){ float dash = step(0.45, fract(vUv.x * 40.0 - uT * 0.8)); float pulse = 0.55 + 0.45 * sin(uT * 2.2);
float head = smoothstep(0.08, 0.0, abs(vUv.x - fract(uT * 0.12)));
gl_FragColor = vec4(vec3(1.9, 1.1, 0.4) * (dash * 0.5 * pulse + head * 1.5), 1.0); }`,
      toneMapped: false,
    }),
  )
  {
    const curve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(1.0, 4.4, -0.4), TARGET)
    course.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.035, 5), courseMat))
    const mk = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), mat.amber)
    mk.position.copy(TARGET)
    course.add(mk)
    for (let i = 0; i < 2; i++) {
      const br = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.18, 0.015, 4, 4), mat.amber)
      br.position.copy(TARGET)
      br.rotation.z = Math.PI / 4
      course.add(br)
    }
  }
  const targetMk = course.children[1]

  // ── Plotting consoles round the floor ──
  const scr = screenMat(k, [1.2, 1.0, 0.7], 3)
  for (let i = 0; i < 9; i++) {
    const phi = 0.75 + (i / 8) * (TAU - 1.5)
    if (Math.abs(phi - Math.PI) < 0.3) continue
    consoleAt(k, Math.PI / 2 + phi, 12.2, 0, scr, 1.8)
  }
  // a chart table at each side of the aisle
  for (const s of [-1, 1]) {
    k.add(box(3.2, 0.9, 1.8, s * 6.5, 0.45, 9.5), mat.dark, { solid: true })
    k.add(box(3.4, 0.12, 2.0, s * 6.5, 0.96, 9.5), mat.hull)
    const tg = new THREE.PlaneGeometry(3.0, 1.6)
    tg.rotateX(-Math.PI / 2)
    tg.translate(s * 6.5, 1.03, 9.5)
    k.add(tg, scr)
  }

  // ── Survey carriages on a rail round the back half, booms aimed at the sphere ──
  const RAIL = 13.6
  {
    const p0 = 1.3,
      p1 = TAU - 1.3
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 60; i++) {
      const a = Math.PI / 2 + p0 + ((p1 - p0) * i) / 60
      pts.push(V(Math.cos(a) * RAIL, 0.25, Math.sin(a) * RAIL))
    }
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.18, 6), mat.worn)
    for (let i = 0; i < 14; i++) {
      const phi = p0 + ((p1 - p0) * (i + 0.5)) / 14
      k.add(onRing(box(0.6, 0.16, 1.4, 0, 0.08, 0), Math.PI / 2 + phi, RAIL), mat.dark)
    }
  }
  const carriages: THREE.Group[] = []
  for (let i = 0; i < 2; i++) {
    const c = k.moving(new THREE.Group())
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 1.6), mat.hull)
    base.position.y = 0.8
    c.add(base)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 5.5, 8), mat.worn)
    mast.position.y = 4.0
    c.add(mast)
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 4.2), mat.gold)
    boom.position.set(0, 6.6, -2.0)
    boom.rotation.x = -0.28
    c.add(boom)
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.7, 12), mat.dark)
    head.rotation.x = Math.PI / 2
    head.position.set(0, 7.2, -4.1)
    c.add(head)
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), mat.cyan)
    lens.position.set(0, 7.2, -4.47)
    lens.rotation.y = Math.PI
    c.add(lens)
    carriages.push(c)
  }
  // the vault's own lamps at the sphere
  for (const phi of [1.9, 4.4]) lampFixture(k, Math.PI / 2 + phi, R - 3, 11, mat.cyan)

  // ── Motion and the moment ──
  let wait = 10,
    hold = 0,
    clock = 0,
    swing = 0
  const baseCourse = 0
  k.onUpdate((_t, dt, near) => {
    wait -= dt
    if (near && wait < 0 && hold <= 0) {
      hold = 6
      wait = 45 + Math.random() * 40
    }
    const run = hold > 0 ? 0 : 1
    if (hold > 0) hold -= dt
    clock += dt * run
    outer.rotation.x = clock * 0.05
    mid.rotation.y = clock * 0.08
    inner.rotation.x = clock * -0.11
    stars.rotation.y = clock * 0.02
    // the course: in a hold, it swings to end at the door (+z, in the chamber's frame)
    const tgtAng = Math.atan2(TARGET.x, TARGET.z) // bearing of the target about y, in the stars' frame
    const want = hold > 0 ? -stars.rotation.y + (0 - tgtAng) + 0 : baseCourse
    swing += (want - swing) * Math.min(1, dt * (hold > 0 ? 1.5 : 0.5))
    course.rotation.y = swing
    targetMk.rotation.y += dt * 1.5
    carriages.forEach((c, i) => {
      const phi = Math.PI + Math.sin(clock * 0.06 + i * 2.4) * 1.5
      const a = Math.PI / 2 + phi
      c.position.set(Math.cos(a) * RAIL, 0, Math.sin(a) * RAIL)
      c.rotation.y = Math.PI / 2 - a
    })
  })
}

function mergeAll(gs: THREE.BufferGeometry[]) {
  const pos: number[] = [],
    nor: number[] = []
  for (const g0 of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      nor.push(n.getX(i), n.getY(i), n.getZ(i))
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  return out
}
