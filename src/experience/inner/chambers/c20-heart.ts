import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import { hollowHooks } from '../hooks'
import { groundY, type ChamberBuilder } from '../kit'
import { Bin, box, cyl, lampMat, onRing, tf, TAU, v3, VERT } from './c03-core'

/**
 * 20 · THE HEART OF THE MOON (Deep Restricted District, under the far pole). No plinth: the inner ground is
 * open within 20 m of the pole (inner/ground.ts PIT_R), and this is what is in the hole. A ring of monoliths
 * leaning in over the pit, carved with glyphs whose grooves hold a dim red light; a great seal over the pit
 * (the Last Descent's gate — inner/Gates.tsx holds its lid collider) that sinks and withdraws into the rock;
 * under it a spiral road down the pit's wall to a floor 30 m below; and over that floor, turning slowly, a
 * lattice of black shards round a point of white light that beats.
 *
 * Not explained.
 *
 * The way in faces the Pilgrims' Road (plan.ts 'deep-in', at bearing 135°), which in this frame (x = east,
 * z = north at the far pole) comes in from local bearing −45°.
 */
export const PIT = 20 // (inner/ground.ts PIT_R)
const ENTRY = -Math.PI / 4 // the way in (local bearing, atan2(z, x))
const RI = 11.2, // the road's inner edge
  RO = 20 // and its outer (the pit's wall)
const FLOOR = -30
const GRADE = Math.tan((8 * Math.PI) / 180) // (on the road's centre line: 11° at its inner edge)

