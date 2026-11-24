import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder, Kit } from '../kit'

// ── Small geometry helpers shared by batch c's chambers (c14–c18) ──
export type G = THREE.BufferGeometry
/** rotate (x, z, then y) and move a geometry; returns it */
export const at = <T extends G>(g: T, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): T => {
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  if (ry) g.rotateY(ry)
  g.translate(x, y, z)
  return g
}
export const bx = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
export const cy = (rt: number, rb: number, h: number, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s)
/** place a geometry built round the origin at angle a (x = cos a, z = sin a) and radius rr: its local +x runs
 * along the wall, its −z faces the centre */
export const polar = <T extends G>(g: T, a: number, rr: number, y = 0): T => at(g, Math.cos(a) * rr, y, Math.sin(a) * rr, Math.PI / 2 - a)
/** angular distance of a from the door (+z) */
export const offDoor = (a: number) => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)))
/** narrow a geometry's top: x (and z if tz) scale linearly from 1 at its bottom to `top` at its top */
export function taper<T extends G>(g: T, top: number, tz = false): T {
  g.computeBoundingBox()
  const b = g.boundingBox!
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let v = 0; v < p.count; v++) {
    const u = (p.getY(v) - b.min.y) / Math.max(1e-6, b.max.y - b.min.y)
    const s = 1 + (top - 1) * u
    p.setX(v, p.getX(v) * s)
    if (tz) p.setZ(v, p.getZ(v) * s)
  }
  g.computeVertexNormals()
  return g
}
export const tube = (pts: THREE.Vector3[], r: number, seg = 24, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rs)
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export type ShellOpts = {
  /** wall radius, wall height, bays round the wall, door half-angle, vault apex height */
  R: number
  H: number
  n: number
  door: number
  apex: number
  lamp: THREE.Material
  /** gold-foil insulation on the wall panels' lower band */
  gold?: boolean
  /** lintel height over the door */
  lintel?: number
  /** a bay left without its wall panel (open to a sub-room or the dark) */
  skip?: (a: number) => boolean
}

/**
 * The hall's shell, in the surface's language: tapered lunar-rock buttresses, white hull panels between them
 * (gold foil on the lower band), worn-metal ribs up the buttresses' faces, lamps in dark housings, rubble at
 * their feet, a ring beam, and an open vault of dark ribs to an oculus (so the hollow's sun gets in).
 * Door gap centred on +z between two heavy jambs under a lintel.
 */
