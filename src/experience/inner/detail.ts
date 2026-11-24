import * as THREE from 'three'
import type { Kit } from './kit'
import { glyphMaterial, inscribe, WRITTEN } from './glyphs'
import { mergeKids } from './horizon'
import { LAMPS, paletteAt, setLamp } from './surface'

/**
 * What every chamber has besides its own architecture: the service deck round its plinth (railing, conduit,
 * power units, turning fans, tanks, masts with a searching dish, ladders), the lamps that light it inside
 * (surface.ts lamp pools), its inscriptions (glyphs.ts), and what moves — the inscribed rings overhead, two
 * maintenance drones, dust in the light, steam from the vents.
 */
const TAU = Math.PI * 2
const DOOR = Math.PI / 2
/** g, built facing +z, stood at bearing `a`, `rr` out (its +z outward). */
const polar = (g: THREE.BufferGeometry, a: number, rr: number, y = 0) => g.rotateY(Math.PI / 2 - a).translate(Math.cos(a) * rr, y, Math.sin(a) * rr)
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
/** Chambers whose centre is full to the roof: no rings hung over it. */
const NO_RINGS = new Set(['shield', 'core', 'navigation', 'engine', 'hangar', 'shuttle', 'heart', 'cryo', 'surveillance', 'comms'])

