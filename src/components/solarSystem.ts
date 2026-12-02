import * as THREE from 'three'
import { asset } from '../utils/asset'

/**
 * The desktop work page's sky (components/PortraitSite.tsx, wide): the whole solar system in 3D — the Sun, the eight
 * planets and our Moon, each at its real place along its orbit today (mean longitudes from the J2000 elements: no
 * library), distances and sizes compressed so it all fits and reads. A camera flies one shot per section of the
 * page: each body framed on the right, lit from the side, its marked place turned to face you; between sections it
 * flies on to the next (the one left behind sliding past), and at the end it pulls up and out over the whole system,
 * the orbits drawn in and the planets sweeping round them in a time-lapse (Kepler's third law: the inner ones fast).
 * Maps: the Moon — NASA (LROC/LOLA); the rest — Solar System Scope, CC BY 4.0, from NASA data.
 */

type Spec = {
  id: string
  tex: string
  /** radius, scene units */
  r: number
  /** orbit radius from the Sun (the Moon: from the Earth), scene units */
  a: number
  /** mean longitude at J2000 and its daily rate, degrees; orbital inclination, degrees */
  L0: number
  n: number
  inc: number
  spin: number
}

const AU = (au: number) => 24 * Math.sqrt(au)
const SPECS: Spec[] = [
  { id: 'mercury', tex: 'mercury', r: 0.36, a: AU(0.387), L0: 252.25, n: 4.0923, inc: 7.0, spin: 0.01 },
  { id: 'venus', tex: 'venus', r: 0.7, a: AU(0.723), L0: 181.98, n: 1.6021, inc: 3.39, spin: 0.004 },
  { id: 'earth', tex: 'earth', r: 0.75, a: AU(1), L0: 100.46, n: 0.98561, inc: 0, spin: 0.03 },
  { id: 'mars', tex: 'mars', r: 0.5, a: AU(1.524), L0: 355.45, n: 0.524, inc: 1.85, spin: 0.03 },
  { id: 'jupiter', tex: 'jupiter', r: 2.3, a: AU(5.203), L0: 34.4, n: 0.08309, inc: 1.3, spin: 0.06 },
  { id: 'saturn', tex: 'saturn', r: 1.95, a: AU(9.537), L0: 49.94, n: 0.03346, inc: 2.49, spin: 0.055 },
  { id: 'uranus', tex: 'uranus', r: 1.25, a: AU(19.19), L0: 313.23, n: 0.01173, inc: 0.77, spin: 0.04 },
  { id: 'neptune', tex: 'neptune', r: 1.2, a: AU(30.07), L0: 304.88, n: 0.005981, inc: 1.77, spin: 0.04 },
]
const MOON = { r: 0.22, a: 2.1, L0: 218.32, n: 13.1764 }

/** a section's shot: whose, how big on screen (its radius, of the half-height), where (x across, -1..1), the
 * camera's angle off the Sun line (degrees: 0 full face lit, 90 half), its height, and what to turn toward you */
export type Shot = { target: string; size: number; x: number; phase: number; elev: number; face?: { lat: number; lon: number } }
export const SHOTS: Shot[] = [
  { target: 'moon', size: 0.62, x: 0.38, phase: 62, elev: 8, face: { lat: 0.67, lon: 23.47 } },
  { target: 'earth', size: 0.66, x: 0.4, phase: 48, elev: 9, face: { lat: 9.93, lon: 76.27 } },
  { target: 'mars', size: 0.6, x: 0.42, phase: 40, elev: 12, face: { lat: 18.38, lon: 77.58 } },
  { target: 'jupiter', size: 0.68, x: 0.42, phase: 52, elev: 6 },
  { target: 'saturn', size: 0.36, x: 0.42, phase: 46, elev: 16 },
  { target: 'uranus', size: 0.55, x: 0.42, phase: 40, elev: 8 },
  { target: 'neptune', size: 0.58, x: 0.42, phase: 55, elev: 6 },
  { target: 'sun', size: 0.42, x: 0.42, phase: 0, elev: 10 },
  { target: 'system', size: 1, x: 0.28, phase: 0, elev: 34 },
]

const J2000 = Date.UTC(2000, 0, 1, 12)
const D2R = Math.PI / 180

export interface Solar {
  /** draw a frame: which leg (shot i → i+1), how far through holding it (0..1) and through the flight (0..1) */
  render(f: { i: number; hold: number; e: number; arrive: number; leave: number; dt: number; px: number; py: number }): void
  /** where a place on a body is on screen (pixels), and whether it faces the camera (0..1) */
  project(target: string, lat: number, lon: number): { x: number; y: number; front: number } | null
  dispose(): void
}