export function hallShell(k: Kit, o: ShellOpts) {
  const { mat } = k
  const { R, H, n, door, apex, lamp } = o
  const L = Math.PI * 2 - door * 2
  const angs: number[] = []
  for (let j = 0; j <= n; j++) angs.push(Math.PI / 2 + door + (j * L) / n)
  angs.forEach((a, j) => {
    const jamb = j === 0 || j === n
    const w = jamb ? 3 : 1.9
    const b = taper(bx(w, H + 0.6, 2.8), jamb ? 0.75 : 0.5)
    b.translate(0, (H + 0.6) / 2 - 0.3, 0)
    k.add(polar(b, a, R + 0.7), mat.stone, { solid: true })
    // a worn-metal rib up the inner face, a lamp in its housing
    k.add(polar(at(bx(0.55, H * 0.9, 0.35), 0, H * 0.45, -1.55), a, R + 0.7), mat.worn)
    for (const ly of [6.5, H * 0.72]) {
      k.add(polar(at(bx(1.0, 0.55, 0.75), 0, ly, -1.95), a, R + 0.7), mat.dark)
      k.add(polar(at(bx(0.75, 0.1, 0.5), 0, ly - 0.32, -2.05), a, R + 0.7), lamp)
    }
    // rubble at its foot: the rock it was set into
    for (const s of [-1, 1]) {
      const rr = 0.6 + k.rnd() * 0.9
      const rock = new THREE.IcosahedronGeometry(rr, 0)
      rock.scale(1.3, 0.6 + k.rnd() * 0.4, 1)
      k.add(polar(at(rock, s * (w / 2 + rr * 0.8), rr * 0.25, -0.4, k.rnd() * 3), a, R + 0.7), mat.stone, { solid: true })
    }
    // the vault rib
    const pts: THREE.Vector3[] = []
    for (let s = 0; s <= 10; s++) {
      const u = s / 10
      const rr = (R + 0.2) * (1 - u) + R * 0.3 * u
      const y = H + (apex - H) * Math.sin((u * Math.PI) / 2)
      pts.push(V(Math.cos(a) * rr, y, Math.sin(a) * rr))
    }
    k.add(tube(pts, 0.42, 20, 6), mat.dark)
    if (j === n) return
    // the panel to the next buttress
    const a2 = angs[j + 1]
    const mid = (a + a2) / 2
    if (o.skip?.(mid)) return
    const pw = 2 * (R + 1.2) * Math.sin((a2 - a) / 2) - 1.4
    k.add(polar(at(bx(pw, H, 0.5), 0, H / 2), mid, R + 1.3), mat.hull, { solid: true })
    for (const fy of [H * 0.36, H * 0.68, H - 0.4]) k.add(polar(at(bx(pw, 0.4, 0.3), 0, fy), mid, R + 0.95), mat.dark)
    if (o.gold) k.add(polar(at(bx(pw - 0.6, 3.2, 0.2), 0, 2.2), mid, R + 0.98), mat.gold)
    else k.add(polar(at(bx(pw - 0.6, 1.2, 0.3), 0, 0.6), mid, R + 0.95), mat.worn)
  })
  // ring beam, purlin, oculus
  const ring = new THREE.TorusGeometry(R + 0.7, 0.6, 6, 120)
  ring.rotateX(Math.PI / 2)
  ring.translate(0, H + 0.2, 0)
  k.add(ring, mat.worn)
  const um = 0.55
  const pur = new THREE.TorusGeometry((R + 0.2) * (1 - um) + R * 0.3 * um, 0.22, 5, 96)
  pur.rotateX(Math.PI / 2)
  pur.translate(0, H + (apex - H) * Math.sin((um * Math.PI) / 2), 0)
  k.add(pur, mat.dark)
  const oc = new THREE.TorusGeometry(R * 0.3, 0.55, 6, 64)
  oc.rotateX(Math.PI / 2)
  oc.translate(0, apex, 0)
  k.add(oc, mat.worn)
  // the lintel over the door
  const ly = o.lintel ?? Math.min(H - 1.5, 11)
  const lw = 2 * (R + 0.7) * Math.sin(door) + 1
  k.add(at(bx(lw, 2.4, 3), 0, ly + 1.2, R + 0.7), mat.worn)
  k.add(at(bx(lw - 1, 0.9, 0.3), 0, ly + 0.6, R - 0.9), mat.hull)
  k.add(at(bx(lw, H - ly - 2.2, 0.6), 0, (H + ly + 2.4) / 2, R + 1.3), mat.hull)
  // deck plating over the plinth
  k.add(at(new THREE.CylinderGeometry(R + 0.2, R + 0.6, 0.08, 96), 0, 0.04, 0), mat.metal, { floor: true })
}

