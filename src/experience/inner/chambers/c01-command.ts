import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder, Kit } from '../kit'

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Batch A's shared building vocabulary (used by c01, c02, c06, c07, c13): lunar-rock buttresses clamped with
// hull collars, white hull wall bays with ribs and gold foil, a ribbed vault open at the crown (the hollow's sun
// comes in), a gate at +z, lamp fixtures. A bearing `a` is measured in the local xz plane with a = π/2 at +z
// (the door); `phi = a − π/2` is the offset from the door.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const TAU = Math.PI * 2
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Place a geometry whose local +z points outward on the ring at bearing a, radius rr, height y. */
export function onRing(g: THREE.BufferGeometry, a: number, rr: number, y = 0) {
  g.rotateY(Math.PI / 2 - a)
  g.translate(Math.cos(a) * rr, y, Math.sin(a) * rr)
  return g
}
export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  return g
}
export function cyl(rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)
  g.translate(x, y, z)
  return g
}
/** A round beam (or cable) between two points. */
export function beam(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6) {
  const d = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}
/** A horizontal ring of radius rr at height y (a torus lying flat). */
export function ring(rr: number, tube: number, y: number, seg = 96, rs = 6) {
  const g = new THREE.TorusGeometry(rr, tube, rs, seg)
  g.rotateX(Math.PI / 2)
  g.translate(0, y, 0)
  return g
}
/** A sagging cable between two points. */
export function cable(a: THREE.Vector3, b: THREE.Vector3, sag: number, r = 0.08) {
  const m = a.clone().lerp(b, 0.5)
  m.y -= sag
  return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 14, r, 5)
}
const rn = (x: number, y: number, z: number, s: number) => Math.sin(x * 1.7 + y * 0.9 + s) * Math.sin(z * 1.3 - y * 0.6 + s * 2.1) + 0.5 * Math.sin(x * 3.1 - z * 2.3 + y * 1.7 + s * 0.7)
/** A mass of lunar rock: a subdivided box, tapering upward, its faces broken by a stable noise. */
export function rockMass(w: number, h: number, d: number, seed: number, taper = 0.7, rough = 0.16) {
  const g = new THREE.BoxGeometry(w, h, d, 3, Math.max(2, Math.round(h / 2.2)), 3)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v),
      y = p.getY(v),
      z = p.getZ(v)
    const s = 1 - (1 - taper) * (y / h + 0.5)
    const n1 = rn(x, y, z, seed),
      n2 = rn(z, y, x, seed + 3)
    p.setXYZ(v, x * s * (1 + rough * n1), y + rough * 0.6 * n2, z * s * (1 + rough * n2))
  }
  g.computeVertexNormals()
  g.translate(0, h / 2, 0)
  return g
}
/** A boulder (regolith-dusted rock lying about). */
export function boulder(r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 1)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v),
      y = p.getY(v),
      z = p.getZ(v)
    const f = 1 + 0.22 * rn(x * 2, y * 2, z * 2, seed)
    p.setXYZ(v, x * f, Math.max(-r * 0.3, y * f * 0.7), z * f)
  }
  g.computeVertexNormals()
  return g
}
/** A downlight fixture (dark housing, lamp lens underneath) on a short arm, at bearing a, facing the centre. */
export function lampFixture(k: Kit, a: number, rr: number, y: number, lens: THREE.Material = k.mat.cyan, arm = 1.2) {
  k.add(onRing(box(0.25, 0.25, arm, 0, 0, arm / 2), a, rr - arm, y + 0.1), k.mat.worn)
  k.add(onRing(box(1.1, 0.42, 0.8, 0, 0, 0), a, rr - arm, y), k.mat.dark)
  k.add(onRing(box(0.9, 0.06, 0.6, 0, -0.23, 0), a, rr - arm, y), lens)
}