export function createSolar(canvas: HTMLCanvasElement, onReady?: () => void): Solar {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 4000)
  const loader = new THREE.TextureLoader()
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const tex = (url: string, srgb = true) => {
    const t = loader.load(asset(url), () => renderer.initTexture(t))
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = aniso
    return t
  }

  // the sky: the Milky Way, all round, dim
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1800, 48, 24),
    new THREE.MeshBasicMaterial({ map: tex('textures/planets/milky-way.jpg'), side: THREE.BackSide, color: new THREE.Color(0.42, 0.42, 0.46), depthWrite: false }),
  )
  sky.rotation.set(0.5, 0, 0.35)
  scene.add(sky)

  // the Sun: its surface, a corona of soft glows, and the only light
  const sun = new THREE.Group()
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.4, 64, 32), new THREE.MeshBasicMaterial({ map: tex('textures/planets/sun.jpg'), color: new THREE.Color(1.6, 1.35, 1.05) }))
  sun.add(sunMesh)
  const glowTex = (() => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 256
    const g = cv.getContext('2d')!
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    gr.addColorStop(0, 'rgba(255,240,210,1)')
    gr.addColorStop(0.18, 'rgba(255,200,120,0.55)')
    gr.addColorStop(0.45, 'rgba(255,150,60,0.14)')
    gr.addColorStop(1, 'rgba(255,120,40,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 256, 256)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  for (const [s, o] of [
    [16, 0.9],
    [42, 0.35],
    [110, 0.12],
  ] as const) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, opacity: o, transparent: true }))
    sp.scale.setScalar(s)
    sun.add(sp)
  }
  scene.add(sun)
  const light = new THREE.PointLight(0xfff4e8, 3.2, 0, 0)
  scene.add(light)
  scene.add(new THREE.AmbientLight(0x8090b0, 0.035))

  // the planets
  const bodies: Record<string, { group: THREE.Object3D; mesh: THREE.Mesh; spec: Spec | null; r: number; faceRot: number }> = {}
  const orbits: THREE.LineLoop[] = []
  const orbitMat = new THREE.LineBasicMaterial({ color: 0x9aa6c0, transparent: true, opacity: 0.1, depthWrite: false })
  for (const s of SPECS) {
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ map: tex(`textures/planets/${s.tex}.jpg`), roughness: 1, metalness: 0 })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(s.r, 96, 64), mat)
    g.add(mesh)
    if (s.id === 'earth') {
      // clouds, and the air: a lit rim of blue
      const clouds = new THREE.Mesh(
        new THREE.SphereGeometry(s.r * 1.012, 96, 64),
        new THREE.MeshStandardMaterial({ alphaMap: tex('textures/planets/earth-clouds.jpg', false), color: 0xffffff, transparent: true, depthWrite: false, roughness: 1 }),
      )
      clouds.name = 'clouds'
      mesh.add(clouds)
      g.add(atmosphere(s.r * 1.03, new THREE.Color(0.35, 0.6, 1), 0.55))
    }
    if (s.id === 'venus') g.add(atmosphere(s.r * 1.05, new THREE.Color(1, 0.85, 0.6), 0.6))
    if (s.id === 'mars') g.add(atmosphere(s.r * 1.04, new THREE.Color(1, 0.6, 0.45), 0.35))
    if (s.id === 'uranus') g.add(atmosphere(s.r * 1.05, new THREE.Color(0.6, 0.9, 1), 0.6))
    if (s.id === 'neptune') g.add(atmosphere(s.r * 1.05, new THREE.Color(0.35, 0.55, 1), 0.7))
    if (s.id === 'saturn') {
      // the rings: a flat annulus, the map read across it from the inside out
      const inner = s.r * 1.24,
        outer = s.r * 2.27
      const geo = new THREE.RingGeometry(inner, outer, 160, 1)
      const pos = geo.attributes.position
      const uv = geo.attributes.uv
      const v = new THREE.Vector3()
      for (let k = 0; k < pos.count; k++) {
        v.fromBufferAttribute(pos, k)
        uv.setXY(k, (v.length() - inner) / (outer - inner), 0.5)
      }
      const ringTex = tex('textures/planets/saturn-ring.png')
      const ring = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false }))
      ring.rotation.x = -Math.PI / 2
      const tilt = new THREE.Group()
      tilt.rotation.z = 26.7 * D2R
      tilt.add(ring)
      g.add(tilt)
      mesh.rotation.z = 26.7 * D2R
    }
    scene.add(g)
    bodies[s.id] = { group: g, mesh, spec: s, r: s.r, faceRot: 0 }
    // its orbit: a circle, tipped by its inclination
    const pts: THREE.Vector3[] = []
    for (let k = 0; k < 256; k++) {
      const t = (k / 256) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(t) * s.a, 0, -Math.sin(t) * s.a))
    }
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), orbitMat)
    line.rotation.x = s.inc * D2R * 0.5
    scene.add(line)
    orbits.push(line)
  }
  // the Moon, round the Earth, with its relief
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(MOON.r, 128, 64),
    new THREE.MeshStandardMaterial({ map: tex('textures/moon/moon-color.jpg'), normalMap: tex('textures/moon/moon-normal-2k.jpg', false), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0 }),
  )
  const moonGroup = new THREE.Group()
  moonGroup.add(moonMesh)
  scene.add(moonGroup)
  bodies.moon = { group: moonGroup, mesh: moonMesh, spec: null, r: MOON.r, faceRot: 0 }
  bodies.sun = { group: sun, mesh: sunMesh, spec: null, r: 3.4, faceRot: 0 }

  // where everything is today (and, in the finale, a time-lapse on from it)
  const today = (Date.now() - J2000) / 86400000
  const place = (days: number) => {
    for (const s of SPECS) {
      const L = (s.L0 + s.n * days) * D2R
      const p = new THREE.Vector3(Math.cos(L) * s.a, 0, -Math.sin(L) * s.a)
      p.applyAxisAngle(new THREE.Vector3(1, 0, 0), s.inc * D2R * 0.5)
      bodies[s.id].group.position.copy(p)
    }
    const Lm = (MOON.L0 + MOON.n * days) * D2R
    moonGroup.position.copy(bodies.earth.group.position).add(new THREE.Vector3(Math.cos(Lm) * MOON.a, 0.12, -Math.sin(Lm) * MOON.a))
  }
  place(today)

  // a shot's camera: from the body, back toward the Sun by `phase` degrees round, raised by `elev`; at the distance
  // that makes it `size` of the half-height, and aimed off so it sits at `x` across
  const fovT = Math.tan((camera.fov * D2R) / 2)
  const shotPose = (sh: Shot, out: { pos: THREE.Vector3; look: THREE.Vector3 }, asp: number) => {
    if (sh.target === 'system') {
      out.look.set(0, 0, 0)
      out.pos.set(0, Math.sin(sh.elev * D2R) * 230, Math.cos(sh.elev * D2R) * 230)
      const right = new THREE.Vector3(1, 0, 0)
      out.look.addScaledVector(right, -sh.x * 230 * fovT * asp)
      return
    }
    const b = bodies[sh.target]
    const c = b.group.position
    const toSun = sh.target === 'sun' ? new THREE.Vector3(0.35, 0, 1).normalize() : c.clone().multiplyScalar(-1).normalize()
    const dir = toSun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sh.phase * D2R)
    dir.y = Math.sin(sh.elev * D2R)
    dir.normalize()
    const dist = b.r / Math.sin(Math.atan(sh.size * fovT))
    out.pos.copy(c).addScaledVector(dir, dist)
    const fwd = c.clone().sub(out.pos).normalize()
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize()
    out.look.copy(c).addScaledVector(right, -sh.x * dist * fovT * asp)
  }
  // each body turned once, so the shot's marked place faces its camera
  {
    const tmp = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
    for (const sh of SHOTS) {
      if (!sh.face) continue
      shotPose(sh, tmp, 16 / 9)
      const b = bodies[sh.target]
      const d = tmp.pos.clone().sub(b.group.position)
      const az = Math.atan2(-d.z, d.x)
      // (lon λ sits at local azimuth −λ… turned by a about y: the site's world azimuth is a + λ; aim it at the camera,
      // a little toward the Sun)
      b.faceRot = az - sh.face.lon * D2R - 0.35
    }
  }

  const A = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
  const B = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
  const m1 = new THREE.Matrix4(),
    q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion()
  let lapse = 0
  let spinT = 0
  let firstFrame = true

  function render(f: { i: number; hold: number; e: number; arrive: number; leave: number; dt: number; px: number; py: number }) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const asp = w / h
    spinT += f.dt
    // the finale's time-lapse: from today, weeks a second, while the last shot holds
    const fin = f.i >= SHOTS.length - 2 ? (f.i === SHOTS.length - 2 ? f.e : 1) : 0
    lapse += f.dt * 40 * fin * fin
    if (fin < 0.01) lapse *= Math.exp(-f.dt * 3)
    place(today + lapse)
    for (const s of SPECS) {
      const b = bodies[s.id]
      b.mesh.rotation.y = b.faceRot + spinT * s.spin * 0.05
      const cl = b.mesh.getObjectByName('clouds')
      if (cl) cl.rotation.y = spinT * 0.004
    }
    moonMesh.rotation.y = bodies.moon.faceRot + spinT * 0.002
    // (the compressed distances would let a background planet loom; only the one being visited, and the next, show
    // their full size — the rest are kept small, growing as the camera comes to them; the finale shows all)
    {
      const ii = Math.min(f.i, SHOTS.length - 2)
      const tA = SHOTS[ii].target,
        tB = SHOTS[ii + 1].target
      for (const id of Object.keys(bodies)) {
        if (id === 'sun') continue
        const w = Math.max(id === tA ? 1 - f.e * 0.6 : 0, id === tB ? f.e : 0, fin)
        bodies[id].group.scale.setScalar(0.4 + 0.6 * w)
      }
    }
    sunMesh.rotation.y = spinT * 0.01
    orbitMat.opacity = 0.05 + 0.3 * fin

    // the two shots, the camera between them: position on an eased path, orientation slerped
    const i = Math.min(f.i, SHOTS.length - 2)
    shotPose(SHOTS[i], A, asp)
    shotPose(SHOTS[i + 1], B, asp)
    // holding: a slow push in
    A.pos.lerp(A.look, 0.06 * f.hold)
    const e = f.e
    const pos = A.pos.clone().lerp(B.pos, e)
    // (an arc: lifted a little in the middle of a long flight)
    pos.y += Math.sin(Math.PI * e) * A.pos.distanceTo(B.pos) * 0.08
    m1.lookAt(A.pos, A.look, camera.up)
    q1.setFromRotationMatrix(m1)
    m1.lookAt(B.pos, B.look, camera.up)
    q2.setFromRotationMatrix(m1)
    const look = A.look.clone().lerp(B.look, e)
    // (the orientation follows the look point near the ends, the slerp through the middle, so neither snaps)
    camera.position.copy(pos)
    camera.quaternion.slerpQuaternions(q1, q2, e)
    const q3 = new THREE.Quaternion().setFromRotationMatrix(m1.lookAt(pos, look, camera.up))
    camera.quaternion.slerp(q3, 0.5)
    // arriving: from further back; leaving: back out again
    const back = (1 - f.arrive) * 0.6 + f.leave * 0.5
    if (back > 0) camera.position.lerp(camera.position.clone().sub(look).multiplyScalar(2.4).add(look), back)
    // the pointer: a little parallax
    camera.position.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), (f.px - 0.5) * 0.04 * camera.position.distanceTo(look) * 0.1)
    camera.position.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), (f.py - 0.5) * 0.03 * camera.position.distanceTo(look) * 0.1)
    // fade the light with the arrival and leaving (out of black, back to it)
    renderer.toneMappingExposure = 1.05 * Math.min(1, f.arrive * 1.2) * (1 - f.leave)
    renderer.render(scene, camera)
    if (firstFrame) {
      firstFrame = false
      onReady?.()
    }
  }

  const v = new THREE.Vector3()
  function project(target: string, lat: number, lon: number) {
    const b = bodies[target]
    if (!b) return null
    // a place on the sphere in its own frame (three's sphere: longitude 0 at +x, east toward −z), turned with it
    v.set(Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R)).multiplyScalar(b.r)
    b.mesh.updateMatrixWorld()
    v.applyMatrix4(b.mesh.matrixWorld)
    const n = v.clone().sub(b.group.position).normalize()
    const toCam = camera.position.clone().sub(v).normalize()
    const front = n.dot(toCam)
    v.project(camera)
    return { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight, front }
  }

  function dispose() {
    renderer.dispose()
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      ;(Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose())
    })
  }

  return { render, project, dispose }
}

/** a planet's air: a shell lit only on the Sun's side, brightest at the limb */
function atmosphere(r: number, col: THREE.Color, k: number) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 64, 32),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: { uCol: { value: col }, uK: { value: k } },
      vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vC;
        void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uK; varying vec3 vN; varying vec3 vW; varying vec3 vC;
        void main() { vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(-vC);
          float rim = pow(clamp(1.0 + dot(vN, V), 0.0, 1.0), 3.0);
          float lit = smoothstep(-0.25, 0.6, dot(-vN, L));
          gl_FragColor = vec4(uCol * rim * lit * uK * 1.4, 1.0); }`,
    }),
  )
}