/** a small screen material: lines of data, a sweep, a frame (tint = the readout's colour) */
export function screenMat(k: Kit, tint: [number, number, number], sweep = false) {
  return k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main(){
  vec2 p = vUv;
  vec3 tint = vec3(${tint.map((x) => x.toFixed(2)).join(',')});
  float rows = step(0.6, hash12(vec2(floor(p.y * 14.0 - uT * 0.7), floor(p.x * 6.0)))) * step(0.25, fract(p.y * 14.0 - uT * 0.7)) * step(p.x, 0.48);
  float frame = max(smoothstep(0.02, 0.0, min(p.x, 1.0 - p.x)), smoothstep(0.035, 0.0, min(p.y, 1.0 - p.y)));
  vec2 q = (p - vec2(0.74, 0.5)) * vec2(1.6, 1.0);
  float d = length(q);
  float ring = smoothstep(0.012, 0.0, abs(fract(d * 6.0) - 0.5) - 0.46) * step(d, 0.42);
  float ang = atan(q.y, q.x);
  float sw = ${sweep ? 'pow(fract((ang / 6.28318) + uT * 0.25), 6.0) * step(d, 0.42)' : '0.0'};
  vec3 c = tint * (rows * 0.45 + frame * 0.5 + ring * 0.35 + sw * 0.8);
  gl_FragColor = vec4(c + tint * 0.03, 1.0);
}`,
      toneMapped: false,
    }),
  )
}

/**
 * 14 · WEAPONS CONTROL CENTRE (Military District; restricted). An armoured drum of rock and plate under red
 * lamps. In the middle, on a dais behind a parapet, the targeting sphere: a gimballed armature of white and
 * dark hardware round a holographic globe — the only target the grid holds: Earth, small and blue, inside a
 * red reticle. A ring of defence consoles faces it; turrets on brackets up the walls slowly track it.
 * Bollards and a raised boom at the door, the blast door hanging open in its housing above.
 * Moment: when you're near, now and then every turret swings round, together, to the door you came in by,
 * holds there, and goes back to Earth.
 */
export const c14: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 2.5
  const H = 15
  hallShell(k, { R, H, n: 11, door: 0.42, apex: k.h - 1, lamp: mat.red, lintel: 10 })
  // the blast door, raised in its housing over the door (bottom edge at 10 m)
  {
    const dw = 2 * R * Math.sin(0.42) - 1
    k.add(at(bx(dw, 3.6, 1.0), 0, 13.4, R + 2.2), mat.dark)
    for (let i = -4; i <= 4; i++) k.add(at(bx(0.3, 3.4, 0.25), (i * dw) / 9, 13.4, R + 1.6), mat.worn)
    for (const s of [-1, 1]) k.add(at(bx(0.9, 14, 0.9), (s * (dw + 1)) / 2, 7, R + 2.2), mat.worn, { solid: true })
  }
  // ── Barriers at the door: two rows of bollards (red caps), a raised boom ──
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = R - 2 - i * 2.6
      k.add(at(cy(0.35, 0.42, 1.2, 10), s * 6, 0.6, z), mat.dark, { solid: true })
      k.add(at(cy(0.3, 0.3, 0.12, 10), s * 6, 1.26, z), mat.red)
    }
  }
  k.add(at(bx(1.2, 1.6, 1.2), 6.9, 0.8, R - 4.2), mat.hull, { solid: true })
  k.add(at(bx(0.3, 9, 0.3), 6.9, 1.4 + 4.3, R - 4.2, 0, 0, 0.12), mat.hull)
  k.add(at(bx(0.36, 0.5, 0.36), 6.9 - 0.55, 1.4 + 8.8, R - 4.2, 0, 0, 0.12), mat.red)
  // jersey blocks along the inner walls (stone, chamfered)
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + 0.75 + i * 0.5
    if (offDoor(a) < 0.7) continue
    k.add(polar(at(taper(bx(3.2, 1.1, 0.9), 0.95, true), 0, 0.55, 0), a, R - 3.2), mat.stone, { solid: true })
  }
  // ── The dais and its parapet (open toward the door) ──
  k.add(at(cy(4.6, 5.2, 0.9, 48), 0, 0.45, 0), mat.stone, { solid: true })
  k.add(at(cy(4.0, 4.0, 0.12, 48), 0, 0.96, 0), mat.dark)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.PI / 14
    if (offDoor(a) < 0.55) continue
    k.add(polar(at(bx(3.2, 1.3, 0.5), 0, 0.65, 0), a, 8.4), mat.worn, { solid: true })
    k.add(polar(at(bx(3.2, 0.12, 0.62), 0, 1.36, 0), a, 8.4), mat.dark)
  }
  // ── The targeting sphere: two supports, a gimballed armature, the projector ──
  const C = 8.5 // its centre's height
  for (const s of [-1, 1]) {
    const arm = at(taper(bx(0.9, C, 1.3), 0.7, true), s * 4.6, C / 2 + 0.9, 0)
    k.add(arm, mat.dark, { solid: true })
    k.add(at(cy(0.7, 0.7, 1.2, 16), s * 4.4, C + 0.9, 0, 0, 0, Math.PI / 2), mat.worn)
    k.add(at(bx(0.2, C * 0.7, 1.32), s * 4.62, C * 0.4, 0), mat.hull)
  }
  k.add(at(cy(0.9, 1.4, 1.6, 16), 0, 1.7, 0), mat.dark)
  k.add(at(cy(0.6, 0.6, 0.15, 16), 0, 2.55, 0), mat.cyan)
  const sphere = k.moving(new THREE.Group())
  sphere.position.set(0, C + 0.9, 0)
  const outer = new THREE.Group() // turns about x (between the supports)
  sphere.add(outer)
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.22, 8, 96), mat.hull)
  outer.add(outerRing)
  const inner = new THREE.Group() // turns about y inside it
  outer.add(inner)
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.16, 8, 96), mat.dark)
  inner.add(innerRing)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const node = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.5), mat.gold)
    node.position.set(Math.cos(a) * 3.55, Math.sin(a) * 3.55, 0)
    node.rotation.z = a
    inner.add(node)
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.14), mat.red)
    lamp.position.set(Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0)
    inner.add(lamp)
  }
  // the grid: a faint holographic sphere
  const gridMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
  vec3 d = normalize(vP);
  float lat = asin(d.y), lon = atan(d.z, d.x) + uT * 0.05;
  float g = max(smoothstep(0.04, 0.0, abs(fract(lat * 9.0 / 3.14159) - 0.5) - 0.46), smoothstep(0.04, 0.0, abs(fract(lon * 18.0 / 6.28318) - 0.5) - 0.46));
  float rim = pow(1.0 - abs(dot(vN, vV)), 3.0);
  gl_FragColor = vec4(vec3(0.5, 0.75, 1.0) * (g * 0.16 + rim * 0.12), 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  )
  sphere.add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 48, 32), gridMat))
  // Earth: small, blue, turning
  const earthMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
void main(){
  vec3 d = normalize(vP);
  float land = smoothstep(0.52, 0.56, vnoise3(d * 2.4) * 0.65 + vnoise3(d * 5.0) * 0.35);
  float cloud = smoothstep(0.55, 0.75, vnoise3(d * 4.0 + vec3(uT * 0.02, 0.0, 0.0)));
  float rim = pow(1.0 - abs(dot(vN, vV)), 2.2);
  vec3 c = mix(vec3(0.08, 0.3, 0.85), vec3(0.25, 0.5, 0.3), land) * 0.9 + vec3(0.8) * cloud * 0.5 + vec3(0.3, 0.6, 1.4) * rim;
  gl_FragColor = vec4(c, 0.9);
}`,
      transparent: true,
      toneMapped: false,
    }),
  )
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1.15, 48, 32), earthMat)
  sphere.add(earth)
  // the reticle round it: a red ring, four ticks, a lead marker
  const ret = new THREE.Group()
  sphere.add(ret)
  ret.add(new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.025, 4, 96), mat.red))
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), mat.red)
    const a = (i / 4) * Math.PI * 2
    t.position.set(Math.cos(a) * 2.0, Math.sin(a) * 2.0, 0)
    t.rotation.z = a
    ret.add(t)
  }
  const lead = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 4, 32), mat.red)
  lead.position.set(1.15, 0.5, 0)
  ret.add(lead)
  // ── The defence consoles: a ring facing the sphere ──
  const scr = screenMat(k, [1.6, 0.35, 0.25], true)
  for (let i = 0; i < 9; i++) {
    const a = Math.PI / 2 + 0.85 + i * 0.57
    if (offDoor(a) < 0.7) continue
    const rr = 11.5
    k.add(polar(at(bx(2.6, 1.3, 1.1), 0, 0.65, 0), a, rr), mat.dark, { solid: true })
    k.add(polar(at(bx(2.8, 0.18, 1.5), 0, 1.45, -0.1, 0, 0.35), a, rr), mat.hull)
    k.add(polar(at(bx(2.6, 1.3, 0.2), 0, 2.4, 0.45, 0, -0.2), a, rr), mat.hull)
    k.add(polar(at(new THREE.PlaneGeometry(2.3, 1.05), 0, 2.4, 0.33, Math.PI, 0.2), a, rr), scr)
    k.add(polar(at(bx(0.12, 0.12, 0.05), -1.1, 1.56, -0.75), a, rr), mat.red)
    // a seat for a 2.7 m operator
    k.add(polar(at(cy(0.25, 0.4, 1.0, 8), 0, 0.5, -1.9), a, rr), mat.dark)
    k.add(polar(at(bx(1.1, 0.2, 1.0), 0, 1.1, -1.9), a, rr), mat.worn)
    k.add(polar(at(bx(1.1, 1.5, 0.2), 0, 1.9, -2.4, 0, -0.15), a, rr), mat.worn)
  }
  // ── The turrets on their wall brackets ──
  type Turret = { yaw: THREE.Group; pitch: THREE.Group; p: THREE.Vector3 }
  const turrets: Turret[] = []
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + 0.9 + i * ((Math.PI * 2 - 1.8) / 5)
    const rr = R - 1.6
    const y = 9 + (i % 2) * 2.5
    // the bracket
    k.add(polar(at(bx(2.2, 0.5, 2.4), 0, y - 0.9, 0.6), a, rr), mat.dark)
    k.add(polar(at(bx(0.5, 2.6, 0.5), 0, y - 2.2, 1.6, 0, -0.5), a, rr), mat.worn)
    const p = V(Math.cos(a) * rr, y, Math.sin(a) * rr)
    const yaw = k.moving(new THREE.Group())
    yaw.position.copy(p)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.6, 16), mat.dark)
    base.position.y = -0.4
    yaw.add(base)
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.3, 1.3), mat.hull)
      cheek.position.set(s * 0.85, 0.3, 0)
      yaw.add(cheek)
    }
    const pitch = new THREE.Group()
    pitch.position.y = 0.45
    yaw.add(pitch)
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.9), mat.hull)
    pitch.add(body)
    const foil = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.5, 1.0), mat.gold)
    foil.position.set(0, 0.05, -0.4)
    pitch.add(foil)
    for (const s of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.8, 10), mat.dark)
      bar.rotation.x = Math.PI / 2
      bar.position.set(s * 0.32, -0.1, 2.2)
      pitch.add(bar)
    }
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), mat.red)
    eye.position.set(0, 0.3, 0.96)
    pitch.add(eye)
    turrets.push({ yaw, pitch, p })
  }
  // a turning red beacon over the door
  const beacon = k.moving(new THREE.Group())
  beacon.position.set(0, 10.2, R - 1.2)
  beacon.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.35, 12), mat.red))
  const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.4, 12, 1, true, 0, Math.PI * 1.2), mat.dark)
  beacon.add(shutter)

  const tgt = new THREE.Vector3()
  const doorP = V(0, 2.5, R + 10)
  let next = 14,
    hold = 0
  k.onUpdate((t, dt, near) => {
    earth.rotation.y = t * 0.12
    outer.rotation.x = Math.sin(t * 0.11) * 0.5
    inner.rotation.y = t * 0.09
    ret.rotation.z = t * 0.3
    lead.position.set(Math.cos(t * 0.6) * 1.2, Math.sin(t * 0.6) * 0.7, 0)
    shutter.rotation.y = t * 3
    // the turrets: on Earth (scanning a little), or — the moment — on the door
    next -= dt
    if (near && next < 0) {
      hold = 6
      next = 30 + Math.random() * 35
    }
    hold = Math.max(0, hold - dt)
    turrets.forEach((tu, i) => {
      if (hold > 0) tgt.copy(doorP)
      else tgt.set(Math.sin(t * 0.13 + i) * 1.2, C + 0.9 + Math.sin(t * 0.17 + i * 2) * 0.8, Math.cos(t * 0.11 + i) * 1.2)
      const dx = tgt.x - tu.p.x,
        dy = tgt.y - tu.p.y,
        dz = tgt.z - tu.p.z
      const yaw = Math.atan2(dx, dz),
        pit = -Math.atan2(dy, Math.hypot(dx, dz))
      const rate = Math.min(1, dt * (hold > 0 ? 2.2 : 0.8))
      let dYaw = yaw - tu.yaw.rotation.y
      dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw))
      tu.yaw.rotation.y += dYaw * rate
      tu.pitch.rotation.x += (pit - tu.pitch.rotation.x) * rate
    })
  })
}