export type Bay = 'wall' | 'none'
export type ShellOpts = {
  R: number
  n: number
  doorHalf: number
  wallH: number
  topY: number
  oculusR: number
  /** how far up the vault (0…1) the shell plating comes, between the ribs (the rest open to the sky) */
  cover: number
  gateH: number
  seed?: number
  /** per bay (between buttress i and i+1, its middle bearing): build its wall, or leave it to the chamber */
  bay?: (mid: number, i: number, w: number) => Bay
  coverBay?: (mid: number) => number
}
/** The chamber's envelope. Returns the buttress bearings and the vault's curve. */
export function shell(k: Kit, o: ShellOpts) {
  const { mat } = k
  const { R, n, doorHalf, wallH, topY, oculusR } = o
  const seed = o.seed ?? 1
  const span = TAU - 2 * doorHalf
  const angles: number[] = []
  for (let i = 0; i < n; i++) angles.push(Math.PI / 2 + doorHalf + (i * span) / (n - 1))
  const rrOf = (u: number) => oculusR + (R - oculusR) * Math.cos((u * Math.PI) / 2)
  const yOf = (u: number) => wallH + (topY - wallH) * Math.sin((u * Math.PI) / 2)
  // buttresses: lunar rock, clamped in hull collars, a lamp on each
  angles.forEach((a, i) => {
    const H = wallH + 1.6
    k.add(onRing(rockMass(3.0, H, 3.8, seed + i * 1.37, 0.72), a, R + 0.7), mat.stone, { solid: true })
    for (const f of [0.28, 0.66]) {
      const s = 1 - 0.28 * f
      k.add(onRing(box(3.0 * s + 0.5, 0.9, 3.8 * s + 0.5, 0, H * f, 0), a, R + 0.7), mat.worn)
      k.add(onRing(box(3.0 * s + 0.56, 0.18, 3.8 * s + 0.56, 0, H * f + 0.5, 0), a, R + 0.7), mat.gold)
    }
    lampFixture(k, a, R - 0.6, wallH - 2.2)
    // rubble and regolith at the foot
    for (let j = 0; j < 2; j++) {
      const b = boulder(0.5 + k.rnd() * 0.6, i * 3 + j)
      const da = (k.rnd() - 0.5) * 0.12
      b.translate(Math.cos(a + da) * (R - 1.4 - k.rnd()), 0, Math.sin(a + da) * (R - 1.4 - k.rnd()))
      k.add(b, mat.stone)
    }
  })
  // wall bays between the buttresses
  for (let i = 0; i < n - 1; i++) {
    const a0 = angles[i],
      a1 = angles[i + 1]
    const mid = (a0 + a1) / 2
    const w = 2 * R * Math.sin((a1 - a0) / 2) - 1.8
    if ((o.bay?.(mid, i, w) ?? 'wall') === 'none') continue
    wallBay(k, mid, R, w, wallH)
  }
  // the gate over the door: a lintel between the door's buttresses, plating above
  {
    const chord = 2 * R * Math.sin(doorHalf)
    const lint = (g: THREE.BufferGeometry, m: THREE.Material) => k.add(onRing(g, Math.PI / 2, R * Math.cos(doorHalf) + 0.2), m)
    k.add(onRing(box(chord + 0.5, 2.4, 3.2, 0, o.gateH + 1.2, 0), Math.PI / 2, R * Math.cos(doorHalf) + 0.2), mat.hull, { solid: true })
    lint(box(chord + 0.3, 0.2, 3.0, 0, o.gateH - 0.05, 0), mat.gold)
    lint(box(chord + 0.7, 0.5, 3.4, 0, o.gateH + 2.6, 0), mat.worn)
    for (let j = -3; j <= 3; j++) lint(box(0.7, 0.08, 0.5, (j * chord) / 8, o.gateH - 0.2, -0.6), mat.cyan)
    if (wallH > o.gateH + 3) lint(box(chord + 0.3, wallH - o.gateH - 2.4, 0.7, 0, (wallH + o.gateH + 2.4) / 2, 0.6), mat.hull)
  }
  // cornice ring
  k.add(ring(R - 0.2, 0.55, wallH, 128, 6), mat.worn)
  k.add(ring(R - 0.75, 0.12, wallH - 0.6, 128, 4), mat.gold)
  // vault ribs, the plating between them, the crown ring
  angles.forEach((a) => {
    const pts: THREE.Vector3[] = []
    for (let s = 0; s <= 20; s++) {
      const u = s / 20
      pts.push(V(Math.cos(a) * (rrOf(u) - 0.2), yOf(u), Math.sin(a) * (rrOf(u) - 0.2)))
    }
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.6, 4), mat.hull)
    const pts2 = pts.map((p) => p.clone().multiplyScalar(1).setY(p.y - 0.55))
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 40, 0.22, 4), mat.worn)
  })
  for (let i = 0; i < n; i++) {
    const a0 = angles[i],
      a1 = i === n - 1 ? angles[0] + TAU : angles[i + 1]
    const mid = (a0 + a1) / 2
    const cov = o.coverBay?.(mid) ?? o.cover
    if (cov <= 0) continue
    k.add(domePatch(rrOf, yOf, a0 + 0.02, a1 - 0.02, 0, cov, 10, 6), mat.hull)
    // a purlin across the bay at the plating's edge
    const u = cov
    const p0 = V(Math.cos(a0) * rrOf(u), yOf(u), Math.sin(a0) * rrOf(u)),
      p1 = V(Math.cos(a1) * rrOf(u), yOf(u), Math.sin(a1) * rrOf(u))
    k.add(beam(p0, p1, 0.3, 4), mat.worn)
  }
  k.add(ring(oculusR, 0.8, topY, 96, 8), mat.worn)
  k.add(ring(oculusR + 0.9, 0.35, topY - 0.4, 96, 6), mat.gold)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    k.add(box(0.5, 0.06, 0.5, Math.cos(a) * (oculusR + 0.2), topY - 0.85, Math.sin(a) * (oculusR + 0.2)), mat.cyan)
  }
  return { angles, rrOf, yOf }
}
/** One hull wall bay (between two buttresses), its inner face ribbed, gold foil low down. */
export function wallBay(k: Kit, mid: number, R: number, w: number, wallH: number, y0 = 0) {
  const { mat } = k
  const rr = R * Math.cos(0.02) + 0.3
  k.add(onRing(box(w, wallH - y0, 0.7, 0, (wallH + y0) / 2, 0), mid, rr), mat.hull, { solid: true })
  if (y0 < 1) k.add(onRing(box(w, 1.5, 0.2, 0, 0.75, -0.42), mid, rr), mat.gold)
  for (let y = y0 + 3.2; y < wallH - 1; y += 4.2) k.add(onRing(box(w, 0.32, 0.4, 0, y, -0.52), mid, rr), mat.worn)
  for (const s of [-0.33, 0.33]) k.add(onRing(box(0.5, wallH - y0 - 0.4, 0.35, s * w, (wallH + y0) / 2, -0.5), mid, rr), mat.metal)
  // a vent grille and a small status lamp
  k.add(onRing(box(w * 0.22, 1.1, 0.12, 0, Math.min(wallH - 2, y0 + 5.6), -0.4), mid, rr), mat.dark)
  k.add(onRing(box(0.14, 0.14, 0.1, w * 0.18, Math.min(wallH - 2, y0 + 5.6), -0.46), mid, rr), mat.green)
}
/** A two-sided patch of the vault between bearings a0…a1 and vault parameters u0…u1. */
export function domePatch(rrOf: (u: number) => number, yOf: (u: number) => number, a0: number, a1: number, u0: number, u1: number, nA: number, nU: number) {
  const pos: number[] = []
  const idx: number[] = []
  for (const layer of [0, 1]) {
    const base = pos.length / 3
    for (let j = 0; j <= nU; j++)
      for (let i = 0; i <= nA; i++) {
        const u = u0 + ((u1 - u0) * j) / nU,
          a = a0 + ((a1 - a0) * i) / nA
        const rr = rrOf(u) + layer * 0.35,
          y = yOf(u) + layer * 0.2
        pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr)
      }
    for (let j = 0; j < nU; j++)
      for (let i = 0; i < nA; i++) {
        const q = base + j * (nA + 1) + i
        const t = [q, q + 1, q + nA + 1, q + 1, q + nA + 2, q + nA + 1]
        if (layer === 1) idx.push(t[0], t[1], t[2], t[3], t[4], t[5])
        else idx.push(t[0], t[2], t[1], t[3], t[5], t[4])
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** A metal deck on the floor (disc or annulus), with a ring of seams. */
export function deck(k: Kit, r0: number, r1: number, y = 0.04) {
  const g = new THREE.CylinderGeometry(r1, r1, y * 2, 72)
  if (r0 > 0) {
    const a = new THREE.RingGeometry(r0, r1, 72, 1)
    a.rotateX(-Math.PI / 2)
    a.translate(0, y, 0)
    k.add(a, k.mat.metal, { floor: true })
  } else k.add(g.translate(0, 0, 0), k.mat.metal, { floor: true })
  for (let rr = r0 + 2.5; rr < r1 - 0.5; rr += 3) k.add(ring(rr, 0.05, y + 0.01, 128, 3), k.mat.dark)
}
/** A text-and-graph console screen (dim; a tint). */
export function screenMat(k: Kit, tint: [number, number, number], seed = 0) {
  return k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uTint: { value: new THREE.Vector3(...tint) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uT; uniform vec3 uTint; varying vec2 vUv;
${NOISE_GLSL}
void main(){
  vec2 p = vUv;
  float row = floor(p.y * 14.0 + uT * 0.6 + ${seed.toFixed(1)});
  float txt = step(0.5, hash12(vec2(row, floor(p.x * 18.0)))) * step(0.25, fract(p.y * 14.0 + uT * 0.6)) * step(p.x, 0.25 + 0.6 * hash12(vec2(row, 3.0)));
  float graph = smoothstep(0.02, 0.0, abs(p.y - 0.22 - 0.1 * sin(p.x * 11.0 + uT * 0.7 + ${seed.toFixed(1)})));
  float frame = max(smoothstep(0.025, 0.0, min(p.x, 1.0 - p.x)), smoothstep(0.035, 0.0, min(p.y, 1.0 - p.y)));
  vec3 c = uTint * (txt * 0.32 * step(0.4, p.y) + graph * 0.8 + frame * 0.35) + vec3(0.012, 0.015, 0.018);
  gl_FragColor = vec4(c, 1.0);
}`,
      toneMapped: false,
    }),
  )
}
/** A console: pedestal, slanted desk with its screen; at bearing a, radius rr, standing on height y, facing the centre. */
export function consoleAt(k: Kit, a: number, rr: number, y: number, scr: THREE.Material, w = 1.8) {
  const { mat } = k
  k.add(onRing(box(w * 0.55, 1.0, 0.8, 0, y + 0.5, 0), a, rr), mat.dark, { solid: true })
  const desk = box(w, 0.14, 1.0, 0, 0, 0)
  desk.rotateX(-0.55)
  desk.translate(0, y + 1.1, -0.05)
  k.add(onRing(desk, a, rr), mat.hull)
  const s = new THREE.PlaneGeometry(w * 0.86, 0.8)
  s.rotateX(-Math.PI / 2 - 0.55)
  s.translate(0, y + 1.18, -0.07)
  k.add(onRing(s, a, rr), scr)
  k.add(onRing(box(w * 0.6, 0.9, 0.08, 0, y + 1.75, 0.35), a, rr), mat.worn)
  k.add(onRing(box(0.1, 0.1, 0.08, w * 0.25, y + 2.1, 0.3), a, rr), mat.amber)
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * 1 · MAIN COMMAND BRIDGE (Command District). The largest and most ceremonial chamber: a ribbed vault of white
 * hull plating on lunar-rock buttresses, open to the hollow's sun at its crown. A bridge from the door runs out
 * to the command ring, a platform hung over a well of light that goes down further than the moon is deep.
 * Tiers of stations rise on both sides; the far wall is one curved observation window (the stars turning, and
 * Earth); control pods hang from the vault on cables.
 * Moment: when you stand near, a single lamp ring climbs the well toward you — and every light in it goes out.
 */
export const c01: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1.5 // 20.5
  const wallH = 18,
    topY = k.h - 1,
    oculusR = 5
  const WIN = 1.05 // the window's half-angle about −z
  const isWin = (a: number) => Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < WIN
  shell(k, {
    R,
    n: 12,
    doorHalf: 0.36,
    wallH,
    topY,
    oculusR,
    cover: 0.42,
    gateH: 13,
    seed: 11,
    bay: (mid, _i, w) => {
      if (!isWin(mid)) return 'wall'
      // the observation window: a sill, mullions, glass
      const rr = R + 0.3
      k.add(onRing(box(w, 2.6, 0.9, 0, 1.3, 0), mid, rr), mat.hull, { solid: true })
      k.add(onRing(box(w, 0.25, 1.3, 0, 2.7, -0.2), mid, rr), mat.worn)
      k.add(onRing(box(w, 1.2, 0.8, 0, wallH - 0.6, 0), mid, rr), mat.hull)
      for (const s of [-0.5, 0, 0.5]) k.add(onRing(box(0.35, wallH - 3.2, 0.5, s * w, (wallH + 2.6) / 2 - 0.2, 0), mid, rr), mat.hull)
      for (let y = 6.5; y < wallH - 1; y += 3.8) k.add(onRing(box(w, 0.22, 0.4, 0, y, 0), mid, rr), mat.metal)
      k.add(onRing(box(w, wallH - 3.8, 0.06, 0, (wallH + 2.6) / 2 - 0.4, 0.25), mid, rr), mat.glass)
      return 'none'
    },
  })
  deck(k, 12, R - 1)

  // ── The observation display behind the window: the stars turning, and Earth ──
  {
    const disp = k.own(
      new THREE.ShaderMaterial({
        uniforms: { uT: k.uT },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
float stars(vec2 p, float d, float th){ vec2 c = floor(p * d); vec2 f = fract(p * d) - 0.5; float h = hash12(c); vec2 o = vec2(hash12(c + 7.1), hash12(c + 3.3)) - 0.5; return step(th, h) * smoothstep(0.12, 0.0, length(f - o * 0.6)) * (0.5 + 0.5 * hash12(c + 1.7)); }
void main(){
  vec2 p = vec2(vUv.x * 3.0 + uT * 0.0035, vUv.y);
  float s = stars(p, 90.0, 0.93) * 0.9 + stars(p + 3.1, 40.0, 0.97) * 1.6;
  float milky = vnoise2(p * vec2(3.0, 6.0)) * smoothstep(0.35, 0.0, abs(vUv.y - 0.55 - 0.12 * sin(p.x * 1.3)));
  vec3 c = vec3(0.004, 0.005, 0.008) + vec3(0.9, 0.95, 1.0) * s + vec3(0.05, 0.05, 0.07) * milky;
  // Earth: a thin lit crescent, slowly turning
  vec2 e = vec2((vUv.x - 0.62) * 3.0, vUv.y - 0.62) * 4.0;
  float r = length(e);
  if (r < 1.0) {
    vec3 n = vec3(e, sqrt(1.0 - r * r));
    float lit = clamp(dot(n, normalize(vec3(0.85, 0.25, 0.3))), 0.0, 1.0);
    float lon = atan(n.x, n.z) + uT * 0.02;
    float land = smoothstep(0.5, 0.56, vnoise3(vec3(cos(lon), n.y, sin(lon)) * 2.4));
    float cloud = smoothstep(0.55, 0.75, vnoise3(vec3(cos(lon * 1.1), n.y * 1.3, sin(lon * 1.1)) * 4.0));
    vec3 col = mix(vec3(0.04, 0.12, 0.3), vec3(0.18, 0.2, 0.1), land);
    col = mix(col, vec3(0.75), cloud * 0.8);
    c = col * lit * 1.1 + vec3(0.02, 0.05, 0.1) * pow(1.0 - n.z, 3.0);
  }
  gl_FragColor = vec4(c, 1.0);
}`,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    )
    const scr = new THREE.CylinderGeometry(R + 1.6, R + 1.6, wallH - 2.4, 64, 1, true, Math.PI - WIN - 0.05, 2 * WIN + 0.1)
    scr.translate(0, (wallH + 2.4) / 2, 0)
    k.add(scr, disp)
    const back = new THREE.CylinderGeometry(R + 2.0, R + 2.0, wallH, 48, 1, true, Math.PI - WIN - 0.08, 2 * WIN + 0.16)
    back.translate(0, wallH / 2, 0)
    k.add(back, mat.hull)
    const cap = new THREE.RingGeometry(R - 0.4, R + 2.1, 48, 1, Math.PI / 2 - WIN - 0.1, 2 * WIN + 0.2)
    cap.rotateX(-Math.PI / 2)
    cap.translate(0, wallH + 0.05, 0)
    k.add(cap, mat.worn)
  }

  // ── The well: a fake shaft going down out of sight, its lamp rings receding; a bright floor far below ──
  const RW = 11
  const wellMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uRise: { value: -1 }, uOut: { value: 1 } },
      vertexShader: `varying vec3 vP; varying vec3 vC;
void main(){ vP = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; uniform float uRise; uniform float uOut; varying vec3 vP; varying vec3 vC;
${NOISE_GLSL}
void main(){
  const float RW = ${RW.toFixed(1)}; const float D = 140.0;
  vec3 d = normalize(vP - vC); d.y = min(d.y, -0.002);
  vec2 oo = vP.xz, dd = d.xz;
  float a = dot(dd, dd), b = 2.0 * dot(oo, dd), c = dot(oo, oo) - RW * RW;
  float t = (-b + sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a + 1e-6);
  vec3 p = vP + t * d; float depth = -p.y;
  vec3 col;
  if (depth > D) {
    vec3 q = vP + d * (D / -d.y);
    float rr = length(q.xz) / RW;
    col = vec3(1.4, 1.45, 1.5) * (0.5 + 0.5 * smoothstep(1.0, 0.0, rr)) * uOut;
  } else {
    float ang = atan(p.z, p.x);
    float seamH = smoothstep(0.06, 0.0, abs(fract(depth / 3.0) - 0.5) - 0.44);
    float rib = smoothstep(0.03, 0.0, abs(fract(ang * 18.0 / 6.28318) - 0.5) - 0.45);
    float k = depth / 7.0; float near = abs(k - floor(k + 0.5)) * 7.0;
    float fixt = step(0.55, fract(ang * 36.0 / 6.28318));
    float lamp = smoothstep(0.22, 0.0, near) * fixt;
    float spill = exp(-near * 0.9);
    float bottom = exp(-(D - depth) * 0.035);
    vec3 wall = vec3(0.13, 0.135, 0.14) * (0.8 + 0.3 * vnoise2(vec2(ang * 9.0, depth * 0.4))) * (1.0 - 0.5 * seamH) * (1.0 - 0.4 * rib);
    col = wall * (0.15 + 1.1 * spill * uOut + 2.5 * bottom * uOut) + vec3(1.25, 1.35, 1.5) * lamp * uOut;
    // the climbing ring
    if (uRise > 0.0) { float nr = abs(depth - uRise); col += vec3(1.6, 1.65, 1.7) * smoothstep(0.35, 0.0, nr) * fixt + wall * exp(-nr * 0.7) * 1.2; }
    col *= exp(-depth * 0.012);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
      toneMapped: false,
    }),
  )
  {
    const disc = new THREE.CircleGeometry(RW, 96)
    disc.rotateX(-Math.PI / 2)
    disc.translate(0, 0.06, 0)
    k.add(disc, wellMat)
    // the curb and balustrade round the well (solid, in convex pieces), open under the bridge
    const N = 28
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + Math.PI / 2 + TAU / N / 2
      const off = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)))
      const w = 2 * (RW + 0.4) * Math.sin(Math.PI / N) + 0.05
      if (off < 0.45) continue
      k.add(onRing(box(w, 1.1, 0.8, 0, 0.55, 0), a, RW + 0.4), mat.hull, { solid: true })
      k.add(onRing(box(w, 0.14, 1.0, 0, 1.17, 0), a, RW + 0.4), mat.gold)
      k.add(onRing(box(0.5, 0.06, 0.12, 0, 0.9, -0.42), a, RW + 0.4), mat.cyan)
    }
    // a lip just inside the rim, so the well reads as cut down into the floor
    k.add(new THREE.CylinderGeometry(RW, RW, 0.6, 96, 1, true).translate(0, -0.24, 0), mat.dark)
  }

  // ── The command ring, hung over the well, and the bridge out to it from the door ──
  const RY = 1.5,
    RI = 5,
    RO = 9.5
  {
    const top = new THREE.RingGeometry(RI, RO, 96, 1)
    top.rotateX(-Math.PI / 2)
    top.translate(0, RY, 0)
    k.add(top, mat.metal, { floor: true })
    k.add(new THREE.CylinderGeometry(RO, RO, 0.5, 96, 1, true).translate(0, RY - 0.25, 0), mat.hull)
    k.add(new THREE.CylinderGeometry(RI, RI, 0.5, 96, 1, true).translate(0, RY - 0.25, 0), mat.hull)
    const under = new THREE.RingGeometry(RI, RO, 96, 1)
    under.rotateX(Math.PI / 2)
    under.translate(0, RY - 0.5, 0)
    k.add(under, mat.dark)
    k.add(ring((RI + RO) / 2, 0.6, RY - 1.1, 96, 6), mat.dark)
    for (let rr = RI + 1.2; rr < RO; rr += 1.6) k.add(ring(rr, 0.03, RY + 0.01, 128, 3), mat.dark)
    // railings: inner (all round) and outer (open where the bridge joins), solid; consoles on the outer
    const scr = screenMat(k, [0.9, 1.0, 1.1], 2)
    for (const [rr, open, N] of [
      [RI + 0.15, 0, 24],
      [RO - 0.15, 0.5, 36],
    ] as const) {
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU + Math.PI / 2 + TAU / N / 2
        const off = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)))
        if (off < open) continue
        const w = 2 * rr * Math.sin(Math.PI / N) + 0.04
        k.add(onRing(box(w, 1.0, 0.25, 0, RY + 0.5, 0), a, rr), mat.hull, { solid: true })
        k.add(onRing(box(w, 0.1, 0.4, 0, RY + 1.05, 0), a, rr), mat.gold)
      }
    }
    for (const phi of [1.2, 2.2, 3.14, 4.1, 5.1]) consoleAt(k, Math.PI / 2 + phi, RO - 1.0, RY, scr, 1.6)
    // supports from the balustrade across the gap
    for (const phi of [2.1, 4.2]) {
      const a = Math.PI / 2 + phi
      k.add(onRing(box(1.0, 0.9, RW + 1 - RO + 0.6, 0, RY - 0.8, 0), a, (RW + RO) / 2 + 0.3), mat.worn)
    }
    // the bridge: from the door down… up to the ring (7°), with solid side girders to the floor
    const z0 = R + 0.5,
      z1 = RO - 0.2,
      W = 9
    const pos = [-W / 2, 0.05, z0, W / 2, 0.05, z0, -W / 2, RY, z1, W / 2, RY, z1]
    const deckG = new THREE.BufferGeometry()
    deckG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    deckG.setIndex([0, 2, 1, 1, 2, 3])
    deckG.computeVertexNormals()
    k.add(deckG, mat.metal, { floor: true })
    const len = Math.hypot(z0 - z1, RY)
    const ang = Math.atan2(RY, z0 - z1)
    for (const s of [-1, 1]) {
      const g = box(0.5, 1.1, len, 0, 0.55, 0)
      g.rotateX(ang)
      g.translate((s * (W + 0.5)) / 2, RY / 2 + 0.1, (z0 + z1) / 2)
      k.add(g, mat.hull, { solid: true })
      const cap = box(0.7, 0.1, len, 0, 1.15, 0)
      cap.rotateX(ang)
      cap.translate((s * (W + 0.5)) / 2, RY / 2 + 0.1, (z0 + z1) / 2)
      k.add(cap, mat.gold)
      // skirt from the deck's edge to the floor, where the bridge is over the floor
      const zs = RW + 0.6
      const sk = new THREE.BoxGeometry(0.4, 1, z0 - zs)
      const sp = sk.getAttribute('position') as THREE.BufferAttribute
      for (let v = 0; v < sp.count; v++) {
        const z = sp.getZ(v) + (z0 + zs) / 2
        const yTop = (RY * (z0 - z)) / (z0 - z1)
        sp.setY(v, sp.getY(v) > 0 ? yTop : 0)
        sp.setZ(v, z)
      }
      sk.computeVertexNormals()
      sk.translate((s * (W + 0.5)) / 2, 0, 0)
      k.add(sk, mat.dark, { solid: true })
      for (let j = 0; j < 4; j++) {
        const z = z1 + ((z0 - z1) * (j + 0.5)) / 4
        const y = (RY * (z0 - z)) / (z0 - z1)
        k.add(box(0.3, 0.06, 0.6, (s * (W + 0.5)) / 2, y + 0.75, z), mat.cyan)
      }
    }
  }

  // ── Tiers of stations on both sides, stepping up from the well ──
  {
    const scr = screenMat(k, [1.15, 1.0, 0.8], 5)
    for (const side of [-1, 1]) {
      for (let t = 0; t < 3; t++) {
        const rr = 13.6 + t * 2.1
        const h = 0.6 * (t + 1)
        const phi0 = 0.62,
          phi1 = 2.02
        const N = Math.round(((phi1 - phi0) * rr) / 2.4)
        for (let i = 0; i < N; i++) {
          const phi = phi0 + ((phi1 - phi0) * (i + 0.5)) / N
          const a = Math.PI / 2 + side * phi
          const w = ((phi1 - phi0) * rr) / N + 0.06
          k.add(onRing(box(w, h, 2.1, 0, h / 2, 0), a, rr), mat.stone, { solid: true })
          k.add(onRing(box(w, 0.12, 0.2, 0, h - 0.05, -1.0), a, rr), mat.worn)
          if (i % 2 === 0) consoleAt(k, a, rr + 0.2, h, scr, 1.7)
          else k.add(onRing(box(0.1, 0.06, 0.1, 0, h + 0.02, -0.95), a, rr), mat.amberDim)
        }
      }
    }
  }

  // ── Control pods, hung from the vault on cables ──
  const pods: { g: THREE.Group; ph: number; base: number }[] = []
  {
    const prof: THREE.Vector2[] = []
    for (let i = 0; i <= 14; i++) {
      const u = i / 14
      const y = -2.2 + u * 4.4
      const r = 1.9 * Math.sin(Math.PI * (0.08 + 0.84 * u)) ** 0.7
      prof.push(new THREE.Vector2(r, y))
    }
    const bodyG = new THREE.LatheGeometry(prof, 24)
    const bandG = new THREE.CylinderGeometry(1.92, 1.92, 0.55, 24, 1, true).translate(0, 0.25, 0)
    const capG = new THREE.CylinderGeometry(0.9, 0.3, 0.6, 16).translate(0, -2.3, 0)
    const finG = box(0.12, 1.6, 0.9, 0, -0.3, 0)
    for (const [phi, y, rr] of [
      [0.95, 21, 13],
      [2.0, 23, 12.5],
      [Math.PI, 24, 12],
      [4.28, 23, 12.5],
      [5.33, 21, 13],
    ] as const) {
      const a = Math.PI / 2 + phi
      const g = k.moving(new THREE.Group())
      g.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr)
      const piv = new THREE.Group()
      g.add(piv)
      piv.add(new THREE.Mesh(bodyG, mat.hull))
      piv.add(new THREE.Mesh(bandG, mat.cyanDim))
      piv.add(new THREE.Mesh(capG, mat.gold))
      for (let f = 0; f < 4; f++) {
        const m = new THREE.Mesh(finG, mat.worn)
        m.rotation.y = (f / 4) * TAU
        m.position.set(Math.cos((f / 4) * TAU) * 1.75, 0, -Math.sin((f / 4) * TAU) * 1.75)
        piv.add(m)
      }
      const lampM = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), mat.cyan)
      lampM.position.y = -2.62
      piv.add(lampM)
      // the cable up to the vault, and three stays to the pod's shoulders
      const top = 31.5 - y
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, top, 5), mat.dark)
      c.position.y = 2.2 + top / 2
      piv.add(c)
      for (let s = 0; s < 3; s++) {
        const sa = (s / 3) * TAU
        const m = new THREE.Mesh(beam(V(Math.cos(sa) * 1.3, 1.6, Math.sin(sa) * 1.3), V(0, 3.4, 0), 0.05, 4), mat.worn)
        piv.add(m)
      }
      piv.rotation.y = -a
      pods.push({ g: piv, ph: phi * 1.7, base: -a })
    }
  }

  // ── Floor dressing: regolith drift at the window sill, cable runs ──
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.22
    const b = boulder(0.35 + k.rnd() * 0.4, 50 + i)
    b.translate(Math.cos(a) * (R - 1.8), 0, Math.sin(a) * (R - 1.8))
    k.add(b, mat.stone)
  }

  // ── Animation and the moment ──
  let wait = 8,
    rise = -1,
    out = 1,
    outT = 0
  k.onUpdate((t, dt, near) => {
    for (const p of pods) {
      p.g.rotation.z = Math.sin(t * 0.21 + p.ph) * 0.025
      p.g.rotation.x = Math.sin(t * 0.17 + p.ph * 1.3) * 0.02
      p.g.rotation.y = p.base + Math.sin(t * 0.05 + p.ph) * 0.3
    }
    wait -= dt
    if (near && wait < 0 && rise < 0 && outT <= 0) {
      rise = 140
      wait = 40 + Math.random() * 40
    }
    if (rise > 0) {
      rise -= dt * (6 + (140 - rise) * 0.05)
      if (rise <= 1.5) {
        rise = -1
        outT = 2.2
      }
    }
    if (outT > 0) {
      outT -= dt
      out = 0
    } else out = Math.min(1, out + dt * 0.35)
    wellMat.uniforms.uRise.value = rise
    wellMat.uniforms.uOut.value = out
  })
}
