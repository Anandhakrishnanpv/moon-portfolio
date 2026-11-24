import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder } from '../kit'

/**
 * 12 · EARTH SURVEILLANCE CENTRE (Observation District). The narrative heart of the near side: Earth, live,
 * ten metres across, turning over a lit dais in a ring of consoles; behind it, the archive — a wall of
 * glowing slabs, one for every age they watched, going back before there were people.
 *
 * Architecture: a ring of fluted black-stone monoliths leaning in (the walls), dark metal panels between
 * them, ribs arching up to an open oculus. The door faces the plaza (+z); the archive is the back (−z).
 * Moment: when you come near, Earth's night side shows its cities — then, for a heartbeat, one of them
 * flares red and is gone.
 */
export const c12: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1.5 // the wall's ring
  const COLS = 14
  const DOOR = 0.55 // rad: the gap left at +z for the door
  // ── The monoliths and the panels between them ──
  for (let i = 0; i < COLS; i++) {
    const a = (i / COLS) * Math.PI * 2 + Math.PI / 2 // (a = π/2 is +z)
    const off = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)))
    if (off < DOOR) continue
    const h = 17 + k.rnd() * 4
    const col = new THREE.CylinderGeometry(0.9, 1.5, h, 10, 6)
    // fluting and a lean inward
    const p = col.getAttribute('position') as THREE.BufferAttribute
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v),
        y = p.getY(v),
        z = p.getZ(v)
      const ang = Math.atan2(z, x)
      const f = 1 + 0.08 * Math.cos(ang * 10)
      p.setXYZ(v, x * f, y, z * f)
    }
    col.computeVertexNormals()
    col.translate(0, h / 2, 0)
    col.rotateZ(0.07) // lean (toward the centre once placed)
    col.rotateY(-a)
    col.translate(Math.cos(a) * R, 0, Math.sin(a) * R)
    k.add(col, mat.stone, { solid: true })
    // a seam of light up its inner face
    const seam = new THREE.BoxGeometry(0.06, h * 0.8, 0.06)
    seam.translate(-1.0, h * 0.42, 0)
    seam.rotateZ(0.07)
    seam.rotateY(-a)
    seam.translate(Math.cos(a) * R, 0, Math.sin(a) * R)
    k.add(seam, mat.cyan)
    // the panel to the next monolith (if that one isn't the door gap)
    const a2 = ((i + 1) / COLS) * Math.PI * 2 + Math.PI / 2
    const off2 = Math.abs(Math.atan2(Math.sin(a2 - Math.PI / 2), Math.cos(a2 - Math.PI / 2)))
    if (off2 < DOOR) continue
    const mid = (a + a2) / 2
    const w = 2 * R * Math.sin((a2 - a) / 2) - 2.4
    const panel = new THREE.BoxGeometry(w, 11, 0.5)
    panel.translate(0, 5.5, 0)
    panel.rotateY(-mid + Math.PI / 2)
    panel.translate(Math.cos(mid) * (R + 0.4), 0, Math.sin(mid) * (R + 0.4))
    k.add(panel, mat.metal, { solid: true })
  }
  // ── The ribs up to the oculus ──
  const top = k.h - 4
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    const pts: THREE.Vector3[] = []
    for (let s = 0; s <= 16; s++) {
      const u = s / 16
      const rr = R * (1 - u) + 5 * u
      const y = 16 + (top - 16) * Math.sin((u * Math.PI) / 2)
      pts.push(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr))
    }
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.35, 6), mat.metal)
  }
  const oculus = new THREE.TorusGeometry(5, 0.45, 8, 64)
  oculus.rotateX(Math.PI / 2)
  oculus.translate(0, top, 0)
  k.add(oculus, mat.worn)
  const ocLight = new THREE.TorusGeometry(4.6, 0.08, 6, 64)
  ocLight.rotateX(Math.PI / 2)
  ocLight.translate(0, top - 0.3, 0)
  k.add(ocLight, mat.cyan)

  // ── The dais, its lit rings, the consoles ──
  const dais = new THREE.CylinderGeometry(6, 6.6, 1.2, 64)
  dais.translate(0, 0.6, 0)
  k.add(dais, mat.stone, { solid: true })
  for (const [rr, y] of [
    [6.05, 1.2],
    [8.5, 0.03],
    [13.5, 0.03],
  ]) {
    const t = new THREE.TorusGeometry(rr, 0.07, 6, 128)
    t.rotateX(Math.PI / 2)
    t.translate(0, y, 0)
    k.add(t, rr < 7 ? mat.cyan : mat.cyanDim)
  }
  const screenMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main(){
  vec2 p = vUv;
  float rows = step(0.55, hash12(vec2(floor(p.y * 16.0 - uT * 1.5), floor(p.x * 7.0)))) * step(0.2, fract(p.y * 16.0 - uT * 1.5));
  float graph = smoothstep(0.015, 0.0, abs(p.y - 0.3 - 0.15 * sin(p.x * 14.0 + uT * 0.8)));
  float frame = max(smoothstep(0.02, 0.0, min(p.x, 1.0 - p.x)), smoothstep(0.03, 0.0, min(p.y, 1.0 - p.y)));
  vec3 c = vec3(0.3, 1.4, 1.9) * (rows * 0.35 * step(0.45, p.y) + graph + frame * 0.6);
  gl_FragColor = vec4(c + vec3(0.01, 0.03, 0.04), 1.0);
}`,
      toneMapped: false,
    }),
  )
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6 + Math.PI / 2
    const g = new THREE.Group()
    g.position.set(Math.cos(a) * 10, 0, Math.sin(a) * 10)
    g.lookAt(0, 0, 0)
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.1, 6), mat.metal)
    ped.position.y = 0.55
    g.add(ped)
    const topM = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.0), mat.worn)
    topM.position.set(0, 1.15, 0)
    topM.rotation.x = 0.5
    g.add(topM)
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), screenMat)
    scr.position.set(0, 1.21, 0.03)
    scr.rotation.x = 0.5 - Math.PI / 2
    g.add(scr)
    k.moving(g)
    k.solidGroup(ped)
  }

  // ── The archive: the back wall's tiers of slabs ──
  {
    const slabs: THREE.BufferGeometry[] = [],
      lit: THREE.BufferGeometry[] = []
    for (let row = 0; row < 5; row++)
      for (let j = -9; j <= 9; j++) {
        const a = -Math.PI / 2 + j * 0.075 // (centred on −z)
        const rr = R - 2.2
        const g = new THREE.BoxGeometry(1.1, 1.7, 0.25)
        g.translate(0, 2 + row * 2.1, 0)
        g.rotateY(-a + Math.PI / 2)
        g.translate(Math.cos(a) * rr, 0, Math.sin(a) * rr)
        ;(k.rnd() < 0.22 ? lit : slabs).push(g)
      }
    for (const g of slabs) k.add(g, mat.cyanDim)
    for (const g of lit) k.add(g, mat.cyan)
    const shelf = new THREE.CylinderGeometry(R - 1.6, R - 1.6, 11, 48, 1, true, Math.PI - 0.75, 1.5)
    shelf.translate(0, 6.5, 0)
    k.add(shelf, mat.metal)
  }

  // ── Earth: the hologram, turning; its cities on the night side; satellites ──
  const earthMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uFlare: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV;
void main(){ vN = normalize(normalMatrix * normal); vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uT; uniform float uFlare; varying vec3 vN; varying vec3 vP; varying vec3 vV;
${NOISE_GLSL}
void main(){
  vec3 d = normalize(vP);
  float land = smoothstep(0.52, 0.56, vnoise3(d * 2.2) * 0.65 + vnoise3(d * 5.0) * 0.35);
  float lat = asin(d.y), lon = atan(d.z, d.x);
  float grid = max(smoothstep(0.03, 0.0, abs(fract(lat * 6.0 / 3.14159) - 0.5) - 0.47), smoothstep(0.03, 0.0, abs(fract(lon * 12.0 / 6.28318) - 0.5) - 0.47));
  float rim = pow(1.0 - abs(dot(vN, vV)), 2.5);
  float night = smoothstep(0.1, -0.3, dot(d, normalize(vec3(1.0, 0.2, 0.3))));
  float cities = land * night * step(0.86, hash13(floor(d * 60.0))) ;
  vec3 c = vec3(0.12, 0.55, 0.8) * (0.12 + land * 0.55) + vec3(0.3, 1.2, 1.6) * (grid * 0.25 + rim * 0.9)
         + vec3(2.0, 1.4, 0.6) * cities * 1.4;
  // the flare: one city burning red, for a heartbeat
  c += vec3(3.0, 0.2, 0.15) * uFlare * smoothstep(0.08, 0.0, length(d - normalize(vec3(0.5, 0.35, -0.8))));
  gl_FragColor = vec4(c, 0.55 + rim * 0.45);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  const holo = k.moving(new THREE.Group())
  holo.position.set(0, 10.5, 0)
  const earth = new THREE.Mesh(new THREE.SphereGeometry(5, 64, 48), earthMat)
  holo.add(earth)
  // projection beam from the dais
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 1.2, 8.6, 48, 1, true),
    k.own(
      new THREE.ShaderMaterial({
        vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float c = pow(abs(dot(vN, vV)), 1.5); float f = smoothstep(-4.3, 4.3, vY); gl_FragColor = vec4(vec3(0.2, 0.9, 1.2) * c * (0.06 + 0.06 * f), 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    ),
  )
  beam.position.y = -4.3
  holo.add(beam)
  const orbits: { m: THREE.Object3D; s: number; tilt: number }[] = []
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.4 + i * 0.9, 0.025, 4, 128), mat.cyan)
    ring.rotation.set(Math.PI / 2 + 0.3 * (i - 1), 0.4 * i, 0)
    holo.add(ring)
    const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), mat.white)
    holo.add(sat)
    orbits.push({ m: sat, s: 0.35 + i * 0.17, tilt: 0.3 * (i - 1) })
  }
  let flareAt = 6,
    flare = 0
  k.onUpdate((t, dt, near) => {
    earth.rotation.y = t * 0.06
    orbits.forEach((o, i) => {
      const a = t * o.s + i * 2
      const rr = 6.4 + i * 0.9
      o.m.position.set(Math.cos(a) * rr, Math.sin(a) * rr * Math.sin(o.tilt), Math.sin(a) * rr * Math.cos(o.tilt))
    })
    // the flare: now and then, when you're there to see it
    flareAt -= dt
    if (near && flareAt < 0) {
      flare = 1
      flareAt = 25 + Math.random() * 30
    }
    flare = Math.max(0, flare - dt * 1.6)
    earthMat.uniforms.uFlare.value = flare
  })
}
