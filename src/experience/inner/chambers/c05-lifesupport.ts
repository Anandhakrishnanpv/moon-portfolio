import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder, Kit } from '../kit'

/* ════════════════════════════════════════════════════════════════════════════════════════════════════════
 * Batch B's shared hardware (used by c05, c08, c09, c10 and c19): the hall every one of these chambers stands
 * in — rock-footed piers clad in hull plate, panelled walls, a ribbed open vault the hollow's sun falls
 * through, a portal at +z — and the small parts (lamps, screens, fluid, pipes) they furnish it with.
 * ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
type G = THREE.BufferGeometry
export const TAU = Math.PI * 2
export const DOOR_A = Math.PI / 2 // the door's bearing (+z)

/** Transforms in place: rotate about x, then z, then y; then translate. */
export function tf<T extends G>(g: T, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): T {
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  if (ry) g.rotateY(ry)
  g.translate(x, y, z)
  return g
}
/** Sets a part on a ring: local +z points outward (away from the centre), local +x along the ring. */
export function onRing<T extends G>(g: T, a: number, r: number, y = 0): T {
  g.rotateY(Math.PI / 2 - a)
  g.translate(Math.cos(a) * r, y, Math.sin(a) * r)
  return g
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
// (made once for each size: there are thousands, and each takes a while)
const rboxes = new Map<string, THREE.BufferGeometry>()
export const rbox = (w: number, h: number, d: number, r = 0.12): THREE.BufferGeometry => {
  const key = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${r}`
  let g = rboxes.get(key)
  if (!g) rboxes.set(key, (g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))))
  const c = new THREE.BufferGeometry()
  for (const n of ['position', 'normal', 'uv']) c.setAttribute(n, (g.getAttribute(n) as THREE.BufferAttribute).clone())
  if (g.index) c.setIndex(g.index.clone())
  return c
}
export const cyl = (rt: number, rb: number, h: number, s = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open)
/** A horizontal arc of pipe at height y, radius r, from bearing a0 to a1. */
export function arc(r: number, tube: number, a0: number, a1: number, y: number, seg = 48) {
  const g = new THREE.TorusGeometry(r, tube, 6, seg, a1 - a0)
  g.rotateX(Math.PI / 2)
  g.rotateY(-a0)
  g.translate(0, y, 0)
  return g
}
/** A pipe along points. */
export const pipe = (pts: [number, number, number][], r: number, seg = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 6)
/** Angular distance from the door's bearing. */
export const offDoor = (a: number) => Math.abs(Math.atan2(Math.sin(a - DOOR_A), Math.cos(a - DOOR_A)))

/** A lump of lunar rock: a faceted, deterministic-noise icosahedron (seams stay closed). */
export function rock(sx: number, sy: number, sz: number, seed: number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const f = 1 + 0.16 * Math.sin(x * 3.1 + seed) * Math.sin(y * 2.7 + seed * 1.7) + 0.1 * Math.sin(z * 5.3 + seed * 2.3)
    p.setXYZ(i, x * f * sx, y * f * sy, z * f * sz)
  }
  g.computeVertexNormals()
  return g
}

/** A light fixture facing local +z: a dark housing with a lamp face (put it on a ring with onRing(…) facing −z for inward). */
export function fixture(k: Kit, w: number, h: number, lampMat: THREE.Material, at: (g: G) => G) {
  k.add(at(rbox(w + 0.24, h + 0.24, 0.32, 0.06)), k.mat.dark)
  k.add(at(tf(box(w, h, 0.06), 0, 0, 0.17)), lampMat)
}

/** Monochrome readouts (cool white, or a tint), scrolling — for consoles and wall screens. */
export function screenMat(k: Kit, tint: [number, number, number] = [0.55, 0.75, 0.85]) {
  return k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uC: { value: new THREE.Vector3(...tint) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vUv;
${NOISE_GLSL}
void main(){
  vec2 p = vUv; float t = uT;
  float cell = floor(p.y * 18.0 - t * 0.7);
  float rows = step(0.55, hash12(vec2(cell, floor(p.x * 7.0)))) * step(0.3, fract(p.y * 18.0 - t * 0.7)) * step(0.52, p.y) * step(p.x, 0.62);
  float g = smoothstep(0.014, 0.0, abs(p.y - 0.24 - 0.1 * sin(p.x * 11.0 + t * 0.9) * sin(p.x * 3.0 - t * 0.31)));
  float grid = (step(0.975, fract(p.x * 10.0)) + step(0.965, fract(p.y * 8.0))) * 0.07 * step(p.y, 0.48);
  float dial = smoothstep(0.012, 0.0, abs(length(p - vec2(0.8, 0.72)) - 0.12)) * step(0.62, p.x);
  float frame = max(smoothstep(0.015, 0.0, min(p.x, 1.0 - p.x)), smoothstep(0.02, 0.0, min(p.y, 1.0 - p.y)));
  vec3 c = uC * (rows * 0.4 + g + grid + dial * 0.7 + frame * 0.35) + uC * 0.035;
  gl_FragColor = vec4(c, 1.0);
}`,
      toneMapped: false,
    }),
  )
}