export const c20: ChamberBuilder = (k) => {
  const { mat } = k
  const y0 = groundY(PIT, 0) // the rim's ground (≈ −2.2)
  const RC = (RI + RO) / 2
  const D = RC * GRADE // drop per radian
  const HALF = 0.34 // the landing's half-angle
  const A0 = ENTRY + HALF // where the road starts down
  const SPAN = (y0 - FLOOR) / D
  const A1 = A0 + SPAN
  const yAt = (a: number) => (a <= A0 ? y0 : Math.max(FLOOR, y0 - (a - A0) * D))
  const P = (a: number, r: number, y: number) => v3(Math.cos(a) * r, y, Math.sin(a) * r)
  const redDim = lampMat(k, 1.9, 0.22, 0.18, 0.55)

  // ── The road: one surface from the landing to the floor (a floor collider), its edge, its underside ──
  {
    const top: number[] = [],
      under: number[] = [],
      edge: number[] = []
    const strip = (out: number[], a0: number, a1: number, r0: number, r1: number, dy0: number, dy1: number, flip = false) => {
      const p = [P(a0, r0, yAt(a0) + dy0), P(a0, r1, yAt(a0) + dy1), P(a1, r0, yAt(a1) + dy0), P(a1, r1, yAt(a1) + dy1)]
      const tri = flip ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 1, 2, 3]
      for (const i of tri) out.push(p[i].x, p[i].y, p[i].z)
    }
    const a0 = ENTRY - HALF
    const n = Math.ceil(((A1 - a0) * RC) / 1.6)
    for (let i = 0; i < n; i++) {
      const a = a0 + ((A1 - a0) * i) / n,
        b = a0 + ((A1 - a0) * (i + 1)) / n
      // the deck, in two widths (so the trimesh follows the twist)
      strip(top, a, b, RI, RC, 0, 0)
      strip(top, a, b, RC, RO + 0.3, 0, 0)
      strip(under, a, b, RI, RO, -1.3, -1.3, true)
      strip(edge, a, b, RI, RI, -1.3, 0)
    }
    const mk = (arr: number[]) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
      g.computeVertexNormals()
      return g
    }
    k.add(mk(top), mat.stone, { floor: true })
    k.add(mk(under), mat.stone)
    k.add(mk(edge), mat.dark)
    // the apron from the landing out over the rim to the ground
    const ap: number[] = []
    const m = 10
    for (let i = 0; i < m; i++) {
      const a = ENTRY - HALF * 0.9 + (2 * HALF * 0.9 * i) / m,
        b = ENTRY - HALF * 0.9 + (2 * HALF * 0.9 * (i + 1)) / m
      for (let j = 0; j < 3; j++) {
        const r0 = RO + j,
          r1 = RO + j + 1
        const q = [P(a, r0, groundY(r0, 0) + 0.04), P(a, r1, groundY(r1, 0) + 0.04), P(b, r0, groundY(r0, 0) + 0.04), P(b, r1, groundY(r1, 0) + 0.04)]
        for (const t of [0, 2, 1, 1, 2, 3]) ap.push(q[t].x, q[t].y, q[t].z)
      }
    }
    k.add(mk(ap), mat.worn, { floor: true })
  }
  // the parapet along the inner edge (solid), its lamps; piers under the road's low end
  const seg = (a: number, b: number, r: number, h: number, t: number, base = 0) => {
    const p0 = P(a, r, yAt(a) + base),
      p1 = P(b, r, yAt(b) + base)
    const dx = p1.x - p0.x,
      dz = p1.z - p0.z,
      dy = p1.y - p0.y
    const hz = Math.hypot(dx, dz)
    const g = box(Math.hypot(hz, dy) + 0.06, h, t)
    g.translate(0, h / 2, 0)
    g.rotateZ(Math.atan2(dy, hz))
    g.rotateY(-Math.atan2(dz, dx))
    g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2)
    return g
  }
  {
    const a0 = ENTRY - HALF
    const step = 2.2 / RI
    let i = 0
    for (let a = a0; a < A1; a += step, i++) {
      const b = Math.min(A1, a + step)
      if (yAt(b) - FLOOR < 1.2) break
      k.add(seg(a, b, RI + 0.25, 1.15, 0.5), mat.hull, { solid: true })
      k.add(seg(a, b, RI + 0.25, 0.25, 0.7, 1.15), mat.dark)
      if (i % 3 === 0) k.add(tf(box(0.25, 0.15, 0.12), Math.cos(a) * (RI + 0.53), yAt(a) + 0.75, Math.sin(a) * (RI + 0.53), -a + Math.PI / 2), redDim)
    }
    // piers: where the road is low enough for a rover to wedge under it
    const ps = 2.0 / RC
    for (let a = A1 - ps; a > A0; a -= ps) {
      const top = Math.min(yAt(a), yAt(a + ps)) - 1.3
      if (top - FLOOR > 7.5) break
      if (top - FLOOR < 0.2) continue
      const g = box(RO - RI, top - FLOOR, ps * RC + 0.1)
      g.translate(0, (top + FLOOR) / 2, 0)
      k.add(onRing(g.rotateY(Math.PI / 2), a + ps / 2, RC), mat.stone, { solid: true })
    }
  }
  // ── The pit's wall: dressed slabs with dark joints, small red lamps in the joints; a parapet round the rim ──
  {
    const N = 48
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU
      const w = 2 * RO * Math.sin(Math.PI / N) - 0.35
      const h = y0 - FLOOR + 1
      k.add(onRing(tf(box(w, h, 1.6), 0, FLOOR - 1 + h / 2, 0.8), a, RO), mat.stone, { solid: true })
      k.add(onRing(tf(box(0.6, h, 0.6), w / 2 + 0.18, FLOOR - 1 + h / 2, 1.5), a, RO), mat.dark)
      if (i % 3 === 0) for (const y of [-8 - (i % 5) * 2.5, -19 + (i % 4) * 2]) k.add(onRing(tf(box(0.14, 0.5, 0.12), w / 2 + 0.18, y, 1.2), a, RO), redDim)
    }
    const M = 44
    for (let i = 0; i < M; i++) {
      const a = ((i + 0.5) / M) * TAU
      const off = Math.abs(Math.atan2(Math.sin(a - ENTRY), Math.cos(a - ENTRY)))
      if (off < HALF * 0.95) continue
      const r = 21.3
      const w = 2 * r * Math.sin(Math.PI / M) + 0.05
      const g0 = groundY(r, 0)
      k.add(onRing(tf(box(w, 1.6, 0.6), 0, g0 + 0.3, 0), a, r), mat.stone, { solid: true })
    }
    // the floor below, its grooves, the dais
    k.add(tf(cyl(RO + 0.3, RO + 0.3, 1, 72), 0, FLOOR - 0.5, 0), mat.stone, { floor: true })
    for (const r of [6.5, 9, 14, 17.5]) {
      const g = new THREE.RingGeometry(r, r + 0.12, 96)
      g.rotateX(-Math.PI / 2)
      g.translate(0, FLOOR + 0.03, 0)
      k.add(g, r < 10 ? redDim : mat.dark)
    }
    k.add(tf(cyl(4.6, 5.2, 0.9, 48), 0, FLOOR + 0.45, 0), mat.dark, { solid: true })
    k.add(tf(cyl(3.2, 3.6, 0.5, 48), 0, FLOOR + 1.15, 0), mat.stone, { solid: true })
  }

  // ── The monoliths: a ring leaning in over the pit; glyphs in their faces ──
  const glyph = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uI: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: `uniform float uT; uniform float uI; varying vec2 vUv; varying vec3 vP;
${NOISE_GLSL}
void main(){
  vec2 g = vUv * vec2(4.0, 22.0);
  vec2 c = floor(g), f = fract(g);
  float h = hash12(c + floor(vP.x * 3.0 + vP.z * 5.0));
  // strokes: a vertical, a bar, a hook, a dot — chosen per cell
  float s = 0.0;
  float w = 0.07;
  if (h > 0.18) s = max(s, step(abs(f.x - 0.5), w) * step(0.15, f.y) * step(f.y, 0.85));
  if (fract(h * 7.3) > 0.5) s = max(s, step(abs(f.y - 0.3 - 0.4 * fract(h * 3.1)), w) * step(0.2, f.x) * step(f.x, 0.8));
  if (fract(h * 13.7) > 0.7) s = max(s, step(abs(length(f - vec2(0.5, 0.75)) - 0.22), w) * step(0.5, f.x));
  if (fract(h * 5.9) > 0.8) s = max(s, step(length(f - vec2(0.5)), 0.1));
  s *= step(0.12, vUv.x) * step(vUv.x, 0.88) * step(0.06, vUv.y) * step(vUv.y, 0.94) * step(0.25, hash12(vec2(c.y, 3.0)));
  float breathe = 0.55 + 0.45 * sin(uT * 0.4 - vUv.y * 3.0);
  gl_FragColor = vec4(vec3(1.4, 0.12, 0.08) * s * breathe * uI * 0.55, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  {
    const N = 11
    for (let i = 0; i < N; i++) {
      const a = ENTRY + Math.PI / N + (i / N) * TAU
      const off = Math.abs(Math.atan2(Math.sin(a - ENTRY), Math.cos(a - ENTRY)))
      if (off < 0.4) continue
      const r = 24.5
      const base = groundY(r, 0) - 1.5
      const h = 21 + k.rnd() * 6
      const lean = 0.13
      const mono = new THREE.BoxGeometry(3.4, h, 2.0, 1, 4, 1)
      // tapered, faceted
      const p = mono.getAttribute('position') as THREE.BufferAttribute
      for (let v = 0; v < p.count; v++) {
        const t = (p.getY(v) + h / 2) / h
        const f = 1 - 0.32 * t
        p.setXYZ(v, p.getX(v) * f + (p.getY(v) > h / 2 - 0.01 ? 0.5 * Math.sign(p.getX(v)) * -0.3 : 0), p.getY(v), p.getZ(v) * (1 - 0.2 * t))
      }
      mono.computeVertexNormals()
      const place = <T extends THREE.BufferGeometry>(g: T) => {
        g.rotateX(-lean) // (the top toward −z: inward, once on the ring)
        return onRing(g, a, r, base)
      }
      mono.translate(0, h / 2, 0)
      k.add(place(mono), mat.dark, { solid: true })
      k.add(place(tf(box(4.2, 2.2, 2.8), 0, 1.1, 0)), mat.stone, { solid: true })
      // the glyph face (on the inner side), and a red lamp at its foot
      const face = new THREE.PlaneGeometry(2.6, h * 0.72)
      face.rotateY(Math.PI)
      face.rotateX(Math.atan(0.2 / h)) // (along the face's taper)
      const tpos = h * 0.48
      face.translate(0, tpos, -(1.0 * (1 - 0.2 * (tpos / h))) - 0.04)
      k.add(place(face), glyph)
      k.add(place(tf(box(0.5, 0.2, 0.2), 0, 2.4, -1.5)), redDim)
    }
  }

  // ── The seal: eight leaves over the pit (a lid collider holds it while the gate is shut) ──
  const LEAVES = 8
  const SR = 20.6
  const leaves: { g: THREE.Group; a: number }[] = []
  for (let i = 0; i < LEAVES; i++) {
    const a0 = ENTRY + (i / LEAVES) * TAU + Math.PI / LEAVES,
      a1 = a0 + TAU / LEAVES
    const mid = (a0 + a1) / 2
    const b = new Bin()
    const th0 = Math.PI / 2 - a1
    const plate = new THREE.CylinderGeometry(SR, SR, 0.8, 10, 1, false, th0, a1 - a0)
    plate.translate(0, -0.55, 0)
    b.add(plate, mat.dark)
    const girder = new THREE.CylinderGeometry(SR, SR, 1.95, 10, 1, true, th0, a1 - a0)
    girder.translate(0, -1.12, 0)
    b.add(girder, mat.worn)
    for (const a of [a0, a1]) {
      const e = box(SR, 0.85, 0.12)
      e.translate(SR / 2, -0.55, 0)
      e.rotateY(-a)
      b.add(e, mat.worn)
    }
    // ribs, gold-foiled; hoops; a lamp at the centre's ring
    const rib = box(SR - 3, 0.35, 0.7)
    rib.translate((SR - 3) / 2 + 2.5, -0.02, 0)
    rib.rotateY(-mid)
    b.add(rib, mat.gold)
    for (const r of [6, 11, 16, 19.6]) {
      const arcG = new THREE.TorusGeometry(r, 0.18, 4, 12, a1 - a0 - 0.04)
      arcG.rotateX(Math.PI / 2)
      arcG.rotateY(-(a0 + 0.02))
      arcG.translate(0, -0.1, 0)
      b.add(arcG, r === 19.6 ? mat.hull : mat.metal)
    }
    b.add(tf(box(0.6, 0.12, 0.25), Math.cos(mid) * 3, -0.12, Math.sin(mid) * 3, Math.PI / 2 - mid), redDim)
    const g = k.moving(b.into(new THREE.Group()))
    leaves.push({ g, a: mid })
  }
  let open = 0
  hollowHooks.heartOpen = (k01, dt) => {
    // (about twelve seconds from shut to gone)
    open += Math.sign(k01 - open) * Math.min(Math.abs(k01 - open), dt / 12)
    const sink = THREE.MathUtils.smoothstep(open, 0.08, 0.5) * 9.8
    const slide = THREE.MathUtils.smoothstep(open, 0.5, 1) * 23
    const twist = THREE.MathUtils.smoothstep(open, 0, 0.08) * 0.05
    for (const l of leaves) {
      l.g.visible = open < 0.999
      l.g.position.set(Math.cos(l.a) * slide, -sink, Math.sin(l.a) * slide)
      l.g.rotation.y = -twist
    }
  }

  // ── The lattice: black shards round a point of white light, turning ──
  const CY = -17
  const shardMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uB: { value: 1 } },
      vertexShader: /* glsl */ `varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){ vP = position; vN = normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform float uB; varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
  vec3 n = normalize(vN);
  vec3 l = normalize(-vP);
  float d = length(vP);
  float lit = max(dot(n, l), 0.0) / (1.0 + d * d * 0.04);
  vec3 h = normalize(l + normalize(vV));
  float sp = pow(max(dot(n, h), 0.0), 60.0) / (1.0 + d * d * 0.02);
  vec3 c = vec3(0.012, 0.012, 0.014) + vec3(0.9, 0.92, 1.0) * (lit * 0.35 + sp * 2.5) * uB;
  gl_FragColor = vec4(c, 1.0);
}`,
    }),
  )
  const lattice = k.moving(new THREE.Group())
  lattice.position.y = CY
  const shells: THREE.Group[] = []
  ;[
    [3.0, 18, 1.3],
    [5.0, 26, 2.0],
    [7.0, 30, 2.6],
  ].forEach(([rr, n, len]) => {
    const geos: THREE.BufferGeometry[] = []
    for (let i = 0; i < n; i++) {
      // spread on a sphere (golden spiral), each shard laid along the shell at its own angle
      const t = (i + 0.5) / n
      const phi = Math.acos(1 - 2 * t),
        th = i * 2.39996 + rr
      const dir = v3(Math.sin(phi) * Math.cos(th), Math.cos(phi) * 0.8, Math.sin(phi) * Math.sin(th))
      const g = new THREE.OctahedronGeometry(1, 0)
      g.scale(0.18 + k.rnd() * 0.12, len * (0.6 + k.rnd() * 0.7), 0.3 + k.rnd() * 0.15)
      g.rotateY(k.rnd() * Math.PI)
      g.rotateX(k.rnd() * 1.2 - 0.6)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), v3(-dir.z, k.rnd() - 0.5, dir.x).normalize()))
      g.translate(dir.x * rr, dir.y * rr, dir.z * rr)
      geos.push(g.toNonIndexed())
    }
    const b = new Bin()
    for (const g of geos) b.add(g, shardMat)
    const sh = b.into(new THREE.Group())
    lattice.add(sh)
    shells.push(sh)
  })
  // the light: a point, and its glow
  const coreMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uB: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: `uniform float uB; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN, vV)), 2.0); gl_FragColor = vec4(vec3(2.4, 2.45, 2.6) * (0.4 + f) * uB, 1.0); }`,
      toneMapped: false,
    }),
  )
  const haloMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uB: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: `uniform float uB; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN, vV)), 6.0); gl_FragColor = vec4(vec3(0.85, 0.88, 1.0) * f * 0.7 * uB, 1.0); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  const point = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), coreMat)
  const halo = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), haloMat)
  lattice.add(point, halo)

  // ── The beat; and, once in a while, when you are close, it stops ──
  let skip = -1,
    nextSkip = 20,
    spin = 0
  k.onUpdate((t, dt, near) => {
    nextSkip -= dt
    if (near && nextSkip < 0 && skip < 0) {
      skip = 0
      nextSkip = 70 + Math.random() * 60
    }
    let stop = 1
    if (skip >= 0) {
      skip += dt
      stop = skip < 0.3 ? 1 - skip / 0.3 : skip < 3.6 ? 0 : skip < 3.9 ? 2.2 : 1
      if (skip > 4.4) skip = -1
    }
    // lub-dub, every 1.7 s
    const ph = (t % 1.7) / 1.7
    const beat = 0.35 + Math.exp(-Math.pow((ph - 0.05) * 22, 2)) * 1.0 + Math.exp(-Math.pow((ph - 0.2) * 22, 2)) * 0.6
    const B = stop >= 2 ? 2.2 : beat * stop
    coreMat.uniforms.uB.value = 0.15 + B
    haloMat.uniforms.uB.value = B
    shardMat.uniforms.uB.value = 0.1 + B
    point.scale.setScalar(0.85 + 0.35 * B)
    halo.scale.setScalar(0.8 + 0.25 * B)
    spin += dt * 0.05 * (stop > 0 ? 1 : 0.02)
    shells.forEach((s, i) => {
      s.rotation.y = spin * (i % 2 ? -1.3 : 1) + i
      s.rotation.x = Math.sin(spin * 0.7 + i) * 0.15
    })
    lattice.position.y = CY + Math.sin(t * 0.2) * 0.3
    glyph.uniforms.uI.value = 0.55 + 0.45 * Math.min(1, B) * (stop > 0 ? 1 : 0.2)
  })
}