export function dressChamber(k: Kit, f: { origin: THREE.Vector3; x: THREE.Vector3; up: THREE.Vector3; z: THREE.Vector3 }) {
  const { mat, rnd } = k
  const scheme = paletteAt(k.c.rho, k.c.theta)
  const light = new THREE.Vector3(...scheme[2])
  const world = (v: THREE.Vector3) => f.origin.clone().addScaledVector(f.x, v.x).addScaledVector(f.up, v.y).addScaledVector(f.z, v.z)
  const glyph = k.own(glyphMaterial(k.uT, light))
  const text = WRITTEN[k.c.key] ?? ''
  const heart = k.c.key === 'heart'

  // ── The lamps: six standing lights inside, warm or cool against the district's paint ──
  for (let i = 0; i < LAMPS; i++) {
    const a = DOOR + 0.62 + (i * (TAU - 1.24)) / (LAMPS - 1)
    const rr = heart ? 15 : k.r - 3.4
    const h = heart ? -22 : 5.4
    if (!heart) {
      k.add(polar(box(0.5, 0.35, 0.5, 0, 0.17, 0), a, rr), mat.dark)
      k.add(polar(box(0.14, 5.2, 0.14, 0, 2.8, 0), a, rr), mat.metal)
      k.add(polar(box(0.22, 0.6, 0.22, 0, 1.2, 0), a, rr), mat.gold)
      k.add(polar(box(0.5, 0.95, 0.4, 0, 5.4, -0.05), a, rr), mat.dark)
      for (let j = 0; j < 4; j++) k.add(polar(box(0.56, 0.05, 0.46, 0, 5.05 + j * 0.23, -0.05), a, rr), mat.worn)
      k.add(polar(box(0.34, 0.7, 0.04, 0, 5.4, -0.27), a, rr), scheme[2][0] > scheme[2][2] + 0.15 ? mat.amber : mat.cyan)
    }
    const c = 3.4
    setLamp(k.c.n, i, world(new THREE.Vector3(Math.cos(a) * (rr - 0.7), h, Math.sin(a) * (rr - 0.7))), heart ? 20 : 17, [scheme[2][0] * c, scheme[2][1] * c, scheme[2][2] * c])
  }

  // ── The inscription overhead: two ring halves, turning against each other ──
  if (!NO_RINGS.has(k.c.key) && text) {
    const ringR = k.r * 0.46
    const y = Math.min(k.h * 0.62, k.h - 7)
    const halves = [0, 1].map((s) => {
      const g = k.moving(new THREE.Group())
      const rr = ringR - s * 1.1
      g.position.y = y + s * 1.3
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 1.0, 72, 1, true), mat.dark)
      ;(band.material as THREE.Material).side = THREE.DoubleSide
      g.add(band)
      for (const yy of [-0.52, 0.52]) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.09, 8, 96), mat.gold)
        t.rotation.x = Math.PI / 2
        t.position.y = yy
        g.add(t)
      }
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * TAU
        const b = new THREE.Mesh(box(0.22, 1.3, 0.3), mat.metal)
        b.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr)
        b.rotation.y = Math.PI / 2 - a
        g.add(b)
      }
      const line = `${text} `
      const times = Math.max(1, Math.round((rr * TAU) / (line.length * 0.8)))
      const full = line.repeat(times)
      // (read from below and inside)
      const m = new THREE.Mesh(
        inscribe(full, Math.min(0.85, ((rr * TAU) / full.length) * 1.05), (i, n) => {
          const a = DOOR + (i / n) * TAU
          return new THREE.Matrix4().makeRotationY(-Math.PI / 2 - a).setPosition(Math.cos(a) * (rr - 0.06), 0, Math.sin(a) * (rr - 0.06))
        }),
        glyph,
      )
      m.renderOrder = 2
      g.add(m)
      mergeKids(g)
      return g
    })
    k.onUpdate((t, _dt, _near, d) => {
      halves[0].visible = halves[1].visible = d < 85
      if (d >= 85) return
      halves[0].rotation.y = t * 0.035
      halves[1].rotation.y = -t * 0.05
      halves[0].position.y = y + Math.sin(t * 0.4) * 0.12
    })
  }
  if (heart) {
    // round the pit's lid: the last thing written
    const m = k.moving(new THREE.Mesh(inscribe(`${text} `.repeat(2), 1.0, (i, n) => {
      const a = (i / n) * TAU
      return new THREE.Matrix4().makeBasis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), new THREE.Vector3(0, 1, 0)).setPosition(Math.cos(a) * 21.4, 0.18, Math.sin(a) * 21.4)
    }), glyph))
    m.renderOrder = 2
    return
  }

  // ── The door: two written stones at the ramp's foot, and a line cut into the threshold ──
  {
    const th = k.moving(new THREE.Mesh(inscribe(text, Math.min(0.62, 8.6 / text.length), (i, n) => new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(((i + 0.5) / n - 0.5) * 8.6, 0.1, k.r + 1.2)), glyph))
    th.renderOrder = 2
  }

  // ── Two maintenance drones ──
  const drones = [0, 1].map((i) => {
    const g = k.moving(new THREE.Group())
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14).scale(1, 0.7, 1), mat.hull))
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 8, 28).rotateX(Math.PI / 2), mat.gold))
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), scheme[2][0] > scheme[2][2] ? mat.amber : mat.cyan)
    eye.position.set(0, -0.02, 0.28)
    g.add(eye)
    const rotor = new THREE.Group()
    for (let j = 0; j < 3; j++) {
      const b = new THREE.Mesh(box(0.8, 0.02, 0.09), mat.dark)
      b.rotation.y = (j / 3) * Math.PI
      rotor.add(b)
    }
    rotor.position.y = 0.3
    mergeKids(rotor)
    mergeKids(g)
    g.add(rotor)
    const arm = new THREE.Mesh(box(0.05, 0.4, 0.05, 0, -0.35, 0.1), mat.metal)
    g.add(arm)
    return { g, rotor, arm, ph: i * Math.PI + rnd() * 6, w: 0.13 + rnd() * 0.06 }
  })
  const V = new THREE.Vector3()

  // ── Dust in the lamplight, steam from the relief valves ──
  const pts = (n: number, put: (i: number) => [number, number, number], steam: boolean) => {
    const pos = new Float32Array(n * 3),
      seed = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      pos.set(put(i), i * 3)
      seed[i] = rnd()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const m = k.own(
      new THREE.ShaderMaterial({
        uniforms: { uT: k.uT, uLight: { value: light } },
        vertexShader: steam
          ? `attribute float aSeed; uniform float uT; varying float vA; void main(){ float l = fract(uT * 0.22 + aSeed); float burst = smoothstep(0.1, 0.5, sin(uT * 0.5 + floor(position.x * 3.0))); vec3 p = position + vec3(sin(aSeed * 40.0 + uT) * l * 0.5, l * 2.6, cos(aSeed * 57.0 + uT * 0.8) * l * 0.5); vA = (1.0 - l) * smoothstep(0.0, 0.1, l) * 0.16 * burst; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(90.0, (0.25 + l * 1.1) * 700.0 / -mv.z); }`
          : `attribute float aSeed; uniform float uT; varying float vA; void main(){ vec3 p = position + vec3(sin(uT * 0.11 + aSeed * 60.0), sin(uT * 0.07 + aSeed * 31.0) * 0.8, cos(uT * 0.09 + aSeed * 47.0)) * 1.2; vA = 0.2 + 0.3 * sin(uT * 0.6 + aSeed * 90.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); vA *= smoothstep(34.0, 12.0, -mv.z) * smoothstep(0.6, 2.5, -mv.z); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(22.0 / -mv.z, 1.0, 5.0); }`,
        fragmentShader: `uniform vec3 uLight; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(${steam ? 'vec3(0.7, 0.74, 0.8)' : 'uLight'}, vA * smoothstep(0.5, ${steam ? '0.0' : '0.15'}, d)); }`,
        transparent: true,
        depthWrite: false,
      }),
    )
    const p = k.moving(new THREE.Points(g, m))
    p.frustumCulled = false
    return p
  }
  const dust = pts(140, () => {
    const a = rnd() * TAU,
      rr = Math.sqrt(rnd()) * (k.r - 3)
    return [Math.cos(a) * rr, 0.6 + rnd() * Math.min(10, k.h * 0.5), Math.sin(a) * rr]
  }, false)

  k.onUpdate((t, _dt, near) => {
    dust.visible = near
    for (const d of drones) {
      d.g.visible = near
      if (!near) continue
      // (slow rounds at two thirds out, stopping now and then to look at something)
      const s = t * d.w + d.ph
      const a = s + Math.sin(s * 3) * 0.28
      const rr = k.r * (0.6 + 0.08 * Math.sin(s * 2.3))
      const y = 3.4 + Math.sin(s * 1.7) * 1.1 + Math.sin(t * 1.9 + d.ph) * 0.08
      V.copy(d.g.position)
      d.g.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr)
      const dx = d.g.position.x - V.x,
        dz = d.g.position.z - V.z
      if (dx * dx + dz * dz > 1e-6) d.g.rotation.y = Math.atan2(dx, dz)
      d.g.rotation.z = Math.sin(t * 1.3 + d.ph) * 0.07
      d.rotor.rotation.y = t * 21
      d.arm.rotation.x = Math.sin(t * 2.2 + d.ph) * 0.5
    }
  })
}