/** Fluid in a glass tank: slow currents and rising bubbles (object space; y is the column's axis). */
export function fluidMat(k: Kit, tint: [number, number, number], opacity = 0.62, rise = 0.6) {
  return k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uC: { value: new THREE.Vector3(...tint) } },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uT; uniform vec3 uC; varying vec3 vP; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
void main(){
  float a = atan(vP.z, vP.x);
  float n = vnoise3(vec3(a * 2.0, vP.y * 1.2 - uT * ${rise.toFixed(2)}, uT * 0.15));
  vec2 bc = vec2(a * 9.0, vP.y * 5.0 - uT * ${(rise * 3).toFixed(2)});
  vec2 bf = fract(bc) - 0.5;
  float bub = step(0.9, hash12(floor(bc))) * smoothstep(0.22, 0.12, length(bf));
  float rim = pow(1.0 - abs(dot(vN, vV)), 2.0);
  vec3 c = uC * (0.35 + 0.5 * n) + vec3(0.7, 0.75, 0.75) * bub * 0.35 + uC * rim * 0.6;
  gl_FragColor = vec4(c, ${opacity.toFixed(2)});
}`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
}

/** A mesh for a moving group (shadow-casting unless it's a lamp or glass). */
export function part(g: G, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m)
  o.position.set(x, y, z)
  const basic = (m as THREE.MeshBasicMaterial).isMeshBasicMaterial || (m as THREE.ShaderMaterial).isShaderMaterial
  o.castShadow = !basic && !m.transparent
  o.receiveShadow = !basic
  return o
}

/** Tracks the camera's position in the chamber's local frame (through a mesh that renders, inside a moving group). */
export function camWatch(m: THREE.Object3D, group: THREE.Object3D) {
  const w = new THREE.Vector3(1e6, 0, 0)
  const local = new THREE.Vector3()
  m.onBeforeRender = (_r, _s, cam) => {
    w.setFromMatrixPosition(cam.matrixWorld)
  }
  return () => {
    const root = group.parent
    if (!root) return local.set(0, 0, 1e3)
    return root.worldToLocal(local.copy(w))
  }
}

export type HallOpts = {
  R: number // the wall's radius
  wallH: number
  bays: number
  doorHalf: number // half the door gap (rad)
  crown: number // the vault's crown height
  crownR: number
  pier?: number // pier width
  /** what lamps the piers carry */
  lamp?: THREE.Material
}
export type Hall = { piers: number[]; panels: { a: number; w: number }[]; ribTop: number; deckR: number }

/** The hall: deck, rock-footed piers, panelled wall, ribbed open vault, crown, portal. */
export function hall(k: Kit, o: HallOpts): Hall {
  const { mat } = k
  const { R, wallH, bays, doorHalf, crown, crownR } = o
  const PW = o.pier ?? 1.7
  const lampM = o.lamp ?? mat.cyan
  const step = (TAU - 2 * doorHalf) / bays
  const piers: number[] = []
  for (let i = 0; i <= bays; i++) piers.push(DOOR_A + doorHalf + i * step)
  const panels: Hall['panels'] = []
  const colH = wallH + 1.6
  // ── deck: plates over the plinth, seams between them, dust drifted against the wall ──
  const deckR = R - 0.7
  k.add(tf(cyl(deckR, deckR, 0.06, 72), 0, 0.03, 0), mat.metal, { floor: true })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU
    k.add(onRing(box(0.09, 0.012, deckR - 3.2), a + Math.PI / 2, (deckR + 3.2) / 2, 0.066), mat.dark)
  }
  for (const rr of [3.2, 9, 15]) if (rr < deckR - 1) k.add(arc(rr, 0.045, 0, TAU, 0.06, 96), mat.dark)
  // ── piers ──
  for (let i = 0; i <= bays; i++) {
    const a = piers[i]
    const door = i === 0 || i === bays
    const w = door ? PW * 1.5 : PW
    k.add(onRing(rock(w * 1.05, 1.6, w * 0.95, i * 3.7 + k.c.n), a, R + 0.3, 0.6), mat.stone, { solid: true })
    k.add(onRing(tf(rbox(w, colH, w, 0.18), 0, colH / 2, 0), a, R), mat.hull, { solid: true })
    // insulation wrap (gold foil) and the dark collar above it
    k.add(onRing(tf(rbox(w + 0.14, 1.5, w + 0.14, 0.08), 0, wallH * 0.55, 0), a, R), mat.gold)
    k.add(onRing(tf(rbox(w + 0.2, 0.5, w + 0.2, 0.06), 0, colH - 0.1, 0), a, R), mat.dark)
    // a lamp on the inner face, angled down
    k.add(onRing(tf(rbox(0.8, 0.35, 0.5, 0.06), 0, colH - 1.2, -w / 2 - 0.2, 0, -0.5), a, R), mat.dark)
    k.add(onRing(tf(box(0.6, 0.05, 0.3), 0, colH - 1.38, -w / 2 - 0.25, 0, -0.5), a, R), lampM)
  }
  // ── panels between the piers ──
  for (let i = 0; i < bays; i++) {
    const a0 = piers[i],
      a1 = piers[i + 1]
    const a = (a0 + a1) / 2
    const w = 2 * R * Math.sin((a1 - a0) / 2) - PW + 0.1
    panels.push({ a, w })
    const rr = R * Math.cos((a1 - a0) / 2) + 0.1
    k.add(onRing(tf(box(w, wallH, 0.45), 0, wallH / 2, 0), a, rr), mat.hull, { solid: true })
    // the dark base course, and stiffeners
    k.add(onRing(tf(rbox(w, 1.3, 0.8, 0.08), 0, 0.65, -0.1), a, rr), mat.dark)
    for (const y of [wallH * 0.42, wallH - 0.25]) k.add(onRing(tf(rbox(w, 0.22, 0.7, 0.05), 0, y, -0.05), a, rr), mat.metal)
    k.add(onRing(tf(box(0.25, wallH - 1.3, 0.62), 0, 0.65 + (wallH - 1.3) / 2, 0), a, rr), mat.metal)
    // regolith drifted against it
    k.add(onRing(tf(rock(w * 0.42, 0.45, 1.3, i * 5.1), 0, 0, -0.6), a, rr), mat.stone)
  }
  // ── the ring beam over the wall (and the door's lintel) ──
  k.add(arc(R, 0.4, 0, TAU, colH + 0.2, 128), mat.worn)
  k.add(arc(R - 0.45, 0.12, 0, TAU, colH - 0.35, 128), mat.dark)
  // ── ribs up to the crown, and purlins ──
  const prof = (u: number): [number, number] => [R * (1 - u) + crownR * u, colH + (crown - colH) * Math.sin((u * Math.PI) / 2)]
  for (const a of piers.slice(0, bays)) {
    const pts: [number, number, number][] = []
    for (let s = 0; s <= 14; s++) {
      const [rr, y] = prof(s / 14)
      pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr])
    }
    k.add(pipe(pts, 0.34, 28), mat.metal)
    // a flange line along the rib's back (a second, thinner member)
    k.add(pipe(pts.map(([x, y, z]) => [x * 1.012, y + 0.42, z * 1.012] as [number, number, number]), 0.12, 28), mat.dark)
  }
  for (const u of [0.42, 0.75]) {
    const [rr, y] = prof(u)
    k.add(arc(rr, 0.16, 0, TAU, y, 96), mat.worn)
  }
  // crown: a heavy ring with hanging work lamps
  k.add(arc(crownR, 0.55, 0, TAU, crown, 64), mat.worn)
  k.add(arc(crownR - 0.2, 0.2, 0, TAU, crown - 0.55, 64), mat.dark)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3
    const x = Math.cos(a) * (crownR - 0.2),
      z = Math.sin(a) * (crownR - 0.2)
    k.add(tf(cyl(0.05, 0.05, 2.2, 5), x, crown - 1.7, z), mat.dark)
    k.add(tf(cyl(0.45, 0.6, 0.5, 12), x, crown - 3, z), mat.dark)
    k.add(tf(cyl(0.5, 0.5, 0.04, 12), x, crown - 3.27, z), lampM)
  }
  // ── the portal (the door at +z): heavier jambs, a lintel with lamps, the blast door's slots ──
  const gapW = 2 * R * Math.sin(doorHalf) - PW * 1.5
  const lintelY = colH - 0.9
  k.add(tf(rbox(gapW + 2, 1.8, 1.4, 0.15), 0, lintelY, R * Math.cos(doorHalf)), mat.hull)
  k.add(tf(rbox(gapW + 2.2, 0.5, 1.6, 0.08), 0, lintelY - 1.0, R * Math.cos(doorHalf)), mat.gold)
  for (let i = 0; i < 5; i++) fixture(k, 0.5, 0.18, lampM, (g) => tf(g, (i - 2) * (gapW / 5), lintelY - 1.45, R * Math.cos(doorHalf) - 0.6, 0, Math.PI / 2))
  for (const s of [-1, 1]) {
    const x = s * (gapW / 2 + 0.35)
    k.add(tf(box(0.5, lintelY - 1.3, 1.9), x, (lintelY - 1.3) / 2, R * Math.cos(doorHalf)), mat.dark, { solid: true })
  }
  return { piers, panels, ribTop: colH, deckR }
}

/* ════════════════════════════════════════════════════════════════════════════════════════════════════════
 * 5 · LIFE SUPPORT CONTROL ROOM (Residential district, E). The world's lungs: six breathing bellows towers,
 * pleated columns in steel frames that rise and fall as they pump air for a crew that isn't here; the
 * atmospheric processors on the back wall, their fans turning; the water plant's glass tanks; pipework round
 * the walls; the control island at the centre under a ring of monitors.
 * Moment: when you come near, every bellows stops at once, holding its breath — for a few seconds.
 * ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
export const c05: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  const H = hall(k, { R, wallH: 9, bays: 10, doorHalf: 0.36, crown: k.h - 1, crownR: 4.5 })
  const scr = screenMat(k, [0.5, 0.78, 0.7])

  // ── the bellows towers ──
  const towerAs = [-1.75, -0.95, -0.25, 0.25, 0.95, 1.75].map((d) => -Math.PI / 2 + d)
  const TR = 11.2
  // the pleated bellows: one lathe, built once
  const pleat: THREE.Vector2[] = []
  const N = 26,
    PH = 0.3
  for (let i = 0; i <= N; i++) pleat.push(new THREE.Vector2(i % 2 ? 1.18 : 1.46, i * PH))
  const bellowsGeo = new THREE.LatheGeometry(pleat, 28)
  const BH = N * PH
  const bellows: { g: THREE.Group; ph: number }[] = []
  for (const [i, a] of towerAs.entries()) {
    const x = Math.cos(a) * TR,
      z = Math.sin(a) * TR
    const at = (g: G) => tf(g, x, 0, z)
    k.add(at(rock(2.9, 0.7, 2.9, i * 2.3)), mat.stone, { solid: true })
    k.add(at(tf(cyl(2.1, 2.3, 1.6, 24), 0, 0.8, 0)), mat.dark, { solid: true })
    k.add(at(tf(cyl(1.8, 2.0, 0.6, 24), 0, 1.9, 0)), mat.hull)
    k.add(at(tf(cyl(1.85, 1.85, 0.25, 24), 0, 2.25, 0)), mat.gold)
    // the frame: four posts and a head
    for (let j = 0; j < 4; j++) {
      const b = (j / 4) * TAU + Math.PI / 4
      k.add(at(tf(rbox(0.34, 14.6, 0.34, 0.06), Math.cos(b) * 1.95, 7.3, Math.sin(b) * 1.95)), mat.metal, { solid: true })
      // diagonal brace between the posts
      const b2 = b + TAU / 4
      const p0 = new THREE.Vector3(Math.cos(b) * 1.95, 3.2, Math.sin(b) * 1.95),
        p1 = new THREE.Vector3(Math.cos(b2) * 1.95, 6.2, Math.sin(b2) * 1.95)
      k.add(at(pipe([p0.toArray(), p1.toArray()] as [number, number, number][], 0.06, 2)), mat.dark)
    }
    k.add(at(tf(rbox(4.6, 1.3, 4.6, 0.2), 0, 14.4, 0)), mat.hull)
    k.add(at(tf(cyl(1.4, 1.6, 0.9, 20), 0, 13.3, 0)), mat.dark)
    k.add(at(tf(rbox(4.75, 0.35, 4.75, 0.06), 0, 15.1, 0)), mat.gold)
    // the duct from the head to the wall
    const ca = Math.atan2(z, x)
    const wx = Math.cos(ca) * (R - 0.9),
      wz = Math.sin(ca) * (R - 0.9)
    k.add(
      pipe(
        [
          [x, 15.2, z],
          [x + (wx - x) * 0.35, 17.2, z + (wz - z) * 0.35],
          [x + (wx - x) * 0.8, 15.6, z + (wz - z) * 0.8],
          [wx, 11.6, wz],
        ],
        0.55,
        24,
      ),
      mat.gold,
    )
    // gauge and status lamps on the drum
    fixture(k, 0.5, 0.3, mat.green, (g) => onRing(g, ca + Math.PI, 2.33, 1.1).translate(x, 0, z))
    // the bellows themselves, and the plate that rides on them
    const g = k.moving(new THREE.Group())
    g.position.set(x, 2.38, z)
    const bm = part(bellowsGeo, mat.dark)
    g.add(bm)
    const capWrap = new THREE.Group()
    capWrap.position.y = BH
    capWrap.add(part(cyl(1.7, 1.7, 0.35, 24), mat.hull, 0, 0.17, 0))
    capWrap.add(part(cyl(0.7, 0.9, 0.9, 16), mat.metal, 0, 0.75, 0))
    capWrap.add(part(cyl(0.22, 0.22, 3.4, 8), mat.metal, 0, 2.4, 0))
    g.add(capWrap)
    bellows.push({ g, ph: i * 1.05 })
  }

  // ── the atmospheric processors on the back wall ──
  const fans: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * 0.42
    const r = R - 3.2
    const at = (g: G) => onRing(g, a, r, 0)
    k.add(at(tf(rbox(7, 6.5, 3.6, 0.3), 0, 3.25 + 0.3, 0)), mat.hull, { solid: true })
    k.add(at(tf(rbox(7.3, 0.7, 3.9, 0.12), 0, 0.35, 0)), mat.dark, { solid: true })
    k.add(at(tf(rbox(0.35, 6.4, 3.75, 0.06), -3.4, 3.5, 0)), mat.gold)
    k.add(at(tf(rbox(0.35, 6.4, 3.75, 0.06), 3.4, 3.5, 0)), mat.gold)
    // intake: a grille of slats over a fan
    k.add(at(tf(cyl(2.25, 2.25, 0.4, 32), 0, 3.8, -1.75, 0, Math.PI / 2)), mat.dark)
    for (let j = -4; j <= 4; j++) k.add(at(tf(box(4.4 * Math.cos(Math.asin(j / 4.6)), 0.12, 0.12), 0, 3.8 + j * 0.48, -2.05)), mat.metal)
    const fan = k.moving(new THREE.Group())
    fan.add(part(cyl(0.4, 0.4, 0.3, 12), mat.metal, 0, 0, 0))
    for (let b = 0; b < 7; b++) {
      const bl = part(box(0.45, 1.85, 0.06), mat.worn)
      bl.position.set(Math.cos((b / 7) * TAU) * 1.0, Math.sin((b / 7) * TAU) * 1.0, 0)
      bl.rotation.set(0, 0.5, (b / 7) * TAU - Math.PI / 2)
      fan.add(bl)
    }
    fan.position.set(Math.cos(a) * (r - 1.85), 3.8, Math.sin(a) * (r - 1.85))
    fan.rotation.y = Math.PI / 2 - a
    fans.push(fan)
    // control panel and status lamps
    k.add(at(tf(box(1.6, 0.9, 0.05), 2.4, 1.6, -1.83)), scr)
    for (let j = 0; j < 4; j++) k.add(at(tf(box(0.16, 0.16, 0.06), -2.6 + j * 0.3, 1.5, -1.84)), j === 3 ? mat.amber : mat.green)
    // the stack up to the vault
    k.add(at(tf(cyl(1.1, 1.3, 6, 20), 1.5, 9.5, 0.6)), mat.worn)
    k.add(at(tf(cyl(1.35, 1.35, 0.4, 20), 1.5, 12.5, 0.6)), mat.dark)
  }

  // ── the water plant: glass tanks with water moving in them ──
  const water = fluidMat(k, [0.22, 0.36, 0.42], 0.55, 0.35)
  for (const a of [0.12, 0.62, Math.PI - 0.62, Math.PI - 0.12]) {
    const r = R - 3.3
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const at = (g: G) => tf(g, x, 0, z)
    k.add(at(tf(cyl(1.9, 2.1, 0.9, 28), 0, 0.45, 0)), mat.dark, { solid: true })
    k.add(at(tf(cyl(1.6, 1.6, 6.2, 36, true), 0, 4.0, 0)), mat.glass, { solid: true })
    k.add(at(tf(cyl(1.75, 1.75, 0.5, 28), 0, 1.0, 0)), mat.hull)
    k.add(at(tf(cyl(1.75, 1.6, 0.7, 28), 0, 7.4, 0)), mat.hull)
    k.add(at(tf(cyl(1.0, 1.2, 0.5, 20), 0, 8.0, 0)), mat.gold)
    for (let j = 0; j < 6; j++) {
      const b = (j / 6) * TAU
      k.add(at(tf(cyl(0.07, 0.07, 6.2, 6), Math.cos(b) * 1.66, 4.0, Math.sin(b) * 1.66)), mat.metal)
    }
    k.add(at(tf(cyl(0.3, 0.3, 6.0, 12), 0, 4.0, 0)), mat.dark) // the filter core
    for (let j = 0; j < 5; j++) k.add(at(tf(cyl(0.5, 0.5, 0.12, 14), 0, 1.8 + j * 1.15, 0)), mat.worn)
    k.add(at(tf(cyl(1.52, 1.52, 5.0, 36), 0, 3.85, 0)), water)
    // the feed up into the vault's pipe ring
    k.add(at(pipe([[0, 8.2, 0], [0, 10.4, 0], [x * 0.07, 11.2, z * 0.07]], 0.28, 8)), mat.worn)
  }
  // pipe runs round the wall at two heights (not across the door)
  for (const [y, rr, t, m] of [
    [3.1, R - 0.95, 0.24, mat.worn],
    [3.75, R - 0.95, 0.16, mat.metal],
    [11.2, R - 2.2, 0.32, mat.gold],
  ] as [number, number, number, THREE.Material][]) {
    k.add(arc(rr, t, DOOR_A + 0.45, DOOR_A + TAU - 0.45, y, 96), m)
  }
  for (let i = 0; i < 26; i++) {
    const a = DOOR_A + 0.5 + (i / 25) * (TAU - 1.0)
    k.add(onRing(tf(box(0.16, 1.4, 0.6), 0, 3.4, -0.1), a, R - 1.0), mat.dark) // pipe brackets
  }

  // ── the control island and the monitor ring overhead ──
  k.add(tf(cyl(5.2, 5.6, 0.4, 48), 0, 0.2, 0), mat.dark, { floor: true })
  k.add(tf(cyl(5.25, 5.25, 0.08, 48), 0, 0.42, 0), mat.metal, { floor: true })
  for (let i = 0; i < 7; i++) {
    const a = DOOR_A + 0.6 + (i / 6) * (TAU - 1.2)
    const at = (g: G) => onRing(g, a, 3.6, 0.4)
    k.add(at(tf(rbox(2.2, 1.0, 1.0, 0.1), 0, 0.5, 0)), mat.hull, { solid: true })
    k.add(at(tf(rbox(2.3, 0.12, 1.2, 0.04), 0, 1.06, -0.1, 0, 0.35)), mat.dark)
    k.add(at(tf(box(1.9, 0.75, 0.04), 0, 1.1, -0.15, 0, 0.35 - Math.PI / 2)), scr)
    k.add(at(tf(box(1.9, 0.9, 0.04), 0, 1.75, 0.45, 0, -0.15)), scr)
    k.add(at(tf(rbox(2.0, 1.05, 0.12, 0.04), 0, 1.75, 0.53, 0, -0.15)), mat.dark)
  }
  // overhead: a hung ring of big monitors facing out, on a truss from the crown
  const mon = k.h - 9.5
  k.add(arc(5.2, 0.22, 0, TAU, mon + 2.0, 64), mat.metal)
  for (let i = 0; i < 4; i++) {
    const b = (i / 4) * TAU + Math.PI / 4
    k.add(pipe([[Math.cos(b) * 5.2, mon + 2, Math.sin(b) * 5.2], [Math.cos(b) * 4.5, k.h - 1, Math.sin(b) * 4.5]], 0.1, 2), mat.dark)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    k.add(onRing(tf(rbox(3.4, 2.0, 0.3, 0.08), 0, mon, 0), a, 5.2), mat.dark)
    k.add(onRing(tf(box(3.1, 1.75, 0.04), 0, mon, 0.17), a, 5.2), scr)
  }
  // wall monitors on some panels
  for (const [i, p] of H.panels.entries()) {
    if (i % 3 !== 1) continue
    k.add(onRing(tf(rbox(4.2, 2.4, 0.3, 0.08), 0, 5.4, 0), p.a, R - 0.55), mat.dark)
    k.add(onRing(tf(box(3.9, 2.1, 0.04), 0, 5.4, -0.17), p.a, R - 0.55), scr)
  }

  // ── breathing; and the moment they all hold their breath ──
  let hold = 0,
    nextHold = 8,
    phase = 0
  k.onUpdate((_t, dt, near) => {
    nextHold -= dt
    if (near && nextHold < 0 && hold <= 0) {
      hold = 4.5
      nextHold = 35 + Math.random() * 25
    }
    if (hold > 0) hold -= dt
    else phase += dt
    for (const b of bellows) {
      const s = 1 + 0.13 * Math.sin(phase * 0.55 + b.ph)
      b.g.children[0].scale.y = s
      b.g.children[1].position.y = BH * s
    }
    for (const [i, f] of fans.entries()) f.rotation.z = (i ? -1 : 1) * phase * 2.4
  })
}
